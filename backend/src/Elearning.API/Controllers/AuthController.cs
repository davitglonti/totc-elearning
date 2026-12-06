using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Elearning.API.Controllers;

/// <summary>
/// Endpoints for student and instructor registration, JWT login, and Google sign-in.
/// Protected against brute-force and credential stuffing via rate limiting.
/// </summary>
[EnableRateLimiting("auth-policy")]
public class AuthController : BaseApiController
{
    private readonly IAuthService _authService;
    private readonly IConfiguration _configuration;

    public AuthController(IAuthService authService, IConfiguration configuration)
    {
        _authService = authService;
        _configuration = configuration;
    }

    /// <summary>
    /// Retrieve public authentication configuration (Google OAuth Client ID, feature flags).
    /// </summary>
    [HttpGet("config")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult GetAuthConfig()
    {
        var googleClientId = _configuration["Google:ClientId"] ?? string.Empty;
        return Ok(new
        {
            googleClientId = googleClientId.Trim(),
            isGoogleAuthEnabled = !string.IsNullOrWhiteSpace(googleClientId)
        });
    }

    /// <summary>
    /// Validate a referral code and return public validation metadata without exposing PII.
    /// </summary>
    [HttpGet("referral/{code}")]
    [ProducesResponseType(typeof(ReferralValidationDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> ValidateReferralCode(string code)
    {
        var result = await _authService.ValidateReferralCodeAsync(code);
        return Ok(result);
    }

    /// <summary>
    /// Register a new student or instructor account.
    /// </summary>
    [HttpPost("register")]
    [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Register([FromBody] RegisterDto dto)
    {
        if (dto.Role == Elearning.Domain.Enums.UserRole.Admin || (int)dto.Role > 1 || (int)dto.Role < 0)
        {
            return BadRequest(new { message = "Direct registration as Administrator is strictly prohibited. Administrator accounts can only be provisioned via database seed or by an existing Administrator from the Admin panel." });
        }

        try
        {
            var (deviceId, userAgent, ipAddress) = Elearning.API.Security.HttpRequestContextHelper.Extract(HttpContext);
            var response = await _authService.RegisterAsync(dto, deviceId, userAgent, ipAddress);
            return Ok(response);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Authenticate user credentials and retrieve a JWT bearer token.
    /// </summary>
    [HttpPost("login")]
    [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Login([FromBody] LoginDto dto)
    {
        try
        {
            var (deviceId, userAgent, ipAddress) = Elearning.API.Security.HttpRequestContextHelper.Extract(HttpContext);
            var response = await _authService.LoginAsync(dto, deviceId, userAgent, ipAddress);
            return Ok(response);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Authenticate or register with verified Google OAuth ID Token (GoogleJsonWebSignature).
    /// </summary>
    [HttpPost("google")]
    [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GoogleAuth([FromBody] GoogleAuthDto dto)
    {
        if (dto.Role == Elearning.Domain.Enums.UserRole.Admin || (int)dto.Role > 1 || (int)dto.Role < 0)
        {
            return BadRequest(new { message = "Direct registration as Administrator is strictly prohibited." });
        }

        try
        {
            var (deviceId, userAgent, ipAddress) = Elearning.API.Security.HttpRequestContextHelper.Extract(HttpContext);
            var response = await _authService.GoogleAuthAsync(dto, deviceId, userAgent, ipAddress);
            return Ok(response);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception)
        {
            return BadRequest(new { message = "Google-ით ავტორიზაცია ვერ განხორციელდა. გთხოვთ სცადოთ ხელახლა." });
        }
    }

    /// <summary>
    /// Request a password reset email. Anti-enumeration: returns 200 OK regardless of user existence.
    /// </summary>
    [HttpPost("forgot-password")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordDto dto)
    {
        await _authService.ForgotPasswordAsync(dto);
        return Ok(new { message = "თუ ელ-ფოსტა რეგისტრირებულია, აღდგენის ბმული გაგზავნილია." });
    }

    /// <summary>
    /// Reset password using a valid, unexpired one-time cryptographic token.
    /// </summary>
    [HttpPost("reset-password")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordDto dto)
    {
        try
        {
            await _authService.ResetPasswordAsync(dto);
            return Ok(new { message = "პაროლი წარმატებით შეიცვალა." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Verify a newly registered user's email address using the one-time token and return a JWT session.
    /// </summary>
    [HttpPost("verify-email")]
    [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailDto dto)
    {
        try
        {
            var response = await _authService.VerifyEmailAsync(dto);
            return Ok(response);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Resend an email verification link. Anti-enumeration: always returns 200 OK.
    /// </summary>
    [HttpPost("resend-verification")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ResendVerification([FromBody] ResendVerificationEmailDto dto)
    {
        await _authService.ResendVerificationEmailAsync(dto);
        return Ok(new { message = "თუ ელ-ფოსტა რეგისტრირებულია და ჯერ არ არის დადასტურებული, ახალი ბმული გაგზავნილია." });
    }
}
