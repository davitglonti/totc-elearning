using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Elearning.UnitTests;

public class InstructorCourseOwnershipTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString("N"))
            .Options;
        return new ElearningDbContext(options);
    }

    [Fact]
    public async Task AdminInInstructorStudio_OnlySeesAndEditsOwnAuthoredCourses()
    {
        await using var db = CreateDbContext();
        var category = new Category { Id = Guid.NewGuid(), Name = "Dev", Slug = "dev" };
        var admin = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Admin User",
            Email = "admin@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Admin
        };
        var otherInstructor = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Other Instructor",
            Email = "other@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };

        var adminCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Admin Own Course",
            CategoryId = category.Id,
            InstructorId = admin.Id,
            Price = 50m,
            ApprovalStatus = "Approved",
            IsPublished = true
        };
        var otherCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Other Instructor Course",
            CategoryId = category.Id,
            InstructorId = otherInstructor.Id,
            Price = 100m,
            ApprovalStatus = "Approved",
            IsPublished = true
        };

        db.Categories.Add(category);
        db.Users.AddRange(admin, otherInstructor);
        db.Courses.AddRange(adminCourse, otherCourse);
        await db.SaveChangesAsync();

        var service = new InstructorCourseService(db);

        // Admin calling Instructor Studio summary must ONLY see their own authored course
        var summary = await service.GetMyInstructorCoursesAsync(admin.Id, admin.Email);
        var onlyCourse = Assert.Single(summary.Courses);
        Assert.Equal(adminCourse.Id, onlyCourse.Id);

        // Admin can edit own course in Studio
        var ownEdit = await service.GetFullCourseForEditAsync(adminCourse.Id, admin.Id, admin.Email, isAdmin: true);
        Assert.Equal(adminCourse.Id, ownEdit.Id);

        // Admin cannot open or update another instructor's course via Studio endpoints
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.GetFullCourseForEditAsync(otherCourse.Id, admin.Id, admin.Email, isAdmin: true));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.UpdateFullCourseAsync(otherCourse.Id, admin.Id, admin.Email, isAdmin: true, new UpdateFullCourseDto
            {
                Title = "Hijacked",
                CategoryId = category.Id
            }));
    }
}
