using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Dedicated administrator management endpoints for system telemetry,
/// user roles, course catalog moderation, and financial records.
/// </summary>
[Authorize(Roles = "Admin")]
[Route("api/admin")]
public class AdminController : BaseApiController
{
    private readonly IAdminService _adminService;
    private readonly IBunnyStreamService _bunnyService;
    private readonly IWatchTimeService _watchTimeService;
    private readonly IRefundService _refundService;
    private readonly IDeviceSecurityService? _deviceSecurityService;

    public AdminController(
        IAdminService adminService,
        IBunnyStreamService bunnyService,
        IWatchTimeService watchTimeService,
        IRefundService refundService,
        IDeviceSecurityService? deviceSecurityService = null)
    {
        _adminService = adminService;
        _bunnyService = bunnyService;
        _watchTimeService = watchTimeService;
        _refundService = refundService;
        _deviceSecurityService = deviceSecurityService;
    }

    /// <summary>
    /// Retrieve real-time operational statistics and system health telemetry.
    /// </summary>
    [HttpGet("stats")]
    [ProducesResponseType(typeof(AdminStatsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStats()
    {
        var stats = await _adminService.GetStatsAsync();
        return Ok(stats);
    }

    /// <summary>
    /// Retrieve full list of platform users with roles and enrollment counts.
    /// </summary>
    [HttpGet("users")]
    [ProducesResponseType(typeof(List<AdminUserListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetUsers()
    {
        var users = await _adminService.GetUsersAsync();
        return Ok(users);
    }

    /// <summary>
    /// Retrieve platform-wide watch time telemetry, top watched courses, and instructor payout distributions.
    /// </summary>
    [HttpGet("watch-time/overview")]
    [ProducesResponseType(typeof(AdminWatchTimeAnalyticsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetWatchTimeOverview(
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null)
    {
        var analytics = await _watchTimeService.GetAdminWatchTimeAnalyticsAsync(fromDate, toDate);
        return Ok(analytics);
    }

    /// <summary>
    /// Provision a new instructor account directly from the admin panel (Administrator only).
    /// </summary>
    [HttpPost("instructors")]
    [Authorize(Roles = "Admin")]
    [ProducesResponseType(typeof(AdminUserListItemDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateInstructor([FromBody] CreateInstructorDto dto)
    {
        try
        {
            var created = await _adminService.CreateInstructorAsync(dto);
            return StatusCode(StatusCodes.Status201Created, created);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Update a user's platform authorization role.
    /// </summary>
    [HttpPut("users/{id:guid}/role")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UpdateUserRole(Guid id, [FromBody] UpdateUserRoleDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            await _adminService.UpdateUserRoleAsync(id, dto.Role, CurrentUserId.Value);
            return Ok(new { message = $"User role updated to {dto.Role} successfully.", userId = id, role = dto.Role });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Delete a platform user account (protected against self-deletion; soft-deleted).
    /// </summary>
    [HttpDelete("users/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteUser(Guid id)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            await _adminService.DeleteUserAsync(id, CurrentUserId.Value);
            return Ok(new { message = "User deleted successfully." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve full course catalog for administrator inspection and publishing control.
    /// </summary>
    [HttpGet("courses")]
    [ProducesResponseType(typeof(List<AdminCourseListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCourses()
    {
        var courses = await _adminService.GetCoursesAsync();
        return Ok(courses);
    }

    /// <summary>
    /// Retrieve complete curriculum of a course for administrator audit and review.
    /// </summary>
    [HttpGet("courses/{id:guid}/review")]
    [ProducesResponseType(typeof(AdminCourseReviewDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCourseReview(Guid id)
    {
        var reviewDto = await _adminService.GetCourseReviewAsync(id);
        if (reviewDto == null) return NotFound(new { message = "Course not found." });

        return Ok(reviewDto);
    }

    /// <summary>
    /// Approve an instructor's pending course and publish it live to the LMS catalog.
    /// </summary>
    [HttpPut("courses/{id:guid}/approve")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ApproveCourse(Guid id)
    {
        try
        {
            await _adminService.ApproveCourseAsync(id);
            return Ok(new 
            { 
                message = "Course approved and successfully published to the UnarAi catalog!", 
                courseId = id, 
                approvalStatus = "Approved", 
                isPublished = true 
            });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Reject an instructor's course and request curriculum revisions.
    /// </summary>
    [HttpPut("courses/{id:guid}/reject")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RejectCourse(Guid id, [FromBody] RejectCourseDto dto)
    {
        try
        {
            await _adminService.RejectCourseAsync(id, dto.Reason);
            return Ok(new 
            { 
                message = "Course returned to instructor with change request.", 
                courseId = id, 
                approvalStatus = "Rejected", 
                rejectionReason = dto.Reason 
            });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Toggle course publish/unpublish visibility state.
    /// </summary>
    [HttpPut("courses/{id:guid}/toggle-publish")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ToggleCoursePublish(Guid id)
    {
        try
        {
            var isPublished = await _adminService.ToggleCoursePublishAsync(id);
            return Ok(new { message = $"Course is now {(isPublished ? "Published" : "Hidden (Draft)")}.", courseId = id, isPublished });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Toggle course popular / pinned-to-top priority in the public catalog.
    /// </summary>
    [HttpPut("courses/{id:guid}/toggle-popular")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ToggleCoursePopular(Guid id)
    {
        try
        {
            var isPopular = await _adminService.ToggleCoursePopularAsync(id);
            return Ok(new { message = $"Course popular priority is now {(isPopular ? "Enabled (Pinned to Catalog Top)" : "Standard")}.", courseId = id, isPopular });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Update admin-controlled SEO metadata (Slug, Meta Title, Meta Description, Keywords, NoIndex) for a course.
    /// </summary>
    [HttpPut("courses/{id:guid}/seo")]
    [ProducesResponseType(typeof(AdminCourseSeoResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateCourseSeo(Guid id, [FromBody] UpdateCourseSeoDto dto)
    {
        try
        {
            var result = await _adminService.UpdateCourseSeoAsync(id, dto);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Reject an instructor's course deletion request (keeps the course in catalog).
    /// </summary>
    [HttpPost("courses/{id:guid}/reject-deletion")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RejectCourseDeletionRequest(Guid id)
    {
        try
        {
            await _adminService.RejectCourseDeletionRequestAsync(id);
            return Ok(new { message = "კურსის წაშლის მოთხოვნა უარყოფილია." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Soft delete course from catalog.
    /// </summary>
    [HttpDelete("courses/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteCourse(Guid id)
    {
        try
        {
            await _adminService.DeleteCourseAsync(id);
            return Ok(new { message = "Course deleted successfully." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve full history of financial orders, checkout transactions, and subscriptions.
    /// </summary>
    [HttpGet("orders")]
    [ProducesResponseType(typeof(List<AdminOrderListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOrders()
    {
        var orders = await _adminService.GetOrdersAsync();
        return Ok(orders);
    }

    /// <summary>
    /// Approve or reject a student refund request on an order.
    /// </summary>
    [HttpPost("orders/{orderId:guid}/refund")]
    [ProducesResponseType(typeof(ProcessRefundResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ProcessOrderRefund(Guid orderId, [FromBody] ProcessRefundDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (dto == null) return BadRequest(new { message = "Request body is required." });

        try
        {
            var result = await _refundService.ProcessRefundAsync(CurrentUserId.Value, orderId, dto);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve current Bunny Stream Video CDN settings with masked secret API key.
    /// </summary>
    [HttpGet("bunny-stream")]
    public IActionResult GetBunnyStreamSettings()
    {
        var config = _bunnyService.GetConfig();
        var safeConfig = new BunnyConfigDto
        {
            LibraryId = config.LibraryId,
            CdnHostname = config.CdnHostname,
            ApiKey = MaskApiKey(config.ApiKey)
        };
        return Ok(safeConfig);
    }

    /// <summary>
    /// Update Bunny Stream Video CDN settings.
    /// </summary>
    [HttpPut("bunny-stream")]
    public IActionResult UpdateBunnyStreamSettings([FromBody] BunnyConfigDto dto)
    {
        var current = _bunnyService.GetConfig();
        if (string.IsNullOrWhiteSpace(dto.ApiKey) || dto.ApiKey.Contains("****") || dto.ApiKey.Contains("*****"))
        {
            dto.ApiKey = current.ApiKey;
        }

        _bunnyService.UpdateConfig(dto);
        var updated = _bunnyService.GetConfig();
        return Ok(new 
        { 
            message = "Bunny Stream configuration updated successfully.", 
            config = new BunnyConfigDto
            {
                LibraryId = updated.LibraryId,
                CdnHostname = updated.CdnHostname,
                ApiKey = MaskApiKey(updated.ApiKey)
            } 
        });
    }

    private static string MaskApiKey(string? apiKey)
    {
        if (string.IsNullOrWhiteSpace(apiKey)) return string.Empty;
        var trimmed = apiKey.Trim();
        if (trimmed.Length <= 8) return "********";
        return $"{trimmed[..4]}****{trimmed[^4..]}";
    }

    /// <summary>
    /// Test live connection to Bunny Stream Video Library API.
    /// </summary>
    [HttpPost("bunny-stream/test")]
    public async Task<IActionResult> TestBunnyStreamConnection()
    {
        var result = await _bunnyService.TestConnectionAsync();
        return Ok(new
        {
            success = result.Success,
            message = result.Message,
            totalVideos = result.TotalVideos
        });
    }

    /// <summary>
    /// Anti-account-sharing security risk overview (concurrent playback blocks, device limit hits, unique IPs).
    /// </summary>
    [HttpGet("security/overview")]
    [ProducesResponseType(typeof(AdminSecurityOverviewDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSecurityOverview()
    {
        if (_deviceSecurityService == null)
            return Ok(new AdminSecurityOverviewDto());

        var overview = await _deviceSecurityService.GetAdminSecurityOverviewAsync();
        return Ok(overview);
    }

    /// <summary>
    /// Inspect bound devices and recent security events for a specific user account.
    /// </summary>
    [HttpGet("security/users/{userId:guid}")]
    [ProducesResponseType(typeof(AdminUserSecurityDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetUserSecurityDetail(Guid userId)
    {
        if (_deviceSecurityService == null)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Security service unavailable." });

        try
        {
            var detail = await _deviceSecurityService.GetAdminUserSecurityDetailAsync(userId);
            return Ok(detail);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Force-revoke all sessions and bound devices for a specific user.
    /// </summary>
    [HttpPost("security/users/{userId:guid}/revoke-sessions")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RevokeUserSessions(Guid userId)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (_deviceSecurityService == null)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Security service unavailable." });

        try
        {
            await _deviceSecurityService.RevokeAllUserSessionsByAdminAsync(userId, CurrentUserId.Value);
            return Ok(new { success = true, message = "მომხმარებლის ყველა სესია და მოწყობილობა გაუქმდა." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Suspend or unsuspend a user account flagged for suspicious account sharing.
    /// </summary>
    [HttpPut("security/users/{userId:guid}/suspend")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetUserSuspension(Guid userId, [FromBody] SuspendUserRequestDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (_deviceSecurityService == null)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Security service unavailable." });

        try
        {
            await _deviceSecurityService.SetUserSuspensionAsync(userId, dto.Suspend, dto.Reason, CurrentUserId.Value);
            return Ok(new
            {
                success = true,
                suspended = dto.Suspend,
                message = dto.Suspend ? "ანგარიში დროებით დაიბლოკა." : "ანგარიში განიბლოკა."
            });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve issued certificates registry for administrative lookup and optional revocation.
    /// </summary>
    [HttpGet("certificates")]
    [ProducesResponseType(typeof(List<AdminCertificateItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCertificates([FromQuery] string? search = null)
    {
        var items = await _adminService.GetCertificatesAsync(search);
        return Ok(items);
    }

    /// <summary>
    /// Revoke (soft-delete) an issued certificate.
    /// </summary>
    [HttpDelete("certificates/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RevokeCertificate(Guid id)
    {
        try
        {
            await _adminService.RevokeCertificateAsync(id);
            return Ok(new { success = true, message = "სერტიფიკატი გაუქმდა." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve course reviews for moderation.
    /// </summary>
    [HttpGet("reviews")]
    [ProducesResponseType(typeof(List<AdminReviewItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetReviews([FromQuery] string? search = null)
    {
        var items = await _adminService.GetReviewsAsync(search);
        return Ok(items);
    }

    /// <summary>
    /// Remove an abusive or spam review.
    /// </summary>
    [HttpDelete("reviews/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteReview(Guid id)
    {
        try
        {
            await _adminService.DeleteReviewAsync(id);
            return Ok(new { success = true, message = "შეფასება წაიშალა." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Send a 1-click platform notification and/or email broadcast to a selected audience.
    /// </summary>
    [HttpPost("broadcast")]
    [ProducesResponseType(typeof(AdminBroadcastResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SendBroadcast([FromBody] AdminBroadcastRequestDto dto)
    {
        try
        {
            var result = await _adminService.SendBroadcastAsync(dto);
            return Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Upload a public branding/blog image or favicon asset directly from Admin Panel.
    /// </summary>
    [HttpPost("media/upload")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 20 * 1024 * 1024)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UploadAdminAsset(
        IFormFile file,
        [FromServices] IMediaService mediaService)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { message = "ფაილი არ არის არჩეული." });

        if (file.Length > 20 * 1024 * 1024)
            return BadRequest(new { message = "ფაილის ზომა არ უნდა აღემატებოდეს 20 MB-ს." });

        try
        {
            using var stream = file.OpenReadStream();
            var url = await mediaService.UploadFileAsync(stream, file.FileName, file.ContentType, isPublic: true);
            return Ok(new { url });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
