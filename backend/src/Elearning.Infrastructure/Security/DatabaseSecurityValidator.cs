using System.Data;
using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Elearning.Infrastructure.Security;

/// <summary>
/// Enforces production database credential hygiene, blocks startup with weak/default passwords,
/// and verifies PostgreSQL least-privilege role boundaries at runtime.
/// </summary>
public static class DatabaseSecurityValidator
{
    private const int MinimumPasswordLength = 16;
    private const int MinimumHexOrLongPasswordLength = 24;
    private const int MinimumDistinctCharacters = 6;

    private static readonly HashSet<string> ForbiddenWeakPasswords = new(StringComparer.OrdinalIgnoreCase)
    {
        "postgres",
        "password",
        "pass",
        "admin",
        "root",
        "sa",
        "123456",
        "12345678",
        "123456789",
        "qwerty",
        "elearning",
        "totc",
        "changeme",
        "secret",
        "default",
        "test",
        "dev"
    };

    private static readonly string[] ForbiddenPlaceholderSubstrings =
    {
        "replace_in_prod",
        "replace_with",
        "your_strong",
        "your_password",
        "change_me",
        "changeme",
        "<password>",
        "placeholder",
        "example"
    };

    private static readonly HashSet<string> ForbiddenRuntimeSuperuserUsernames = new(StringComparer.OrdinalIgnoreCase)
    {
        "postgres",
        "root",
        "admin",
        "superuser",
        "pgadmin"
    };

    /// <summary>
    /// Validates the configured database connection string. In Production, blocks empty,
    /// malformed, default, placeholder, or weak passwords, as well as superuser runtime accounts.
    /// </summary>
    public static void ValidateConnectionString(
        string? connectionString,
        bool isProduction,
        bool requireLeastPrivilegeUsername = true)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: 'ConnectionStrings:DefaultConnection' is missing or empty. " +
                "Configure it via environment variables (ConnectionStrings__DefaultConnection) or mounted secrets.");
        }

        var isSqlServer = connectionString.Contains("Server=", StringComparison.OrdinalIgnoreCase)
            && !connectionString.Contains("Host=", StringComparison.OrdinalIgnoreCase);

        if (isSqlServer)
        {
            ValidateSqlServerConnectionString(connectionString, isProduction);
            return;
        }

        NpgsqlConnectionStringBuilder csb;
        try
        {
            csb = new NpgsqlConnectionStringBuilder(connectionString);
        }
        catch (Exception ex) when (ex is ArgumentException or FormatException)
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: 'ConnectionStrings:DefaultConnection' is malformed.",
                ex);
        }

        if (!isProduction)
        {
            return;
        }

        if (string.IsNullOrWhiteSpace(csb.Host))
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: PostgreSQL 'Host' is missing in Production connection string.");
        }

        if (string.IsNullOrWhiteSpace(csb.Username))
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: PostgreSQL 'Username' is missing in Production connection string.");
        }

        var trimmedUser = csb.Username.Trim();
        if (requireLeastPrivilegeUsername && ForbiddenRuntimeSuperuserUsernames.Contains(trimmedUser))
        {
            throw new InvalidOperationException(
                $"FATAL SECURITY CONFIGURATION ERROR: Production application runtime must not connect as default or superuser role '{trimmedUser}'. " +
                "Configure a dedicated least-privilege database user (e.g., POSTGRES_APP_USER).");
        }

        ValidatePasswordStrength(csb.Password, trimmedUser);
    }

    /// <summary>
    /// Validates that the connected PostgreSQL role does not hold superuser or DDL/role-administration privileges.
    /// </summary>
    public static void ValidateRolePrivileges(
        bool isSuperuser,
        bool canCreateDb,
        bool canCreateRole,
        bool bypassRls,
        string? roleName = null)
    {
        if (!isSuperuser && !canCreateDb && !canCreateRole && !bypassRls)
        {
            return;
        }

        var violations = new List<string>(4);
        if (isSuperuser) violations.Add("SUPERUSER");
        if (canCreateDb) violations.Add("CREATEDB");
        if (canCreateRole) violations.Add("CREATEROLE");
        if (bypassRls) violations.Add("BYPASSRLS");

        var actor = string.IsNullOrWhiteSpace(roleName) ? "current_user" : roleName;
        throw new InvalidOperationException(
            $"FATAL SECURITY CONFIGURATION ERROR: PostgreSQL role '{actor}' has excessive privileges ({string.Join(", ", violations)}). " +
            "Production API runtime requires a least-privilege role (NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS).");
    }

    /// <summary>
    /// Queries PostgreSQL pg_roles at Production startup to ensure the API connects with a least-privilege role.
    /// </summary>
    public static async Task VerifyLeastPrivilegeAsync(DbContext dbContext, CancellationToken cancellationToken = default)
    {
        if (!dbContext.Database.IsNpgsql())
        {
            return;
        }

        var connection = dbContext.Database.GetDbConnection();
        var shouldClose = connection.State != ConnectionState.Open;
        if (shouldClose)
        {
            await connection.OpenAsync(cancellationToken);
        }

        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText =
                "SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls, rolname FROM pg_roles WHERE rolname = current_user";

            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            if (!await reader.ReadAsync(cancellationToken))
            {
                throw new InvalidOperationException(
                    "FATAL SECURITY CONFIGURATION ERROR: Unable to verify PostgreSQL current_user role privileges.");
            }

            var isSuperuser = reader.GetBoolean(0);
            var canCreateDb = reader.GetBoolean(1);
            var canCreateRole = reader.GetBoolean(2);
            var bypassRls = reader.GetBoolean(3);
            var roleName = reader.GetString(4);

            ValidateRolePrivileges(isSuperuser, canCreateDb, canCreateRole, bypassRls, roleName);
        }
        finally
        {
            if (shouldClose && connection.State == ConnectionState.Open)
            {
                await connection.CloseAsync();
            }
        }
    }

    private static void ValidateSqlServerConnectionString(string connectionString, bool isProduction)
    {
        DbConnectionStringBuilder csb;
        try
        {
            csb = new DbConnectionStringBuilder { ConnectionString = connectionString };
        }
        catch (ArgumentException ex)
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: 'ConnectionStrings:DefaultConnection' is malformed.",
                ex);
        }

        if (!isProduction)
        {
            return;
        }

        if (csb.TryGetValue("Integrated Security", out var integrated)
            && (integrated.ToString()?.Equals("true", StringComparison.OrdinalIgnoreCase) == true
                || integrated.ToString()?.Equals("sspi", StringComparison.OrdinalIgnoreCase) == true))
        {
            return;
        }

        var password = csb.TryGetValue("Password", out var pwdObj)
            ? pwdObj?.ToString()
            : (csb.TryGetValue("Pwd", out var pwdAltObj) ? pwdAltObj?.ToString() : null);

        var user = csb.TryGetValue("User ID", out var uidObj)
            ? uidObj?.ToString()
            : (csb.TryGetValue("UID", out var uidAltObj) ? uidAltObj?.ToString() : null);

        ValidatePasswordStrength(password, user);
    }

    private static void ValidatePasswordStrength(string? password, string? username)
    {
        if (string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: Database password is missing in Production. Passwordless or trust authentication is forbidden.");
        }

        var trimmedPassword = password.Trim();
        if (ForbiddenWeakPasswords.Contains(trimmedPassword)
            || ForbiddenPlaceholderSubstrings.Any(p => trimmedPassword.Contains(p, StringComparison.OrdinalIgnoreCase)))
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: Production database connection uses a forbidden default, weak, or placeholder password.");
        }

        if (!string.IsNullOrWhiteSpace(username)
            && string.Equals(trimmedPassword, username.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: Production database password must not match the database username.");
        }

        if (password.Length < MinimumPasswordLength)
        {
            throw new InvalidOperationException(
                $"FATAL SECURITY CONFIGURATION ERROR: Production database password is too short ({password.Length} chars; minimum {MinimumPasswordLength} required).");
        }

        if (password.Distinct().Count() < MinimumDistinctCharacters)
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: Production database password lacks sufficient character diversity.");
        }

        var hasUpper = password.Any(char.IsUpper);
        var hasLower = password.Any(char.IsLower);
        var hasDigit = password.Any(char.IsDigit);
        var hasSymbol = password.Any(c => !char.IsLetterOrDigit(c));
        var charClasses = (hasUpper ? 1 : 0) + (hasLower ? 1 : 0) + (hasDigit ? 1 : 0) + (hasSymbol ? 1 : 0);

        var isAcceptableLongEntropy = password.Length >= MinimumHexOrLongPasswordLength && charClasses >= 2;
        var isAcceptableMixedStrength = charClasses >= 3;

        if (!isAcceptableMixedStrength && !isAcceptableLongEntropy)
        {
            throw new InvalidOperationException(
                "FATAL SECURITY CONFIGURATION ERROR: Production database password does not meet complexity requirements. " +
                "Provide a strong random secret (>= 16 chars with 3+ character classes, or >= 24 chars with mixed alphanumeric/hex characters).");
        }
    }
}
