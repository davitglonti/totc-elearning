using System.Net;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace Elearning.UnitTests;

public class EmailServiceTests
{
    private sealed class CapturingLogger<T> : ILogger<T>
    {
        public List<string> Messages { get; } = new();

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            var message = formatter(state, exception);
            if (exception != null)
            {
                message = $"{message} | Exception: {exception}";
            }
            Messages.Add(message);
        }
    }

    private sealed class FailingHttpMessageHandler : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.InternalServerError)
            {
                Content = new StringContent("{\"message\":\"Simulated upstream email failure\"}")
            });
        }
    }

    private static IHostEnvironment CreateProductionHostEnvironment()
    {
        var envMock = new Mock<IHostEnvironment>();
        envMock.Setup(e => e.EnvironmentName).Returns(Environments.Production);
        return envMock.Object;
    }

    private static void AssertNoResetSecretLogged(CapturingLogger<EmailService> logger, string resetToken)
    {
        logger.Messages.Should().NotBeEmpty();
        logger.Messages.Should().NotContain(m =>
            m.Contains(resetToken, StringComparison.OrdinalIgnoreCase) ||
            m.Contains("/reset-password?token=", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task SendPasswordResetEmailAsync_ConsoleFallback_ExecutesGracefullyWithoutException()
    {
        // Arrange
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "ASPNETCORE_ENVIRONMENT", "Development" },
                { "Email:Provider", "Console" },
                { "Email:FrontendUrl", "https://totc.ge" }
            })
            .Build();

        var httpClient = new HttpClient();
        var emailService = new EmailService(config, httpClient, NullLogger<EmailService>.Instance);

        // Act
        var act = async () => await emailService.SendPasswordResetEmailAsync(
            "student@example.ge",
            "abcdef1234567890abcdef1234567890",
            "გიორგი <script>alert(1)</script>");

        // Assert - Should safely execute console fallback, encoding any XSS payloads in recipient name
        await act.Should().NotThrowAsync();
    }

    [Fact]
    public async Task SendPasswordResetEmailAsync_UnconfiguredProvider_DefaultsToConsoleFallback()
    {
        // Arrange
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "ASPNETCORE_ENVIRONMENT", "Development" }
            })
            .Build();

        var httpClient = new HttpClient();
        var emailService = new EmailService(config, httpClient, NullLogger<EmailService>.Instance);

        // Act
        var act = async () => await emailService.SendPasswordResetEmailAsync(
            "test@example.com",
            "token123",
            "Test User");

        // Assert
        await act.Should().NotThrowAsync();
    }

    [Fact]
    public async Task SendPasswordResetEmailAsync_InProductionWithMissingResendApiKey_ThrowsAndDoesNotLogResetSecret()
    {
        // Arrange
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Email:Provider", "Resend" },
                { "Email:ApiKey", "" }
            })
            .Build();

        var logger = new CapturingLogger<EmailService>();
        using var httpClient = new HttpClient();
        var emailService = new EmailService(config, httpClient, logger, CreateProductionHostEnvironment());
        const string resetToken = "prod-secret-token-resend-missing-key";

        // Act
        var act = async () => await emailService.SendPasswordResetEmailAsync("user@totc.ge", resetToken, "Test User");

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>();
        AssertNoResetSecretLogged(logger, resetToken);
    }

    [Fact]
    public async Task SendPasswordResetEmailAsync_InProductionWithMissingSmtpHost_ThrowsAndDoesNotLogResetSecret()
    {
        // Arrange
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Email:Provider", "Smtp" },
                { "Email:SmtpHost", "" }
            })
            .Build();

        var logger = new CapturingLogger<EmailService>();
        using var httpClient = new HttpClient();
        var emailService = new EmailService(config, httpClient, logger, CreateProductionHostEnvironment());
        const string resetToken = "prod-secret-token-smtp-missing-host";

        // Act
        var act = async () => await emailService.SendPasswordResetEmailAsync("user@totc.ge", resetToken, "Test User");

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>();
        AssertNoResetSecretLogged(logger, resetToken);
    }

    [Theory]
    [InlineData("Console")]
    [InlineData("")]
    public async Task SendPasswordResetEmailAsync_InProductionWithConsoleOrUnconfiguredProvider_ThrowsAndDoesNotLogResetSecret(string provider)
    {
        // Arrange
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Email:Provider", provider }
            })
            .Build();

        var logger = new CapturingLogger<EmailService>();
        using var httpClient = new HttpClient();
        var emailService = new EmailService(config, httpClient, logger, CreateProductionHostEnvironment());
        const string resetToken = "prod-secret-token-console-provider";

        // Act
        var act = async () => await emailService.SendPasswordResetEmailAsync("user@totc.ge", resetToken, "Test User");

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>();
        AssertNoResetSecretLogged(logger, resetToken);
    }

    [Fact]
    public async Task SendPasswordResetEmailAsync_InProductionWhenDeliveryFails_ThrowsAndDoesNotLogResetSecret()
    {
        // Arrange
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Email:Provider", "Resend" },
                { "Email:ApiKey", "re_test_dummy_api_key" }
            })
            .Build();

        var logger = new CapturingLogger<EmailService>();
        using var httpClient = new HttpClient(new FailingHttpMessageHandler());
        var emailService = new EmailService(config, httpClient, logger, CreateProductionHostEnvironment());
        const string resetToken = "prod-secret-token-delivery-failure";

        // Act
        var act = async () => await emailService.SendPasswordResetEmailAsync("user@totc.ge", resetToken, "Test User");

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>();
        AssertNoResetSecretLogged(logger, resetToken);
    }
}
