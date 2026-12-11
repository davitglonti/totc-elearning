namespace Elearning.Domain.Enums;

/// <summary>
/// Categorizes user-facing portal notifications.
/// </summary>
public enum NotificationType
{
    CourseAdded = 0,
    CourseUpdated = 1,
    Payment = 2,
    CertificateIssued = 3,
    Moderation = 4,
    Enrollment = 5,
    Review = 6,
    Organization = 7,
    CorporateInquiry = 8,
    Announcement = 9
}
