using System.Globalization;
using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

public partial class WatchTimeService
{
    /// <summary>
    /// Returns watch-time records eligible for platform analytics and subscription pool payouts,
    /// excluding administrators and course authors watching their own courses.
    /// </summary>
    private async Task<List<WatchTimeRecord>> GetBillableWatchTimeRecordsAsync(
        DateTime? fromDate = null,
        DateTime? toDate = null)
    {
        var query = _context.WatchTimeRecords.AsNoTracking().AsQueryable();

        if (fromDate.HasValue)
            query = query.Where(w => w.CreatedAt >= fromDate.Value);

        if (toDate.HasValue)
            query = query.Where(w => w.CreatedAt <= toDate.Value);

        var records = await query.ToListAsync();
        if (records.Count == 0)
        {
            return records;
        }

        var adminUserIds = (await _context.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Admin)
            .Select(u => u.Id)
            .ToListAsync())
            .ToHashSet();

        var courseIds = records.Select(r => r.CourseId).Distinct().ToList();
        var courseInstructors = await _context.Courses
            .AsNoTracking()
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.InstructorId);

        return records
            .Where(r =>
                !adminUserIds.Contains(r.UserId)
                && (r.InstructorId == Guid.Empty || r.UserId != r.InstructorId)
                && (!courseInstructors.TryGetValue(r.CourseId, out var ownerId) || ownerId == Guid.Empty || r.UserId != ownerId))
            .ToList();
    }

    /// <summary>
    /// Computes platform-wide watch time telemetry, top watched courses, and proportional instructor payouts.
    /// </summary>
    public async Task<AdminWatchTimeAnalyticsDto> GetAdminWatchTimeAnalyticsAsync(
        DateTime? fromDate = null,
        DateTime? toDate = null,
        decimal? customPoolAmount = null)
    {
        var records = await GetBillableWatchTimeRecordsAsync(fromDate, toDate);

        var totalPlatformSeconds = records.Sum(r => r.WatchedSeconds);
        var totalPlatformHours = Math.Round((double)totalPlatformSeconds / 3600.0, 1);

        // Calculate subscription revenue pool
        decimal totalPool;
        if (customPoolAmount.HasValue)
        {
            totalPool = customPoolAmount.Value;
        }
        else
        {
            var poolSharePercent = 80m;
            if (_settingsService != null)
            {
                var settings = await _settingsService.GetSettingsAsync();
                poolSharePercent = settings.SubscriptionPoolShare;
            }
            else
            {
                var setting = await _context.SiteSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == "SiteSetting:SubscriptionPoolShare");
                if (setting != null && decimal.TryParse(setting.Value, out var val))
                    poolSharePercent = val;
            }

            var orderQuery = _context.Orders.AsNoTracking().Where(o => o.PaymentStatus == PaymentStatus.Paid);
            if (fromDate.HasValue)
                orderQuery = orderQuery.Where(o => o.CreatedAt >= fromDate.Value);
            if (toDate.HasValue)
                orderQuery = orderQuery.Where(o => o.CreatedAt <= toDate.Value);

            var subscriptionRevenue = await orderQuery
                .Where(o => o.OrderType == "Subscription")
                .SumAsync(o => (decimal?)o.Amount) ?? 0m;

            if (subscriptionRevenue == 0m)
            {
                subscriptionRevenue = await orderQuery
                    .SumAsync(o => (decimal?)o.Amount) ?? 0m;
            }

            totalPool = subscriptionRevenue * (poolSharePercent / 100m);
        }

        // Top courses by watch time
        var topCoursesGroup = records
            .GroupBy(r => r.CourseId)
            .Select(g => new
            {
                CourseId = g.Key,
                Seconds = g.Sum(x => x.WatchedSeconds),
                DistinctStudents = g.Select(x => x.UserId).Distinct().Count()
            })
            .OrderByDescending(x => x.Seconds)
            .Take(10)
            .ToList();

        var courseIds = topCoursesGroup.Select(x => x.CourseId).ToList();
        var coursesDict = await _context.Courses
            .AsNoTracking()
            .Include(c => c.Instructor)
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id);

        var topCourses = topCoursesGroup.Select(x =>
        {
            coursesDict.TryGetValue(x.CourseId, out var c);
            return new TopCourseWatchDto
            {
                CourseId = x.CourseId,
                Title = c?.Title ?? "Course",
                Instructor = c?.Instructor?.FullName ?? "Instructor",
                WatchHours = Math.Round((double)x.Seconds / 3600.0, 1),
                WatchedSeconds = x.Seconds,
                StudentsCount = x.DistinctStudents
            };
        }).ToList();

        // Instructor payout shares
        var instructorGroups = records
            .GroupBy(r => r.InstructorId)
            .Select(g => new
            {
                InstructorId = g.Key,
                Seconds = g.Sum(x => x.WatchedSeconds)
            })
            .OrderByDescending(x => x.Seconds)
            .ToList();

        var instructorIds = instructorGroups.Select(x => x.InstructorId).ToList();
        var instructorsDict = await _context.Users
            .AsNoTracking()
            .Where(u => instructorIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id);

        var instructorPayoutShares = instructorGroups.Select(g =>
        {
            instructorsDict.TryGetValue(g.InstructorId, out var inst);
            var watchHours = Math.Round((double)g.Seconds / 3600.0, 1);
            var percentageShare = totalPlatformSeconds > 0
                ? Math.Round((double)g.Seconds / totalPlatformSeconds * 100.0, 2)
                : 0;
            var estimatedPayout = totalPlatformSeconds > 0
                ? Math.Round((decimal)g.Seconds / totalPlatformSeconds * totalPool, 2)
                : 0m;

            return new InstructorPayoutShareDto
            {
                InstructorId = g.InstructorId,
                InstructorName = inst?.FullName ?? "Instructor",
                InstructorEmail = inst?.Email ?? string.Empty,
                WatchHours = watchHours,
                WatchedSeconds = g.Seconds,
                PercentageShare = percentageShare,
                EstimatedPayoutFromPool = estimatedPayout
            };
        }).ToList();

        return new AdminWatchTimeAnalyticsDto
        {
            TotalPlatformWatchSeconds = totalPlatformSeconds,
            TotalPlatformWatchHours = totalPlatformHours,
            SubscriptionPoolTotal = totalPool,
            TopCoursesByWatchTime = topCourses,
            InstructorPayoutShares = instructorPayoutShares
        };
    }

    /// <summary>
    /// Calculates an instructor's total watch hours, platform pool percentage share, and estimated subscription earnings.
    /// </summary>
    public async Task<InstructorWatchTimeEarningsDto> GetInstructorWatchTimeEarningsAsync(
        Guid instructorId,
        decimal? customPoolAmount = null)
    {
        var allRecords = await GetBillableWatchTimeRecordsAsync();
        var totalPlatformSeconds = allRecords.Sum(r => r.WatchedSeconds);

        var instructorRecords = allRecords.Where(r => r.InstructorId == instructorId).ToList();
        var instructorSeconds = instructorRecords.Sum(r => r.WatchedSeconds);
        var instructorHours = Math.Round((double)instructorSeconds / 3600.0, 1);

        decimal totalPool;
        if (customPoolAmount.HasValue)
        {
            totalPool = customPoolAmount.Value;
        }
        else
        {
            var poolSharePercent = 80m;
            if (_settingsService != null)
            {
                var settings = await _settingsService.GetSettingsAsync();
                poolSharePercent = settings.SubscriptionPoolShare;
            }
            else
            {
                var setting = await _context.SiteSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == "SiteSetting:SubscriptionPoolShare");
                if (setting != null && decimal.TryParse(setting.Value, out var val))
                    poolSharePercent = val;
            }

            var subscriptionRevenue = await _context.Orders
                .AsNoTracking()
                .Where(o => o.PaymentStatus == PaymentStatus.Paid && o.OrderType == "Subscription")
                .SumAsync(o => (decimal?)o.Amount) ?? 0m;

            if (subscriptionRevenue == 0m)
            {
                subscriptionRevenue = await _context.Orders
                    .AsNoTracking()
                    .Where(o => o.PaymentStatus == PaymentStatus.Paid)
                    .SumAsync(o => (decimal?)o.Amount) ?? 0m;
            }

            totalPool = subscriptionRevenue * (poolSharePercent / 100m);
        }

        var percentageShare = totalPlatformSeconds > 0
            ? Math.Round((double)instructorSeconds / totalPlatformSeconds * 100.0, 2)
            : 0;
        var estimatedEarnings = totalPlatformSeconds > 0
            ? Math.Round((decimal)instructorSeconds / totalPlatformSeconds * totalPool, 2)
            : 0m;

        // Course breakdown
        var courseGroups = instructorRecords
            .GroupBy(r => r.CourseId)
            .Select(g => new
            {
                CourseId = g.Key,
                Seconds = g.Sum(x => x.WatchedSeconds),
                DistinctStudents = g.Select(x => x.UserId).Distinct().Count()
            })
            .OrderByDescending(x => x.Seconds)
            .ToList();

        var courseIds = courseGroups.Select(x => x.CourseId).ToList();
        var coursesDict = await _context.Courses
            .AsNoTracking()
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id);

        var courseBreakdown = courseGroups.Select(g =>
        {
            coursesDict.TryGetValue(g.CourseId, out var c);
            var courseHours = Math.Round((double)g.Seconds / 3600.0, 1);
            var courseEarnings = totalPlatformSeconds > 0
                ? Math.Round((decimal)g.Seconds / totalPlatformSeconds * totalPool, 2)
                : 0m;

            return new InstructorCourseWatchBreakdownDto
            {
                CourseId = g.CourseId,
                CourseTitle = c?.Title ?? "Course",
                ThumbnailUrl = c?.ThumbnailUrl,
                WatchedSeconds = g.Seconds,
                WatchedHours = courseHours,
                StudentsCount = g.DistinctStudents,
                EstimatedEarnings = courseEarnings
            };
        }).ToList();

        return new InstructorWatchTimeEarningsDto
        {
            InstructorId = instructorId,
            TotalInstructorWatchHours = instructorHours,
            TotalInstructorWatchSeconds = instructorSeconds,
            PercentageOfPlatformPool = percentageShare,
            EstimatedSubscriptionEarnings = estimatedEarnings,
            PlatformPoolTotal = totalPool,
            CourseBreakdown = courseBreakdown
        };
    }
}
