using System.Globalization;
using System.IO;
using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements 14-day refund protection, usage-gated escrow buffer evaluation,
/// resource download tracking, student refund submission, and admin refund processing.
/// </summary>
public class RefundService : IRefundService
{
    public const double MaxAllowedConsumptionPercent = 20.0;
    public const int DefaultRefundBufferDays = 14;

    private static readonly HashSet<string> TrackedResourceExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".zip"
    };

    private static readonly HashSet<string> IgnoredMediaExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".mp4", ".webm", ".mov", ".mkv", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"
    };

    private readonly ElearningDbContext _context;
    private readonly ISettingsService? _settingsService;
    private readonly INotificationService _notificationService;

    public RefundService(
        ElearningDbContext context,
        ISettingsService? settingsService = null,
        INotificationService? notificationService = null)
    {
        _context = context;
        _settingsService = settingsService;
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    public async Task<RefundEligibilityDto> EvaluateOrderEligibilityAsync(Order order, int? refundBufferDaysOverride = null)
    {
        if (order == null) throw new ArgumentNullException(nameof(order));

        var batch = await EvaluateOrdersEligibilityBatchInternalAsync(new[] { order }, refundBufferDaysOverride);
        return batch[order.Id];
    }

    public Task<Dictionary<Guid, RefundEligibilityDto>> EvaluateOrdersEligibilityBatchAsync(IEnumerable<Order> orders)
    {
        return EvaluateOrdersEligibilityBatchInternalAsync(orders, refundBufferDaysOverride: null);
    }

    private async Task<Dictionary<Guid, RefundEligibilityDto>> EvaluateOrdersEligibilityBatchInternalAsync(
        IEnumerable<Order> orders,
        int? refundBufferDaysOverride)
    {
        var orderList = orders?.Where(o => o != null).ToList() ?? new List<Order>();
        var result = new Dictionary<Guid, RefundEligibilityDto>();
        if (orderList.Count == 0)
        {
            return result;
        }

        var bufferDays = await ResolveRefundBufferDaysAsync(refundBufferDaysOverride);

        // Only Paid and Refunded orders with a CourseId require course consumption telemetry
        var courseOrders = orderList
            .Where(o => o.CourseId.HasValue
                && o.CourseId.Value != Guid.Empty
                && (o.PaymentStatus == PaymentStatus.Paid || o.PaymentStatus == PaymentStatus.Refunded))
            .ToList();

        var totalLessonsByCourse = new Dictionary<Guid, int>();
        var totalDurationSecondsByCourse = new Dictionary<Guid, int>();
        var completedLessonsByPair = new Dictionary<(Guid UserId, Guid CourseId), int>();
        var watchedSecondsByPair = new Dictionary<(Guid UserId, Guid CourseId), int>();
        var certificatePairs = new HashSet<(Guid UserId, Guid CourseId)>();
        var passedQuizPairs = new HashSet<(Guid UserId, Guid CourseId)>();

        if (courseOrders.Count > 0)
        {
            var courseIds = courseOrders.Select(o => o.CourseId!.Value).Distinct().ToList();
            var userIds = courseOrders.Select(o => o.UserId).Distinct().ToList();

            var courseSections = await _context.Sections
                .AsNoTracking()
                .Where(s => !s.IsDeleted && courseIds.Contains(s.CourseId))
                .Select(s => new { s.Id, s.CourseId })
                .ToListAsync();

            var sectionIdToCourseId = courseSections.ToDictionary(s => s.Id, s => s.CourseId);

            var courseLessons = await _context.Lessons
                .AsNoTracking()
                .Where(l => !l.IsDeleted && l.Section != null && !l.Section.IsDeleted && courseIds.Contains(l.Section.CourseId))
                .Select(l => new
                {
                    l.Id,
                    CourseId = l.Section!.CourseId,
                    l.DurationMinutes
                })
                .ToListAsync();

            var lessonIdToCourseId = new Dictionary<Guid, Guid>(courseLessons.Count);
            foreach (var lesson in courseLessons)
            {
                lessonIdToCourseId[lesson.Id] = lesson.CourseId;
                totalLessonsByCourse[lesson.CourseId] = totalLessonsByCourse.GetValueOrDefault(lesson.CourseId) + 1;
                totalDurationSecondsByCourse[lesson.CourseId] =
                    totalDurationSecondsByCourse.GetValueOrDefault(lesson.CourseId) + Math.Max(0, lesson.DurationMinutes) * 60;
            }

            var allLessonIds = courseLessons.Select(l => l.Id).ToList();
            if (allLessonIds.Count > 0)
            {
                var completedProgresses = await _context.LessonProgresses
                    .AsNoTracking()
                    .Where(lp => !lp.IsDeleted && lp.IsCompleted && userIds.Contains(lp.UserId) && allLessonIds.Contains(lp.LessonId))
                    .Select(lp => new { lp.UserId, lp.LessonId })
                    .ToListAsync();

                var distinctCompleted = new HashSet<(Guid UserId, Guid LessonId)>();
                foreach (var lp in completedProgresses)
                {
                    if (distinctCompleted.Add((lp.UserId, lp.LessonId)) && lessonIdToCourseId.TryGetValue(lp.LessonId, out var cid))
                    {
                        var pair = (lp.UserId, cid);
                        completedLessonsByPair[pair] = completedLessonsByPair.GetValueOrDefault(pair) + 1;
                    }
                }
            }

            var watchTimeRows = await _context.WatchTimeRecords
                .AsNoTracking()
                .Where(w => !w.IsDeleted && userIds.Contains(w.UserId) && courseIds.Contains(w.CourseId))
                .GroupBy(w => new { w.UserId, w.CourseId })
                .Select(g => new
                {
                    g.Key.UserId,
                    g.Key.CourseId,
                    TotalSeconds = g.Sum(x => x.WatchedSeconds)
                })
                .ToListAsync();

            foreach (var row in watchTimeRows)
            {
                watchedSecondsByPair[(row.UserId, row.CourseId)] = Math.Max(0, row.TotalSeconds);
            }

            var certRows = await _context.Certificates
                .AsNoTracking()
                .Where(c => !c.IsDeleted && userIds.Contains(c.UserId) && courseIds.Contains(c.CourseId))
                .Select(c => new { c.UserId, c.CourseId })
                .Distinct()
                .ToListAsync();

            foreach (var cert in certRows)
            {
                certificatePairs.Add((cert.UserId, cert.CourseId));
            }

            var allSectionIds = courseSections.Select(s => s.Id).ToList();
            if (allLessonIds.Count > 0 || allSectionIds.Count > 0)
            {
                var courseQuizzes = await _context.Quizzes
                    .AsNoTracking()
                    .Where(q => !q.IsDeleted &&
                        ((q.LessonId.HasValue && allLessonIds.Contains(q.LessonId.Value)) ||
                         (q.SectionId.HasValue && allSectionIds.Contains(q.SectionId.Value))))
                    .Select(q => new { q.Id, q.LessonId, q.SectionId })
                    .ToListAsync();

                var quizIdToCourseId = new Dictionary<Guid, Guid>();
                foreach (var quiz in courseQuizzes)
                {
                    if (quiz.LessonId.HasValue && lessonIdToCourseId.TryGetValue(quiz.LessonId.Value, out var lessonCourseId))
                    {
                        quizIdToCourseId[quiz.Id] = lessonCourseId;
                    }
                    else if (quiz.SectionId.HasValue && sectionIdToCourseId.TryGetValue(quiz.SectionId.Value, out var sectionCourseId))
                    {
                        quizIdToCourseId[quiz.Id] = sectionCourseId;
                    }
                }

                var quizIds = quizIdToCourseId.Keys.ToList();
                if (quizIds.Count > 0)
                {
                    var passedAttempts = await _context.QuizAttempts
                        .AsNoTracking()
                        .Where(qa => !qa.IsDeleted && qa.Passed && userIds.Contains(qa.UserId) && quizIds.Contains(qa.QuizId))
                        .Select(qa => new { qa.UserId, qa.QuizId })
                        .Distinct()
                        .ToListAsync();

                    foreach (var attempt in passedAttempts)
                    {
                        if (quizIdToCourseId.TryGetValue(attempt.QuizId, out var cid))
                        {
                            passedQuizPairs.Add((attempt.UserId, cid));
                        }
                    }
                }
            }
        }

        var now = DateTime.UtcNow;

        foreach (var order in orderList)
        {
            int totalLessonsCount = 0;
            int completedLessonsCount = 0;
            int watchedSeconds = 0;
            double consumptionPercent = 0.0;
            bool hasCertificate = false;
            bool hasPassedQuiz = false;
            bool hasDownloadedResources = order.HasDownloadedResources;

            if (order.CourseId.HasValue
                && order.CourseId.Value != Guid.Empty
                && (order.PaymentStatus == PaymentStatus.Paid || order.PaymentStatus == PaymentStatus.Refunded))
            {
                var courseId = order.CourseId.Value;
                var pair = (order.UserId, courseId);

                totalLessonsCount = totalLessonsByCourse.GetValueOrDefault(courseId);
                completedLessonsCount = completedLessonsByPair.GetValueOrDefault(pair);
                var lessonPercent = totalLessonsCount > 0
                    ? completedLessonsCount * 100.0 / totalLessonsCount
                    : 0.0;

                watchedSeconds = watchedSecondsByPair.GetValueOrDefault(pair);
                var totalCourseDurationSeconds = totalDurationSecondsByCourse.GetValueOrDefault(courseId);
                var watchPercent = totalCourseDurationSeconds > 0
                    ? Math.Min(100.0, watchedSeconds * 100.0 / totalCourseDurationSeconds)
                    : 0.0;

                consumptionPercent = Math.Round(Math.Max(lessonPercent, watchPercent), 1);
                hasCertificate = certificatePairs.Contains(pair);
                hasPassedQuiz = passedQuizPairs.Contains(pair);
            }

            if (order.PaymentStatus == PaymentStatus.Refunded)
            {
                result[order.Id] = new RefundEligibilityDto
                {
                    IsEligible = false,
                    IsBufferCleared = false,
                    ConsumptionPercent = order.ProgressPercentAtRefundCheck ?? consumptionPercent,
                    WatchedSeconds = order.WatchedSecondsAtRefundCheck ?? watchedSeconds,
                    CompletedLessonsCount = completedLessonsCount,
                    TotalLessonsCount = totalLessonsCount,
                    HasCertificate = hasCertificate,
                    HasPassedQuiz = hasPassedQuiz,
                    HasDownloadedResources = hasDownloadedResources,
                    RefundBufferDays = bufferDays,
                    MaxAllowedConsumptionPercent = MaxAllowedConsumptionPercent,
                    DaysRemaining = 0,
                    BlockReasonCode = "AlreadyRefunded",
                    BlockReason = "თანხა უკვე დაბრუნებულია."
                };
                continue;
            }

            if (order.PaymentStatus != PaymentStatus.Paid)
            {
                result[order.Id] = new RefundEligibilityDto
                {
                    IsEligible = false,
                    IsBufferCleared = false,
                    ConsumptionPercent = 0,
                    WatchedSeconds = 0,
                    CompletedLessonsCount = 0,
                    TotalLessonsCount = 0,
                    HasCertificate = false,
                    HasPassedQuiz = false,
                    HasDownloadedResources = hasDownloadedResources,
                    RefundBufferDays = bufferDays,
                    MaxAllowedConsumptionPercent = MaxAllowedConsumptionPercent,
                    DaysRemaining = 0,
                    BlockReasonCode = "NotPaid",
                    BlockReason = "შეკვეთა გადახდილი არ არის."
                };
                continue;
            }

            var purchaseDate = order.FulfilledAt ?? order.CreatedAt;
            var elapsedDays = Math.Max(0.0, (now - purchaseDate).TotalDays);
            var daysRemaining = Math.Max(0, (int)Math.Ceiling(bufferDays - elapsedDays));

            bool isEligible = false;
            string blockReasonCode;
            string? blockReason;

            if (elapsedDays > bufferDays)
            {
                blockReasonCode = "WindowExpired";
                blockReason = $"შეძენიდან {bufferDays}-დღიანი დაბრუნების ვადა გასულია.";
            }
            else if (hasCertificate)
            {
                blockReasonCode = "CertificateIssued";
                blockReason = "კურსზე უკვე გაცემულია სერტიფიკატი — დაბრუნება დაბლოკილია.";
            }
            else if (hasPassedQuiz)
            {
                blockReasonCode = "AssessmentPassed";
                blockReason = "კურსის ტესტი/გამოცდა უკვე ჩაბარებულია — დაბრუნება დაბლოკილია.";
            }
            else if (hasDownloadedResources)
            {
                blockReasonCode = "ResourceDownloaded";
                blockReason = "კურსის სასწავლო მასალები (PDF/ZIP) უკვე ჩამოტვირთულია — დაბრუნება დაბლოკილია.";
            }
            else if (consumptionPercent >= MaxAllowedConsumptionPercent)
            {
                blockReasonCode = "ConsumptionExceeded";
                blockReason = string.Create(
                    CultureInfo.InvariantCulture,
                    $"კურსის {consumptionPercent:0.#}% უკვე ნანახია (დასაშვები ლიმიტია 20%-ზე ნაკლები).");
            }
            else
            {
                isEligible = true;
                blockReasonCode = "None";
                blockReason = null;
            }

            var isBufferCleared = order.PaymentStatus == PaymentStatus.Paid && !isEligible;

            result[order.Id] = new RefundEligibilityDto
            {
                IsEligible = isEligible,
                IsBufferCleared = isBufferCleared,
                ConsumptionPercent = consumptionPercent,
                WatchedSeconds = watchedSeconds,
                CompletedLessonsCount = completedLessonsCount,
                TotalLessonsCount = totalLessonsCount,
                HasCertificate = hasCertificate,
                HasPassedQuiz = hasPassedQuiz,
                HasDownloadedResources = hasDownloadedResources,
                RefundBufferDays = bufferDays,
                MaxAllowedConsumptionPercent = MaxAllowedConsumptionPercent,
                DaysRemaining = daysRemaining,
                BlockReasonCode = blockReasonCode,
                BlockReason = blockReason
            };
        }

        return result;
    }

    public async Task<List<StudentOrderRefundDto>> GetStudentOrdersAsync(Guid userId)
    {
        var orders = await _context.Orders
            .AsNoTracking()
            .Include(o => o.Course)
            .Where(o => !o.IsDeleted
                && o.UserId == userId
                && (o.PaymentStatus == PaymentStatus.Paid || o.PaymentStatus == PaymentStatus.Refunded))
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync();

        if (orders.Count == 0)
        {
            return new List<StudentOrderRefundDto>();
        }

        var deletedCourseTitles = await ResolveMissingCourseTitlesAsync(orders);
        var eligibilities = await EvaluateOrdersEligibilityBatchAsync(orders);

        return orders
            .Select(o => MapToStudentOrderRefundDto(
                o,
                eligibilities.GetValueOrDefault(o.Id) ?? new RefundEligibilityDto(),
                deletedCourseTitles))
            .ToList();
    }

    public async Task<StudentOrderRefundDto> RequestRefundAsync(Guid userId, Guid orderId, string reason)
    {
        var order = await _context.Orders
            .Include(o => o.Course)
            .FirstOrDefaultAsync(o => !o.IsDeleted && o.Id == orderId);

        if (order == null)
        {
            throw new KeyNotFoundException("შეკვეთა ვერ მოიძებნა.");
        }

        if (order.UserId != userId)
        {
            throw new UnauthorizedAccessException("თქვენ არ გაქვთ ამ შეკვეთაზე დაბრუნების მოთხოვნის უფლება.");
        }

        if (order.RefundStatus == RefundRequestStatus.Pending)
        {
            throw new InvalidOperationException("დაბრუნების მოთხოვნა უკვე გაგზავნილია და განხილვაშია.");
        }

        if (order.RefundStatus == RefundRequestStatus.Approved || order.PaymentStatus == PaymentStatus.Refunded)
        {
            throw new InvalidOperationException("თანხა უკვე დაბრუნებულია.");
        }

        var trimmedReason = reason?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedReason))
        {
            throw new InvalidOperationException("გთხოვთ მიუთითოთ თანხის დაბრუნების მიზეზი.");
        }

        if (trimmedReason.Length > 1000)
        {
            throw new InvalidOperationException("დაბრუნების მიზეზი არ უნდა აღემატებოდეს 1000 სიმბოლოს.");
        }

        var eligibility = await EvaluateOrderEligibilityAsync(order);
        if (!eligibility.IsEligible)
        {
            throw new InvalidOperationException(eligibility.BlockReason ?? "დაბრუნება დაბლოკილია.");
        }

        order.RefundStatus = RefundRequestStatus.Pending;
        order.RefundReason = trimmedReason;
        order.RefundRequestedAt = DateTime.UtcNow;
        order.ProgressPercentAtRefundCheck = eligibility.ConsumptionPercent;
        order.WatchedSecondsAtRefundCheck = eligibility.WatchedSeconds;

        await _context.SaveChangesAsync();

        await _notificationService.NotifyAdminsAsync(
            NotificationType.Payment,
            "თანხის დაბრუნების მოთხოვნა",
            $"შემოსულია თანხის დაბრუნების მოთხოვნა ({order.Amount:0.##} {order.Currency}). შეამოწმეთ ადმინ პანელში.",
            courseId: order.CourseId,
            targetPage: "admin");

        var deletedCourseTitles = await ResolveMissingCourseTitlesAsync(new[] { order });
        return MapToStudentOrderRefundDto(order, eligibility, deletedCourseTitles);
    }

    public async Task<ProcessRefundResponseDto> ProcessRefundAsync(Guid adminUserId, Guid orderId, ProcessRefundDto dto)
    {
        if (dto == null) throw new ArgumentNullException(nameof(dto));

        var order = await _context.Orders
            .FirstOrDefaultAsync(o => !o.IsDeleted && o.Id == orderId);

        if (order == null)
        {
            throw new KeyNotFoundException("შეკვეთა ვერ მოიძებნა.");
        }

        var trimmedNote = string.IsNullOrWhiteSpace(dto.AdminNote) ? null : dto.AdminNote.Trim();
        if (trimmedNote != null && trimmedNote.Length > 1000)
        {
            throw new InvalidOperationException("ადმინისტრატორის შენიშვნა არ უნდა აღემატებოდეს 1000 სიმბოლოს.");
        }

        var now = DateTime.UtcNow;

        if (dto.Approve)
        {
            if (order.PaymentStatus != PaymentStatus.Paid)
            {
                throw new InvalidOperationException("დაბრუნების დამტკიცება შესაძლებელია მხოლოდ გადახდილ შეკვეთაზე.");
            }

            if (!order.ProgressPercentAtRefundCheck.HasValue || !order.WatchedSecondsAtRefundCheck.HasValue)
            {
                var snapshot = await EvaluateOrderEligibilityAsync(order);
                order.ProgressPercentAtRefundCheck ??= snapshot.ConsumptionPercent;
                order.WatchedSecondsAtRefundCheck ??= snapshot.WatchedSeconds;
            }

            order.PaymentStatus = PaymentStatus.Refunded;
            order.RefundStatus = RefundRequestStatus.Approved;
            order.RefundProcessedAt = now;
            order.RefundProcessedByUserId = adminUserId;
            order.RefundAdminNote = trimmedNote;

            // Immediately revoke course or subscription access
            if (order.CourseId.HasValue && order.CourseId.Value != Guid.Empty)
            {
                var enrollments = await _context.Enrollments
                    .Where(e => !e.IsDeleted && e.UserId == order.UserId && e.CourseId == order.CourseId.Value)
                    .ToListAsync();

                if (enrollments.Count > 0)
                {
                    _context.Enrollments.RemoveRange(enrollments);
                }
            }

            var isSubscriptionOrder = string.Equals(order.OrderType, "Subscription", StringComparison.OrdinalIgnoreCase)
                || (!order.CourseId.HasValue && !string.IsNullOrWhiteSpace(order.SubscriptionPlan));

            if (isSubscriptionOrder)
            {
                var hasOtherActivePaidSubscription = await _context.Orders
                    .AnyAsync(o => !o.IsDeleted
                        && o.UserId == order.UserId
                        && o.OrderType == "Subscription"
                        && o.PaymentStatus == PaymentStatus.Paid
                        && o.Id != order.Id);

                if (!hasOtherActivePaidSubscription)
                {
                    var user = await _context.Users.FirstOrDefaultAsync(u => !u.IsDeleted && u.Id == order.UserId);
                    if (user != null)
                    {
                        user.IsSubscribed = false;
                        user.SubscriptionExpiresAt = now;
                    }
                }
            }
        }
        else
        {
            if (order.PaymentStatus != PaymentStatus.Paid || order.RefundStatus == RefundRequestStatus.Approved)
            {
                throw new InvalidOperationException("უარყოფა შესაძლებელია მხოლოდ გადახდილ და დაუმტკიცებელ შეკვეთაზე.");
            }

            if (order.RefundStatus != RefundRequestStatus.Pending)
            {
                throw new InvalidOperationException("უარყოფისთვის საჭიროა განხილვის პროცესში მყოფი დაბრუნების მოთხოვნა.");
            }

            order.RefundStatus = RefundRequestStatus.Rejected;
            order.RefundProcessedAt = now;
            order.RefundProcessedByUserId = adminUserId;
            order.RefundAdminNote = trimmedNote;
        }

        await _context.SaveChangesAsync();

        await _notificationService.NotifyUserAsync(
            order.UserId,
            NotificationType.Payment,
            dto.Approve ? "თანხის დაბრუნება დამტკიცდა" : "თანხის დაბრუნება უარყოფილია",
            dto.Approve
                ? $"თქვენი შეკვეთის ({order.Amount:0.##} {order.Currency}) თანხის დაბრუნება დამტკიცდა."
                : $"თქვენი შეკვეთის ({order.Amount:0.##} {order.Currency}) თანხის დაბრუნების მოთხოვნა უარყოფილია.",
            courseId: order.CourseId,
            targetPage: "dashboard");

        return new ProcessRefundResponseDto
        {
            Message = dto.Approve
                ? "თანხის დაბრუნება დამტკიცდა და წვდომა გაუქმდა."
                : "თანხის დაბრუნების მოთხოვნა უარყოფილია.",
            OrderId = order.Id,
            PaymentStatus = order.PaymentStatus.ToString(),
            RefundStatus = order.RefundStatus.ToString()
        };
    }

    public async Task MarkCourseResourceDownloadedAsync(Guid userId, string fileName)
    {
        if (userId == Guid.Empty || string.IsNullOrWhiteSpace(fileName))
        {
            return;
        }

        var pathOnly = fileName.Split('?')[0].Trim();
        var cleanName = Path.GetFileName(pathOnly);
        if (string.IsNullOrWhiteSpace(cleanName))
        {
            return;
        }

        var ext = Path.GetExtension(cleanName);
        if (string.IsNullOrWhiteSpace(ext)
            || IgnoredMediaExtensions.Contains(ext)
            || !TrackedResourceExtensions.Contains(ext))
        {
            return;
        }

        var candidateLessons = await _context.Lessons
            .AsNoTracking()
            .Where(l => !l.IsDeleted
                && l.ResourcesJson != null
                && l.Section != null
                && !l.Section.IsDeleted)
            .Select(l => new
            {
                l.ResourcesJson,
                CourseId = l.Section!.CourseId
            })
            .ToListAsync();

        var matchingCourseIds = candidateLessons
            .Where(l => !string.IsNullOrWhiteSpace(l.ResourcesJson) && ResourcesJsonContainsFile(l.ResourcesJson!, cleanName))
            .Select(l => l.CourseId)
            .Distinct()
            .ToList();

        if (matchingCourseIds.Count == 0)
        {
            return;
        }

        var ordersToUpdate = await _context.Orders
            .Where(o => !o.IsDeleted
                && o.UserId == userId
                && o.CourseId.HasValue
                && matchingCourseIds.Contains(o.CourseId.Value)
                && o.PaymentStatus == PaymentStatus.Paid
                && !o.HasDownloadedResources)
            .ToListAsync();

        if (ordersToUpdate.Count == 0)
        {
            return;
        }

        var now = DateTime.UtcNow;
        foreach (var order in ordersToUpdate)
        {
            order.HasDownloadedResources = true;
            order.FirstResourceDownloadedAt ??= now;
        }

        await _context.SaveChangesAsync();
    }

    private async Task<int> ResolveRefundBufferDaysAsync(int? overrideDays)
    {
        if (overrideDays.HasValue)
        {
            return Math.Max(0, overrideDays.Value);
        }

        if (_settingsService != null)
        {
            try
            {
                var settings = await _settingsService.GetSettingsAsync();
                if (settings.RefundBufferDays >= 0)
                {
                    return settings.RefundBufferDays;
                }
            }
            catch
            {
                // Fall back to database SiteSettings or default 14 days
            }
        }

        var setting = await _context.SiteSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "SiteSetting:RefundBufferDays");

        if (setting != null && int.TryParse(setting.Value, out var parsed) && parsed >= 0)
        {
            return parsed;
        }

        return DefaultRefundBufferDays;
    }

    private async Task<Dictionary<Guid, string>> ResolveMissingCourseTitlesAsync(IEnumerable<Order> orders)
    {
        var missingCourseIds = orders
            .Where(o => o.Course == null && o.CourseId.HasValue && o.CourseId.Value != Guid.Empty)
            .Select(o => o.CourseId!.Value)
            .Distinct()
            .ToList();

        if (missingCourseIds.Count == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await _context.Courses
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(c => missingCourseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title);
    }

    private static StudentOrderRefundDto MapToStudentOrderRefundDto(
        Order order,
        RefundEligibilityDto eligibility,
        Dictionary<Guid, string> fallbackCourseTitles)
    {
        var itemTitle = ResolveItemTitle(order, fallbackCourseTitles);
        var orderType = string.IsNullOrWhiteSpace(order.OrderType)
            ? (order.CourseId.HasValue ? "CoursePurchase" : "Subscription")
            : order.OrderType;

        return new StudentOrderRefundDto
        {
            OrderId = order.Id,
            CourseId = order.CourseId,
            ItemTitle = itemTitle,
            OrderType = orderType,
            Amount = order.Amount,
            Currency = order.Currency,
            PaymentStatus = order.PaymentStatus.ToString(),
            TransactionId = order.TransactionId,
            CreatedAt = order.CreatedAt,
            RefundPolicyAccepted = order.RefundPolicyAccepted,
            RefundPolicyAcceptedAt = order.RefundPolicyAcceptedAt,
            RefundStatus = order.RefundStatus.ToString(),
            RefundReason = order.RefundReason,
            RefundRequestedAt = order.RefundRequestedAt,
            RefundAdminNote = order.RefundAdminNote,
            Eligibility = eligibility
        };
    }

    private static string ResolveItemTitle(Order order, Dictionary<Guid, string> fallbackCourseTitles)
    {
        if (order.Course != null && !string.IsNullOrWhiteSpace(order.Course.Title))
        {
            return order.Course.Title;
        }

        if (order.CourseId.HasValue && fallbackCourseTitles.TryGetValue(order.CourseId.Value, out var courseTitle))
        {
            return courseTitle;
        }

        if (!string.IsNullOrWhiteSpace(order.SubscriptionPlan))
        {
            return !string.IsNullOrWhiteSpace(order.BillingCycle)
                ? $"{order.SubscriptionPlan} ({order.BillingCycle})"
                : order.SubscriptionPlan;
        }

        return !string.IsNullOrWhiteSpace(order.OrderType)
            ? order.OrderType
            : "Subscription";
    }

    private static bool ResourcesJsonContainsFile(string resourcesJson, string cleanFileName)
    {
        if (!resourcesJson.Contains(cleanFileName, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        try
        {
            using var doc = JsonDocument.Parse(resourcesJson);
            return JsonElementContainsFileName(doc.RootElement, cleanFileName);
        }
        catch (JsonException)
        {
            return true;
        }
    }

    private static bool JsonElementContainsFileName(JsonElement element, string cleanFileName)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.String:
                var raw = element.GetString();
                if (string.IsNullOrWhiteSpace(raw)) return false;
                var withoutQuery = raw.Split('?')[0].Trim();
                var fileName = Path.GetFileName(withoutQuery);
                return string.Equals(fileName, cleanFileName, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(withoutQuery, cleanFileName, StringComparison.OrdinalIgnoreCase);

            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray())
                {
                    if (JsonElementContainsFileName(item, cleanFileName)) return true;
                }
                return false;

            case JsonValueKind.Object:
                foreach (var prop in element.EnumerateObject())
                {
                    if (JsonElementContainsFileName(prop.Value, cleanFileName)) return true;
                }
                return false;

            default:
                return false;
        }
    }
}
