using Elearning.Infrastructure.Security;
using FluentAssertions;
using Xunit;

namespace Elearning.UnitTests;

public class DatabaseSecurityTests
{
    private static string? FindRepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null)
        {
            if (File.Exists(Path.Combine(dir.FullName, "docker-compose.yml")))
            {
                return dir.FullName;
            }
            dir = dir.Parent;
        }
        return null;
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void ValidateConnectionString_WhenEmptyOrMissing_ThrowsInvalidOperationException(string? connStr)
    {
        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: true);
        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*missing or empty*");
    }

    [Theory]
    [InlineData("postgres")]
    [InlineData("POSTGRES")]
    [InlineData("password")]
    [InlineData("admin")]
    [InlineData("123456")]
    [InlineData("elearning")]
    [InlineData("totc")]
    [InlineData("changeme")]
    [InlineData("postgres_secure_password_replace_in_prod")]
    [InlineData("replace_with_generated_32char_admin_secret")]
    [InlineData("your_strong_db_password")]
    public void ValidateConnectionString_Production_BlocksDefaultOrPlaceholderPasswords(string weakPassword)
    {
        var connStr = $"Host=postgres;Port=5432;Database=elearning;Username=totc_app;Password={weakPassword}";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: true);
        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*forbidden default, weak, or placeholder password*");
    }

    [Fact]
    public void ValidateConnectionString_Production_BlocksMissingPassword()
    {
        var connStr = "Host=postgres;Port=5432;Database=elearning;Username=totc_app";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: true);
        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*Database password is missing*");
    }

    [Theory]
    [InlineData("Abc123!@#xyz")]
    [InlineData("ShortPwd9!")]
    public void ValidateConnectionString_Production_BlocksShortPasswords(string shortPassword)
    {
        var connStr = $"Host=postgres;Port=5432;Database=elearning;Username=totc_app;Password={shortPassword}";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: true);
        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*too short*");
    }

    [Fact]
    public void ValidateConnectionString_Production_BlocksLowDiversityPassword()
    {
        var connStr = "Host=postgres;Port=5432;Database=elearning;Username=totc_app;Password=aaaaaaaaaaaaaaaa";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: true);
        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*character diversity*");
    }

    [Fact]
    public void ValidateConnectionString_Production_BlocksPasswordMatchingUsername()
    {
        var connStr = "Host=postgres;Port=5432;Database=elearning;Username=totc_app_long_user;Password=totc_app_long_user";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: true);
        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*must not match the database username*");
    }

    [Theory]
    [InlineData("postgres")]
    [InlineData("root")]
    [InlineData("admin")]
    [InlineData("superuser")]
    public void ValidateConnectionString_ProductionRuntime_BlocksDefaultSuperuserUsernames(string forbiddenUser)
    {
        var connStr = $"Host=postgres;Port=5432;Database=elearning;Username={forbiddenUser};Password=V3ry!Str0ng#R4nd0mSecret2026";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(
            connStr,
            isProduction: true,
            requireLeastPrivilegeUsername: true);

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*least-privilege database user*");
    }

    [Fact]
    public void ValidateConnectionString_ProductionMigrationMode_BlocksWeakPasswordEvenWhenUsernameExempted()
    {
        var connStr = "Host=postgres;Port=5432;Database=elearning;Username=postgres;Password=postgres";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(
            connStr,
            isProduction: true,
            requireLeastPrivilegeUsername: false);

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*forbidden default, weak, or placeholder password*");
    }

    [Theory]
    [InlineData("Str0ng!Prod#DbSecret2026")]
    [InlineData("a9f8c7e6b5d40123456789abcdef9876")]
    public void ValidateConnectionString_Production_AcceptsLeastPrivilegeUserWithStrongSecret(string strongPassword)
    {
        var connStr = $"Host=postgres;Port=5432;Database=elearning;Username=totc_app;Password={strongPassword}";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: true);
        act.Should().NotThrow();
    }

    [Fact]
    public void ValidateConnectionString_Development_PermitsLocalDevCredentials()
    {
        var connStr = "Host=localhost;Port=5432;Database=elearning;Username=postgres;Password=postgres";

        Action act = () => DatabaseSecurityValidator.ValidateConnectionString(connStr, isProduction: false);
        act.Should().NotThrow();
    }

    [Theory]
    [InlineData(true, false, false, false, "SUPERUSER")]
    [InlineData(false, true, false, false, "CREATEDB")]
    [InlineData(false, false, true, false, "CREATEROLE")]
    [InlineData(false, false, false, true, "BYPASSRLS")]
    public void ValidateRolePrivileges_BlocksExcessivePrivileges(
        bool isSuperuser,
        bool canCreateDb,
        bool canCreateRole,
        bool bypassRls,
        string expectedViolation)
    {
        Action act = () => DatabaseSecurityValidator.ValidateRolePrivileges(
            isSuperuser, canCreateDb, canCreateRole, bypassRls, "totc_test");

        act.Should().Throw<InvalidOperationException>()
            .WithMessage($"*{expectedViolation}*");
    }

    [Fact]
    public void ValidateRolePrivileges_AllowsStrictLeastPrivilegeRole()
    {
        Action act = () => DatabaseSecurityValidator.ValidateRolePrivileges(
            isSuperuser: false,
            canCreateDb: false,
            canCreateRole: false,
            bypassRls: false,
            roleName: "totc_app");

        act.Should().NotThrow();
    }

    [Fact]
    public void ProductionConfigurationFiles_DoNotExposePostgresPortOrDefaultCredentials()
    {
        var root = FindRepoRoot();
        root.Should().NotBeNull("repository root should be discoverable from test execution path");

        var composeContent = File.ReadAllText(Path.Combine(root!, "docker-compose.yml"));
        composeContent.Should().NotContain("5432:5432");
        composeContent.Should().NotContain(":-postgres");
        composeContent.Should().Contain("internal: true");
        composeContent.Should().Contain("POSTGRES_APP_USER");
        composeContent.Should().Contain("POSTGRES_APP_PASSWORD");
        composeContent.Should().Contain("--auth-host=scram-sha-256");

        var postgresBlockStart = composeContent.IndexOf("postgres:", StringComparison.Ordinal);
        var migrateBlockStart = composeContent.IndexOf("db-migrate:", StringComparison.Ordinal);
        postgresBlockStart.Should().BeGreaterThan(0);
        migrateBlockStart.Should().BeGreaterThan(postgresBlockStart);
        var postgresSection = composeContent.Substring(postgresBlockStart, migrateBlockStart - postgresBlockStart);
        var activePostgresLines = postgresSection
            .Split('\n')
            .Where(line => !line.TrimStart().StartsWith('#'))
            .ToArray();
        string.Join('\n', activePostgresLines).Should().NotContain("ports:");

        var appSettingsContent = File.ReadAllText(
            Path.Combine(root, "backend", "src", "Elearning.API", "appsettings.json"));
        appSettingsContent.Should().NotContain("Password=postgres");
        appSettingsContent.Should().NotContain("Username=postgres");

        var initScriptPath = Path.Combine(root, "docker", "postgres", "init-least-privilege.sh");
        File.Exists(initScriptPath).Should().BeTrue();
        var initScriptContent = File.ReadAllText(initScriptPath);
        initScriptContent.Should().NotContain("\r\n", "shell scripts mounted into Alpine Linux must use LF line endings");
        initScriptContent.Should().Contain("NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS");
        initScriptContent.Should().Contain("REVOKE ALL");
    }
}
