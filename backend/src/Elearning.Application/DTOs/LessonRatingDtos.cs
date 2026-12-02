namespace Elearning.Application.DTOs;

public class UpsertLessonRatingDto
{
    public int Rating { get; set; }
    public string? Comment { get; set; }
}

public class LessonRatingSummaryDto
{
    public Guid LessonId { get; set; }
    public Guid CourseId { get; set; }
    public int? MyRating { get; set; }
    public string? MyComment { get; set; }
    public double AverageRating { get; set; }
    public int RatingsCount { get; set; }
    public Dictionary<string, int> Distribution { get; set; } = CreateEmptyDistribution();
    public DateTime? UpdatedAt { get; set; }

    public static Dictionary<string, int> CreateEmptyDistribution() => new()
    {
        ["1"] = 0,
        ["2"] = 0,
        ["3"] = 0,
        ["4"] = 0,
        ["5"] = 0
    };
}

public class LessonRatingDetailDto : LessonRatingSummaryDto
{
    public bool CanRate { get; set; }
}

public class LessonRatingLiveEvent
{
    public Guid LessonId { get; set; }
    public Guid CourseId { get; set; }
    public double AverageRating { get; set; }
    public int RatingsCount { get; set; }
    public DateTime UpdatedAt { get; set; }
}
