using System.Globalization;
using System.Security.Claims;
using Elearning.Application.Interfaces;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Security;

/// <summary>
/// Validates that authenticated JWT claims match the user's current database TokenVersion,
/// active suspension state, and bound device status (max 4 active devices per user).
/// </summary>
public static class JwtTokenValidationHelper
{
    public const string TokenVersionClaimType = "token_version";

    public static async Task<(bool IsValid, string? FailureReason)> ValidateTokenAsync(
        ClaimsPrincipal? principal,
        ElearningDbContext dbContext,
        CancellationToken cancellationToken = default,
        IDeviceSecurityService? deviceSecurityService = null,
        string? deviceId = null,
        string? userAgent = null,
        string? ipAddress = null)
    {
        if (principal == null)
        {
            return (false, "Missing authenticated principal.");
        }

        var userIdClaim = principal.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? principal.FindFirst("nameid")?.Value
            ?? principal.FindFirst("sub")?.Value;
        if (!Guid.TryParse(userIdClaim, out var userId) || userId == Guid.Empty)
        {
            return (false, "Invalid user identifier claim.");
        }

        var versionClaim = principal.FindFirst(TokenVersionClaimType)?.Value;
        if (!int.TryParse(versionClaim, NumberStyles.Integer, CultureInfo.InvariantCulture, out var tokenVersion))
        {
            return (false, "Missing or invalid token version claim.");
        }

        var userState = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.TokenVersion, u.Role, u.IsSuspended, u.SuspensionReason })
            .FirstOrDefaultAsync(cancellationToken);

        if (userState == null)
        {
            return (false, "User account no longer exists or is inactive.");
        }

        if (userState.IsSuspended)
        {
            return (false, DeviceSecurityService.BuildSuspensionMessage(userState.SuspensionReason));
        }

        if (userState.TokenVersion != tokenVersion)
        {
            return (false, "Token has been revoked due to security credentials or role update.");
        }

        var roleClaim = principal.FindFirst(ClaimTypes.Role)?.Value
            ?? principal.FindFirst("role")?.Value;
        if (!string.IsNullOrWhiteSpace(roleClaim)
            && !string.Equals(roleClaim, userState.Role.ToString(), StringComparison.OrdinalIgnoreCase))
        {
            return (false, "Token role claim no longer matches current user role.");
        }

        if (deviceSecurityService != null && !string.IsNullOrWhiteSpace(deviceId))
        {
            var (allowed, deviceFailure) = await deviceSecurityService.ValidateOrTouchAuthenticatedDeviceAsync(
                userId,
                userState.Role == UserRole.Admin,
                deviceId,
                userAgent,
                ipAddress,
                cancellationToken);

            if (!allowed)
            {
                return (false, deviceFailure ?? "Device authorization failed.");
            }
        }

        return (true, null);
    }
}
