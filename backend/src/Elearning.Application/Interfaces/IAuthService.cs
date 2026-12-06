using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Service managing user authentication, registration, profile operations, and instructor profiles.
/// </summary>
public interface IAuthService
{
    Task<AuthResponseDto> RegisterAsync(RegisterDto dto, string? deviceId = null, string? userAgent = null, string? ipAddress = null);
    Task<AuthResponseDto> LoginAsync(LoginDto dto, string? deviceId = null, string? userAgent = null, string? ipAddress = null);
    Task<AuthResponseDto> GoogleAuthAsync(GoogleAuthDto dto, string? deviceId = null, string? userAgent = null, string? ipAddress = null);
    Task<UserProfileDto> GetProfileAsync(Guid userId);
    Task<UserProfileDto> UpdateProfileAsync(Guid userId, UpdateProfileDto dto);
    Task<InstructorPublicProfileDto> GetInstructorPublicProfileAsync(string idOrName);
    Task ForgotPasswordAsync(ForgotPasswordDto dto);
    Task ResetPasswordAsync(ResetPasswordDto dto);
    Task<AuthResponseDto> VerifyEmailAsync(VerifyEmailDto dto);
    Task ResendVerificationEmailAsync(ResendVerificationEmailDto dto);
    Task<ReferralValidationDto> ValidateReferralCodeAsync(string code);
    Task<SessionRevokeResponseDto> LogoutAllDevicesAsync(Guid userId, string? keepDeviceId = null, string? ipAddress = null, string? userAgent = null);
    Task<object> ExportUserDataAsync(Guid userId);
    Task DeleteAccountAsync(Guid userId, DeleteAccountDto dto);
}
