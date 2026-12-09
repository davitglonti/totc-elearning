using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Elearning.Application.Interfaces;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Generates dynamic SEO sitemap.xml from published courses, instructors, blog posts, and public pages.
/// </summary>
public class SitemapService : ISitemapService
{
    private readonly ElearningDbContext _context;
    private static readonly Regex InvalidSlugCharsRegex = new(@"[^\p{L}\p{N}\-]+", RegexOptions.Compiled);
    private static readonly Regex MultiHyphenRegex = new(@"\-\-+", RegexOptions.Compiled);

    private static readonly string[] DefaultBlogSlugs =
    [
        "class-zoom-edtech-30m-investment",
        "class-series-a-virtual-classrooms",
        "edtech-investors-future-of-assessments",
        "solving-online-engagement-with-lms",
        "future-of-hybrid-classrooms-study",
        "instructors-save-10-hours-automated-grading",
    ];

    public SitemapService(ElearningDbContext context)
    {
        _context = context;
    }

    public async Task<string> GenerateSitemapXmlAsync(string baseUrl, CancellationToken cancellationToken = default)
    {
        var normalizedBaseUrl = (baseUrl ?? string.Empty).TrimEnd('/');
        XNamespace ns = "http://www.sitemaps.org/schemas/sitemap/0.9";
        var urlset = new XElement(ns + "urlset");

        var staticPages = new (string Path, string ChangeFreq, string Priority)[]
        {
            ("/", "daily", "1.0"),
            ("/courses", "daily", "0.9"),
            ("/blog", "weekly", "0.8"),
            ("/membership", "weekly", "0.8"),
            ("/partners", "monthly", "0.7"),
            ("/corporate-inquiry", "monthly", "0.7"),
            ("/faq", "monthly", "0.6"),
            ("/terms", "yearly", "0.3"),
            ("/privacy-policy", "yearly", "0.3"),
            ("/refund-policy", "yearly", "0.3"),
        };

        var today = DateTime.UtcNow.ToString("yyyy-MM-dd");
        foreach (var page in staticPages)
        {
            urlset.Add(CreateUrlElement(ns, $"{normalizedBaseUrl}{page.Path}", today, page.ChangeFreq, page.Priority));
        }

        var publishedCourses = await _context.Courses
            .AsNoTracking()
            .Where(c => c.IsPublished && c.ApprovalStatus == "Approved" && !c.IsDeleted && !c.SeoNoIndex)
            .OrderByDescending(c => c.UpdatedAt ?? c.CreatedAt)
            .Select(c => new { c.Id, c.Title, c.Slug, LastMod = c.UpdatedAt ?? c.CreatedAt, c.InstructorId })
            .ToListAsync(cancellationToken);

        foreach (var course in publishedCourses)
        {
            var slug = !string.IsNullOrWhiteSpace(course.Slug) ? course.Slug : Slugify(course.Title, course.Id);
            urlset.Add(CreateUrlElement(
                ns,
                $"{normalizedBaseUrl}/courses/{Uri.EscapeDataString(slug)}",
                course.LastMod.ToString("yyyy-MM-dd"),
                "weekly",
                "0.8"));
        }

        var instructorIds = publishedCourses.Select(c => c.InstructorId).Distinct().ToList();
        if (instructorIds.Count > 0)
        {
            var instructors = await _context.Users
                .AsNoTracking()
                .Where(u => instructorIds.Contains(u.Id) && !u.IsDeleted && (u.Role == UserRole.Instructor || u.Role == UserRole.Admin))
                .Select(u => new { u.Id, u.FullName, LastMod = u.UpdatedAt ?? u.CreatedAt })
                .ToListAsync(cancellationToken);

            foreach (var inst in instructors)
            {
                var slug = Slugify(inst.FullName, inst.Id);
                urlset.Add(CreateUrlElement(
                    ns,
                    $"{normalizedBaseUrl}/instructor/{Uri.EscapeDataString(slug)}",
                    inst.LastMod.ToString("yyyy-MM-dd"),
                    "monthly",
                    "0.6"));
            }
        }

        var includedBlogSlugs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var blogSetting = await _context.SiteSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "BlogPostsJson", cancellationToken);

        if (blogSetting != null && !string.IsNullOrWhiteSpace(blogSetting.Value))
        {
            try
            {
                using var doc = JsonDocument.Parse(blogSetting.Value);
                if (doc.RootElement.ValueKind == JsonValueKind.Array)
                {
                    foreach (var item in doc.RootElement.EnumerateArray())
                    {
                        var slug = item.TryGetProperty("slug", out var slugEl) ? slugEl.GetString() : null;
                        if (string.IsNullOrWhiteSpace(slug)) continue;
                        var isPublished = !item.TryGetProperty("isPublished", out var pubEl) || pubEl.GetBoolean();
                        if (!isPublished) continue;

                        var cleanSlug = slug.Trim();
                        if (includedBlogSlugs.Add(cleanSlug))
                        {
                            urlset.Add(CreateUrlElement(
                                ns,
                                $"{normalizedBaseUrl}/blog/{Uri.EscapeDataString(cleanSlug)}",
                                today,
                                "monthly",
                                "0.7"));
                        }
                    }
                }
            }
            catch
            {
                // Ignore malformed optional CMS JSON
            }
        }

        foreach (var slug in DefaultBlogSlugs)
        {
            if (includedBlogSlugs.Add(slug))
            {
                urlset.Add(CreateUrlElement(
                    ns,
                    $"{normalizedBaseUrl}/blog/{Uri.EscapeDataString(slug)}",
                    today,
                    "monthly",
                    "0.7"));
            }
        }

        var xmlDoc = new XDocument(new XDeclaration("1.0", "utf-8", null), urlset);
        return xmlDoc.ToString();
    }

    private static XElement CreateUrlElement(XNamespace ns, string loc, string lastMod, string changeFreq, string priority)
        => new(
            ns + "url",
            new XElement(ns + "loc", loc),
            new XElement(ns + "lastmod", lastMod),
            new XElement(ns + "changefreq", changeFreq),
            new XElement(ns + "priority", priority));

    private static string Slugify(string? text, Guid id)
    {
        if (string.IsNullOrWhiteSpace(text))
            return id.ToString("N")[..8];

        var clean = Regex.Replace(text.Trim().ToLowerInvariant(), @"\s+", "-");
        clean = InvalidSlugCharsRegex.Replace(clean, string.Empty);
        clean = MultiHyphenRegex.Replace(clean, "-").Trim('-');
        return string.IsNullOrWhiteSpace(clean) ? id.ToString("N")[..8] : clean;
    }
}
