namespace Elearning.Application.DTOs;

public class QuizDto
{
    public Guid Id { get; set; }
    public Guid? LessonId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int PassingScorePercentage { get; set; } = 70;
    public List<QuizQuestionDto> Questions { get; set; } = new();
    public QuizSessionDto? ActiveSession { get; set; }
    public int RemainingCooldownSeconds { get; set; }
}

public class QuizQuestionDto
{
    public Guid Id { get; set; }
    public string QuestionText { get; set; } = string.Empty;
    public int OrderIndex { get; set; }
    public List<QuizOptionDto> Options { get; set; } = new();
}

public class QuizOptionDto
{
    public Guid Id { get; set; }
    public string OptionText { get; set; } = string.Empty;
}

public class QuizSubmitRequestDto
{
    public Dictionary<Guid, Guid> Answers { get; set; } = new();
    public bool IsTimedOut { get; set; } = false;
    public int StrikeCount { get; set; } = 0;
}

public class StartQuizSessionRequestDto
{
    public int? DurationMinutes { get; set; }
}

public class SaveQuizSessionProgressDto
{
    public Dictionary<Guid, Guid> Answers { get; set; } = new();
    public int CurrentQuestionIndex { get; set; } = 0;
    public int StrikeCount { get; set; } = 0;
}

public class QuizSessionDto
{
    public Guid Id { get; set; }
    public Guid QuizId { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public int RemainingSeconds { get; set; }
    public int StrikeCount { get; set; }
    public int CurrentQuestionIndex { get; set; }
    public string Status { get; set; } = "InProgress";
    public bool IsExpired { get; set; }
    public Dictionary<Guid, Guid> Answers { get; set; } = new();
    public List<QuizQuestionDto> Questions { get; set; } = new();
}

public class QuizSubmitResultDto
{
    public int TotalQuestions { get; set; }
    public int CorrectAnswersCount { get; set; }
    public int ScorePercentage { get; set; }
    public bool Passed { get; set; }
    public string FeedbackMessage { get; set; } = string.Empty;
    public List<QuestionFeedbackDto> QuestionFeedbacks { get; set; } = new();
    public int AttemptsCount { get; set; }
    public bool IsInCooldown { get; set; }
    public int RemainingCooldownSeconds { get; set; }
}

public class QuestionFeedbackDto
{
    public Guid QuestionId { get; set; }
    public Guid? SelectedOptionId { get; set; }
    public Guid? CorrectOptionId { get; set; }
    public bool IsCorrect { get; set; }
    public string? Explanation { get; set; }
}
