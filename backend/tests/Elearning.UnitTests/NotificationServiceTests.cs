using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Elearning.UnitTests;

public class NotificationServiceTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"NotifDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    [Fact]
    public async Task GetUserNotificationsAsync_ExcludesNotificationsCreatedBeforeUserRegistration()
    {
        await using var context = CreateDbContext();
        var regTime = new DateTime(2026, 12, 11, 10, 0, 0, DateTimeKind.Utc);

        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = "New Student",
            Email = "newstudent@unarai.com",
            PasswordHash = "hash",
            Role = UserRole.Student,
            IsEmailVerified = true,
            CreatedAt = regTime
        };
        context.Users.Add(user);

        context.Notifications.AddRange(
            new Notification
            {
                UserId = user.Id,
                Type = NotificationType.Announcement,
                Title = "Old announcement",
                Message = "Before registration",
                IsRead = false,
                CreatedAt = regTime.AddMinutes(-10)
            },
            new Notification
            {
                UserId = user.Id,
                Type = NotificationType.CourseAdded,
                Title = "New course",
                Message = "After registration",
                IsRead = false,
                CreatedAt = regTime.AddMinutes(5)
            }
        );
        await context.SaveChangesAsync();

        var service = new NotificationService(context);
        var list = await service.GetUserNotificationsAsync(user.Id);
        var unreadCount = await service.GetUnreadCountAsync(user.Id);

        list.Items.Should().HaveCount(1);
        list.Items[0].Title.Should().Be("New course");
        list.UnreadCount.Should().Be(1);
        unreadCount.Should().Be(1);
    }

    [Fact]
    public async Task NotifyAllUsersAsync_SkipsUnverifiedSuspendedAndDeletedUsers()
    {
        await using var context = CreateDbContext();
        var activeUser = new User { Id = Guid.NewGuid(), FullName = "Active", Email = "a@unarai.com", PasswordHash = "h", IsEmailVerified = true };
        var unverifiedUser = new User { Id = Guid.NewGuid(), FullName = "Unverified", Email = "u@unarai.com", PasswordHash = "h", IsEmailVerified = false };
        var suspendedUser = new User { Id = Guid.NewGuid(), FullName = "Suspended", Email = "s@unarai.com", PasswordHash = "h", IsEmailVerified = true, IsSuspended = true };
        var deletedUser = new User { Id = Guid.NewGuid(), FullName = "Deleted", Email = "d@unarai.com", PasswordHash = "h", IsEmailVerified = true, IsDeleted = true };

        context.Users.AddRange(activeUser, unverifiedUser, suspendedUser, deletedUser);
        await context.SaveChangesAsync();

        var service = new NotificationService(context);
        await service.NotifyAllUsersAsync(NotificationType.Announcement, "სიახლე", "ტექსტი");

        var notifiedUserIds = await context.Notifications.Select(n => n.UserId).ToListAsync();
        notifiedUserIds.Should().BeEquivalentTo(new[] { activeUser.Id });
    }
}
