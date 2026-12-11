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

    private async Task EnsureUserHasLessonCourseAccessAsync(Guid userId, Guid courseId, Guid instructorId)
    {
        if (instructorId == userId)
            return;

        var isAdmin = await _context.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == userId && u.Role == Elearning.Domain.Enums.UserRole.Admin);
        if (isAdmin)
            return;

        var hasCourseAccess = await _courseAccessService.HasCourseAccessAsync(userId, courseId);
        if (!hasCourseAccess)
            throw new UnauthorizedAccessException("ამ კურსზე წვდომა არ გაქვთ.");
    }

    public async Task<List<FlashcardDto>> GetLessonFlashcardsAsync(Guid userId, Guid lessonId)
    {
        var lesson = await _context.Lessons
            .AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson?.Section?.Course != null)
        {
            await EnsureUserHasLessonCourseAccessAsync(userId, lesson.Section.Course.Id, lesson.Section.Course.InstructorId);
        }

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
        await EnsureUserHasLessonCourseAccessAsync(userId, course.Id, course.InstructorId);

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

}
