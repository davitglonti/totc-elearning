using System.Net;
using System.Net.Http.Headers;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using Elearning.Application.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Service providing transactional email delivery supporting Resend, SMTP, and Console fallback modes.
/// </summary>
public class EmailService : IEmailService
{
    private readonly IConfiguration _configuration;
    private readonly HttpClient _httpClient;
    private readonly ILogger<EmailService> _logger;
    private readonly IHostEnvironment? _hostEnvironment;

    public EmailService(
        IConfiguration configuration,
        HttpClient httpClient,
        ILogger<EmailService> logger,
        IHostEnvironment? hostEnvironment = null)
    {
        _configuration = configuration;
        _httpClient = httpClient;
        _logger = logger;
        _hostEnvironment = hostEnvironment;
    }

    private bool IsDevelopmentEnvironment()
    {
        return _hostEnvironment != null
            ? _hostEnvironment.IsDevelopment()
            : string.Equals(
                _configuration["ASPNETCORE_ENVIRONMENT"]
                ?? _configuration["Environment"]
                ?? Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT"),
                Environments.Development,
                StringComparison.OrdinalIgnoreCase);
    }

    public async Task SendPasswordResetEmailAsync(string toEmail, string resetToken, string recipientName)
    {
        var frontendUrl = ResolveFrontendUrl();
        var resetUrl = $"{frontendUrl.TrimEnd('/')}/reset-password?token={Uri.EscapeDataString(resetToken)}";
        var safeRecipientName = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(recipientName) ? "მომხმარებელო" : recipientName);
        var subject = "პაროლის აღდგენა - UnarAi";
        var htmlBody = GeneratePasswordResetEmailTemplate(safeRecipientName, resetUrl);

        await SendTransactionalEmailAsync(
            emailKind: "password reset",
            toEmail: toEmail,
            recipientLabel: recipientName,
            subject: subject,
            htmlBody: htmlBody,
            actionUrl: resetUrl,
            actionLabel: "Reset Link",
            expiryNote: "30 minutes from generation");
    }

    public async Task SendOrganizationInviteEmailAsync(string toEmail, string organizationName, string inviteToken, string roleLabel)
    {
        var frontendUrl = ResolveFrontendUrl();
        var inviteUrl = $"{frontendUrl.TrimEnd('/')}/invite?token={Uri.EscapeDataString(inviteToken)}";
        var cleanOrgName = (organizationName ?? string.Empty).Replace("\r", string.Empty).Replace("\n", string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(cleanOrgName))
        {
            cleanOrgName = "UnarAi Organization";
        }

        var safeOrgName = WebUtility.HtmlEncode(cleanOrgName);
        var normalizedRole = string.Equals(roleLabel?.Trim(), "OrgAdmin", StringComparison.OrdinalIgnoreCase)
            ? "OrgAdmin"
            : "Employee";
        var roleDisplayKa = normalizedRole == "OrgAdmin"
            ? "HR / ორგანიზაციის ადმინისტრატორი (OrgAdmin)"
            : "თანამშრომელი / მოსწავლე (Employee)";
        var safeRoleDisplay = WebUtility.HtmlEncode(roleDisplayKa);
        var safeEmail = WebUtility.HtmlEncode(toEmail);

        var subject = $"კორპორატიული მოწვევა - {cleanOrgName} | UnarAi";
        var htmlBody = GenerateOrganizationInviteEmailTemplate(safeOrgName, safeRoleDisplay, safeEmail, inviteUrl, normalizedRole);

        await SendTransactionalEmailAsync(
            emailKind: "organization invite",
            toEmail: toEmail,
            recipientLabel: $"{cleanOrgName} ({normalizedRole})",
            subject: subject,
            htmlBody: htmlBody,
            actionUrl: inviteUrl,
            actionLabel: "Invite Link",
            expiryNote: "7 days from generation");
    }

    public async Task SendEmailVerificationAsync(string toEmail, string verificationToken, string recipientName)
    {
        var frontendUrl = ResolveFrontendUrl();
        var verifyUrl = $"{frontendUrl.TrimEnd('/')}/verify-email?token={Uri.EscapeDataString(verificationToken)}";
        var safeRecipientName = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(recipientName) ? "მომხმარებელო" : recipientName);
        var subject = "დაადასტურეთ თქვენი ელ-ფოსტა - UnarAi";
        var htmlBody = GenerateEmailVerificationTemplate(safeRecipientName, verifyUrl);

        await SendTransactionalEmailAsync(
            emailKind: "email verification",
            toEmail: toEmail,
            recipientLabel: recipientName,
            subject: subject,
            htmlBody: htmlBody,
            actionUrl: verifyUrl,
            actionLabel: "Verify Email Link",
            expiryNote: "24 hours from registration");
    }

    public async Task SendBroadcastEmailAsync(string toEmail, string recipientName, string subject, string messageBody)
    {
        var frontendUrl = ResolveFrontendUrl();
        var cleanSubject = string.IsNullOrWhiteSpace(subject) ? "სიახლე UnarAi-სგან" : subject.Replace("\r", string.Empty).Replace("\n", string.Empty).Trim();
        var safeRecipient = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(recipientName) ? "მომხმარებელო" : recipientName);
        var safeSubject = WebUtility.HtmlEncode(cleanSubject);
        var formattedParagraphs = string.Join("", (messageBody ?? string.Empty)
            .Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries)
            .Select(line => $@"<p style=""color: #475569; font-size: 15px; line-height: 1.65; margin: 0 0 14px;"">{WebUtility.HtmlEncode(line)}</p>"));

        var body = $@"
                <h2 style=""color: #1e293b; font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 16px;"">გამარჯობა, {safeRecipient},</h2>
                {formattedParagraphs}
                <div style=""margin: 28px 0;"">
                    <a href=""{frontendUrl}"" target=""_blank"" style=""background-color: #6c2bff; color: #ffffff; padding: 13px 26px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block; box-shadow: 0 4px 12px rgba(108, 43, 255, 0.25);"">
                        პლატფორმაზე გადასვლა
                    </a>
                </div>
                <p style=""color: #0b0719; font-size: 14px; font-weight: 600; margin-top: 0; margin-bottom: 0;"">
                    UnarAi-ს გუნდი
                </p>";

        var htmlBody = WrapEmailTemplate(safeSubject, "ოფიციალური შეტყობინება", body);

        await SendTransactionalEmailAsync(
            emailKind: "admin broadcast",
            toEmail: toEmail,
            recipientLabel: recipientName,
            subject: $"{cleanSubject} — UnarAi",
            htmlBody: htmlBody,
            actionUrl: frontendUrl,
            actionLabel: "Open Platform",
            expiryNote: "Official announcement");
    }

    private string? GetConfigValue(string colonKey, string doubleUnderscoreKey)
    {
        return (_configuration[colonKey]
            ?? _configuration[doubleUnderscoreKey]
            ?? Environment.GetEnvironmentVariable(doubleUnderscoreKey)
            ?? Environment.GetEnvironmentVariable(colonKey))?.Trim();
    }

    private string ResolveFrontendUrl()
    {
        var frontendUrl = GetConfigValue("Email:FrontendUrl", "Email__FrontendUrl");
        return string.IsNullOrWhiteSpace(frontendUrl) ? "http://localhost:5173" : frontendUrl;
    }

    private string ResolveFromAddress()
    {
        var rawFromAddress = GetConfigValue("Email:FromAddress", "Email__FromAddress");
        var rawFromName = GetConfigValue("Email:FromName", "Email__FromName");
        var displayName = string.IsNullOrWhiteSpace(rawFromName) ? "UnarAi" : rawFromName.Trim();

        if (string.IsNullOrWhiteSpace(rawFromAddress))
        {
            return $"{displayName} <noreply@unarai.com>";
        }

        if (rawFromAddress.Contains('<') && rawFromAddress.Contains('>'))
        {
            return rawFromAddress;
        }

        return $"{displayName} <{rawFromAddress}>";
    }

    private async Task SendTransactionalEmailAsync(
        string emailKind,
        string toEmail,
        string recipientLabel,
        string subject,
        string htmlBody,
        string actionUrl,
        string actionLabel,
        string expiryNote)
    {
        var rawProvider = GetConfigValue("Email:Provider", "Email__Provider");
        var provider = string.IsNullOrWhiteSpace(rawProvider) ? "Console" : rawProvider;
        var apiKey = GetConfigValue("Email:ApiKey", "Email__ApiKey");
        var fromAddress = ResolveFromAddress();

        _logger.LogInformation("[EmailService] Initiating {EmailKind} email delivery to {Email} via provider '{Provider}'", emailKind, toEmail, provider);

        string? smtpHost = null;
        if (provider.Equals("Resend", StringComparison.OrdinalIgnoreCase))
        {
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                HandleUnconfiguredProvider(
                    emailKind, toEmail, recipientLabel, subject, actionUrl, actionLabel, expiryNote, provider,
                    "[EmailService] Resend provider selected but 'Email:ApiKey' is not configured. Falling back to console logging.",
                    "Resend 'Email:ApiKey' is not configured.");
                return;
            }
        }
        else if (provider.Equals("Smtp", StringComparison.OrdinalIgnoreCase))
        {
            smtpHost = GetConfigValue("Email:SmtpHost", "Email__SmtpHost");
            if (string.IsNullOrWhiteSpace(smtpHost))
            {
                HandleUnconfiguredProvider(
                    emailKind, toEmail, recipientLabel, subject, actionUrl, actionLabel, expiryNote, provider,
                    "[EmailService] SMTP provider selected but 'Email:SmtpHost' is not configured. Falling back to console logging.",
                    "SMTP 'Email:SmtpHost' is not configured.");
                return;
            }
        }
        else
        {
            // Console fallback is permitted only in Development
            HandleUnconfiguredProvider(
                emailKind, toEmail, recipientLabel, subject, actionUrl, actionLabel, expiryNote, provider,
                null,
                "Console or unconfigured email provider is not permitted outside Development.");
            return;
        }

        try
        {
            if (provider.Equals("Resend", StringComparison.OrdinalIgnoreCase))
            {
                await SendViaResendAsync(apiKey!, fromAddress, toEmail, subject, htmlBody);
                _logger.LogInformation("[EmailService] {EmailKind} email successfully dispatched via Resend to {Email}", emailKind, toEmail);
                return;
            }

            if (provider.Equals("Smtp", StringComparison.OrdinalIgnoreCase))
            {
                await SendViaSmtpAsync(smtpHost!, fromAddress, toEmail, subject, htmlBody);
                _logger.LogInformation("[EmailService] {EmailKind} email successfully dispatched via SMTP to {Email}", emailKind, toEmail);
                return;
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "[EmailService] Failed to send {EmailKind} email to {Email} via provider {Provider}", emailKind, toEmail, provider);
            if (IsDevelopmentEnvironment())
            {
                // Safe fallback in Development: Log the action link so developer can complete local testing
                LogConsoleFallback(toEmail, recipientLabel, subject, actionUrl, actionLabel, expiryNote);
                return;
            }

            throw new InvalidOperationException($"Failed to send {emailKind} email via provider '{provider}'.", ex);
        }
    }

    private void HandleUnconfiguredProvider(
        string emailKind,
        string toEmail,
        string recipientLabel,
        string subject,
        string actionUrl,
        string actionLabel,
        string expiryNote,
        string provider,
        string? devWarningMessage,
        string prodErrorReason)
    {
        if (IsDevelopmentEnvironment())
        {
            if (!string.IsNullOrEmpty(devWarningMessage))
            {
                _logger.LogWarning("{WarningMessage}", devWarningMessage);
            }

            LogConsoleFallback(toEmail, recipientLabel, subject, actionUrl, actionLabel, expiryNote);
            return;
        }

        _logger.LogError(
            "[EmailService] {EmailKind} email delivery failed for {Email} via provider '{Provider}': {Reason}",
            emailKind, toEmail, provider, prodErrorReason);
        throw new InvalidOperationException($"Email delivery failed for provider '{provider}': {prodErrorReason}");
    }

    private async Task SendViaResendAsync(string apiKey, string fromAddress, string toEmail, string subject, string htmlBody)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

        var payload = new
        {
            from = fromAddress,
            to = new[] { toEmail },
            subject = subject,
            html = htmlBody
        };

        var json = JsonSerializer.Serialize(payload);
        request.Content = new StringContent(json, Encoding.UTF8, "application/json");

        var response = await _httpClient.SendAsync(request);
        if (!response.IsSuccessStatusCode)
        {
            var errorBody = await response.Content.ReadAsStringAsync();
            throw new HttpRequestException($"Resend API rejected request with status {(int)response.StatusCode}: {errorBody}");
        }
    }

    private async Task SendViaSmtpAsync(string smtpHost, string fromAddress, string toEmail, string subject, string htmlBody)
    {
        var portStr = GetConfigValue("Email:SmtpPort", "Email__SmtpPort");
        var port = int.TryParse(portStr, out var p) ? p : 587;
        var smtpUser = GetConfigValue("Email:SmtpUser", "Email__SmtpUser");
        var smtpPassword = GetConfigValue("Email:SmtpPassword", "Email__SmtpPassword");
        var enableSslStr = GetConfigValue("Email:EnableSsl", "Email__EnableSsl");
        var enableSsl = string.IsNullOrWhiteSpace(enableSslStr) || (bool.TryParse(enableSslStr, out var ssl) && ssl);

        using var client = new SmtpClient(smtpHost, port)
        {
            EnableSsl = enableSsl
        };

        if (!string.IsNullOrWhiteSpace(smtpUser))
        {
            client.Credentials = new NetworkCredential(smtpUser, smtpPassword ?? string.Empty);
        }

        var fromMail = MailAddress.TryCreate(fromAddress, out var parsedFrom)
            ? parsedFrom
            : new MailAddress("noreply@unarai.com", "UnarAi");

        using var message = new MailMessage(fromMail, new MailAddress(toEmail))
        {
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true,
            SubjectEncoding = Encoding.UTF8,
            BodyEncoding = Encoding.UTF8
        };

        await client.SendMailAsync(message);
    }

    private void LogConsoleFallback(
        string toEmail,
        string recipientLabel,
        string subject,
        string actionUrl,
        string actionLabel,
        string expiryNote)
    {
        if (!IsDevelopmentEnvironment())
        {
            return;
        }

        _logger.LogInformation(
            "\n================================================================================\n" +
            "[EmailService Dev/Console Fallback]\n" +
            "Recipient: {Email} ({Label})\n" +
            "Subject: {Subject}\n" +
            "{ActionLabel}: {ActionUrl}\n" +
            "Token Expiry: {ExpiryNote}\n" +
            "================================================================================",
            toEmail, recipientLabel, subject, actionLabel, actionUrl, expiryNote);
    }

    private static string GeneratePasswordResetEmailTemplate(string recipientName, string resetUrl)
    {
        var body = $@"
                <h2 style=""color: #1e293b; font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 16px;"">გამარჯობა, {recipientName}!</h2>
                <p style=""color: #475569; font-size: 15px; line-height: 1.6; margin-bottom: 24px;"">
                    მივიღეთ თქვენი ანგარიშის პაროლის აღდგენის მოთხოვნა. პაროლის შესაცვლელად და ახალი პაროლის დასაყენებლად დააჭირეთ ქვემოთ მოცემულ ღილაკს:
                </p>
                <div style=""text-align: center; margin: 32px 0;"">
                    <a href=""{resetUrl}"" target=""_blank"" style=""background-color: #6c2bff; color: #ffffff; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px; display: inline-block; box-shadow: 0 4px 12px rgba(108, 43, 255, 0.28);"">
                        პაროლის შეცვლა
                    </a>
                </div>
                <div style=""background-color: #f3f0ff; border-left: 4px solid #6c2bff; padding: 12px 16px; border-radius: 4px; margin-bottom: 24px;"">
                    <p style=""color: #334155; font-size: 13px; margin: 0; line-height: 1.5;"">
                        ⏰ აღნიშნული ბმული აქტიურია <strong>30 წუთის</strong> განმავლობაში და მისი გამოყენება შესაძლებელია მხოლოდ ერთხელ.
                    </p>
                </div>
                <p style=""color: #64748b; font-size: 13px; line-height: 1.5; margin-bottom: 24px;"">
                    თუ პაროლის აღდგენა თქვენ არ მოგითხოვიათ, გთხოვთ უგულებელყოთ ეს წერილი. თქვენი ანგარიში რჩება სრულიად დაცული.
                </p>
                <hr style=""border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;"">
                <p style=""color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 0; word-break: break-all;"">
                    თუ ღილაკზე დაჭერა ვერ ხერხდება, დააკოპირეთ შემდეგი ბმული თქვენს ბრაუზერში:<br>
                    <a href=""{resetUrl}"" style=""color: #6c2bff; text-decoration: underline;"">{resetUrl}</a>
                </p>";

        return WrapEmailTemplate("პაროლის აღდგენა - UnarAi", "სასწავლო პლატფორმა", body);
    }

    private static string GenerateOrganizationInviteEmailTemplate(
        string safeOrgName,
        string safeRoleDisplay,
        string safeEmail,
        string inviteUrl,
        string normalizedRole)
    {
        var roleDescription = normalizedRole == "OrgAdmin"
            ? "თქვენ მიიღეთ კომპანიის HR ადმინისტრატორის სტატუსი თანამშრომლებისა და ლიცენზირებული ადგილების სამართავად."
            : "თქვენ მოწვეული ხართ კორპორატიული სასწავლო ლიცენზიით სარგებლობისთვის UnarAi პლატფორმაზე.";

        var body = $@"
                <h2 style=""color: #1e293b; font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 14px;"">მოწვევა ორგანიზაციაში: {safeOrgName}</h2>
                <p style=""color: #475569; font-size: 15px; line-height: 1.6; margin-bottom: 20px;"">
                    {roleDescription}
                </p>
                <div style=""background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 24px;"">
                    <p style=""color: #334155; font-size: 13px; margin: 0 0 6px;"">
                        <strong>ორგანიზაცია:</strong> {safeOrgName}
                    </p>
                    <p style=""color: #334155; font-size: 13px; margin: 0 0 6px;"">
                        <strong>როლი:</strong> {safeRoleDisplay}
                    </p>
                    <p style=""color: #334155; font-size: 13px; margin: 0;"">
                        <strong>მოწვეული ელ-ფოსტა:</strong> {safeEmail}
                    </p>
                </div>
                <div style=""text-align: center; margin: 28px 0;"">
                    <a href=""{inviteUrl}"" target=""_blank"" style=""background-color: #6c2bff; color: #ffffff; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px; display: inline-block; box-shadow: 0 4px 12px rgba(108, 43, 255, 0.3);"">
                        მოწვევის მიღება და გააქტიურება
                    </a>
                </div>
                <div style=""background-color: #f3f0ff; border-left: 4px solid #6c2bff; padding: 12px 16px; border-radius: 4px; margin-bottom: 24px;"">
                    <p style=""color: #334155; font-size: 13px; margin: 0; line-height: 1.5;"">
                        ⏰ აღნიშნული მოწვევის ბმული აქტიურია <strong>7 დღის</strong> განმავლობაში. გთხოვთ გაიაროთ რეგისტრაცია ან შეხვიდეთ ანგარიშში მისამართით <strong>{safeEmail}</strong>.
                    </p>
                </div>
                <hr style=""border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;"">
                <p style=""color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 0; word-break: break-all;"">
                    თუ ღილაკზე დაჭერა ვერ ხერხდება, დააკოპირეთ შემდეგი ბმული თქვენს ბრაუზერში:<br>
                    <a href=""{inviteUrl}"" style=""color: #6c2bff; text-decoration: underline;"">{inviteUrl}</a>
                </p>";

        return WrapEmailTemplate($"კორპორატიული მოწვევა - {safeOrgName}", "B2B კორპორატიული სწავლება", body);
    }

    private static string GenerateEmailVerificationTemplate(string recipientName, string verifyUrl)
    {
        var body = $@"
                <h2 style=""color: #1e293b; font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 16px;"">გამარჯობა, {recipientName},</h2>
                <p style=""color: #475569; font-size: 15px; line-height: 1.6; margin-bottom: 24px;"">
                    მადლობა UnarAi-ზე რეგისტრაციისთვის. ანგარიშის გასააქტიურებლად გთხოვთ დაადასტუროთ თქვენი ელ-ფოსტის მისამართი ქვემოთ მოცემულ ღილაკზე დაჭერით:
                </p>
                <div style=""margin: 28px 0;"">
                    <a href=""{verifyUrl}"" target=""_blank"" style=""background-color: #6c2bff; color: #ffffff; padding: 13px 26px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block; box-shadow: 0 4px 12px rgba(108, 43, 255, 0.25);"">
                        ელ-ფოსტის დადასტურება
                    </a>
                </div>
                <p style=""color: #475569; font-size: 14px; line-height: 1.6; margin-bottom: 8px;"">
                    მადლობა,
                </p>
                <p style=""color: #0b0719; font-size: 14px; font-weight: 600; margin-top: 0; margin-bottom: 24px;"">
                    UnarAi-ს გუნდი
                </p>
                <div style=""background-color: #f3f0ff; border-left: 4px solid #6c2bff; padding: 12px 16px; border-radius: 4px; margin-bottom: 20px;"">
                    <p style=""color: #334155; font-size: 13px; margin: 0; line-height: 1.5;"">
                        ⏰ დადასტურების ბმული აქტიურია <strong>24 საათის</strong> განმავლობაში.
                    </p>
                </div>
                <hr style=""border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;"">
                <p style=""color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 0; word-break: break-all;"">
                    თუ ღილაკზე დაჭერა ვერ ხერხდება, დააკოპირეთ შემდეგი ბმული თქვენს ბრაუზერში:<br>
                    <a href=""{verifyUrl}"" style=""color: #6c2bff; text-decoration: underline;"">{verifyUrl}</a>
                </p>";

        return WrapEmailTemplate("დაადასტურეთ თქვენი ელ-ფოსტა", "ელ-ფოსტის დადასტურება", body);
    }

    private static string WrapEmailTemplate(string title, string subtitle, string bodyContentHtml)
    {
        return $@"<!DOCTYPE html>
<html lang=""ka"">
<head>
    <meta charset=""utf-8"">
    <meta name=""viewport"" content=""width=device-width, initial-scale=1.0"">
    <title>{title}</title>
</head>
<body style=""font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px;"">
    <table align=""center"" border=""0"" cellpadding=""0"" cellspacing=""0"" width=""100%"" style=""max-width: 560px; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05); overflow: hidden; border: 1px solid #e2e8f0;"">
        <tr>
            <td style=""background: linear-gradient(135deg, #0b0719 0%, #5218e5 65%, #8b5cf6 100%); padding: 32px 24px; text-align: center;"">
                <h1 style=""color: #ffffff; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.5px;"">UnarAi</h1>
                <p style=""color: #e9d5ff; margin: 6px 0 0; font-size: 14px;"">{subtitle}</p>
            </td>
        </tr>
        <tr>
            <td style=""padding: 32px 28px;"">{bodyContentHtml}
            </td>
        </tr>
        <tr>
            <td style=""background-color: #f8f7fc; padding: 16px 24px; text-align: center; border-top: 1px solid #e5e0f5;"">
                <p style=""color: #7c7592; font-size: 12px; margin: 0;"">
                    &copy; {DateTime.UtcNow.Year} UnarAi. ყველა უფლება დაცულია.
                </p>
            </td>
        </tr>
    </table>
</body>
</html>";
    }
}
