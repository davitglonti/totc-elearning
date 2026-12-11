namespace Elearning.Application.Interfaces;

/// <summary>
/// Service interface for sending transactional emails (e.g., password reset, notifications).
/// </summary>
public interface IEmailService
{
    /// <summary>
    /// Sends a password reset email containing a secure one-time reset link.
    /// </summary>
    /// <param name="toEmail">Recipient's email address.</param>
    /// <param name="resetToken">The raw, unhashed 32-byte cryptographic token.</param>
    /// <param name="recipientName">The recipient's full name for personalization.</param>
    Task SendPasswordResetEmailAsync(string toEmail, string resetToken, string recipientName);

    /// <summary>
    /// Sends a B2B corporate organization invitation email with an activation link.
    /// </summary>
    /// <param name="toEmail">Invited recipient's email address.</param>
    /// <param name="organizationName">Name of the inviting organization.</param>
    /// <param name="inviteToken">Raw 32-byte cryptographic invite token.</param>
    /// <param name="roleLabel">Assigned organization role label (e.g., OrgAdmin or Employee).</param>
    Task SendOrganizationInviteEmailAsync(string toEmail, string organizationName, string inviteToken, string roleLabel);

    /// <summary>
    /// Sends an email address verification link upon new user registration.
    /// </summary>
    /// <param name="toEmail">Recipient's email address.</param>
    /// <param name="verificationToken">The raw, unhashed 32-byte cryptographic token.</param>
    /// <param name="recipientName">The recipient's full name for personalization.</param>
    Task SendEmailVerificationAsync(string toEmail, string verificationToken, string recipientName);

    /// <summary>
    /// Sends an administrator platform announcement email to a user.
    /// </summary>
    Task SendBroadcastEmailAsync(string toEmail, string recipientName, string subject, string messageBody);
}
