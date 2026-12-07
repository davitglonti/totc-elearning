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

/// <summary>
/// Implements AI Flashcards with SM-2 Spaced Repetition and cached Skill Gap Radar analytics
/// linking weak concepts directly to exact course lessons and video timestamps.
/// </summary>
public class StudentLearningInsightsService : IStudentLearningInsightsService
{
    private const int DefaultDailyGoal = 5;

    private readonly ElearningDbContext _context;
    private readonly IAiAssistantService _aiAssistantService;
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;

    public StudentLearningInsightsService(
        ElearningDbContext context,
        IAiAssistantService aiAssistantService,
        HttpClient httpClient,
        IConfiguration configuration)
    {
        _context = context;
        _aiAssistantService = aiAssistantService;
        _httpClient = httpClient;
        _configuration = configuration;
    }

    public async Task<DailyFlashcardsResponseDto> GetDueFlashcardsAsync(Guid userId, int limit = 5)
    {
        var safeLimit = Math.Clamp(limit, 1, 20);
        var aiStatus = await _aiAssistantService.GetUserStatusAsync(userId);
        var hasAiAccess = aiStatus.HasAccess;

        // Bootstrap cards from historical quiz mistakes or analyzed lessons if student has none yet
        var existingCount = await _context.StudentFlashcards.CountAsync(f => f.UserId == userId);
        if (existingCount == 0)
        {
            await BootstrapInitialFlashcardsAsync(userId);
        }

        var now = DateTime.UtcNow;
        var todayStart = now.Date;

        var allUserCards = await _context.StudentFlashcards
            .AsNoTracking()
            .Include(f => f.Course)
            .Include(f => f.Lesson)
            .Where(f => f.UserId == userId)
            .OrderByDescending(f => f.LapseCount)
            .ThenBy(f => f.NextReviewAt)
            .ToListAsync();

        var dueCards = allUserCards.Where(f => f.NextReviewAt <= now).ToList();
        var reviewedTodayCount = allUserCards.Count(f => f.LastReviewedAt.HasValue && f.LastReviewedAt.Value >= todayStart);
        var streakDays = ComputeStreakDays(allUserCards);

        // If user does not have AI Pro, provide 1 teaser card so they can experience interactive review
        var cardsToReturn = hasAiAccess
            ? dueCards.Take(safeLimit).Select(c => MapFlashcardDto(c, now)).ToList()
            : dueCards.Take(1).Select(c => MapFlashcardDto(c, now)).ToList();

        return new DailyFlashcardsResponseDto
        {
            HasAiAccess = hasAiAccess,
            IsTeaserOnly = !hasAiAccess,
            DueTodayCount = dueCards.Count,
            ReviewedTodayCount = reviewedTodayCount,
            DailyGoalCount = DefaultDailyGoal,
            TotalCardsCount = allUserCards.Count,
            StreakDays = streakDays,
            Cards = cardsToReturn
        };
    }

    public async Task<List<FlashcardDto>> GetLessonFlashcardsAsync(Guid userId, Guid lessonId)
    {
        var now = DateTime.UtcNow;
        var cards = await _context.StudentFlashcards
            .AsNoTracking()
            .Include(f => f.Course)
            .Include(f => f.Lesson)
            .Where(f => f.UserId == userId && f.LessonId == lessonId)
            .OrderBy(f => f.NextReviewAt)
            .ThenByDescending(f => f.CreatedAt)
            .ToListAsync();

        return cards.Select(c => MapFlashcardDto(c, now)).ToList();
    }

    public async Task<ReviewFlashcardResultDto> ReviewFlashcardAsync(Guid userId, Guid flashcardId, string quality)
    {
        var normalized = (quality ?? "easy").Trim().ToLowerInvariant();
        if (normalized != "again" && normalized != "hard" && normalized != "easy")
        {
            throw new ArgumentException("Quality must be one of: again, hard, easy.");
        }

        var card = await _context.StudentFlashcards
            .Include(f => f.Course)
            .Include(f => f.Lesson)
            .FirstOrDefaultAsync(f => f.Id == flashcardId && f.UserId == userId);

        if (card == null)
        {
            throw new KeyNotFoundException("Flashcard not found.");
        }

        var now = DateTime.UtcNow;

        // SM-2 Spaced Repetition scheduling
        if (normalized == "again")
        {
            card.Repetitions = 0;
            card.IntervalDays = 1;
            card.EaseFactor = Math.Max(1.3, Math.Round(card.EaseFactor - 0.20, 2));
            card.LapseCount += 1;
            card.NextReviewAt = now.AddDays(1);
        }
        else if (normalized == "hard")
        {
            card.Repetitions = Math.Max(1, card.Repetitions);
            card.IntervalDays = card.Repetitions <= 1
                ? 2
                : Math.Max(2, (int)Math.Round(card.IntervalDays * 1.2));
            card.EaseFactor = Math.Max(1.3, Math.Round(card.EaseFactor - 0.15, 2));
            card.NextReviewAt = now.AddDays(card.IntervalDays);
        }
        else // "easy"
        {
            card.Repetitions += 1;
            card.IntervalDays = card.Repetitions == 1
                ? 3
                : card.Repetitions == 2
                    ? 7
                    : Math.Max(7, (int)Math.Round(card.IntervalDays * card.EaseFactor));
            card.EaseFactor = Math.Min(3.0, Math.Round(card.EaseFactor + 0.15, 2));
            card.NextReviewAt = now.AddDays(card.IntervalDays);
        }

        card.LastReviewedAt = now;
        card.LastQuality = normalized;

        await _context.SaveChangesAsync();

        var allUserCards = await _context.StudentFlashcards
            .AsNoTracking()
            .Where(f => f.UserId == userId)
            .ToListAsync();

        var todayStart = now.Date;
        var reviewedToday = allUserCards.Count(f => f.LastReviewedAt.HasValue && f.LastReviewedAt.Value >= todayStart);
        var remainingDue = allUserCards.Count(f => f.NextReviewAt <= now);

        return new ReviewFlashcardResultDto
        {
            Card = MapFlashcardDto(card, now),
            ReviewedTodayCount = reviewedToday,
            DailyGoalCount = DefaultDailyGoal,
            RemainingDueCount = remainingDue,
            StreakDays = ComputeStreakDays(allUserCards)
        };
    }

    public async Task<List<FlashcardDto>> GenerateFlashcardsForLessonAsync(Guid userId, Guid lessonId)
    {
        var aiStatus = await _aiAssistantService.GetUserStatusAsync(userId);
        if (!aiStatus.HasAccess)
        {
            throw new UnauthorizedAccessException("AI Flashcards გენერაცია ხელმისაწვდომია AI Pro პაკეტით.");
        }

        var lesson = await _context.Lessons
            .AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null || lesson.Section == null || lesson.Section.Course == null)
        {
            throw new KeyNotFoundException("Lesson not found.");
        }

        var course = lesson.Section.Course;
        var analysis = await _context.LessonAiAnalyses
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.LessonId == lessonId);

        var existingUserCards = await _context.StudentFlashcards
            .Where(f => f.UserId == userId && f.LessonId == lessonId)
            .ToListAsync();

        // Clean up unstudied legacy robotic fallback cards when user explicitly refreshes
        var legacyUnstudied = existingUserCards
            .Where(f => f.Repetitions == 0 && f.Question.Contains("მთავარი დანიშნულება ლექციაში"))
            .ToList();
        if (legacyUnstudied.Count > 0)
        {
            _context.StudentFlashcards.RemoveRange(legacyUnstudied);
            await _context.SaveChangesAsync();
            foreach (var rem in legacyUnstudied)
            {
                existingUserCards.Remove(rem);
            }
        }

        // Backfill missing video timestamps on existing cards from lesson KeyTimestamps
        var lessonMoments = ParseKeyTimestamps(analysis?.KeyTimestampsJson);
        if (lessonMoments.Count > 0 && existingUserCards.Any(c => c.TimestampSeconds <= 0))
        {
            var touchedTimestamps = false;
            for (var i = 0; i < existingUserCards.Count; i++)
            {
                var c = existingUserCards[i];
                if (c.TimestampSeconds <= 0)
                {
                    var matchedSec = FindBestTimestamp(lessonMoments, c.Question + " " + c.Answer, c.TopicTag, i) ?? 0;
                    if (matchedSec > 0)
                    {
                        c.TimestampSeconds = matchedSec;
                        touchedTimestamps = true;
                    }
                }
            }
            if (touchedTimestamps)
            {
                await _context.SaveChangesAsync();
            }
        }

        var existingSet = new HashSet<string>(existingUserCards.Select(f => f.Question), StringComparer.OrdinalIgnoreCase);

        List<DraftFlashcard> generatedDrafts;
        if (existingUserCards.Count == 0)
        {
            // Reuse cached lesson flashcards generated once for any previous user (0 Gemini tokens)
            var sharedLessonCards = await _context.StudentFlashcards
                .AsNoTracking()
                .Where(f => f.LessonId == lessonId
                    && f.SourceType == "VideoAnalysis"
                    && !f.Question.Contains("მთავარი დანიშნულება ლექციაში"))
                .OrderByDescending(f => f.CreatedAt)
                .Take(20)
                .ToListAsync();

            var dedupedShared = sharedLessonCards
                .GroupBy(c => c.Question.Trim(), StringComparer.OrdinalIgnoreCase)
                .Select(g => g.First())
                .Take(5)
                .Select(c => new DraftFlashcard
                {
                    Question = c.Question,
                    Answer = c.Answer,
                    Explanation = c.Explanation,
                    TopicTag = c.TopicTag,
                    TimestampSeconds = c.TimestampSeconds
                })
                .ToList();

            generatedDrafts = dedupedShared.Count > 0
                ? dedupedShared
                : await GenerateDraftFlashcardsAsync(lesson, analysis);
        }
        else
        {
            generatedDrafts = await GenerateDraftFlashcardsAsync(lesson, analysis);
        }
        var added = new List<StudentFlashcard>();
        var now = DateTime.UtcNow;

        foreach (var draft in generatedDrafts)
        {
            if (string.IsNullOrWhiteSpace(draft.Question) || string.IsNullOrWhiteSpace(draft.Answer)) continue;
            if (existingSet.Contains(draft.Question.Trim())) continue;

            var card = new StudentFlashcard
            {
                UserId = userId,
                CourseId = course.Id,
                LessonId = lesson.Id,
                Question = draft.Question.Trim(),
                Answer = draft.Answer.Trim(),
                Explanation = draft.Explanation?.Trim(),
                TopicTag = string.IsNullOrWhiteSpace(draft.TopicTag) ? lesson.Section.Title : draft.TopicTag.Trim(),
                TimestampSeconds = draft.TimestampSeconds,
                SourceType = "VideoAnalysis",
                Repetitions = 0,
                IntervalDays = 0,
                EaseFactor = 2.5,
                NextReviewAt = now
            };
            existingSet.Add(card.Question);
            _context.StudentFlashcards.Add(card);
            added.Add(card);
        }

        if (added.Count > 0)
        {
            await _context.SaveChangesAsync();
        }

        var lessonCards = await _context.StudentFlashcards
            .AsNoTracking()
            .Include(f => f.Course)
            .Include(f => f.Lesson)
            .Where(f => f.UserId == userId && f.LessonId == lessonId)
            .OrderByDescending(f => f.CreatedAt)
            .ToListAsync();

        return lessonCards.Select(c => MapFlashcardDto(c, now)).ToList();
    }

    public async Task SyncQuizMistakesToFlashcardsAsync(
        Guid userId,
        Guid courseId,
        Guid lessonId,
        IReadOnlyCollection<(Guid QuestionId, string QuestionText, string CorrectAnswer, string? Explanation, string? TopicTag)> mistakes)
    {
        if (mistakes == null || mistakes.Count == 0) return;

        var now = DateTime.UtcNow;
        var questionIds = mistakes.Select(m => m.QuestionId).Distinct().ToList();
        var existing = await _context.StudentFlashcards
            .Where(f => f.UserId == userId && f.LessonId == lessonId && f.SourceQuestionId != null && questionIds.Contains(f.SourceQuestionId.Value))
            .ToListAsync();

        var existingByQuestionId = existing.ToDictionary(e => e.SourceQuestionId!.Value, e => e);

        // Try to match key timestamp from cached LessonAiAnalysis
        var analysis = await _context.LessonAiAnalyses
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.LessonId == lessonId);
        var moments = ParseKeyTimestamps(analysis?.KeyTimestampsJson);

        foreach (var mistake in mistakes)
        {
            if (string.IsNullOrWhiteSpace(mistake.QuestionText) || string.IsNullOrWhiteSpace(mistake.CorrectAnswer))
                continue;

            var matchedTimestamp = FindBestTimestamp(moments, mistake.QuestionText, mistake.TopicTag);

            if (existingByQuestionId.TryGetValue(mistake.QuestionId, out var card))
            {
                card.LapseCount += 1;
                card.Repetitions = 0;
                card.IntervalDays = 1;
                card.NextReviewAt = now;
                if (!string.IsNullOrWhiteSpace(mistake.Explanation))
                {
                    card.Explanation = mistake.Explanation;
                }
                if (matchedTimestamp.HasValue && !card.TimestampSeconds.HasValue)
                {
                    card.TimestampSeconds = matchedTimestamp;
                }
            }
            else
            {
                _context.StudentFlashcards.Add(new StudentFlashcard
                {
                    UserId = userId,
                    CourseId = courseId,
                    LessonId = lessonId,
                    SourceQuestionId = mistake.QuestionId,
                    Question = mistake.QuestionText.Trim(),
                    Answer = mistake.CorrectAnswer.Trim(),
                    Explanation = mistake.Explanation?.Trim(),
                    TopicTag = mistake.TopicTag?.Trim(),
                    TimestampSeconds = matchedTimestamp,
                    SourceType = "QuizMistake",
                    Repetitions = 0,
                    IntervalDays = 0,
                    EaseFactor = 2.5,
                    NextReviewAt = now
                });
            }
        }

        await _context.SaveChangesAsync();
    }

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

    private async Task BootstrapInitialFlashcardsAsync(Guid userId)
    {
        var now = DateTime.UtcNow;
        var createdCount = 0;

        // 1. Pull mistakes from recent quiz attempts
        var attempts = await _context.QuizAttempts
            .AsNoTracking()
            .Include(a => a.Quiz)
                .ThenInclude(q => q!.Lesson)
                    .ThenInclude(l => l!.Section)
            .Include(a => a.Quiz)
                .ThenInclude(q => q!.Questions)
                    .ThenInclude(qu => qu.Options)
            .Where(a => a.UserId == userId)
            .OrderByDescending(a => a.AttemptedAt)
            .Take(15)
            .ToListAsync();

        var seenQuestionIds = new HashSet<Guid>();
        foreach (var attempt in attempts)
        {
            var lesson = attempt.Quiz?.Lesson;
            var section = lesson?.Section;
            if (lesson == null || section == null) continue;

            var answers = DeserializeAnswers(attempt.AnswersJson);
            foreach (var q in attempt.Quiz?.Questions ?? new List<QuizQuestion>())
            {
                if (createdCount >= 12) break;
                if (!seenQuestionIds.Add(q.Id)) continue;

                var correctOpt = q.Options.FirstOrDefault(o => o.IsCorrect);
                if (correctOpt == null) continue;

                answers.TryGetValue(q.Id, out var selectedOptId);
                bool isMistake = selectedOptId == Guid.Empty || selectedOptId != correctOpt.Id;
                if (!isMistake && attempt.Passed) continue;

                _context.StudentFlashcards.Add(new StudentFlashcard
                {
                    UserId = userId,
                    CourseId = section.CourseId,
                    LessonId = lesson.Id,
                    SourceQuestionId = q.Id,
                    Question = q.QuestionText,
                    Answer = correctOpt.OptionText,
                    Explanation = q.Explanation,
                    TopicTag = section.Title,
                    SourceType = "QuizMistake",
                    NextReviewAt = now
                });
                createdCount++;
            }
        }

        // 2. If still < 5 cards, seed from quizzes on student's enrolled / completed courses so daily review works immediately
        if (createdCount < 5)
        {
            var enrolledCourseIds = await _context.Enrollments
                .AsNoTracking()
                .Where(e => e.UserId == userId)
                .Select(e => e.CourseId)
                .ToListAsync();

            var lessonQuizzes = await _context.Quizzes
                .AsNoTracking()
                .Include(q => q.Lesson)
                    .ThenInclude(l => l!.Section)
                .Include(q => q.Questions)
                    .ThenInclude(qu => qu.Options)
                .Where(q => q.Lesson != null && q.Lesson.Section != null &&
                            (enrolledCourseIds.Count == 0 || enrolledCourseIds.Contains(q.Lesson.Section.CourseId)))
                .Take(5)
                .ToListAsync();

            foreach (var quiz in lessonQuizzes)
            {
                if (createdCount >= 5) break;
                var lesson = quiz.Lesson!;
                var section = lesson.Section!;

                foreach (var q in quiz.Questions)
                {
                    if (createdCount >= 5) break;
                    if (!seenQuestionIds.Add(q.Id)) continue;
                    var correctOpt = q.Options.FirstOrDefault(o => o.IsCorrect);
                    if (correctOpt == null) continue;

                    _context.StudentFlashcards.Add(new StudentFlashcard
                    {
                        UserId = userId,
                        CourseId = section.CourseId,
                        LessonId = lesson.Id,
                        SourceQuestionId = q.Id,
                        Question = q.QuestionText,
                        Answer = correctOpt.OptionText,
                        Explanation = q.Explanation,
                        TopicTag = section.Title,
                        SourceType = "VideoAnalysis",
                        NextReviewAt = now
                    });
                    createdCount++;
                }
            }
        }

        if (createdCount > 0)
        {
            await _context.SaveChangesAsync();
        }
    }

    private async Task<List<DraftFlashcard>> GenerateDraftFlashcardsAsync(Lesson lesson, LessonAiAnalysis? analysis)
    {
        var moments = ParseKeyTimestamps(analysis?.KeyTimestampsJson);
        var (apiKey, model) = await ResolveGeminiConfigAsync();
        if (!string.IsNullOrWhiteSpace(apiKey) && analysis != null)
        {
            try
            {
                var transcriptSnippet = string.IsNullOrWhiteSpace(analysis.TranscriptText)
                    ? string.Empty
                    : (analysis.TranscriptText.Length > 2500 ? analysis.TranscriptText[..2500] : analysis.TranscriptText);
                var prompt = $@"შექმენი ზუსტად 4 მაღალი ხარისხის, ბუნებრივი სასწავლო ფლეშ-ბარათი ქართულ ენაზე შემდეგი ლექციის მასალიდან.
კითხვა უნდა იყოს მოკლე, კონკრეტული და სააზროვნო (არ გამოიყენო შაბლონური ფრაზები 'რა არის ...-ის მთავარი დანიშნულება ლექციაში').
პასუხი უნდა იყოს ლაკონური (1-3 წინადადება), გასაგები და პრაქტიკული.
თითოეული ბარათისთვის აუცილებლად მიუთითე `timestampSeconds` — იმ მომენტის ზუსტი წამი ქვემოთ მოცემული 'მომენტები JSON'-იდან, რომელსაც ეხება ეს კითხვა (არ დატოვო 0, თუ მომენტებში კონკრეტული დრო წერია).

ლექცია: {lesson.Title}
შეჯამება: {analysis.Summary}
საკითხები: {analysis.TopicsAndKeyPoints}
ტრანსკრიპტი: {transcriptSnippet}
მომენტები JSON: {analysis.KeyTimestampsJson}

დააბრუნე მხოლოდ სუფთა JSON მასივი ამ ფორმატით (სხვა ტექსტის გარეშე):
[{{""question"":""..."",""answer"":""..."",""explanation"":""..."",""topicTag"":""..."",""timestampSeconds"":48}}]";

                var raw = await CallGeminiTextAsync(apiKey, model, prompt);
                if (!string.IsNullOrWhiteSpace(raw))
                {
                    var cleaned = raw.Trim();
                    var start = cleaned.IndexOf('[');
                    var end = cleaned.LastIndexOf(']');
                    if (start >= 0 && end > start)
                    {
                        var json = cleaned.Substring(start, end - start + 1);
                        var parsed = JsonSerializer.Deserialize<List<DraftFlashcard>>(json, new JsonSerializerOptions
                        {
                            PropertyNameCaseInsensitive = true
                        });
                        if (parsed != null && parsed.Count > 0)
                        {
                            var finalCards = parsed.Take(5).ToList();
                            if (moments.Count > 0)
                            {
                                for (var i = 0; i < finalCards.Count; i++)
                                {
                                    if (finalCards[i].TimestampSeconds <= 0)
                                    {
                                        finalCards[i].TimestampSeconds = FindBestTimestamp(
                                            moments,
                                            finalCards[i].Question + " " + finalCards[i].Answer,
                                            finalCards[i].TopicTag,
                                            i) ?? 0;
                                    }
                                }
                            }
                            return finalCards;
                        }
                    }
                }
            }
            catch
            {
                // Fall back gracefully to deterministic extraction
            }
        }

        // Deterministic fallback from KeyTimestampsJson / Lesson Quiz / Summary
        var drafts = new List<DraftFlashcard>();
        foreach (var m in moments.Take(4))
        {
            if (string.IsNullOrWhiteSpace(m.Title)) continue;
            drafts.Add(new DraftFlashcard
            {
                Question = $"რას მოიცავს და როგორ მუშაობს „{m.Title}“?",
                Answer = string.IsNullOrWhiteSpace(m.Description) ? (analysis?.Summary ?? lesson.ContentText ?? m.Title) : m.Description,
                Explanation = analysis?.PracticeConcept,
                TopicTag = lesson.Section?.Title ?? lesson.Title,
                TimestampSeconds = m.Seconds
            });
        }

        if (drafts.Count == 0)
        {
            var quizQuestions = await _context.QuizQuestions
                .AsNoTracking()
                .Include(q => q.Options)
                .Where(q => q.Quiz != null && q.Quiz.LessonId == lesson.Id)
                .Take(4)
                .ToListAsync();

            foreach (var q in quizQuestions)
            {
                var correct = q.Options.FirstOrDefault(o => o.IsCorrect);
                if (correct == null) continue;
                drafts.Add(new DraftFlashcard
                {
                    Question = q.QuestionText,
                    Answer = correct.OptionText,
                    Explanation = q.Explanation,
                    TopicTag = lesson.Section?.Title ?? lesson.Title,
                    TimestampSeconds = 0
                });
            }
        }

        return drafts;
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

    private async Task<(string ApiKey, string Model)> ResolveGeminiConfigAsync()
    {
        var defaultModel = (_configuration["Gemini:Model"] ?? "gemini-2.5-flash").Trim();
        var aiJsonSetting = await _context.SiteSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "AiSettingsJson");

        if (!string.IsNullOrWhiteSpace(aiJsonSetting?.Value))
        {
            try
            {
                using var doc = JsonDocument.Parse(aiJsonSetting.Value);
                var root = doc.RootElement;
                var jsonKey = root.TryGetProperty("ApiKey", out var kProp) ? kProp.GetString() : null;
                var jsonModel = root.TryGetProperty("Model", out var mProp) ? mProp.GetString() : null;
                var resolvedModel = !string.IsNullOrWhiteSpace(jsonModel) ? jsonModel.Trim() : defaultModel;
                if (!string.IsNullOrWhiteSpace(jsonKey))
                {
                    return (jsonKey.Trim(), resolvedModel);
                }
            }
            catch
            {
                // Ignore malformed JSON and fall back below
            }
        }

        var dbSetting = await _context.SiteSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "Ai:ApiKey");

        if (!string.IsNullOrWhiteSpace(dbSetting?.Value))
            return (dbSetting.Value.Trim(), defaultModel);

        var envKey = (_configuration["Gemini:ApiKey"] ?? _configuration["GEMINI_API_KEY"] ?? string.Empty).Trim();
        return (envKey, defaultModel);
    }

    private async Task<string?> CallGeminiTextAsync(string apiKey, string model, string prompt)
    {
        var activeModel = string.IsNullOrWhiteSpace(model) ? "gemini-2.5-flash" : model.Trim();
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(activeModel)}:generateContent?key={Uri.EscapeDataString(apiKey)}";

        var payload = new
        {
            contents = new[]
            {
                new
                {
                    role = "user",
                    parts = new[] { new { text = prompt } }
                }
            }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };

        using var resp = await _httpClient.SendAsync(req);
        if (!resp.IsSuccessStatusCode) return null;

        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync());
        if (doc.RootElement.TryGetProperty("candidates", out var candidates) && candidates.GetArrayLength() > 0)
        {
            var first = candidates[0];
            if (first.TryGetProperty("content", out var content) &&
                content.TryGetProperty("parts", out var parts) &&
                parts.GetArrayLength() > 0 &&
                parts[0].TryGetProperty("text", out var textProp))
            {
                return textProp.GetString()?.Trim();
            }
        }
        return null;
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

    private static FlashcardDto MapFlashcardDto(StudentFlashcard card, DateTime now)
    {
        return new FlashcardDto
        {
            Id = card.Id,
            CourseId = card.CourseId,
            CourseTitle = card.Course?.Title ?? string.Empty,
            LessonId = card.LessonId,
            LessonTitle = card.Lesson?.Title ?? string.Empty,
            Question = card.Question,
            Answer = card.Answer,
            Explanation = card.Explanation,
            TopicTag = card.TopicTag,
            TimestampSeconds = card.TimestampSeconds,
            TimestampLabel = card.TimestampSeconds.HasValue ? FormatTimestamp(card.TimestampSeconds.Value) : null,
            SourceType = card.SourceType,
            Repetitions = card.Repetitions,
            IntervalDays = card.IntervalDays,
            EaseFactor = card.EaseFactor,
            NextReviewAt = card.NextReviewAt,
            LastQuality = card.LastQuality,
            LapseCount = card.LapseCount,
            IsDue = card.NextReviewAt <= now
        };
    }

    private static int ComputeStreakDays(List<StudentFlashcard> cards)
    {
        var reviewedDays = cards
            .Where(c => c.LastReviewedAt.HasValue)
            .Select(c => c.LastReviewedAt!.Value.Date)
            .Distinct()
            .OrderByDescending(d => d)
            .ToHashSet();

        if (reviewedDays.Count == 0) return 0;

        var cursor = DateTime.UtcNow.Date;
        if (!reviewedDays.Contains(cursor))
        {
            cursor = cursor.AddDays(-1);
        }

        int streak = 0;
        while (reviewedDays.Contains(cursor))
        {
            streak++;
            cursor = cursor.AddDays(-1);
        }
        return streak;
    }

    private static List<TimestampMoment> ParseKeyTimestamps(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new List<TimestampMoment>();
        try
        {
            return JsonSerializer.Deserialize<List<TimestampMoment>>(json, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            }) ?? new List<TimestampMoment>();
        }
        catch
        {
            return new List<TimestampMoment>();
        }
    }

    private static int? FindBestTimestamp(List<TimestampMoment> moments, string? textHint, string? fallbackTopic, int fallbackIndex = 0)
    {
        if (moments.Count == 0) return null;

        var tokens = $"{textHint} {fallbackTopic}"
            .ToLowerInvariant()
            .Split(new[] { ' ', ',', '.', '?', '!', ':', ';', '-', '(', ')', '"' }, StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 3)
            .Distinct()
            .ToList();

        TimestampMoment? best = null;
        int bestScore = 0;

        foreach (var m in moments)
        {
            var hay = $"{m.Title} {m.Description}".ToLowerInvariant();
            int score = tokens.Count(tok => hay.Contains(tok));
            if (score > bestScore)
            {
                bestScore = score;
                best = m;
            }
        }

        var safeIdx = Math.Abs(fallbackIndex) % moments.Count;
        return (best ?? moments[safeIdx]).Seconds;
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

    private static string ComputeSha256(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static string FormatTimestamp(int seconds)
    {
        var safe = Math.Max(0, seconds);
        var mins = safe / 60;
        var secs = safe % 60;
        return $"{mins:D2}:{secs:D2}";
    }

    private sealed class TopicAccumulator
    {
        public Guid CourseId { get; set; }
        public string CourseTitle { get; set; } = string.Empty;
        public Guid LessonId { get; set; }
        public string LessonTitle { get; set; } = string.Empty;
        public string TopicName { get; set; } = string.Empty;
        public int AttemptsCount { get; set; }
        public int ScoreSum { get; set; }
        public int MistakesCount { get; set; }
        public int LapsesCount { get; set; }
        public int TasksCompleted { get; set; }
        public int TasksTotal { get; set; }
        public int BaselineMastery { get; set; } = 60;
        public int? PreferredTimestampSeconds { get; set; }
        public List<string> SampleMistakeTexts { get; } = new();
    }

    private sealed class TimestampMoment
    {
        public int Seconds { get; set; }
        public string Title { get; set; } = string.Empty;
        public string? Description { get; set; }
    }

    private sealed class DraftFlashcard
    {
        public string Question { get; set; } = string.Empty;
        public string Answer { get; set; } = string.Empty;
        public string? Explanation { get; set; }
        public string? TopicTag { get; set; }
        public int? TimestampSeconds { get; set; }
    }
}
