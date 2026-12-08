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
        "შენ ხარ TOTC ონლაინ აკადემიის AI მენტორი. უპასუხე ქართულ ენაზე (თუ მომხმარებელი სხვა ენაზე არ გწერს), ზუსტად, მოკლედ და მკაფიოდ — მხოლოდ კურსისა და მიმდინარე გაკვეთილის რეალურ მასალაზე დაყრდნობით.";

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

        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, dto.CourseId);
        var asksAboutProject = message.Contains("პროექტ", StringComparison.OrdinalIgnoreCase)
            || message.Contains("დავალებ", StringComparison.OrdinalIgnoreCase);
        var contextBlock = await BuildCourseLessonContextAsync(dto.CourseId, dto.LessonId, userId, includeStudentProject: asksAboutProject);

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
        await LogUsageAsync(userId, dto.CourseId, dto.LessonId, "Chat", config.Model, promptTokens, completionTokens);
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
        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, dto.CourseId);
        var contextBlock = await BuildCourseLessonContextAsync(dto.CourseId, dto.LessonId, userId, includeStudentProject: false);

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
        await LogUsageAsync(userId, dto.CourseId, dto.LessonId, "Summarize", config.Model, promptTokens, completionTokens);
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

        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, dto.CourseId);
        var contextBlock = await BuildCourseLessonContextAsync(dto.CourseId, dto.LessonId, userId, includeStudentProject: false);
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
        await LogUsageAsync(userId, dto.CourseId, dto.LessonId, "ExplainQuiz", config.Model, promptTokens, completionTokens);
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

    private async Task<(string FileUri, string MimeType)?> TryUploadLessonVideoToGeminiAsync(string apiKey, string rawVideoUrl, string displayTag)
    {
        string? tempFilePath = null;
        try
        {
            rawVideoUrl = rawVideoUrl?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(rawVideoUrl)) return null;

            string? localFilePath = ResolveLocalVideoPath(rawVideoUrl);
            string mimeType = "video/mp4";

            if (localFilePath == null)
            {
                string? remoteMp4Url = ResolveDownloadableVideoUrl(rawVideoUrl);
                if (string.IsNullOrWhiteSpace(remoteMp4Url)) return null;

                using var headResp = await _httpClient.SendAsync(new HttpRequestMessage(HttpMethod.Head, remoteMp4Url));
                if (!headResp.IsSuccessStatusCode) return null;

                if (headResp.Content.Headers.ContentLength is long len && (len <= 0 || len > MaxVideoBytesForAnalysis))
                    return null;

                tempFilePath = Path.Combine(Path.GetTempPath(), $"gemini_vid_{Guid.NewGuid():N}.mp4");
                using var dlResp = await _httpClient.GetAsync(remoteMp4Url, HttpCompletionOption.ResponseHeadersRead);
                if (!dlResp.IsSuccessStatusCode) return null;

                mimeType = dlResp.Content.Headers.ContentType?.MediaType ?? "video/mp4";
                if (!mimeType.StartsWith("video/", StringComparison.OrdinalIgnoreCase))
                    mimeType = "video/mp4";

                await using (var remoteStream = await dlResp.Content.ReadAsStreamAsync())
                await using (var fs = new FileStream(tempFilePath, FileMode.Create, FileAccess.Write, FileShare.None))
                {
                    var buffer = new byte[81920];
                    long total = 0;
                    int read;
                    while ((read = await remoteStream.ReadAsync(buffer)) > 0)
                    {
                        total += read;
                        if (total > MaxVideoBytesForAnalysis) return null;
                        await fs.WriteAsync(buffer.AsMemory(0, read));
                    }
                }
                localFilePath = tempFilePath;
            }

            var fileInfo = new FileInfo(localFilePath);
            if (!fileInfo.Exists || fileInfo.Length <= 0 || fileInfo.Length > MaxVideoBytesForAnalysis)
                return null;

            // 1. Start Gemini resumable upload
            using var startReq = new HttpRequestMessage(HttpMethod.Post, "https://generativelanguage.googleapis.com/upload/v1beta/files");
            startReq.Headers.Add("x-goog-api-key", apiKey);
            startReq.Headers.Add("X-Goog-Upload-Protocol", "resumable");
            startReq.Headers.Add("X-Goog-Upload-Command", "start");
            startReq.Headers.Add("X-Goog-Upload-Header-Content-Length", fileInfo.Length.ToString());
            startReq.Headers.Add("X-Goog-Upload-Header-Content-Type", mimeType);
            startReq.Content = JsonContent.Create(new { file = new { display_name = $"lesson_{displayTag}" } });

            using var startResp = await _httpClient.SendAsync(startReq);
            if (!startResp.IsSuccessStatusCode) return null;

            if (!startResp.Headers.TryGetValues("X-Goog-Upload-URL", out var uploadUrls))
                return null;
            var uploadUrl = uploadUrls.FirstOrDefault();
            if (string.IsNullOrWhiteSpace(uploadUrl)) return null;

            // 2. Upload file bytes
            await using var fileStream = new FileStream(localFilePath, FileMode.Open, FileAccess.Read, FileShare.Read);
            using var uploadReq = new HttpRequestMessage(HttpMethod.Post, uploadUrl);
            uploadReq.Headers.Add("X-Goog-Upload-Offset", "0");
            uploadReq.Headers.Add("X-Goog-Upload-Command", "upload, finalize");
            uploadReq.Content = new StreamContent(fileStream);
            uploadReq.Content.Headers.ContentLength = fileInfo.Length;
            uploadReq.Content.Headers.ContentType = new MediaTypeHeaderValue(mimeType);

            using var uploadResp = await _httpClient.SendAsync(uploadReq);
            if (!uploadResp.IsSuccessStatusCode) return null;

            var uploadBody = await uploadResp.Content.ReadAsStringAsync();
            using var uploadDoc = JsonDocument.Parse(uploadBody);
            if (!uploadDoc.RootElement.TryGetProperty("file", out var fileObj)) return null;
            var fileUri = fileObj.TryGetProperty("uri", out var uriEl) ? uriEl.GetString() : null;
            var fileName = fileObj.TryGetProperty("name", out var nameEl) ? nameEl.GetString() : null;
            var state = fileObj.TryGetProperty("state", out var stateEl) ? stateEl.GetString() : null;

            if (string.IsNullOrWhiteSpace(fileUri) || string.IsNullOrWhiteSpace(fileName)) return null;

            // 3. Poll until Gemini finishes processing video (ACTIVE)
            for (int attempt = 0; attempt < 18 && !string.Equals(state, "ACTIVE", StringComparison.OrdinalIgnoreCase); attempt++)
            {
                if (string.Equals(state, "FAILED", StringComparison.OrdinalIgnoreCase)) return null;
                await Task.Delay(3000);
                using var pollReq = new HttpRequestMessage(HttpMethod.Get, $"https://generativelanguage.googleapis.com/v1beta/{fileName}");
                pollReq.Headers.Add("x-goog-api-key", apiKey);
                using var pollResp = await _httpClient.SendAsync(pollReq);
                if (!pollResp.IsSuccessStatusCode) break;
                var pollBody = await pollResp.Content.ReadAsStringAsync();
                using var pollDoc = JsonDocument.Parse(pollBody);
                state = pollDoc.RootElement.TryGetProperty("state", out var st) ? st.GetString() : state;
            }

            if (!string.Equals(state, "ACTIVE", StringComparison.OrdinalIgnoreCase)) return null;
            return (fileUri, mimeType);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Multimodal video upload fallback triggered for tag {DisplayTag}", displayTag);
            return null;
        }
        finally
        {
            if (!string.IsNullOrWhiteSpace(tempFilePath) && File.Exists(tempFilePath))
            {
                try { File.Delete(tempFilePath); } catch { }
            }
        }
    }

    private static string? ResolveLocalVideoPath(string rawVideoUrl)
    {
        var clean = rawVideoUrl.Split('?')[0].TrimStart('/');
        var candidate1 = Path.Combine(Directory.GetCurrentDirectory(), clean.Replace('/', Path.DirectorySeparatorChar));
        if (File.Exists(candidate1)) return candidate1;

        var fileName = Path.GetFileName(clean);
        var candidate2 = Path.Combine(Directory.GetCurrentDirectory(), "protected_uploads", fileName);
        if (File.Exists(candidate2)) return candidate2;

        return null;
    }

    private string? ResolveDownloadableVideoUrl(string rawVideoUrl)
    {
        if (rawVideoUrl.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
            rawVideoUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            if (rawVideoUrl.Contains("iframe.mediadelivery.net/embed/", StringComparison.OrdinalIgnoreCase) && _bunnyStreamService != null)
            {
                var guid = rawVideoUrl.Split('?')[0].TrimEnd('/').Split('/').LastOrDefault();
                if (!string.IsNullOrWhiteSpace(guid))
                    return _bunnyStreamService.GenerateSignedPlayback(guid, 3600).DirectPlayUrl;
            }

            if (rawVideoUrl.Contains(".mp4", StringComparison.OrdinalIgnoreCase) ||
                rawVideoUrl.Contains(".webm", StringComparison.OrdinalIgnoreCase))
            {
                return rawVideoUrl;
            }
            return null;
        }

        if (Guid.TryParse(rawVideoUrl, out _) && _bunnyStreamService != null)
        {
            var cfg = _bunnyStreamService.GetConfig();
            if (!string.IsNullOrWhiteSpace(cfg.LibraryId) && !string.IsNullOrWhiteSpace(cfg.ApiKey))
                return _bunnyStreamService.GenerateSignedPlayback(rawVideoUrl, 3600).DirectPlayUrl;
        }

        return null;
    }

    private async Task<(string Reply, int PromptTokens, int CompletionTokens)> CallGeminiAsync(
        string apiKey,
        string model,
        string systemText,
        List<object> contents,
        string? responseMimeType = null,
        int maxOutputTokens = 1400)
    {
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        request.Headers.Add("x-goog-api-key", apiKey);

        object generationConfig = string.IsNullOrWhiteSpace(responseMimeType)
            ? new { temperature = 0.4, maxOutputTokens }
            : new { temperature = 0.3, maxOutputTokens, responseMimeType };

        var payload = new
        {
            systemInstruction = new { parts = new[] { new { text = systemText } } },
            contents,
            generationConfig
        };

        request.Content = JsonContent.Create(payload, options: JsonOptions);

        using var response = await _httpClient.SendAsync(request);
        var body = await response.Content.ReadAsStringAsync();

        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("Gemini API error ({Status}): {Body}", (int)response.StatusCode, body);
            throw new InvalidOperationException($"Gemini API შეცდომა ({(int)response.StatusCode}). გადაამოწმეთ API გასაღები ან მოდელის სახელი.");
        }

        using var doc = JsonDocument.Parse(body);
        var root = doc.RootElement;

        string replyText = string.Empty;
        if (root.TryGetProperty("candidates", out var candidates) && candidates.GetArrayLength() > 0)
        {
            var first = candidates[0];
            if (first.TryGetProperty("content", out var content) &&
                content.TryGetProperty("parts", out var parts) &&
                parts.GetArrayLength() > 0 &&
                parts[0].TryGetProperty("text", out var textEl))
            {
                replyText = textEl.GetString() ?? string.Empty;
            }
        }

        if (string.IsNullOrWhiteSpace(replyText))
            throw new InvalidOperationException("AI-მ ცარიელი პასუხი დააბრუნა.");

        int promptTokens = 0;
        int completionTokens = 0;
        if (root.TryGetProperty("usageMetadata", out var usage))
        {
            if (usage.TryGetProperty("promptTokenCount", out var pt)) promptTokens = pt.GetInt32();
            if (usage.TryGetProperty("candidatesTokenCount", out var ct)) completionTokens = ct.GetInt32();
        }

        return (replyText.Trim(), promptTokens, completionTokens);
    }

    private static T? ParseJsonPayload<T>(string rawText) where T : class
    {
        if (string.IsNullOrWhiteSpace(rawText)) return null;
        var clean = rawText.Trim();
        if (clean.StartsWith("```", StringComparison.Ordinal))
        {
            var firstNewline = clean.IndexOf('\n');
            if (firstNewline >= 0) clean = clean[(firstNewline + 1)..];
            if (clean.EndsWith("```", StringComparison.Ordinal)) clean = clean[..^3];
            clean = clean.Trim();
        }

        try
        {
            return JsonSerializer.Deserialize<T>(clean, JsonOptions);
        }
        catch
        {
            return null;
        }
    }

    private static List<VideoKeyTimestampDto> NormalizeTimestamps(List<VideoKeyTimestampDto>? items, int durationMinutes)
    {
        var maxSec = Math.Max(60, (durationMinutes > 0 ? durationMinutes : 10) * 60);
        if (items == null) return new List<VideoKeyTimestampDto>();

        return items
            .Where(t => !string.IsNullOrWhiteSpace(t.Title))
            .Select(t =>
            {
                var secs = Math.Clamp(t.Seconds, 0, maxSec);
                var ts = !string.IsNullOrWhiteSpace(t.Timestamp) ? t.Timestamp.Trim() : $"{secs / 60:D2}:{secs % 60:D2}";
                return new VideoKeyTimestampDto
                {
                    Timestamp = ts,
                    Seconds = secs,
                    Title = t.Title.Trim(),
                    Note = (t.Note ?? string.Empty).Trim()
                };
            })
            .OrderBy(t => t.Seconds)
            .ToList();
    }

    private static LessonAiAnalysisDto MapAnalysisDto(LessonAiAnalysis entity)
    {
        List<VideoKeyTimestampDto> timestamps = new();
        try
        {
            if (!string.IsNullOrWhiteSpace(entity.KeyTimestampsJson))
                timestamps = JsonSerializer.Deserialize<List<VideoKeyTimestampDto>>(entity.KeyTimestampsJson, JsonOptions) ?? new();
        }
        catch { }

        return new LessonAiAnalysisDto
        {
            LessonId = entity.LessonId,
            Summary = entity.Summary,
            TopicsAndKeyPoints = entity.TopicsAndKeyPoints,
            TranscriptText = entity.TranscriptText,
            TranscriptFileName = !string.IsNullOrWhiteSpace(entity.TranscriptFilePath) ? Path.GetFileName(entity.TranscriptFilePath) : null,
            PracticeConcept = entity.PracticeConcept,
            KeyTimestamps = timestamps,
            CheatSheet = ParseCheatSheetJson(entity.LessonId, entity.CheatSheetJson, isCached: true),
            SourceType = entity.SourceType,
            AnalyzedAt = entity.AnalyzedAt
        };
    }

    private static LessonCheatSheetDto? ParseCheatSheetJson(Guid lessonId, string? json, bool isCached)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try
        {
            var payload = JsonSerializer.Deserialize<CheatSheetJsonPayload>(json, JsonOptions);
            if (payload == null) return null;
            return new LessonCheatSheetDto
            {
                LessonId = lessonId,
                Title = payload.Title ?? string.Empty,
                KeyItems = payload.KeyItems ?? new(),
                QuickRules = payload.QuickRules ?? new(),
                IsCached = isCached
            };
        }
        catch
        {
            return null;
        }
    }

    private sealed class CheatSheetJsonPayload
    {
        public string? Title { get; set; }
        public List<CheatSheetItemDto>? KeyItems { get; set; }
        public List<string>? QuickRules { get; set; }
    }

    private static async Task<string> SaveTranscriptFileAsync(
        Guid lessonId,
        string transcriptText,
        List<VideoKeyTimestampDto> timestamps,
        string? summary)
    {
        var dir = Path.Combine(Directory.GetCurrentDirectory(), "protected_uploads", "transcripts");
        if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);

        var fileName = $"transcript_{lessonId:N}.txt";
        var fullPath = Path.Combine(dir, fileName);

        var sb = new StringBuilder();
        sb.AppendLine($"=== LESSON VIDEO TRANSCRIPT ({lessonId}) ===");
        sb.AppendLine($"GeneratedAtUtc: {DateTime.UtcNow:O}");
        sb.AppendLine();
        sb.AppendLine("[TRANSCRIPT]");
        sb.AppendLine(transcriptText);
        if (!string.IsNullOrWhiteSpace(summary))
        {
            sb.AppendLine();
            sb.AppendLine("[SUMMARY]");
            sb.AppendLine(summary);
        }
        if (timestamps.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("[TIMESTAMPS]");
            foreach (var ts in timestamps)
            {
                sb.AppendLine($"[{ts.Timestamp}] {ts.Title}: {ts.Note}");
            }
        }

        await File.WriteAllTextAsync(fullPath, sb.ToString(), Encoding.UTF8);
        return Path.Combine("protected_uploads", "transcripts", fileName);
    }

    private static async Task<string> ReadTranscriptFromFileOrDbAsync(LessonAiAnalysis? analysis)
    {
        if (analysis == null) return string.Empty;

        if (!string.IsNullOrWhiteSpace(analysis.TranscriptFilePath))
        {
            var fullPath = Path.IsPathRooted(analysis.TranscriptFilePath)
                ? analysis.TranscriptFilePath
                : Path.Combine(Directory.GetCurrentDirectory(), analysis.TranscriptFilePath);

            if (File.Exists(fullPath))
            {
                try
                {
                    var fileText = await File.ReadAllTextAsync(fullPath, Encoding.UTF8);
                    if (!string.IsNullOrWhiteSpace(fileText))
                        return fileText.Length > 8000 ? fileText[..8000] : fileText;
                }
                catch { }
            }
        }

        return analysis.TranscriptText ?? string.Empty;
    }

    private static StudentLessonTaskDto MapTaskDto(StudentLessonTask entity) => new()
    {
        LessonId = entity.LessonId,
        ProjectTitleSnapshot = entity.ProjectTitleSnapshot,
        TaskTitle = entity.TaskTitle,
        TaskInstructions = entity.TaskInstructions,
        StudentSubmission = entity.StudentSubmission,
        AiFeedback = entity.AiFeedback,
        ScoreOutOf10 = entity.ScoreOutOf10,
        AiImprovementSuggestions = entity.AiImprovementSuggestions,
        IsCompleted = entity.IsCompleted,
        IsLocked = entity.IsCompleted
            || !string.IsNullOrWhiteSpace(entity.StudentSubmission)
            || !string.IsNullOrWhiteSpace(entity.AiFeedback),
        CompletedAt = entity.CompletedAt
    };

    private async Task LogUsageAsync(Guid userId, Guid? courseId, Guid? lessonId, string actionType, string model, int promptTokens, int completionTokens)
    {
        _context.AiUsageLogs.Add(new AiUsageLog
        {
            UserId = userId,
            CourseId = courseId,
            LessonId = lessonId,
            ActionType = actionType,
            Model = model,
            PromptTokens = promptTokens,
            CompletionTokens = completionTokens,
            CreatedAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
    }

    private async Task<AiStoredConfig> LoadInternalConfigAsync()
    {
        var fallbackModel = _configuration["Gemini:Model"] ?? "gemini-3.5-flash-lite";
        var defaults = new AiStoredConfig
        {
            IsEnabled = true,
            Model = string.IsNullOrWhiteSpace(fallbackModel) ? "gemini-3.5-flash-lite" : fallbackModel,
            DailyLimitPerUser = 30,
            RequireAiSubscription = true,
            SystemPrompt = DefaultSystemPrompt
        };

        var setting = await _context.SiteSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == AiSettingsKey);
        if (setting == null || string.IsNullOrWhiteSpace(setting.Value))
            return defaults;

        try
        {
            var parsed = JsonSerializer.Deserialize<AiStoredConfig>(setting.Value, JsonOptions);
            if (parsed == null) return defaults;
            if (string.IsNullOrWhiteSpace(parsed.Model)) parsed.Model = defaults.Model;
            if (parsed.DailyLimitPerUser <= 0) parsed.DailyLimitPerUser = defaults.DailyLimitPerUser;
            if (string.IsNullOrWhiteSpace(parsed.SystemPrompt)) parsed.SystemPrompt = DefaultSystemPrompt;
            return parsed;
        }
        catch
        {
            return defaults;
        }
    }

    private string ResolveApiKey(AiStoredConfig config) =>
        !string.IsNullOrWhiteSpace(config.ApiKey)
            ? config.ApiKey.Trim()
            : (_configuration["Gemini:ApiKey"] ?? string.Empty).Trim();

    private static string MaskKey(string key)
    {
        if (string.IsNullOrWhiteSpace(key)) return string.Empty;
        if (key.Length <= 8) return "••••••••";
        return $"{key[..4]}••••••••{key[^4..]}";
    }

    private sealed class AiStoredConfig
    {
        public bool IsEnabled { get; set; } = true;
        public string Model { get; set; } = "gemini-3.5-flash-lite";
        public int DailyLimitPerUser { get; set; } = 30;
        public bool RequireAiSubscription { get; set; } = true;
        public string SystemPrompt { get; set; } = DefaultSystemPrompt;
        public string? ApiKey { get; set; }
    }

    private sealed class VideoAnalysisJsonPayload
    {
        public string? Transcript { get; set; }
        public string? Summary { get; set; }
        public string? TopicsAndKeyPoints { get; set; }
        public string? PracticeConcept { get; set; }
        public List<VideoKeyTimestampDto>? KeyTimestamps { get; set; }
    }

    private sealed class GeneratedTaskJsonPayload
    {
        public string? TaskTitle { get; set; }
        public string? TaskInstructions { get; set; }
    }

    private sealed class TaskReviewJsonPayload
    {
        public bool Passed { get; set; }
        public int? Score { get; set; }
        public string? Feedback { get; set; }
        public string? ImprovementSuggestions { get; set; }
    }

    private sealed class GeneratedQuizJsonPayload
    {
        public string? Title { get; set; }
        public List<GeneratedQuizQuestionDto>? Questions { get; set; }
    }
}
