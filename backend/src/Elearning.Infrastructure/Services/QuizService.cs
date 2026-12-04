using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements interactive quiz assessment, persistent proctored exam sessions, answer verification,
/// attempt history tracking, and server-side proctoring cooldowns.
/// </summary>
public class QuizService : IQuizService
{
    private const int MaxQuestionsPerAttempt = 15;

    private readonly ElearningDbContext _context;
    private readonly IEnrollmentService _enrollmentService;
    private readonly ICourseAccessService _courseAccessService;
    private readonly IAiAssistantService? _aiAssistantService;
    private readonly IStudentLearningInsightsService? _insightsService;

    public QuizService(
        ElearningDbContext context,
        IEnrollmentService enrollmentService,
        ICourseAccessService? courseAccessService = null,
        IAiAssistantService? aiAssistantService = null,
        IStudentLearningInsightsService? insightsService = null)
    {
        _context = context;
        _enrollmentService = enrollmentService;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
        _aiAssistantService = aiAssistantService;
        _insightsService = insightsService;
    }

    public async Task<QuizDto?> GetQuizByLessonIdAsync(Guid lessonId, Guid userId)
    {
        var lesson = await _context.Lessons
            .AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
                    .ThenInclude(c => c!.Instructor)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null) return null;

        if (lesson.Section == null || lesson.Section.Course == null)
        {
            throw new UnauthorizedAccessException("Cannot verify course enrollment for this quiz.");
        }

        var course = lesson.Section.Course;
        var courseId = lesson.Section.CourseId;

        var user = await _context.Users.FindAsync(userId);
        var isInstructorOrAdmin = IsInstructorOrAdmin(user, course);

        if (!IsCoursePublished(course) && !isInstructorOrAdmin)
        {
            throw new UnauthorizedAccessException("This course is not currently published.");
        }

        var hasAccess = lesson.IsFreePreview || await _courseAccessService.HasCourseAccessAsync(userId, courseId);
        if (!hasAccess)
        {
            throw new UnauthorizedAccessException("You must be enrolled in the course to access lecture quizzes.");
        }

        var quiz = await _context.Quizzes
            .AsNoTracking()
            .Include(q => q.Questions.OrderBy(qu => qu.OrderIndex))
                .ThenInclude(qu => qu.Options)
            .FirstOrDefaultAsync(q => q.LessonId == lessonId);

        if ((quiz == null || quiz.Questions.Count == 0) &&
            _aiAssistantService != null &&
            !string.Equals(lesson.LessonType, "Quiz", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                await _aiAssistantService.EnsureLessonQuizBankAsync(lessonId, userId);
                quiz = await _context.Quizzes
                    .AsNoTracking()
                    .Include(q => q.Questions.OrderBy(qu => qu.OrderIndex))
                        .ThenInclude(qu => qu.Options)
                    .FirstOrDefaultAsync(q => q.LessonId == lessonId);
            }
            catch
            {
                // Keep quiz lookup resilient if AI service is unavailable or user has no AI access yet
            }
        }

        if (quiz == null) return null;

        var remainingCooldown = await GetRemainingCooldownSecondsAsync(quiz.Id, userId);

        var activeSession = await _context.QuizSessions
            .AsNoTracking()
            .Where(qs => qs.QuizId == quiz.Id && qs.UserId == userId && qs.Status == "InProgress")
            .OrderByDescending(qs => qs.StartedAt)
            .FirstOrDefaultAsync();

        var selectedQuestions = activeSession != null
            ? ResolveSessionQuestions(quiz, activeSession)
            : DrawAttemptQuestions(quiz);

        return new QuizDto
        {
            Id = quiz.Id,
            LessonId = quiz.LessonId,
            Title = quiz.Title,
            Description = quiz.Description,
            PassingScorePercentage = quiz.PassingScorePercentage,
            RemainingCooldownSeconds = remainingCooldown,
            ActiveSession = activeSession != null ? MapSessionDto(activeSession, null) : null,
            Questions = MapQuestionsDto(selectedQuestions)
        };
    }

    public async Task<QuizSessionDto> StartOrResumeSessionAsync(Guid quizId, Guid userId, StartQuizSessionRequestDto? dto = null)
    {
        var quiz = await GetAuthorizedQuizAsync(quizId, userId, "Enrollment is required to start quiz assessments.");

        var cooldownRemaining = await GetRemainingCooldownSecondsAsync(quizId, userId);
        if (cooldownRemaining > 0)
        {
            throw new QuizCooldownException(
                $"Exam cooldown active. You have failed 3 attempts within the past hour. Please wait {cooldownRemaining} seconds before re-attempting.",
                cooldownRemaining);
        }

        var existingSession = await _context.QuizSessions
            .Where(qs => qs.QuizId == quizId && qs.UserId == userId && qs.Status == "InProgress")
            .OrderByDescending(qs => qs.StartedAt)
            .FirstOrDefaultAsync();

        if (existingSession != null)
        {
            var existingQuestions = ResolveSessionQuestions(quiz, existingSession);
            return MapSessionDto(existingSession, MapQuestionsDto(existingQuestions));
        }

        var drawnQuestions = DrawAttemptQuestions(quiz);
        var defaultMinutes = quiz.Lesson?.DurationMinutes > 0 ? quiz.Lesson.DurationMinutes : 20;
        var durationMinutes = Math.Clamp(dto?.DurationMinutes ?? defaultMinutes, 1, 180);
        var now = DateTime.UtcNow;

        var session = new QuizSession
        {
            QuizId = quizId,
            UserId = userId,
            StartedAt = now,
            ExpiresAt = now.AddMinutes(durationMinutes),
            StrikeCount = 0,
            CurrentQuestionIndex = 0,
            QuestionIdsJson = JsonSerializer.Serialize(drawnQuestions.Select(q => q.Id).ToList()),
            AnswersJson = "{}",
            Status = "InProgress"
        };

        _context.QuizSessions.Add(session);
        await _context.SaveChangesAsync();

        return MapSessionDto(session, MapQuestionsDto(drawnQuestions));
    }

    public async Task<QuizSessionDto> SaveSessionProgressAsync(Guid quizId, Guid userId, SaveQuizSessionProgressDto dto)
    {
        await GetAuthorizedQuizAsync(quizId, userId, "Enrollment is required to update quiz sessions.");

        var session = await _context.QuizSessions
            .Where(qs => qs.QuizId == quizId && qs.UserId == userId && qs.Status == "InProgress")
            .OrderByDescending(qs => qs.StartedAt)
            .FirstOrDefaultAsync();

        if (session == null)
        {
            throw new KeyNotFoundException("No active in-progress quiz session found.");
        }

        var safeAnswers = dto.Answers ?? new Dictionary<Guid, Guid>();
        session.AnswersJson = JsonSerializer.Serialize(safeAnswers);
        session.CurrentQuestionIndex = Math.Max(0, dto.CurrentQuestionIndex);
        session.StrikeCount = Math.Max(session.StrikeCount, Math.Clamp(dto.StrikeCount, 0, 3));

        if (session.StrikeCount >= 3)
        {
            session.Status = "Terminated";
            session.CompletedAt = DateTime.UtcNow;

            _context.QuizAttempts.Add(new QuizAttempt
            {
                QuizId = quizId,
                UserId = userId,
                ScorePercentage = 0,
                Passed = false,
                StrikeCount = 3,
                AttemptedAt = DateTime.UtcNow,
                AnswersJson = session.AnswersJson
            });
        }

        await _context.SaveChangesAsync();
        return MapSessionDto(session, null);
    }

    public async Task<QuizSubmitResultDto> SubmitQuizAsync(Guid quizId, Guid userId, QuizSubmitRequestDto dto)
    {
        var quiz = await GetAuthorizedQuizAsync(quizId, userId, "Enrollment is required to submit quiz assessments.");

        var cooldownRemaining = await GetRemainingCooldownSecondsAsync(quizId, userId);
        if (cooldownRemaining > 0)
        {
            throw new QuizCooldownException(
                $"Exam cooldown active. You have failed 3 attempts within the past hour. Please wait {cooldownRemaining} seconds before re-attempting.",
                cooldownRemaining);
        }

        var answers = dto.Answers ?? new Dictionary<Guid, Guid>();

        var activeSession = await _context.QuizSessions
            .Where(qs => qs.QuizId == quizId && qs.UserId == userId && qs.Status == "InProgress")
            .OrderByDescending(qs => qs.StartedAt)
            .FirstOrDefaultAsync();

        var isTimeoutOrExpired = dto.IsTimedOut || (activeSession != null && activeSession.ExpiresAt <= DateTime.UtcNow);

        List<QuizQuestion> questionsToScore;
        if (activeSession != null)
        {
            questionsToScore = ResolveSessionQuestions(quiz, activeSession);
            if (!isTimeoutOrExpired && quiz.Questions.Count > MaxQuestionsPerAttempt)
            {
                var answeredSessionCount = questionsToScore.Count(q => answers.ContainsKey(q.Id));
                var requiredCount = Math.Min(MaxQuestionsPerAttempt, questionsToScore.Count);
                if (answeredSessionCount < requiredCount)
                {
                    throw new ArgumentException($"All {MaxQuestionsPerAttempt} quiz questions must be answered.");
                }
            }
        }
        else if (quiz.Questions.Count > MaxQuestionsPerAttempt)
        {
            questionsToScore = quiz.Questions.Where(q => answers.ContainsKey(q.Id)).ToList();
            if (!isTimeoutOrExpired && questionsToScore.Count < MaxQuestionsPerAttempt)
            {
                throw new ArgumentException($"All {MaxQuestionsPerAttempt} quiz questions must be answered.");
            }
            if (questionsToScore.Count == 0)
            {
                questionsToScore = quiz.Questions.OrderBy(q => q.OrderIndex).Take(MaxQuestionsPerAttempt).ToList();
            }
        }
        else
        {
            questionsToScore = quiz.Questions.ToList();
        }

        var evaluatedQuestions = new List<(QuizQuestion Question, Guid? SelectedOptionId, Guid? CorrectOptionId, bool IsCorrect)>();
        int correctCount = 0;

        foreach (var question in questionsToScore)
        {
            var correctOption = question.Options.FirstOrDefault(o => o.IsCorrect);
            answers.TryGetValue(question.Id, out var selectedOptionId);

            bool isCorrect = correctOption != null && selectedOptionId == correctOption.Id;
            if (isCorrect) correctCount++;

            evaluatedQuestions.Add((
                question,
                selectedOptionId != Guid.Empty ? selectedOptionId : null,
                correctOption?.Id,
                isCorrect
            ));
        }

        int total = questionsToScore.Count;
        int scorePercentage = total > 0 ? (int)Math.Round((double)correctCount / total * 100) : 0;
        bool passed = scorePercentage >= quiz.PassingScorePercentage;

        // Only expose correct answers and explanations when passed to prevent answer harvesting on failed attempts
        var feedbacks = evaluatedQuestions.Select(item => new QuestionFeedbackDto
        {
            QuestionId = item.Question.Id,
            SelectedOptionId = item.SelectedOptionId,
            CorrectOptionId = passed ? item.CorrectOptionId : null,
            IsCorrect = item.IsCorrect,
            Explanation = passed ? item.Question.Explanation : null
        }).ToList();

        var serializedAnswers = JsonSerializer.Serialize(answers);
        var strikeCount = Math.Max(activeSession?.StrikeCount ?? 0, Math.Clamp(dto.StrikeCount, 0, 3));

        if (activeSession != null)
        {
            activeSession.AnswersJson = serializedAnswers;
            activeSession.StrikeCount = strikeCount;
            activeSession.Status = isTimeoutOrExpired ? "Expired" : "Submitted";
            activeSession.CompletedAt = DateTime.UtcNow;
        }

        var attempt = new QuizAttempt
        {
            QuizId = quizId,
            UserId = userId,
            ScorePercentage = scorePercentage,
            Passed = passed,
            StrikeCount = strikeCount,
            AttemptedAt = DateTime.UtcNow,
            AnswersJson = serializedAnswers
        };
        _context.QuizAttempts.Add(attempt);
        await _context.SaveChangesAsync();

        // Automatically convert any missed quiz questions into SM-2 spaced-repetition flashcards
        if (_insightsService != null && quiz.LessonId.HasValue && quiz.Lesson?.Section != null)
        {
            var missedFlashcards = evaluatedQuestions
                .Where(item => !item.IsCorrect && item.CorrectOptionId.HasValue)
                .Select(item =>
                {
                    var correctText = item.Question.Options.FirstOrDefault(o => o.Id == item.CorrectOptionId)?.OptionText ?? string.Empty;
                    return (
                        QuestionId: item.Question.Id,
                        QuestionText: item.Question.QuestionText,
                        CorrectAnswer: correctText,
                        Explanation: (string?)item.Question.Explanation,
                        TopicTag: (string?)quiz.Lesson.Section.Title
                    );
                })
                .Where(x => !string.IsNullOrWhiteSpace(x.CorrectAnswer))
                .ToList();

            if (missedFlashcards.Count > 0)
            {
                try
                {
                    await _insightsService.SyncQuizMistakesToFlashcardsAsync(
                        userId,
                        quiz.Lesson.Section.CourseId,
                        quiz.LessonId.Value,
                        missedFlashcards);
                }
                catch
                {
                    // Never block quiz grading if flashcard sync encounters an error
                }
            }
        }

        if (passed && quiz.LessonId.HasValue)
        {
            await _enrollmentService.CompleteLessonAsync(quiz.LessonId.Value, userId, new CompleteLessonDto
            {
                MarkAsComplete = true,
                LastWatchedPositionSeconds = 0
            });
        }

        var totalAttemptsCount = await _context.QuizAttempts.CountAsync(qa => qa.QuizId == quizId && qa.UserId == userId);

        return new QuizSubmitResultDto
        {
            TotalQuestions = total,
            CorrectAnswersCount = correctCount,
            ScorePercentage = scorePercentage,
            Passed = passed,
            AttemptsCount = totalAttemptsCount,
            IsInCooldown = false,
            RemainingCooldownSeconds = 0,
            FeedbackMessage = passed
                ? $"🎉 შესანიშნავი შედეგია! თქვენ წარმატებით ჩააბარეთ ტესტი {scorePercentage}% ქულით და ლექცია დასრულებულია."
                : $"თქვენი შედეგია {scorePercentage}%. მინიმალური გამსვლელი ქულაა {quiz.PassingScorePercentage}%. გაიმეორეთ მასალა და სცადეთ ხელახლა!",
            QuestionFeedbacks = feedbacks
        };
    }

    private async Task<Quiz> GetAuthorizedQuizAsync(Guid quizId, Guid userId, string unauthorizedEnrollmentMessage)
    {
        var quiz = await _context.Quizzes
            .Include(q => q.Lesson).ThenInclude(l => l!.Section).ThenInclude(s => s!.Course).ThenInclude(c => c!.Instructor)
            .Include(q => q.Section).ThenInclude(s => s!.Course).ThenInclude(c => c!.Instructor)
            .Include(q => q.Questions.OrderBy(qu => qu.OrderIndex))
                .ThenInclude(qu => qu.Options)
            .FirstOrDefaultAsync(q => q.Id == quizId);

        if (quiz == null)
            throw new KeyNotFoundException("Quiz not found.");

        var course = quiz.Lesson?.Section?.Course ?? quiz.Section?.Course;
        var courseId = quiz.Lesson?.Section?.CourseId ?? quiz.Section?.CourseId;

        if (!courseId.HasValue || course == null)
        {
            throw new UnauthorizedAccessException("Cannot verify course enrollment for this quiz.");
        }

        var user = await _context.Users.FindAsync(userId);
        var isInstructorOrAdmin = IsInstructorOrAdmin(user, course);

        if (!IsCoursePublished(course) && !isInstructorOrAdmin)
        {
            throw new UnauthorizedAccessException("This course is not currently published.");
        }

        var hasAccess = (quiz.Lesson?.IsFreePreview ?? false) || await _courseAccessService.HasCourseAccessAsync(userId, courseId.Value);
        if (!hasAccess)
        {
            throw new UnauthorizedAccessException(unauthorizedEnrollmentMessage);
        }

        return quiz;
    }

    private async Task<int> GetRemainingCooldownSecondsAsync(Guid quizId, Guid userId)
    {
        var oneHourAgo = DateTime.UtcNow.AddHours(-1);
        var recentFailedAttempts = await _context.QuizAttempts
            .AsNoTracking()
            .Where(qa => qa.QuizId == quizId && qa.UserId == userId && !qa.Passed && qa.AttemptedAt >= oneHourAgo)
            .OrderByDescending(qa => qa.AttemptedAt)
            .ToListAsync();

        if (recentFailedAttempts.Count < 3) return 0;

        var cooldownExpiry = recentFailedAttempts[0].AttemptedAt.AddHours(1);
        if (DateTime.UtcNow >= cooldownExpiry) return 0;

        return Math.Max(0, (int)Math.Ceiling((cooldownExpiry - DateTime.UtcNow).TotalSeconds));
    }

    private static List<QuizQuestion> DrawAttemptQuestions(Quiz quiz)
    {
        return quiz.Questions.Count > MaxQuestionsPerAttempt
            ? quiz.Questions.OrderBy(_ => Random.Shared.Next()).Take(MaxQuestionsPerAttempt).ToList()
            : quiz.Questions.OrderBy(qu => qu.OrderIndex).ToList();
    }

    private static List<QuizQuestion> ResolveSessionQuestions(Quiz quiz, QuizSession session)
    {
        var orderedIds = DeserializeGuidList(session.QuestionIdsJson);
        if (orderedIds.Count > 0)
        {
            var questionMap = quiz.Questions.ToDictionary(q => q.Id, q => q);
            var matched = orderedIds
                .Where(id => questionMap.ContainsKey(id))
                .Select(id => questionMap[id])
                .ToList();
            if (matched.Count > 0) return matched;
        }
        return DrawAttemptQuestions(quiz);
    }

    private static List<QuizQuestionDto> MapQuestionsDto(List<QuizQuestion> questions)
    {
        return questions.Select((qu, idx) => new QuizQuestionDto
        {
            Id = qu.Id,
            QuestionText = qu.QuestionText,
            OrderIndex = idx + 1,
            Options = qu.Options.Select(o => new QuizOptionDto
            {
                Id = o.Id,
                OptionText = o.OptionText
            }).ToList()
        }).ToList();
    }

    private static QuizSessionDto MapSessionDto(QuizSession session, List<QuizQuestionDto>? questions)
    {
        var now = DateTime.UtcNow;
        var remainingSeconds = Math.Max(0, (int)Math.Ceiling((session.ExpiresAt - now).TotalSeconds));
        var answers = DeserializeAnswers(session.AnswersJson);

        return new QuizSessionDto
        {
            Id = session.Id,
            QuizId = session.QuizId,
            StartedAt = session.StartedAt,
            ExpiresAt = session.ExpiresAt,
            RemainingSeconds = remainingSeconds,
            StrikeCount = session.StrikeCount,
            CurrentQuestionIndex = session.CurrentQuestionIndex,
            Status = session.Status,
            IsExpired = remainingSeconds <= 0,
            Answers = answers,
            Questions = questions ?? new List<QuizQuestionDto>()
        };
    }

    private static List<Guid> DeserializeGuidList(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new List<Guid>();
        try
        {
            return JsonSerializer.Deserialize<List<Guid>>(json) ?? new List<Guid>();
        }
        catch
        {
            return new List<Guid>();
        }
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

    private static bool IsCoursePublished(Course course) =>
        !course.IsDeleted
        && course.IsPublished
        && string.Equals(course.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase);

    private static bool IsInstructorOrAdmin(User? user, Course course) =>
        user != null && (
            user.Role == UserRole.Admin
            || course.InstructorId == user.Id
            || (!string.IsNullOrWhiteSpace(user.Email)
                && course.Instructor != null
                && string.Equals(course.Instructor.Email, user.Email, StringComparison.OrdinalIgnoreCase)));
}
