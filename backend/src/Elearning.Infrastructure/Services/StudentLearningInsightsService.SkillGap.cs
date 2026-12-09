using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Elearning.Infrastructure.Services;

public partial class StudentLearningInsightsService
{
    public async Task<SkillGapRadarResponseDto> GetSkillGapRadarAsync(Guid userId, Guid? courseId = null, bool forceRefresh = false)
    {
        var aiStatus = await _aiAssistantService.GetUserStatusAsync(userId);
        var hasAiAccess = aiStatus.HasAccess;

        // 1. Gather student's quiz attempts, flashcards, and AI task evaluations
        var attemptsQuery = _context.QuizAttempts
            .AsNoTracking()
            .Include(a => a.Quiz)
                .ThenInclude(q => q!.Lesson)
                    .ThenInclude(l => l!.Section)
                        .ThenInclude(s => s!.Course)
            .Include(a => a.Quiz)
                .ThenInclude(q => q!.Questions)
                    .ThenInclude(qu => qu.Options)
            .Where(a => a.UserId == userId);

        if (courseId.HasValue)
        {
            attemptsQuery = attemptsQuery.Where(a => a.Quiz != null && a.Quiz.Lesson != null && a.Quiz.Lesson.Section != null && a.Quiz.Lesson.Section.CourseId == courseId.Value);
        }

        var attempts = await attemptsQuery.OrderByDescending(a => a.AttemptedAt).Take(100).ToListAsync();

        var flashcardsQuery = _context.StudentFlashcards
            .AsNoTracking()
            .Include(f => f.Course)
            .Include(f => f.Lesson)
                .ThenInclude(l => l!.Section)
            .Where(f => f.UserId == userId);

        if (courseId.HasValue)
        {
            flashcardsQuery = flashcardsQuery.Where(f => f.CourseId == courseId.Value);
        }

        var flashcards = await flashcardsQuery.ToListAsync();

        var tasksQuery = _context.StudentLessonTasks
            .AsNoTracking()
            .Include(t => t.Lesson)
                .ThenInclude(l => l!.Section)
                    .ThenInclude(s => s!.Course)
            .Where(t => t.UserId == userId);

        if (courseId.HasValue)
        {
            tasksQuery = tasksQuery.Where(t => t.Lesson != null && t.Lesson.Section != null && t.Lesson.Section.CourseId == courseId.Value);
        }

        var tasks = await tasksQuery.ToListAsync();

        // Compute stable SHA-256 hash of source data to skip redundant Gemini calls
        var hashInput = string.Join("|", new[]
        {
            $"att:{attempts.Count}:{(attempts.FirstOrDefault()?.AttemptedAt.Ticks ?? 0)}",
            $"fc:{flashcards.Count}:{flashcards.Sum(f => f.LapseCount)}:{flashcards.Sum(f => f.Repetitions)}",
            $"tk:{tasks.Count}:{tasks.Count(t => t.IsCompleted)}"
        });
        var dataHash = ComputeSha256(hashInput);

        var cachedSnapshot = await _context.StudentSkillSnapshots
            .FirstOrDefaultAsync(s => s.UserId == userId && s.CourseId == courseId);

        if (!forceRefresh && cachedSnapshot != null && string.Equals(cachedSnapshot.DataHash, dataHash, StringComparison.Ordinal))
        {
            var cachedTopics = DeserializeTopics(cachedSnapshot.TopicsJson);
            return BuildRadarResponse(hasAiAccess, cachedTopics, cachedSnapshot.AiSummary, cachedSnapshot.GeneratedAt, isCached: true);
        }

        // 2. Collect LessonAiAnalyses for timestamp matching
        var relevantLessonIds = attempts
            .Select(a => a.Quiz?.LessonId)
            .Where(id => id.HasValue)
            .Select(id => id!.Value)
            .Concat(flashcards.Select(f => f.LessonId))
            .Concat(tasks.Select(t => t.LessonId))
            .Distinct()
            .ToList();

        var analysesByLesson = await _context.LessonAiAnalyses
            .AsNoTracking()
            .Where(a => relevantLessonIds.Contains(a.LessonId))
            .ToDictionaryAsync(a => a.LessonId, a => a);

        // 3. Aggregate deterministic mastery per lesson/topic
        var topicBuckets = new Dictionary<Guid, TopicAccumulator>();

        foreach (var attempt in attempts)
        {
            var lesson = attempt.Quiz?.Lesson;
            var course = lesson?.Section?.Course;
            if (lesson == null || course == null) continue;

            if (!topicBuckets.TryGetValue(lesson.Id, out var acc))
            {
                acc = new TopicAccumulator
                {
                    CourseId = course.Id,
                    CourseTitle = course.Title,
                    LessonId = lesson.Id,
                    LessonTitle = lesson.Title,
                    TopicName = lesson.Title
                };
                topicBuckets[lesson.Id] = acc;
            }

            acc.AttemptsCount += 1;
            acc.ScoreSum += attempt.ScorePercentage;

            var answers = DeserializeAnswers(attempt.AnswersJson);
            foreach (var q in attempt.Quiz?.Questions ?? new List<QuizQuestion>())
            {
                if (!answers.TryGetValue(q.Id, out var selectedId)) continue;
                var correct = q.Options.FirstOrDefault(o => o.IsCorrect);
                if (correct != null && selectedId != correct.Id)
                {
                    acc.MistakesCount += 1;
                    if (acc.SampleMistakeTexts.Count < 3)
                    {
                        acc.SampleMistakeTexts.Add(q.QuestionText);
                    }
                }
            }
        }

        foreach (var card in flashcards)
        {
            if (card.Lesson == null || card.Course == null) continue;
            if (!topicBuckets.TryGetValue(card.LessonId, out var acc))
            {
                acc = new TopicAccumulator
                {
                    CourseId = card.CourseId,
                    CourseTitle = card.Course.Title,
                    LessonId = card.LessonId,
                    LessonTitle = card.Lesson.Title,
                    TopicName = card.Lesson.Title
                };
                topicBuckets[card.LessonId] = acc;
            }

            acc.LapsesCount += card.LapseCount;
            if (card.TimestampSeconds.HasValue && !acc.PreferredTimestampSeconds.HasValue)
            {
                acc.PreferredTimestampSeconds = card.TimestampSeconds;
            }
            if (card.LapseCount > 0 && acc.SampleMistakeTexts.Count < 3)
            {
                acc.SampleMistakeTexts.Add(card.Question);
            }
        }

        foreach (var task in tasks)
        {
            var lesson = task.Lesson;
            var course = lesson?.Section?.Course;
            if (lesson == null || course == null) continue;

            if (!topicBuckets.TryGetValue(lesson.Id, out var acc))
            {
                acc = new TopicAccumulator
                {
                    CourseId = course.Id,
                    CourseTitle = course.Title,
                    LessonId = lesson.Id,
                    LessonTitle = lesson.Title,
                    TopicName = lesson.Title
                };
                topicBuckets[lesson.Id] = acc;
            }

            acc.TasksCompleted += task.IsCompleted ? 1 : 0;
            acc.TasksTotal += 1;
        }

        // If student hasn't taken quizzes yet, include completed/enrolled lessons as baseline topics so dashboard is helpful
        if (topicBuckets.Count == 0)
        {
            var recentProgress = await _context.LessonProgresses
                .AsNoTracking()
                .Include(lp => lp.Lesson)
                    .ThenInclude(l => l!.Section)
                        .ThenInclude(s => s!.Course)
                .Where(lp => lp.UserId == userId && lp.Lesson != null && lp.Lesson.Section != null && lp.Lesson.Section.Course != null)
                .OrderByDescending(lp => lp.UpdatedAt)
                .Take(6)
                .ToListAsync();

            foreach (var lp in recentProgress)
            {
                var lesson = lp.Lesson!;
                var course = lesson.Section!.Course!;
                if (courseId.HasValue && course.Id != courseId.Value) continue;
                if (topicBuckets.ContainsKey(lesson.Id)) continue;

                topicBuckets[lesson.Id] = new TopicAccumulator
                {
                    CourseId = course.Id,
                    CourseTitle = course.Title,
                    LessonId = lesson.Id,
                    LessonTitle = lesson.Title,
                    TopicName = lesson.Title,
                    BaselineMastery = lp.IsCompleted ? 75 : 40
                };
            }
        }

        var topics = new List<SkillGapTopicDto>();
        foreach (var acc in topicBuckets.Values)
        {
            int mastery;
            if (acc.AttemptsCount > 0)
            {
                var avgQuiz = (double)acc.ScoreSum / acc.AttemptsCount;
                var lapsePenalty = Math.Min(25, acc.LapsesCount * 5);
                var taskBonus = acc.TasksCompleted > 0 ? 8 : 0;
                mastery = Math.Clamp((int)Math.Round(avgQuiz - lapsePenalty + taskBonus), 0, 100);
            }
            else if (acc.TasksTotal > 0)
            {
                mastery = acc.TasksCompleted > 0 ? 85 : 50;
            }
            else if (acc.LapsesCount > 0)
            {
                mastery = Math.Clamp(60 - acc.LapsesCount * 10, 15, 70);
            }
            else
            {
                mastery = acc.BaselineMastery;
            }

            var status = mastery >= 80 ? "strong" : mastery >= 55 ? "improving" : "weak";

            var timestamp = acc.PreferredTimestampSeconds ?? 0;
            if (timestamp == 0 && analysesByLesson.TryGetValue(acc.LessonId, out var analysis))
            {
                var moments = ParseKeyTimestamps(analysis.KeyTimestampsJson);
                var searchHint = acc.SampleMistakeTexts.FirstOrDefault() ?? acc.TopicName;
                timestamp = FindBestTimestamp(moments, searchHint, acc.LessonTitle) ?? 0;
            }

            var advice = status == "weak"
                ? $"გადაიმეორეთ „{acc.LessonTitle}“ ({FormatTimestamp(timestamp)}) და გაიარეთ დღის Flashcard-ები."
                : status == "improving"
                    ? $"საფუძველი კარგია — გაამყარეთ პრაქტიკული ქვიზით."
                    : "თემა მაღალ დონეზეა ათვისებული.";

            topics.Add(new SkillGapTopicDto
            {
                TopicName = acc.TopicName,
                MasteryPercentage = mastery,
                Status = status,
                AttemptsCount = acc.AttemptsCount,
                MistakesCount = acc.MistakesCount,
                LapsesCount = acc.LapsesCount,
                CourseId = acc.CourseId,
                CourseTitle = acc.CourseTitle,
                LessonId = acc.LessonId,
                LessonTitle = acc.LessonTitle,
                TimestampSeconds = timestamp,
                TimestampLabel = FormatTimestamp(timestamp),
                Advice = advice
            });
        }

        topics = topics.OrderBy(t => t.MasteryPercentage).ThenByDescending(t => t.MistakesCount).Take(8).ToList();

        var summary = BuildDeterministicSummary(topics);
        if (hasAiAccess && topics.Count > 0)
        {
            var aiEnhanced = await TryGenerateAiCoachingSummaryAsync(topics);
            if (!string.IsNullOrWhiteSpace(aiEnhanced))
            {
                summary = aiEnhanced;
            }
        }

        var now = DateTime.UtcNow;
        var serializedTopics = JsonSerializer.Serialize(topics);

        if (cachedSnapshot == null)
        {
            cachedSnapshot = new StudentSkillSnapshot
            {
                UserId = userId,
                CourseId = courseId,
                DataHash = dataHash,
                TopicsJson = serializedTopics,
                AiSummary = summary,
                GeneratedAt = now
            };
            _context.StudentSkillSnapshots.Add(cachedSnapshot);
        }
        else
        {
            cachedSnapshot.DataHash = dataHash;
            cachedSnapshot.TopicsJson = serializedTopics;
            cachedSnapshot.AiSummary = summary;
            cachedSnapshot.GeneratedAt = now;
        }

        await _context.SaveChangesAsync();

        return BuildRadarResponse(hasAiAccess, topics, summary, now, isCached: false);
    }

    private async Task<string?> TryGenerateAiCoachingSummaryAsync(List<SkillGapTopicDto> topics)
    {
        var (apiKey, model) = await ResolveGeminiConfigAsync();
        if (string.IsNullOrWhiteSpace(apiKey)) return null;

        try
        {
            var brief = string.Join("; ", topics.Select(t => $"{t.TopicName}: {t.MasteryPercentage}% (შეცდომები: {t.MistakesCount})"));
            var prompt = $@"შენ ხარ ქართულენოვანი AI სასწავლო მენტორი. სტუდენტის თემების ათვისების სტატისტიკაა:
{brief}
დაწერე მაქსიმუმ 2 მოკლე, პრაქტიკული წინადადება ქართულად: რა იცის კარგად და კონკრეტულად რომელი თემის გამეორებით დაიწყოს დღეს.";

            return await CallGeminiTextAsync(apiKey, model, prompt);
        }
        catch
        {
            return null;
        }
    }

    private static SkillGapRadarResponseDto BuildRadarResponse(
        bool hasAiAccess,
        List<SkillGapTopicDto> topics,
        string summary,
        DateTime generatedAt,
        bool isCached)
    {
        var overall = topics.Count > 0 ? (int)Math.Round(topics.Average(t => t.MasteryPercentage)) : 0;
        var strong = topics.Where(t => t.MasteryPercentage >= 80).OrderByDescending(t => t.MasteryPercentage).ToList();
        var weak = topics.Where(t => t.MasteryPercentage < 70).OrderBy(t => t.MasteryPercentage).ToList();

        return new SkillGapRadarResponseDto
        {
            HasAiAccess = hasAiAccess,
            OverallMasteryPercentage = overall,
            TotalTopicsAnalyzed = topics.Count,
            StrongTopicsCount = strong.Count,
            WeakTopicsCount = weak.Count,
            AiSummary = summary,
            GeneratedAt = generatedAt,
            IsCached = isCached,
            Topics = topics,
            StrongTopics = strong,
            WeakTopics = weak
        };
    }

    private static string BuildDeterministicSummary(List<SkillGapTopicDto> topics)
    {
        if (topics.Count == 0)
        {
            return "გაიარეთ პირველი ქვიზი ან ლექცია, რათა AI-მ შექმნას თქვენი სუსტი და ძლიერი თემების პერსონალური რუკა.";
        }

        var weakest = topics.OrderBy(t => t.MasteryPercentage).First();
        var strongest = topics.OrderByDescending(t => t.MasteryPercentage).First();

        if (weakest.MasteryPercentage >= 80)
        {
            return $"შესანიშნავი პროგრესია! ყველა გაანალიზებული თემა მაღალ დონეზე გაქვთ ათვისებული (საუკეთესო: „{strongest.TopicName}“ — {strongest.MasteryPercentage}%).";
        }

        return $"თქვენი ყველაზე ძლიერი მიმართულებაა „{strongest.TopicName}“ ({strongest.MasteryPercentage}%). გირჩევთ დღეს გადაიმეოროთ „{weakest.TopicName}“ ({weakest.MasteryPercentage}%) ვიდეოს {weakest.TimestampLabel} მონაკვეთიდან.";
    }

    private static Dictionary<Guid, Guid> DeserializeAnswers(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new Dictionary<Guid, Guid>();
        try
        {
            return JsonSerializer.Deserialize<Dictionary<Guid, Guid>>(json) ?? new Dictionary<Guid, Guid>();
        }
        catch
        {
            return new Dictionary<Guid, Guid>();
        }
    }

    private static List<SkillGapTopicDto> DeserializeTopics(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new List<SkillGapTopicDto>();
        try
        {
            return JsonSerializer.Deserialize<List<SkillGapTopicDto>>(json) ?? new List<SkillGapTopicDto>();
        }
        catch
        {
            return new List<SkillGapTopicDto>();
        }
    }

}
