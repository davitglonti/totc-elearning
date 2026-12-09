using System.Xml.Linq;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Elearning.UnitTests;

public class SeoControllerTests
{
    private static ElearningDbContext CreateDb(string dbName)
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new ElearningDbContext(options);
    }

    [Fact]
    public async Task GenerateSitemapXmlAsync_IncludesStaticPagesApprovedCoursesInstructorsAndBlogs_ExcludesDrafts()
    {
        await using var db = CreateDb($"seo_sitemap_{Guid.NewGuid():N}");

        var category = new Category { Id = Guid.NewGuid(), Name = "Dev", Slug = "dev" };
        var instructor = new User
        {
            Id = Guid.NewGuid(),
            Email = "inst@totc.ge",
            FullName = "Davit Glonti",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };

        var approvedCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "React Mastery 2026",
            Description = "Full React course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = true,
            ApprovalStatus = "Approved",
            Price = 100
        };

        var draftCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Secret Draft Course",
            Description = "Not published",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = false,
            ApprovalStatus = "Pending",
            Price = 50
        };

        db.Categories.Add(category);
        db.Users.Add(instructor);
        db.Courses.AddRange(approvedCourse, draftCourse);
        db.SiteSettings.Add(new SiteSetting
        {
            Key = "BlogPostsJson",
            Value = "[{\"slug\":\"custom-cms-post\",\"isPublished\":true},{\"slug\":\"hidden-draft-post\",\"isPublished\":false}]"
        });
        await db.SaveChangesAsync();

        var service = new SitemapService(db);
        var xml = await service.GenerateSitemapXmlAsync("https://totc.ge");

        var doc = XDocument.Parse(xml);
        XNamespace ns = "http://www.sitemaps.org/schemas/sitemap/0.9";
        var locs = doc.Descendants(ns + "loc").Select(e => e.Value).ToList();

        Assert.Contains("https://totc.ge/", locs);
        Assert.Contains("https://totc.ge/courses", locs);
        Assert.Contains("https://totc.ge/courses/react-mastery-2026", locs);
        Assert.Contains("https://totc.ge/instructor/davit-glonti", locs);
        Assert.Contains("https://totc.ge/blog/custom-cms-post", locs);
        Assert.Contains("https://totc.ge/blog/class-zoom-edtech-30m-investment", locs);

        Assert.DoesNotContain(locs, l => l.Contains("secret-draft-course", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(locs, l => l.Contains("hidden-draft-post", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task GenerateSitemapXmlAsync_UsesCustomSlugAndExcludesNoIndexCourses()
    {
        await using var db = CreateDb($"seo_custom_slug_{Guid.NewGuid():N}");

        var category = new Category { Id = Guid.NewGuid(), Name = "Dev", Slug = "dev" };
        var instructor = new User
        {
            Id = Guid.NewGuid(),
            Email = "inst2@totc.ge",
            FullName = "Davit Glonti",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };

        db.Categories.Add(category);
        db.Users.Add(instructor);
        db.Courses.AddRange(
            new Course
            {
                Id = Guid.NewGuid(),
                Title = "Original Title",
                Slug = "custom-seo-slug",
                Description = "Desc",
                CategoryId = category.Id,
                InstructorId = instructor.Id,
                IsPublished = true,
                ApprovalStatus = "Approved",
                SeoNoIndex = false,
                Price = 50
            },
            new Course
            {
                Id = Guid.NewGuid(),
                Title = "Hidden B2B Course",
                Slug = "hidden-b2b-course",
                Description = "Desc",
                CategoryId = category.Id,
                InstructorId = instructor.Id,
                IsPublished = true,
                ApprovalStatus = "Approved",
                SeoNoIndex = true,
                Price = 50
            });
        await db.SaveChangesAsync();

        var service = new SitemapService(db);
        var xml = await service.GenerateSitemapXmlAsync("https://totc.ge");
        var doc = XDocument.Parse(xml);
        XNamespace ns = "http://www.sitemaps.org/schemas/sitemap/0.9";
        var locs = doc.Descendants(ns + "loc").Select(e => e.Value).ToList();

        Assert.Contains("https://totc.ge/courses/custom-seo-slug", locs);
        Assert.DoesNotContain(locs, l => l.Contains("hidden-b2b-course", StringComparison.OrdinalIgnoreCase));
    }
}
