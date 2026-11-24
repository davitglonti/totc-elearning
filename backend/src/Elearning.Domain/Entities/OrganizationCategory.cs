namespace Elearning.Domain.Entities;

/// <summary>
/// Join entity linking a B2B organization to a licensed course category/direction when AccessType is SelectedCategories.
/// </summary>
public class OrganizationCategory
{
    public Guid OrganizationId { get; set; }
    public Organization? Organization { get; set; }

    public Guid CategoryId { get; set; }
    public Category? Category { get; set; }
}
