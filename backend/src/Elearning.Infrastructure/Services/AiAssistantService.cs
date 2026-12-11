using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Gemini-powered AI assistant service with subscription gating, daily quota tracking,
/// multimodal video analysis, personalized course projects, adaptive practical tasks, and quiz generation.
/// </summary>
public partial class AiAssistantService : IAiAssistantService
{
    private const string AiSettingsKey = "AiSettingsJson";
    private const long MaxVideoBytesForAnalysis = 150L * 1024 * 1024; // 150 MB safety cap
    private const string DefaultSystemPrompt =
        "შენ ხარ UnarAi ონლაინ აკადემიის AI მენტორი. უპასუხე ქართულ ენაზე (თუ მომხმარებელი სხვა ენაზე არ გწერს), ზუსტად, მოკლედ და მკაფიოდ — მხოლოდ კურსისა და მიმდინარე გაკვეთილის რეალურ მასალაზე დაყრდნობით.";

    private readonly ElearningDbContext _context;
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ICourseAccessService _courseAccessService;
    private readonly ILogger<AiAssistantService> _logger;
    private readonly IBunnyStreamService? _bunnyStreamService;
    private readonly IWatchTimeService? _watchTimeService;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public AiAssistantService(
        ElearningDbContext context,
        HttpClient httpClient,
        IConfiguration configuration,
        ICourseAccessService courseAccessService,
        ILogger<AiAssistantService> logger,
        IBunnyStreamService? bunnyStreamService = null,
        IWatchTimeService? watchTimeService = null)
    {
        _context = context;
        _httpClient = httpClient;
        _configuration = configuration;
        _courseAccessService = courseAccessService;
        _logger = logger;
        _bunnyStreamService = bunnyStreamService;
        _watchTimeService = watchTimeService;
    }

    private async Task<int> ResolveEffectiveDailyLimitAsync(Guid userId, int baseDailyLimit)
    {
        if (baseDailyLimit <= 0 || _watchTimeService == null)
        {
            return baseDailyLimit;
        }
        try
        {
            var stats = await _watchTimeService.GetStudentWatchStatsAsync(userId);
            return baseDailyLimit + Math.Max(0, stats.BonusAiDailyLimit);
        }
        catch
        {
            return baseDailyLimit;
        }
    }

    public async Task<AiStatusDto> GetUserStatusAsync(Guid userId)
    {
        var config = await LoadInternalConfigAsync();
        var effectiveLimit = await ResolveEffectiveDailyLimitAsync(userId, config.DailyLimitPerUser);
        var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        var hasAccess = user != null && await HasAiAccessAsync(user, config.RequireAiSubscription);
        var usedToday = await CountUserRequestsTodayAsync(userId);
        var remaining = Math.Max(0, effectiveLimit - usedToday);

        return new AiStatusDto
        {
            IsEnabled = config.IsEnabled,
            IsConfigured = !string.IsNullOrWhiteSpace(ResolveApiKey(config)),
            HasAccess = hasAccess,
            RequiresAiSubscription = config.RequireAiSubscription,
            DailyLimitPerUser = effectiveLimit,
            UsedToday = usedToday,
            RemainingToday = remaining,
            Model = config.Model
        };
    }

    public async Task<AiResponseDto> ChatAsync(Guid userId, AiChatRequestDto dto)
    {
        var message = dto.Message?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(message))
            throw new ArgumentException("შეტყობინება ცარიელია.");
        if (message.Length > 4000)
            throw new ArgumentException("შეტყობინება არ უნდა აღემატებოდეს 4000 სიმბოლოს.");

        var effectiveCourseId = await ResolveEffectiveCourseIdAsync(dto.CourseId, dto.LessonId);
        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, effectiveCourseId);
        var asksAboutProject = message.Contains("პროექტ", StringComparison.OrdinalIgnoreCase)
            || message.Contains("დავალებ", StringComparison.OrdinalIgnoreCase);
        var contextBlock = await BuildCourseLessonContextAsync(effectiveCourseId, dto.LessonId, userId, includeStudentProject: asksAboutProject);

        var systemText = BuildSystemInstruction(config.SystemPrompt, contextBlock) +
            "\n\n--- ჩატის მკაცრი წესები (ტოკენების დაზოგვა და თემის შეზღუდვა) ---\n" +
            "1. მხოლოდ ვიდეოს მასალა: უპასუხე მხოლოდ ამ კონკრეტული ვიდეოს ტრანსკრიპტთან, გაკვეთილის მასალასთან და ამ ვიდეოზე დაფუძნებულ სტუდენტის პროექტთან/დავალებასთან დაკავშირებულ კითხვებს.\n" +
            "2. არათემატური კითხვების მკაცრი აკრძალვა: თუ კითხვა არ ეხება მიმდინარე ვიდეოს მასალას (მაგ. პოლიტიკა, პიროვნებები, ისტორია, ამინდი, ზოგადი ცოდნა, პლატფორმის კვოტები ან სხვა გარე თემა), არ უპასუხო კითხვაზე! დააბრუნე მხოლოდ ერთი მოკლე წინადადება: \"ვპასუხობ მხოლოდ ამ ვიდეოს მასალასთან დაკავშირებულ კითხვებს.\"\n" +
            "3. ტოკენების დაზოგვა: უპასუხე მაქსიმალურად მოკლედ და კონკრეტულად (1-4 წინადადება, თუ კოდის მოკლე მაგალითი აუცილებელი არ არის) — ზედმეტი შესავლისა და დამატებითი შეკითხვების გარეშე.\n" +
            "4. არ ახსენო სტუდენტის პერსონალური პროექტი, თუ სტუდენტი თვითონ არ გეკითხება თავის პროექტზე.";
        var contents = new List<object>();

        if (dto.History != null)
        {
            foreach (var turn in dto.History.TakeLast(6))
            {
                if (string.IsNullOrWhiteSpace(turn.Text)) continue;
                var role = string.Equals(turn.Role, "model", StringComparison.OrdinalIgnoreCase) ? "model" : "user";
                contents.Add(new
                {
                    role,
                    parts = new[] { new { text = turn.Text.Trim() } }
                });
            }
        }

        contents.Add(new
        {
            role = "user",
            parts = new[] { new { text = message } }
        });

        var (reply, promptTokens, completionTokens) = await CallGeminiAsync(apiKey, config.Model, systemText, contents, maxOutputTokens: 450);
        await LogUsageAsync(userId, effectiveCourseId, dto.LessonId, "Chat", config.Model, promptTokens, completionTokens);
        var newUsed = usedToday + 1;

        return new AiResponseDto
        {
            Reply = reply,
            Model = config.Model,
            UsedToday = newUsed,
            RemainingToday = Math.Max(0, config.DailyLimitPerUser - newUsed),
            DailyLimitPerUser = config.DailyLimitPerUser
        };
    }

    public async Task<AiResponseDto> SummarizeLessonAsync(Guid userId, AiSummarizeRequestDto dto)
    {
        var effectiveCourseId = await ResolveEffectiveCourseIdAsync(dto.CourseId, dto.LessonId);
        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, effectiveCourseId);
        var contextBlock = await BuildCourseLessonContextAsync(effectiveCourseId, dto.LessonId, userId, includeStudentProject: false);

        var systemText = BuildSystemInstruction(config.SystemPrompt, contextBlock) +
            "\n\n--- ჩატის პასუხის წესი ---\n" +
            "1. უპასუხე მხოლოდ და უშუალოდ დასმულ კითხვას მოკლედ, ზუსტად და ლაკონურად — ზედმეტი გაფორმებისა და დამატებითი შეკითხვების დასმის გარეშე.\n" +
            "2. არ ახსენო და არ დაუკავშირო პასუხი სტუდენტის პერსონალურ პროექტს, თუ სტუდენტი თვითონ არ გეკითხება თავის პროექტზე ან პრაქტიკულ მაგალითზე.";
        var prompt =
            "მოამზადე მიმდინარე გაკვეთილის მოკლე, სტრუქტურირებული კონსპექტი ქართულ ენაზე:\n" +
            "1) მთავარი იდეა (2-3 წინადადებით)\n" +
            "2) 3-5 ძირითადი პუნქტი / საკვანძო ცნება\n" +
            "3) პრაქტიკული რჩევა ან დასამახსოვრებელი ფორმულა/წესი.";

        var contents = new List<object>
        {
            new { role = "user", parts = new[] { new { text = prompt } } }
        };

        var (reply, promptTokens, completionTokens) = await CallGeminiAsync(apiKey, config.Model, systemText, contents);
        await LogUsageAsync(userId, effectiveCourseId, dto.LessonId, "Summarize", config.Model, promptTokens, completionTokens);
        var newUsed = usedToday + 1;

        return new AiResponseDto
        {
            Reply = reply,
            Model = config.Model,
            UsedToday = newUsed,
            RemainingToday = Math.Max(0, config.DailyLimitPerUser - newUsed),
            DailyLimitPerUser = config.DailyLimitPerUser
        };
    }

    public async Task<AiResponseDto> ExplainQuizMistakesAsync(Guid userId, AiExplainQuizRequestDto dto)
    {
        if (dto.Mistakes == null || dto.Mistakes.Count == 0)
            throw new ArgumentException("ასახსნელი შეცდომები არ მოიძებნა.");

        var effectiveCourseId = await ResolveEffectiveCourseIdAsync(dto.CourseId, dto.LessonId);
        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, effectiveCourseId);
        var contextBlock = await BuildCourseLessonContextAsync(effectiveCourseId, dto.LessonId, userId, includeStudentProject: false);
        var systemText = BuildSystemInstruction(config.SystemPrompt, contextBlock) +
            "\n\n--- ჩატის პასუხის წესი ---\n" +
            "1. უპასუხე მხოლოდ და უშუალოდ დასმულ კითხვას მოკლედ, ზუსტად და ლაკონურად — ზედმეტი გაფორმებისა და დამატებითი შეკითხვების დასმის გარეშე.\n" +
            "2. არ ახსენო და არ დაუკავშირო პასუხი სტუდენტის პერსონალურ პროექტს, თუ სტუდენტი თვითონ არ გეკითხება თავის პროექტზე ან პრაქტიკულ მაგალითზე.";

        var sb = new StringBuilder();
        sb.AppendLine("სტუდენტმა დაასრულა ტესტი და დაუშვა შემდეგი შეცდომები. გთხოვ აუხსნა თითოეული შეცდომა მარტივად ქართულ ენაზე — რატომ იყო არჩეული პასუხი არასწორი და რა ლოგიკით არის სწორი პასუხი სწორი:");
        int idx = 1;
        foreach (var m in dto.Mistakes.Take(10))
        {
            sb.AppendLine($"\nკითხვა #{idx}: {m.QuestionText}");
            sb.AppendLine($"სტუდენტის პასუხი: {m.UserAnswer}");
            sb.AppendLine($"სწორი პასუხი: {m.CorrectAnswer}");
            idx++;
        }

        var contents = new List<object>
        {
            new { role = "user", parts = new[] { new { text = sb.ToString() } } }
        };

        var (reply, promptTokens, completionTokens) = await CallGeminiAsync(apiKey, config.Model, systemText, contents);
        await LogUsageAsync(userId, effectiveCourseId, dto.LessonId, "ExplainQuiz", config.Model, promptTokens, completionTokens);
        var newUsed = usedToday + 1;

        return new AiResponseDto
        {
            Reply = reply,
            Model = config.Model,
            UsedToday = newUsed,
            RemainingToday = Math.Max(0, config.DailyLimitPerUser - newUsed),
            DailyLimitPerUser = config.DailyLimitPerUser
        };
    }


    public async Task<AiAdminSettingsDto> GetAdminSettingsAsync()
    {
        var config = await LoadInternalConfigAsync();
        var effectiveKey = ResolveApiKey(config);
        var todayUtc = DateTime.UtcNow.Date;

        var totalToday = await _context.AiUsageLogs.CountAsync(a => a.CreatedAt >= todayUtc);
        var totalAll = await _context.AiUsageLogs.CountAsync();

        return new AiAdminSettingsDto
        {
            IsEnabled = config.IsEnabled,
            Model = config.Model,
            DailyLimitPerUser = config.DailyLimitPerUser,
            RequireAiSubscription = config.RequireAiSubscription,
            SystemPrompt = string.IsNullOrWhiteSpace(config.SystemPrompt) ? DefaultSystemPrompt : config.SystemPrompt,
            HasApiKey = !string.IsNullOrWhiteSpace(effectiveKey),
            MaskedApiKey = MaskKey(effectiveKey),
            TotalRequestsToday = totalToday,
            TotalRequestsAllTime = totalAll
        };
    }

    public async Task<AiAdminSettingsDto> UpdateAdminSettingsAsync(UpdateAiAdminSettingsDto dto)
    {
        var existing = await LoadInternalConfigAsync();
        var cleanModel = string.IsNullOrWhiteSpace(dto.Model) ? "gemini-3.5-flash-lite" : dto.Model.Trim();
        var cleanLimit = Math.Clamp(dto.DailyLimitPerUser, 1, 1000);

        var nextKey = existing.ApiKey;
        if (!string.IsNullOrWhiteSpace(dto.ApiKey) && !dto.ApiKey.Contains("••••"))
        {
            nextKey = dto.ApiKey.Trim();
        }

        var updated = new AiStoredConfig
        {
            IsEnabled = dto.IsEnabled,
            Model = cleanModel,
            DailyLimitPerUser = cleanLimit,
            RequireAiSubscription = dto.RequireAiSubscription,
            SystemPrompt = string.IsNullOrWhiteSpace(dto.SystemPrompt) ? DefaultSystemPrompt : dto.SystemPrompt.Trim(),
            ApiKey = nextKey
        };

        var json = JsonSerializer.Serialize(updated, JsonOptions);
        var setting = await _context.SiteSettings.FirstOrDefaultAsync(s => s.Key == AiSettingsKey);
        if (setting == null)
        {
            _context.SiteSettings.Add(new SiteSetting
            {
                Key = AiSettingsKey,
                Value = json,
                CreatedAt = DateTime.UtcNow
            });
        }
        else
        {
            setting.Value = json;
            setting.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
        return await GetAdminSettingsAsync();
    }

    private async Task<Guid?> ResolveEffectiveCourseIdAsync(Guid? requestedCourseId, Guid? lessonId)
    {
        if (!lessonId.HasValue || lessonId.Value == Guid.Empty)
            return requestedCourseId;

        var lessonInfo = await _context.Lessons
            .AsNoTracking()
            .Where(l => l.Id == lessonId.Value)
            .Select(l => new
            {
                CourseId = l.Section != null ? (Guid?)l.Section.CourseId : null
            })
            .FirstOrDefaultAsync();

        if (lessonInfo == null)
            throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        return lessonInfo.CourseId ?? requestedCourseId;
    }

    private async Task EnsureUserCanReadLessonAiAsync(Guid userId, Guid? courseId)
    {
        var config = await LoadInternalConfigAsync();
        var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            throw new UnauthorizedAccessException("მომხმარებელი ვერ მოიძებნა.");

        if (!await HasAiAccessAsync(user, config.RequireAiSubscription))
            throw new UnauthorizedAccessException("AI ასისტენტის გამოსაყენებლად საჭიროა Pro + AI პაკეტი.");

        if (courseId.HasValue && courseId.Value != Guid.Empty && user.Role != UserRole.Admin)
        {
            var hasCourseAccess = await _courseAccessService.HasCourseAccessAsync(userId, courseId.Value);
            if (!hasCourseAccess)
            {
                var isAuthor = await _context.Courses.AsNoTracking()
                    .AnyAsync(c => c.Id == courseId.Value && c.InstructorId == userId);
                if (!isAuthor)
                    throw new UnauthorizedAccessException("ამ კურსზე წვდომა არ გაქვთ.");
            }
        }
    }

    private async Task<(AiStoredConfig Config, string ApiKey, int UsedToday)> EnsureUserCanCallAiAsync(Guid userId, Guid? courseId, bool enforceDailyLimit = true)
    {
        var config = await LoadInternalConfigAsync();
        if (!config.IsEnabled)
            throw new InvalidOperationException("AI ასისტენტი დროებით გამორთულია ადმინისტრატორის მიერ.");

        var apiKey = ResolveApiKey(config);
        if (string.IsNullOrWhiteSpace(apiKey))
            throw new InvalidOperationException("Gemini API გასაღები არ არის კონფიგურირებული (მიუთითეთ Admin პანელში ან Gemini:ApiKey-ში).");

        await EnsureUserCanReadLessonAiAsync(userId, courseId);

        config.DailyLimitPerUser = await ResolveEffectiveDailyLimitAsync(userId, config.DailyLimitPerUser);
        var usedToday = await CountUserRequestsTodayAsync(userId);
        if (enforceDailyLimit && config.DailyLimitPerUser > 0 && usedToday >= config.DailyLimitPerUser)
            throw new InvalidOperationException($"დღიური ლიმიტი ({config.DailyLimitPerUser} მოთხოვნა) ამოიწურა. კვოტა განახლდება ღამის 12:00 საათზე.");

        return (config, apiKey, usedToday);
    }

    private async Task<bool> HasAiAccessAsync(User user, bool requireSubscription)
    {
        if (HasAiAccess(user, requireSubscription))
            return true;

        return await CourseAccessService.HasActiveOrganizationAiAccessAsync(_context, user.Id);
    }

    private static bool HasAiAccess(User user, bool requireSubscription)
    {
        if (user.Role == UserRole.Admin || user.Role == UserRole.Instructor)
            return true;

        if (!requireSubscription)
            return true;

        return user.HasAiSubscription &&
               (user.AiSubscriptionExpiresAt == null || user.AiSubscriptionExpiresAt > DateTime.UtcNow);
    }

    private static DateTime GetTbilisiDayStartUtc()
    {
        // Georgia Standard Time is fixed UTC+4 (no DST), so quota resets at 00:00 Tbilisi time.
        var tbilisiOffset = TimeSpan.FromHours(4);
        var tbilisiDayStart = DateTime.UtcNow.Add(tbilisiOffset).Date;
        return DateTime.SpecifyKind(tbilisiDayStart.Subtract(tbilisiOffset), DateTimeKind.Utc);
    }

    private async Task<int> CountUserRequestsTodayAsync(Guid userId)
    {
        var dayStartUtc = GetTbilisiDayStartUtc();
        return await _context.AiUsageLogs.CountAsync(a => a.UserId == userId && a.CreatedAt >= dayStartUtc);
    }

    private async Task<string> BuildCourseLessonContextAsync(Guid? courseId, Guid? lessonId, Guid? userId = null, bool includeStudentProject = false)
    {
        var sb = new StringBuilder();

        if (courseId.HasValue && courseId.Value != Guid.Empty)
        {
            var course = await _context.Courses.AsNoTracking()
                .Where(c => c.Id == courseId.Value)
                .Select(c => new { c.Title, c.Description, c.Level })
                .FirstOrDefaultAsync();

            if (course != null)
            {
                sb.AppendLine($"კურსი: {course.Title} (დონე: {course.Level})");
                if (!string.IsNullOrWhiteSpace(course.Description))
                {
                    var desc = course.Description.Length > 600 ? course.Description[..600] : course.Description;
                    sb.AppendLine($"კურსის აღწერა: {desc}");
                }
            }

            if (includeStudentProject && userId.HasValue && userId.Value != Guid.Empty)
            {
                var project = await _context.StudentCourseProjects.AsNoTracking()
                    .FirstOrDefaultAsync(p => p.UserId == userId.Value && p.CourseId == courseId.Value);
                if (project != null)
                {
                    sb.AppendLine($"სტუდენტის არჩეული პერსონალური პროექტი: {project.ProjectTitle}");
                    if (!string.IsNullOrWhiteSpace(project.ProjectDescription))
                        sb.AppendLine($"პროექტის დეტალები: {project.ProjectDescription}");
                }
            }
        }

        if (lessonId.HasValue && lessonId.Value != Guid.Empty)
        {
            var analysis = await _context.LessonAiAnalyses.AsNoTracking()
                .FirstOrDefaultAsync(a => a.LessonId == lessonId.Value);

            if (analysis != null && IsRealVideoSourceType(analysis.SourceType))
            {
                sb.Clear();
                if (includeStudentProject && courseId.HasValue && courseId.Value != Guid.Empty && userId.HasValue && userId.Value != Guid.Empty)
                {
                    var project = await _context.StudentCourseProjects.AsNoTracking()
                        .FirstOrDefaultAsync(p => p.UserId == userId.Value && p.CourseId == courseId.Value);
                    if (project != null)
                        sb.AppendLine($"სტუდენტის არჩეული პერსონალური პროექტი: {project.ProjectTitle}");
                }
                var savedTranscript = await ReadTranscriptFromFileOrDbAsync(analysis);
                if (!string.IsNullOrWhiteSpace(savedTranscript))
                    sb.AppendLine($"ვიდეოდან ამოღებული ტექსტი (Transcript):\n{savedTranscript}");
                sb.AppendLine($"ვიდეოს რეალური შინაარსი (Gemini ვიდეო-ანალიზი): {analysis.Summary}");
                if (!string.IsNullOrWhiteSpace(analysis.TopicsAndKeyPoints))
                    sb.AppendLine($"ვიდეოში ნაჩვენები/გაჟღერებული დეტალები:\n{analysis.TopicsAndKeyPoints}");
                if (!string.IsNullOrWhiteSpace(analysis.KeyTimestampsJson))
                    sb.AppendLine($"დროის ნიშნულები:\n{analysis.KeyTimestampsJson}");
            }
            else
            {
                var lesson = await _context.Lessons.AsNoTracking()
                    .Include(l => l.Section)
                    .Where(l => l.Id == lessonId.Value)
                    .Select(l => new
                    {
                        l.Title,
                        SectionTitle = l.Section != null ? l.Section.Title : "",
                        l.LessonType,
                        l.DurationMinutes,
                        l.ContentText
                    })
                    .FirstOrDefaultAsync();

                if (lesson != null)
                {
                    if (!string.IsNullOrWhiteSpace(lesson.SectionTitle))
                        sb.AppendLine($"მოდული: {lesson.SectionTitle}");
                    sb.AppendLine($"მიმდინარე გაკვეთილი: {lesson.Title} ({lesson.LessonType}, {lesson.DurationMinutes} წთ)");
                    if (!string.IsNullOrWhiteSpace(lesson.ContentText))
                    {
                        var text = lesson.ContentText.Length > 2000 ? lesson.ContentText[..2000] : lesson.ContentText;
                        sb.AppendLine($"გაკვეთილის მასალა:\n{text}");
                    }
                }

                if (analysis != null)
                {
                    sb.AppendLine($"ვიდეოს AI ანალიზი (შეჯამება): {analysis.Summary}");
                    if (!string.IsNullOrWhiteSpace(analysis.TopicsAndKeyPoints))
                        sb.AppendLine($"ვიდეოს თემები:\n{analysis.TopicsAndKeyPoints}");
                }
            }
        }

        return sb.ToString().Trim();
    }

    private static string BuildSystemInstruction(string? customSystemPrompt, string contextBlock)
    {
        var basePrompt = string.IsNullOrWhiteSpace(customSystemPrompt) ? DefaultSystemPrompt : customSystemPrompt.Trim();
        if (string.IsNullOrWhiteSpace(contextBlock))
            return basePrompt;

        return $"{basePrompt}\n\n--- კურსის, ვიდეოსა და სტუდენტის პროექტის კონტექსტი ---\n{contextBlock}";
    }

    private static string BuildVideoAnalysisJsonPrompt(Lesson lesson, string? manualTranscript, bool hasRealVideoFile, int visualKeyframeCount = 0)
    {
        var duration = lesson.DurationMinutes > 0 ? lesson.DurationMinutes : 10;
        var timestampRangeHint = duration >= 25 ? "6-10" : "4-6";
        var extra = !string.IsNullOrWhiteSpace(manualTranscript)
            ? $"\nვიდეოს ტრანსკრიპტი/აღწერა:\n{manualTranscript.Trim()}"
            : string.Empty;

        if (hasRealVideoFile)
        {
            var visualHint = visualKeyframeCount > 0
                ? $"ასევე მიმაგრებულია ვიდეოდან სმარტ-პრინციპით ამოღებული {visualKeyframeCount} ეკრანის კადრი თავისი [MM:SS] დროით. გაითვალისწინე ეკრანზე ნაჩვენები კოდი, სლაიდები, დიაგრამები და ინსტრუმენტებიც!\n"
                : string.Empty;

            return
                $"ქვემოთ მოცემულია ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{manualTranscript}\n\n" +
                visualHint +
                $"კრიტიკული წესი: გააანალიზე მხოლოდ და უშუალოდ ზემოთ მოცემული ვიდეოს ტრანსკრიპტი{(visualKeyframeCount > 0 ? " და მიმაგრებული ეკრანის კადრები" : "")}. არ მოიგონო ისეთი თემები, რაც ვიდეოში არ არის!\n" +
                "დააბრუნე სტრუქტურირებული ანალიზი ქართულ ენაზე მხოლოდ JSON ფორმატით:\n" +
                "{\n" +
                "  \"summary\": \"ვიდეოს რეალური შინაარსის ზუსტი შეჯამება (3-5 წინადადება)\",\n" +
                "  \"topicsAndKeyPoints\": \"ტრანსკრიპტსა და ეკრანზე ნაჩვენები კონკრეტული თემები, კოდი, ინსტრუმენტები და ნაბიჯები\",\n" +
                "  \"practiceConcept\": \"მთავარი იდეა ან პრაქტიკული დასკვნა უშუალოდ ამ ვიდეოდან\",\n" +
                "  \"keyTimestamps\": [\n" +
                "    { \"timestamp\": \"00:15\", \"seconds\": 15, \"title\": \"მომენტის სათაური\", \"note\": \"რა ხდება/ჩანს/ისმის ამ წამზე ვიდეოში\" }\n" +
                "  ]\n" +
                "}\n" +
                $"შექმენი {timestampRangeHint} ზუსტი keyTimestamps პუნქტი ტრანსკრიპტსა და ეკრანის კადრებში მითითებული დროების მიხედვით.";
        }

        return
            $"გააანალიზე ეს სასწავლო გაკვეთილი:\n" +
            $"კურსი: {lesson.Section?.Course?.Title}\n" +
            $"მოდული: {lesson.Section?.Title}\n" +
            $"გაკვეთილი: {lesson.Title} (ხანგრძლივობა: {duration} წუთი)\n" +
            $"დამატებითი ტექსტი: {lesson.ContentText}{extra}\n\n" +
            "დააბრუნე დეტალური ანალიზი ქართულ ენაზე მხოლოდ JSON ფორმატით:\n" +
            "{\n" +
            "  \"transcript\": \"გაკვეთილის სტრუქტურირებული ტექსტური კონსპექტი/ტრანსკრიპტი\",\n" +
            "  \"summary\": \"გაკვეთილის მოკლე და ზუსტი შეჯამება (3-5 წინადადება)\",\n" +
            "  \"topicsAndKeyPoints\": \"ძირითადი საკითხების, ინსტრუმენტების და ნაბიჯების ჩამონათვალი\",\n" +
            "  \"practiceConcept\": \"1 მთავარი პრაქტიკული უნარი, რასაც სტუდენტი ამ გაკვეთილით სწავლობს\",\n" +
            "  \"keyTimestamps\": [\n" +
            "    { \"timestamp\": \"00:30\", \"seconds\": 30, \"title\": \"საკვანძო თემა\", \"note\": \"მოკლე ჩანაწერი ამ მომენტზე\" }\n" +
            "  ]\n" +
            "}\n" +
            $"შექმენი 4-6 keyTimestamps პუნქტი 0-დან {duration * 60} წამამდე დიაპაზონში.";
    }

}
