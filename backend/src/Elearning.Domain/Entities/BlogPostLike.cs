using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Tracks a registered user's like on a blog article identified by slug.
/// </summary>
public class BlogPostLike : BaseEntity
{
    public string PostSlug { get; set; } = string.Empty;

    public Guid UserId { get; set; }
    public User? User { get; set; }
}
