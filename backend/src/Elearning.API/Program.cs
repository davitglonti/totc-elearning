using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Elearning.API.Health;
using Elearning.Application.Interfaces;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Security;
using Elearning.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var isMigrateOnly = args.Any(a => string.Equals(a, "--migrate-only", StringComparison.OrdinalIgnoreCase));
var hostArgs = args.Where(a => !string.Equals(a, "--migrate-only", StringComparison.OrdinalIgnoreCase)).ToArray();

var builder = WebApplication.CreateBuilder(hostArgs);

// Load .env and appsettings.Local.json ONLY in Development (Production must rely strictly on env secrets)
if (builder.Environment.IsDevelopment())
{
    var currentDirectory = Directory.GetCurrentDirectory();
    var envCandidates = new[] { currentDirectory, Path.Combine(currentDirectory, ".."), Path.Combine(currentDirectory, "..", "..") };
    foreach (var dir in envCandidates)
    {
        var envFilePath = Path.Combine(dir, ".env");
        if (File.Exists(envFilePath))
        {
            foreach (var rawLine in File.ReadAllLines(envFilePath))
            {
                var line = rawLine.Trim();
                if (string.IsNullOrWhiteSpace(line) || line.StartsWith("#")) continue;
                var splitIndex = line.IndexOf('=');
                if (splitIndex > 0)
                {
                    var envKey = line.Substring(0, splitIndex).Trim();
                    var envVal = line.Substring(splitIndex + 1).Trim().Trim('"').Trim('\'');
                    if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable(envKey)))
                    {
                        Environment.SetEnvironmentVariable(envKey, envVal);
                        builder.Configuration[envKey] = envVal;
                        if (envKey.Contains("__"))
                        {
                            builder.Configuration[envKey.Replace("__", ":")] = envVal;
                        }
                    }
                }
            }
            break;
        }
    }

    builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);
}

// Environment variables and command-line arguments always have highest precedence
builder.Configuration.AddEnvironmentVariables();
builder.Configuration.AddCommandLine(hostArgs);

// Configure Kestrel global request limit (20 MB default; video upload endpoints override per-action)
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 20 * 1024 * 1024; // 20 MB
});

// Configure FormOptions default multipart limit (20 MB; video/media upload actions override via [RequestFormLimits])
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 20 * 1024 * 1024; // 20 MB
    options.ValueLengthLimit = 4 * 1024 * 1024;
    options.MultipartHeadersLengthLimit = 64 * 1024;
});

// 1. Configure & Validate Database Connection Security
var isProduction = !builder.Environment.IsDevelopment();
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
DatabaseSecurityValidator.ValidateConnectionString(
    connectionString,
    isProduction: isProduction,
    requireLeastPrivilegeUsername: !isMigrateOnly);

var useSqlServer = connectionString!.Contains("Server=", StringComparison.OrdinalIgnoreCase)
    && !connectionString.Contains("Host=", StringComparison.OrdinalIgnoreCase);

builder.Services.AddDbContext<ElearningDbContext>(options =>
{
    options.ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
    if (useSqlServer)
    {
        options.UseSqlServer(connectionString);
    }
    else
    {
        options.UseNpgsql(connectionString);
    }
});

if (isMigrateOnly)
{
    var migrateHost = builder.Build();
    using var migrateScope = migrateHost.Services.CreateScope();
    var migrateDb = migrateScope.ServiceProvider.GetRequiredService<ElearningDbContext>();
    await migrateDb.Database.MigrateAsync();
    migrateHost.Logger.LogInformation("[TOTC LMS] Database migrations applied successfully (--migrate-only).");
    return;
}

// 2. Register Application and Infrastructure Services
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<IPlaybackSessionService, PlaybackSessionService>();
builder.Services.AddScoped<IDeviceSecurityService, DeviceSecurityService>();
builder.Services.AddHttpClient("BunnyClient", client =>
{
    client.Timeout = TimeSpan.FromMinutes(30);
});
builder.Services.AddHttpClient();
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<ICourseService, CourseService>();
builder.Services.AddScoped<IEnrollmentService, EnrollmentService>();
builder.Services.AddScoped<IPaymentService, PaymentService>();
builder.Services.AddScoped<IPaymentMethodService, PaymentMethodService>();
builder.Services.AddScoped<IRefundService, RefundService>();
builder.Services.AddScoped<IMediaService, LocalMediaService>();
builder.Services.AddScoped<ICertificateService, CertificateService>();
builder.Services.AddScoped<IQuizService, QuizService>();
builder.Services.AddScoped<ISubscriptionService, SubscriptionService>();
builder.Services.AddScoped<IAdminService, AdminService>();
builder.Services.AddScoped<IPromoCodeService, PromoCodeService>();
builder.Services.AddScoped<ISettingsService, SettingsService>();
builder.Services.AddScoped<IVideoService, VideoService>();
builder.Services.AddScoped<IInstructorCourseService, InstructorCourseService>();
builder.Services.AddScoped<IEmailService, EmailService>();
builder.Services.AddScoped<IWatchTimeService, WatchTimeService>();
builder.Services.AddScoped<ICourseAccessService, CourseAccessService>();
builder.Services.AddScoped<IOrganizationService, OrganizationService>();
builder.Services.AddSingleton<ILessonRatingBroadcaster, LessonRatingBroadcaster>();
builder.Services.AddScoped<ILessonRatingService, LessonRatingService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddHttpClient<IAiAssistantService, AiAssistantService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(150);
});
builder.Services.AddHttpClient<IStudentLearningInsightsService, StudentLearningInsightsService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(45);
});

// Health Checks & Observability
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy("TOTC LMS API is alive."), tags: new[] { "live" })
    .AddCheck<DatabaseHealthCheck>("database", tags: new[] { "ready" });
// 2. Validate and Register Bunny Stream Service
var bunnyApiKey = builder.Configuration["BunnyStream:ApiKey"];
var bunnyLibId = builder.Configuration["BunnyStream:LibraryId"];
if (string.IsNullOrWhiteSpace(bunnyApiKey) || string.IsNullOrWhiteSpace(bunnyLibId))
{
    throw new InvalidOperationException(
        "FATAL SECURITY CONFIGURATION ERROR: 'BunnyStream:ApiKey' or 'BunnyStream:LibraryId' is missing or unconfigured. " +
        "Configure them via environment variables (BunnyStream__ApiKey, BunnyStream__LibraryId), .NET user-secrets, or appsettings.Local.json.");
}
builder.Services.AddSingleton<IBunnyStreamService, BunnyStreamService>();

// 3. Configure JWT Authentication
var jwtSecret = builder.Configuration["Jwt:Secret"];
if (string.IsNullOrWhiteSpace(jwtSecret) || jwtSecret.Length < 32)
{
    throw new InvalidOperationException(
        "FATAL SECURITY CONFIGURATION ERROR: 'Jwt:Secret' is missing, empty, or insecure (must be at least 32 characters). " +
        "Configure 'Jwt:Secret' via environment variables (Jwt__Secret), .NET user-secrets, or appsettings.Local.json.");
}
var key = Encoding.UTF8.GetBytes(jwtSecret);

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false;
    options.SaveToken = true;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(key),
        ValidateIssuer = true,
        ValidIssuer = builder.Configuration["Jwt:Issuer"] ?? "TOTC-LMS",
        ValidateAudience = true,
        ValidAudience = builder.Configuration["Jwt:Audience"] ?? "TOTC-Students",
        ValidateLifetime = true,
        ClockSkew = TimeSpan.Zero
    };
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var dbContext = context.HttpContext.RequestServices.GetRequiredService<ElearningDbContext>();
            var deviceSecurity = context.HttpContext.RequestServices.GetService<IDeviceSecurityService>();
            var (deviceId, userAgent, ipAddress) = Elearning.API.Security.HttpRequestContextHelper.Extract(context.HttpContext);
            var (isValid, failureReason) = await JwtTokenValidationHelper.ValidateTokenAsync(
                context.Principal,
                dbContext,
                context.HttpContext.RequestAborted,
                deviceSecurity,
                deviceId,
                userAgent,
                ipAddress);

            if (!isValid)
            {
                context.Fail(failureReason ?? "Token is invalid or has been revoked.");
            }
        }
    };
});

builder.Services.AddAuthorization();

// 4. Configure CORS (localhost origins allowed only in Development)
var allowedOrigins = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
if (builder.Environment.IsDevelopment())
{
    foreach (var devOrigin in new[]
    {
        "http://localhost",
        "http://localhost:80",
        "https://localhost",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        "http://localhost:3000"
    })
    {
        allowedOrigins.Add(devOrigin);
    }
}

var configuredOrigins = builder.Configuration["Cors:AllowedOrigins"];
if (!string.IsNullOrWhiteSpace(configuredOrigins))
{
    var extraOrigins = configuredOrigins.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    foreach (var origin in extraOrigins)
    {
        allowedOrigins.Add(origin);
    }
}

bool IsOriginAllowed(string? origin)
{
    if (string.IsNullOrWhiteSpace(origin)) return false;
    if (builder.Environment.IsDevelopment() && Uri.TryCreate(origin, UriKind.Absolute, out var uri))
    {
        if (uri.Host == "localhost" || uri.Host == "127.0.0.1") return true;
    }
    return allowedOrigins.Contains(origin);
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.SetIsOriginAllowed(IsOriginAllowed)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

// 4b. Configure API Rate Limiting Policies
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/problem+json";
        await context.HttpContext.Response.WriteAsJsonAsync(new
        {
            type = "https://tools.ietf.org/html/rfc6585#section-4",
            title = "Too Many Requests",
            status = StatusCodes.Status429TooManyRequests,
            detail = "API rate limit exceeded. Please wait a moment before trying again.",
            traceId = context.HttpContext.TraceIdentifier
        }, cancellationToken: token);
    };

    // Global policy: 100 requests per minute per IP
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "global",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 100,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));

    // Auth policy: 10 requests per minute per IP (protects login & register from credential stuffing)
    options.AddPolicy("auth-policy", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous-auth",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));

    // Payment policy: 5 requests per minute per IP (protects checkout & webhook)
    options.AddPolicy("payment-policy", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous-payment",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
});

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        // Support string serialization and deserialization for Enums (UserRole, CourseLevel, PaymentStatus)
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

// 5. Configure Swagger / OpenAPI Documentation with JWT Bearer Auth
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "TOTC E-Learning (LMS) API",
        Version = "v1",
        Description = "Enterprise REST API for TOTC Learning Management System built with ASP.NET Core 9 and EF Core."
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter JWT Bearer token: Bearer {token}"
    });

    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// 6. Global Exception Handler Middleware with Semantic RFC 7807 Problem Details and Stack Trace Masking
app.Use(async (context, next) =>
{
    try
    {
        await next();
    }
    catch (Exception ex)
    {
        var traceId = context.TraceIdentifier;
        var logger = context.RequestServices.GetService<ILogger<Program>>();

        if (context.Response.HasStarted)
        {
            logger?.LogWarning(ex, "[GLOBAL ERROR] Response already started, cannot write problem details. TraceId: {TraceId}", traceId);
            throw;
        }

        // Semantic exception mapping to HTTP status codes & RFC specifications
        int statusCode;
        string title;
        string type;
        string detail = ex.Message;

        switch (ex)
        {
            case UnauthorizedAccessException:
                statusCode = StatusCodes.Status403Forbidden;
                title = "Forbidden";
                type = "https://tools.ietf.org/html/rfc7231#section-6.5.3";
                break;

            case KeyNotFoundException:
                statusCode = StatusCodes.Status404NotFound;
                title = "Not Found";
                type = "https://tools.ietf.org/html/rfc7231#section-6.5.4";
                break;

            case ArgumentException or InvalidOperationException:
                statusCode = StatusCodes.Status400BadRequest;
                title = "Bad Request";
                type = "https://tools.ietf.org/html/rfc7231#section-6.5.1";
                break;

            case DbUpdateConcurrencyException:
                statusCode = StatusCodes.Status409Conflict;
                title = "Conflict";
                type = "https://tools.ietf.org/html/rfc7231#section-6.5.8";
                detail = "The resource was modified or deleted by another request. Please refresh and try again.";
                break;

            case QuizCooldownException cooldownEx:
                statusCode = StatusCodes.Status429TooManyRequests;
                title = "Too Many Requests";
                type = "https://tools.ietf.org/html/rfc6585#section-4";
                context.Response.Headers.Append("Retry-After", cooldownEx.RemainingCooldownSeconds.ToString());
                break;

            case SubscriptionPaymentRequiredException:
                statusCode = StatusCodes.Status402PaymentRequired;
                title = "Payment Required";
                type = "https://tools.ietf.org/html/rfc7231#section-6.5.2";
                break;

            default:
                statusCode = StatusCodes.Status500InternalServerError;
                title = "An internal server error occurred.";
                type = "https://tools.ietf.org/html/rfc7807";
                if (!app.Environment.IsDevelopment())
                {
                    detail = "An unexpected error occurred while processing your request. Please contact support quoting your Trace ID.";
                }
                break;
        }

        if (statusCode >= 500)
        {
            logger?.LogError(ex, "[GLOBAL ERROR] An unhandled server error occurred ({StatusCode}). TraceId: {TraceId}", statusCode, traceId);
        }
        else
        {
            logger?.LogWarning(ex, "[GLOBAL HANDLER] Client error mapped ({StatusCode} {Title}): {Message}. TraceId: {TraceId}", statusCode, title, ex.Message, traceId);
        }

        context.Response.ContentType = "application/problem+json";
        context.Response.StatusCode = statusCode;

        if (app.Environment.IsDevelopment() && statusCode >= 500)
        {
            var devProblemDetails = new
            {
                type,
                title,
                status = statusCode,
                detail,
                traceId,
                exception = ex.GetType().Name,
                stackTrace = ex.StackTrace
            };
            await context.Response.WriteAsJsonAsync(devProblemDetails);
        }
        else
        {
            var problemDetails = new
            {
                type,
                title,
                status = statusCode,
                detail,
                traceId
            };
            await context.Response.WriteAsJsonAsync(problemDetails);
        }
    }
});

// 7. Enable Swagger UI in Development
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "TOTC E-Learning API v1");
        c.RoutePrefix = "swagger";
    });
}

app.UseRouting();
app.UseCors("AllowFrontend");
app.UseRateLimiter();

// 8. Strict /uploads/ allowlist: allow only safe public raster images directly; block SVG/HTML/JS/PDF/ZIP/video (RFC 7807 403)
var allowedPublicUploadExtensions = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
{
    ".jpg", ".jpeg", ".png", ".webp", ".gif"
};

app.Use(async (context, next) =>
{
    var path = context.Request.Path.Value ?? string.Empty;
    if (path.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
    {
        var ext = Path.GetExtension(path);
        if (string.IsNullOrWhiteSpace(ext) || !allowedPublicUploadExtensions.Contains(ext))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            context.Response.ContentType = "application/problem+json";
            await context.Response.WriteAsJsonAsync(new
            {
                type = "https://tools.ietf.org/html/rfc7231#section-6.5.3",
                title = "Forbidden",
                status = StatusCodes.Status403Forbidden,
                detail = "Direct static access to non-public or non-image upload files is forbidden. Access protected assets via /api/media/secure/."
            });
            return;
        }
    }
    await next();
});

// Serve Static Uploaded Files with scoped CORS (never wildcard *) and nosniff
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        var requestOrigin = ctx.Context.Request.Headers.Origin.FirstOrDefault();
        if (IsOriginAllowed(requestOrigin))
        {
            ctx.Context.Response.Headers["Access-Control-Allow-Origin"] = requestOrigin!;
            ctx.Context.Response.Headers["Vary"] = "Origin";
            ctx.Context.Response.Headers["Access-Control-Allow-Methods"] = "GET, HEAD, OPTIONS";
        }
    }
});

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// Health Check Endpoints for Docker & Kubernetes Probes
app.MapHealthChecks("/health/live", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("live"),
    ResponseWriter = HealthCheckResponseWriter.WriteResponse
});

app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
    ResponseWriter = HealthCheckResponseWriter.WriteResponse
});

app.MapHealthChecks("/health", new HealthCheckOptions
{
    ResponseWriter = HealthCheckResponseWriter.WriteResponse
});

// 9. Automatic Database Verification, Migration, and Seeding
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    var dbContext = services.GetRequiredService<ElearningDbContext>();
    var config = services.GetRequiredService<IConfiguration>();
    var env = services.GetRequiredService<IHostEnvironment>();

    try
    {
        if (!env.IsDevelopment() && dbContext.Database.IsNpgsql())
        {
            await DatabaseSecurityValidator.VerifyLeastPrivilegeAsync(dbContext);
        }

        var pendingMigrations = await dbContext.Database.GetPendingMigrationsAsync();
        if (pendingMigrations.Any())
        {
            await dbContext.Database.MigrateAsync();
        }

        await SeedData.InitializeAsync(dbContext, config, env);
        await SeedData.EnrichInstructorProfilesAsync(dbContext);
        await SeedData.EnrichModuleQuizzesAsync(dbContext);
        await SeedData.SeedPromoCodesAsync(dbContext);
        app.Logger.LogInformation("[TOTC LMS] Database verified, migrated, and initialized successfully.");
    }
    catch (Exception ex)
    {
        app.Logger.LogCritical(ex, "[TOTC LMS] Fatal error during database verification/migration/initialization. Terminating host.");
        throw;
    }
}

app.Run();
