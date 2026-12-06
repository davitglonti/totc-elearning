using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Endpoints for inspecting and managing user profiles and public instructor bios.
/// </summary>
[Authorize]
public class UsersController : BaseApiController
{
    private readonly IAuthService _authService;
    private readonly IMediaService? _mediaService;
    private readonly IDeviceSecurityService? _deviceSecurityService;

    public UsersController(
        IAuthService authService,
        IMediaService? mediaService = null,
        IDeviceSecurityService? deviceSecurityService = null)
    {
        _authService = authService;
        _mediaService = mediaService;
        _deviceSecurityService = deviceSecurityService;
    }

    /// <summary>
    /// Retrieve the current authenticated user profile.
    /// </summary>
    [HttpGet("profile")]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetProfile()
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        var profile = await _authService.GetProfileAsync(CurrentUserId.Value);
        return Ok(profile);
    }

    /// <summary>
    /// Update profile bio, avatar image URL, learning goals/preferences, or password.
    /// </summary>
    [HttpPut("profile")]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            var updated = await _authService.UpdateProfileAsync(CurrentUserId.Value, dto);
            return Ok(updated);
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Upload a new profile avatar image (JPG, PNG, WEBP, GIF, max 5 MB).
    /// </summary>
    [HttpPost("avatar")]
    [RequestSizeLimit(5 * 1024 * 1024)]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UploadAvatar(IFormFile file)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (_mediaService == null) return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Media service is unavailable." });

        if (file == null || file.Length == 0)
        {
            return BadRequest(new { message = "გთხოვთ აირჩიოთ სურათი." });
        }

        if (file.Length > 5 * 1024 * 1024)
        {
            return BadRequest(new { message = "სურათის ზომა არ უნდა აღემატებოდეს 5 MB-ს." });
        }

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        var allowed = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".webp", ".gif" };
        if (string.IsNullOrWhiteSpace(ext) || !allowed.Contains(ext))
        {
            return BadRequest(new { message = "დაშვებულია მხოლოდ JPG, PNG, WEBP ან GIF ფორმატი." });
        }

        try
        {
            using var stream = file.OpenReadStream();
            var url = await _mediaService.UploadFileAsync(stream, file.FileName, file.ContentType, isPublic: true);
            var updated = await _authService.UpdateProfileAsync(CurrentUserId.Value, new UpdateProfileDto
            {
                AvatarUrl = url
            });
            return Ok(updated);
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve public instructor bio, qualifications, and authored courses.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("instructors/{idOrName}")]
    [ProducesResponseType(typeof(InstructorPublicProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetInstructorPublicProfile(string idOrName)
    {
        try
        {
            var profile = await _authService.GetInstructorPublicProfileAsync(idOrName);
            return Ok(profile);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// List active/bound devices for the authenticated user (up to 4 allowed devices).
    /// </summary>
    [HttpGet("devices")]
    [ProducesResponseType(typeof(UserDevicesOverviewDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyDevices()
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (_deviceSecurityService == null)
        {
            return Ok(new UserDevicesOverviewDto { MaxDevices = 4, ActiveCount = 0, Devices = new() });
        }

        var (deviceId, _, _) = Elearning.API.Security.HttpRequestContextHelper.Extract(HttpContext);
        var overview = await _deviceSecurityService.GetUserDevicesAsync(CurrentUserId.Value, deviceId);
        return Ok(overview);
    }

    /// <summary>
    /// Revoke and unbind a specific device from the user's account, freeing one of the 4 device slots.
    /// </summary>
    [HttpDelete("devices/{deviceRecordId:guid}")]
    [ProducesResponseType(typeof(UserDevicesOverviewDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RevokeDevice(Guid deviceRecordId)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (_deviceSecurityService == null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Device security service is unavailable." });
        }

        try
        {
            var (currentDeviceId, _, _) = Elearning.API.Security.HttpRequestContextHelper.Extract(HttpContext);
            var updated = await _deviceSecurityService.RevokeUserDeviceAsync(CurrentUserId.Value, deviceRecordId, currentDeviceId);
            return Ok(updated);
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
    /// Revoke all other active sessions by rotating the user's TokenVersion and issuing a fresh token for the current device.
    /// </summary>
    [HttpPost("logout-all")]
    [ProducesResponseType(typeof(SessionRevokeResponseDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> LogoutAllDevices()
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            var (deviceId, userAgent, ipAddress) = Elearning.API.Security.HttpRequestContextHelper.Extract(HttpContext);
            var res = await _authService.LogoutAllDevicesAsync(CurrentUserId.Value, deviceId, ipAddress, userAgent);
            return Ok(res);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Export the authenticated user's profile, enrollments, certificates, orders, and saved cards as JSON.
    /// </summary>
    [HttpGet("export-data")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ExportMyData()
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            var data = await _authService.ExportUserDataAsync(CurrentUserId.Value);
            return Ok(data);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Soft-delete and anonymize the authenticated user's account after explicit email confirmation.
    /// </summary>
    [HttpDelete("account")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> DeleteAccount([FromBody] DeleteAccountDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            await _authService.DeleteAccountAsync(CurrentUserId.Value, dto);
            return Ok(new { success = true, message = "თქვენი ანგარიში წარმატებით წაიშალა." });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is InvalidOperationException or ArgumentException)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
