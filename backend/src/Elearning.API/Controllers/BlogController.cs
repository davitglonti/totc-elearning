using Elearning.Domain.Entities;
using Elearning.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Elearning.API.Controllers;

/// <summary>
/// Endpoints for real database-backed blog article likes (authenticated users only for liking).
/// </summary>
public class BlogController : BaseApiController
{
    private readonly ElearningDbContext _context;

    public BlogController(ElearningDbContext context)
    {
        _context = context;
    }

    private static string NormalizeSlug(string slug) =>
        (slug ?? string.Empty).Trim().ToLowerInvariant();

    /// <summary>
    /// Returns real like counts per blog slug and slugs liked by the current user (if authenticated).
    /// </summary>
    [HttpGet("likes")]
    [AllowAnonymous]
    public async Task<IActionResult> GetAllLikesSummary()
    {
        var counts = await _context.BlogPostLikes
            .AsNoTracking()
            .GroupBy(b => b.PostSlug)
            .Select(g => new { Slug = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Slug, x => x.Count);

        var likedSlugs = new List<string>();
        if (CurrentUserId.HasValue)
        {
            likedSlugs = await _context.BlogPostLikes
                .AsNoTracking()
                .Where(b => b.UserId == CurrentUserId.Value)
                .Select(b => b.PostSlug)
                .ToListAsync();
        }

        return Ok(new { counts, likedSlugs });
    }

    /// <summary>
    /// Returns real like count and whether the current authenticated user liked this article.
    /// </summary>
    [HttpGet("{slug}/likes")]
    [AllowAnonymous]
    public async Task<IActionResult> GetPostLikes(string slug)
    {
        var normalizedSlug = NormalizeSlug(slug);
        if (string.IsNullOrEmpty(normalizedSlug) || normalizedSlug.Length > 180)
        {
            return BadRequest(new { message = "სტატიის იდენტიფიკატორი არასწორია." });
        }

        var likesCount = await _context.BlogPostLikes
            .AsNoTracking()
            .CountAsync(b => b.PostSlug == normalizedSlug);

        var liked = false;
        if (CurrentUserId.HasValue)
        {
            liked = await _context.BlogPostLikes
                .AsNoTracking()
                .AnyAsync(b => b.PostSlug == normalizedSlug && b.UserId == CurrentUserId.Value);
        }

        return Ok(new { slug = normalizedSlug, likesCount, liked });
    }

    /// <summary>
    /// Toggles a real like on a blog article (registered users only).
    /// </summary>
    [HttpPost("{slug}/like")]
    [Authorize]
    public async Task<IActionResult> ToggleLike(string slug)
    {
        if (!CurrentUserId.HasValue)
        {
            return Unauthorized(new { message = "სტატიის მოსაწონებლად გაიარეთ ავტორიზაცია." });
        }

        var normalizedSlug = NormalizeSlug(slug);
        if (string.IsNullOrEmpty(normalizedSlug) || normalizedSlug.Length > 180)
        {
            return BadRequest(new { message = "სტატიის იდენტიფიკატორი არასწორია." });
        }

        var userId = CurrentUserId.Value;

        // Ignore global soft-delete filter when toggling so a previously unliked row can be cleanly restored or toggled
        var existing = await _context.BlogPostLikes
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(b => b.PostSlug == normalizedSlug && b.UserId == userId);

        bool liked;
        if (existing == null)
        {
            _context.BlogPostLikes.Add(new BlogPostLike
            {
                PostSlug = normalizedSlug,
                UserId = userId
            });
            liked = true;
        }
        else if (existing.IsDeleted)
        {
            existing.IsDeleted = false;
            existing.DeletedAt = null;
            liked = true;
        }
        else
        {
            existing.IsDeleted = true;
            existing.DeletedAt = DateTime.UtcNow;
            liked = false;
        }

        await _context.SaveChangesAsync();

        var likesCount = await _context.BlogPostLikes
            .AsNoTracking()
            .CountAsync(b => b.PostSlug == normalizedSlug);

        return Ok(new { slug = normalizedSlug, likesCount, liked });
    }
}
