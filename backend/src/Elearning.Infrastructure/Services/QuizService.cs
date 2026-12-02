using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements interactive quiz assessment, answer verification, attempt history tracking, and server-side proctoring cooldowns.
/// </summary>
public class QuizService : IQuizService
{
    private readonly ElearningDbContext _context;
    private readonly IEnrollmentService _enrollmentService;
    private readonly ICourseAccessService _courseAccessService;
    private readonly IAiAssistantService? _aiAssistantService;

    public QuizService(
        ElearningDbContext context,
        IEnrollmentService enrollmentService,
        ICourseAccessService? courseAccessService = null,
        IAiAssistantService? aiAssistantService = null)
    {
        _context = context;
        _enrollmentService = enrollmentService;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
        _aiAssistantService = aiAssistantService;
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

        // Verify access: student must be enrolled, pro subscriber, B2B licensed, author, or admin (or lesson is free preview)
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

        const int maxQuestionsPerAttempt = 15;
        var selectedQuestions = quiz.Questions.Count > maxQuestionsPerAttempt
            ? quiz.Questions.OrderBy(_ => Random.Shared.Next()).Take(maxQuestionsPerAttempt).ToList()
            : quiz.Questions.ToList();

        return new QuizDto
        {
            Id = quiz.Id,
            LessonId = quiz.LessonId,
            Title = quiz.Title,
            Description = quiz.Description,
            PassingScorePercentage = quiz.PassingScorePercentage,
            Questions = selectedQuestions.Select((qu, idx) => new QuizQuestionDto
            {
                Id = qu.Id,
                QuestionText = qu.QuestionText,
                OrderIndex = idx + 1,
                Options = qu.Options.Select(o => new QuizOptionDto
                {
                    Id = o.Id,
                    OptionText = o.OptionText
                }).ToList()
            }).ToList()
        };
    }

    public async Task<QuizSubmitResultDto> SubmitQuizAsync(Guid quizId, Guid userId, QuizSubmitRequestDto dto)
    {
        var quiz = await _context.Quizzes
            .Include(q => q.Lesson).ThenInclude(l => l!.Section).ThenInclude(s => s!.Course).ThenInclude(c => c!.Instructor)
            .Include(q => q.Section).ThenInclude(s => s!.Course).ThenInclude(c => c!.Instructor)
            .Include(q => q.Questions)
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

        // Verify access / enrollment
        var user = await _context.Users.FindAsync(userId);
        var isInstructorOrAdmin = IsInstructorOrAdmin(user, course);

        if (!IsCoursePublished(course) && !isInstructorOrAdmin)
        {
            throw new UnauthorizedAccessException("This course is not currently published.");
        }

        var hasAccess = (quiz.Lesson?.IsFreePreview ?? false) || await _courseAccessService.HasCourseAccessAsync(userId, courseId.Value);

        if (!hasAccess)
        {
            throw new UnauthorizedAccessException("Enrollment is required to submit quiz assessments.");
        }

        // 1. Server-Side Proctoring Cooldown Gate:
        // If student failed 3 attempts within the past 1 hour, block submission until cooldown expires
        var oneHourAgo = DateTime.UtcNow.AddHours(-1);
        var recentFailedAttempts = await _context.QuizAttempts
            .Where(qa => qa.QuizId == quizId && qa.UserId == userId && !qa.Passed && qa.AttemptedAt >= oneHourAgo)
            .OrderByDescending(qa => qa.AttemptedAt)
            .ToListAsync();

        if (recentFailedAttempts.Count >= 3)
        {
            var latestAttempt = recentFailedAttempts[0];
            var cooldownExpiry = latestAttempt.AttemptedAt.AddHours(1);
            if (DateTime.UtcNow < cooldownExpiry)
            {
                var remainingSec = (int)Math.Ceiling((cooldownExpiry - DateTime.UtcNow).TotalSeconds);
                throw new QuizCooldownException(
                    $"Exam cooldown active. You have failed 3 attempts within the past hour. Please wait {remainingSec} seconds before re-attempting.",
                    remainingSec);
            }
        }

        // 2. Score calculation (supports randomized 15-question draw from larger AI question banks)
        const int maxQuestionsPerAttempt = 15;
        List<QuizQuestion> questionsToScore;
        if (quiz.Questions.Count > maxQuestionsPerAttempt)
        {
            questionsToScore = quiz.Questions.Where(q => dto.Answers.ContainsKey(q.Id)).ToList();
            if (questionsToScore.Count < maxQuestionsPerAttempt)
            {
                throw new ArgumentException($"All {maxQuestionsPerAttempt} quiz questions must be answered.");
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
            dto.Answers.TryGetValue(question.Id, out var selectedOptionId);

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

        // 3. Persist attempt record to DB
        var attempt = new QuizAttempt
        {
            QuizId = quizId,
            UserId = userId,
            ScorePercentage = scorePercentage,
            Passed = passed,
            StrikeCount = 0,
            AttemptedAt = DateTime.UtcNow,
            AnswersJson = JsonSerializer.Serialize(dto.Answers)
        };
        _context.QuizAttempts.Add(attempt);
        await _context.SaveChangesAsync();

        // 4. If passed and linked to a lesson, complete the lesson via EnrollmentService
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
