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
public class AiAssistantService : IAiAssistantService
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
        var hasAccess = user != null && HasAiAccess(user, config.RequireAiSubscription);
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

    public async Task<LessonAiAnalysisDto?> GetLessonAnalysisAsync(Guid userId, Guid lessonId)
    {
        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        if (lesson == null) throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");
        if (string.IsNullOrWhiteSpace(lesson.VideoUrl)) return null;

        await EnsureUserCanReadLessonAiAsync(userId, lesson.Section?.CourseId);

        var entity = await _context.LessonAiAnalyses.AsNoTracking()
            .FirstOrDefaultAsync(a => a.LessonId == lessonId);
        return entity == null ? null : MapAnalysisDto(entity);
    }

    public async Task<LessonAiAnalysisDto> AnalyzeLessonVideoAsync(Guid userId, Guid lessonId, AnalyzeLessonVideoRequestDto dto)
    {
        var lesson = await _context.Lessons
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null || lesson.Section == null)
            throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        var courseId = lesson.Section.CourseId;
        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);

        if (string.IsNullOrWhiteSpace(lesson.VideoUrl) && string.IsNullOrWhiteSpace(dto.ManualTranscript))
            throw new InvalidOperationException("ამ გაკვეთილზე ვიდეო არ არის ატვირთული.");

        var existing = await _context.LessonAiAnalyses.FirstOrDefaultAsync(a => a.LessonId == lessonId);
        var caller = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        var canForceRefresh = caller != null && (caller.Role == UserRole.Admin || caller.Role == UserRole.Instructor);
        var allowForceRefresh = dto.ForceRefresh && canForceRefresh;

        var videoChanged = existing != null && !string.IsNullOrWhiteSpace(lesson.VideoUrl) &&
                           !string.Equals(existing.AnalyzedVideoUrl, lesson.VideoUrl, StringComparison.OrdinalIgnoreCase);
        var needsTranscriptExtraction = existing != null && string.IsNullOrWhiteSpace(existing.TranscriptText) && !string.IsNullOrWhiteSpace(lesson.VideoUrl);
        if (existing != null && !allowForceRefresh && !videoChanged && !needsTranscriptExtraction && (string.IsNullOrWhiteSpace(dto.ManualTranscript) || !canForceRefresh))
        {
            if (!string.IsNullOrWhiteSpace(lesson.VideoUrl) && !string.IsNullOrWhiteSpace(existing.TranscriptText))
            {
                try
                {
                    await EnsureAutoLessonQuizBankAsync(lesson, existing.TranscriptText, existing.Summary, existing.TopicsAndKeyPoints, apiKey, config.Model, userId);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Auto quiz bank check failed for cached lesson {LessonId}", lessonId);
                }
            }
            return MapAnalysisDto(existing);
        }

        string? uploadedFileUri = null;
        string? uploadedMime = null;
        string sourceType = !string.IsNullOrWhiteSpace(dto.ManualTranscript) ? "ManualTranscript" : "LessonContext";

        // Attempt real multimodal video understanding via Gemini Files API when video file/MP4 is reachable
        if (string.IsNullOrWhiteSpace(dto.ManualTranscript) && !string.IsNullOrWhiteSpace(lesson.VideoUrl))
        {
            var videoUploadResult = await TryUploadLessonVideoToGeminiAsync(apiKey, lesson.VideoUrl, lesson.Id.ToString("N"));
            if (videoUploadResult.HasValue)
            {
                uploadedFileUri = videoUploadResult.Value.FileUri;
                uploadedMime = videoUploadResult.Value.MimeType;
                sourceType = "GeminiVideoFile";
            }
        }

        var hasRealVideoFile = !string.IsNullOrWhiteSpace(uploadedFileUri);
        int promptTokens = 0;
        int completionTokens = 0;
        string extractedTranscript = (dto.ManualTranscript ?? string.Empty).Trim();

        // STEP 1 (After video upload): Extract full verbatim transcript from the video first
        if (hasRealVideoFile && string.IsNullOrWhiteSpace(extractedTranscript))
        {
            var transcriptPrompt =
                "უყურე და მოუსმინე ამ ვიდეო ფაილს თავიდან ბოლომდე. " +
                "ამოიღე და ჩამოწერე ვიდეოში არსებული სრული ტექსტი/ტრანსკრიპტი დროის ნიშნულებით ([00:00] ფორმატში): " +
                "ჩაწერე ყველა ნათქვამი ფრაზა, სიმღერის ტექსტი (ორიგინალ ენაზე + ქართული თარგმანი/შინაარსი), ეკრანზე ნაჩვენები წარწერები, კოდი ან ვიზუალური მოქმედებები. " +
                "არ გამოტოვო არაფერი და არ მოიგონო ისეთი რამ, რაც ვიდეოში არ არის!";

            var transcriptContents = new List<object>
            {
                new
                {
                    role = "user",
                    parts = new object[]
                    {
                        new { fileData = new { mimeType = uploadedMime ?? "video/mp4", fileUri = uploadedFileUri } },
                        new { text = transcriptPrompt }
                    }
                }
            };

            var transcriptSystem =
                "შენ ხარ პროფესიონალი ვიდეო-ტრანსკრიბერი. ამოიღე სრული სიტყვასიტყვითი ტექსტი და ვიზუალური/აუდიო აღწერა მხოლოდ ამ ვიდეოდან.";

            var (rawTranscript, tPt, tCt) = await CallGeminiAsync(
                apiKey,
                config.Model,
                transcriptSystem,
                transcriptContents,
                maxOutputTokens: 3000);

            extractedTranscript = rawTranscript.Trim();
            promptTokens += tPt;
            completionTokens += tCt;
        }

        // STEP 2: Run structured AI analysis grounded on the extracted transcript (or fallback lesson context)
        var prompt = BuildVideoAnalysisJsonPrompt(lesson, extractedTranscript, hasRealVideoFile);
        var analysisSystemPrompt = hasRealVideoFile
            ? "შენ ხარ ზუსტი ვიდეო-ანალიზატორი. გააანალიზე მხოლოდ მოცემული ვიდეო-ტრანსკრიპტი და არასოდეს მოიგონო თემები, რაც ტრანსკრიპტში არ წერია. უპასუხე ქართულ ენაზე."
            : DefaultSystemPrompt;

        var analysisContents = new List<object>
        {
            new { role = "user", parts = new[] { new { text = prompt } } }
        };

        var (jsonText, aPt, aCt) = await CallGeminiAsync(
            apiKey,
            config.Model,
            analysisSystemPrompt,
            analysisContents,
            responseMimeType: "application/json",
            maxOutputTokens: 2200);

        promptTokens += aPt;
        completionTokens += aCt;

        var parsed = ParseJsonPayload<VideoAnalysisJsonPayload>(jsonText) ?? new VideoAnalysisJsonPayload
        {
            Summary = jsonText,
            TopicsAndKeyPoints = lesson.ContentText ?? lesson.Title,
            PracticeConcept = lesson.Title
        };

        var sanitizedTimestamps = NormalizeTimestamps(parsed.KeyTimestamps, lesson.DurationMinutes);
        var timestampsJson = JsonSerializer.Serialize(sanitizedTimestamps, JsonOptions);
        var transcriptText = !string.IsNullOrWhiteSpace(extractedTranscript)
            ? extractedTranscript
            : (parsed.Transcript ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(transcriptText))
        {
            transcriptText = string.Join("\n\n", new[] { parsed.Summary, parsed.TopicsAndKeyPoints }.Where(s => !string.IsNullOrWhiteSpace(s)));
        }

        // Persist extracted transcript into a standalone .txt file for reuse across quizzes, tasks, notes, and chat
        var transcriptFilePath = await SaveTranscriptFileAsync(lessonId, transcriptText, sanitizedTimestamps, parsed.Summary);

        if (existing == null)
        {
            existing = new LessonAiAnalysis
            {
                LessonId = lessonId,
                Summary = (parsed.Summary ?? string.Empty).Trim(),
                TopicsAndKeyPoints = (parsed.TopicsAndKeyPoints ?? string.Empty).Trim(),
                TranscriptText = transcriptText,
                TranscriptFilePath = transcriptFilePath,
                PracticeConcept = (parsed.PracticeConcept ?? string.Empty).Trim(),
                KeyTimestampsJson = timestampsJson,
                SourceType = sourceType,
                AnalyzedVideoUrl = lesson.VideoUrl,
                AnalyzedAt = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow
            };
            _context.LessonAiAnalyses.Add(existing);
        }
        else
        {
            existing.Summary = (parsed.Summary ?? string.Empty).Trim();
            existing.TopicsAndKeyPoints = (parsed.TopicsAndKeyPoints ?? string.Empty).Trim();
            existing.TranscriptText = transcriptText;
            existing.TranscriptFilePath = transcriptFilePath;
            existing.PracticeConcept = (parsed.PracticeConcept ?? string.Empty).Trim();
            existing.KeyTimestampsJson = timestampsJson;
            existing.SourceType = sourceType;
            existing.AnalyzedVideoUrl = lesson.VideoUrl;
            existing.CheatSheetJson = null;
            existing.AnalyzedAt = DateTime.UtcNow;
            existing.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
        await LogUsageAsync(userId, courseId, lessonId, "AnalyzeVideo", config.Model, promptTokens, completionTokens);

        if (hasRealVideoFile && !string.IsNullOrWhiteSpace(transcriptText))
        {
            try
            {
                await EnsureAutoLessonQuizBankAsync(lesson, transcriptText, parsed.Summary, parsed.TopicsAndKeyPoints, apiKey, config.Model, userId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Auto quiz bank generation failed for lesson {LessonId}", lessonId);
            }
        }

        return MapAnalysisDto(existing);
    }

    public async Task<LessonCheatSheetDto> GetOrGenerateLessonCheatSheetAsync(Guid userId, Guid lessonId)
    {
        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        if (lesson == null)
            throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        var courseId = lesson.Section?.CourseId;
        await EnsureUserCanReadLessonAiAsync(userId, courseId);

        var analysis = await _context.LessonAiAnalyses
            .FirstOrDefaultAsync(a => a.LessonId == lessonId);

        var cached = ParseCheatSheetJson(lessonId, analysis?.CheatSheetJson, isCached: true);
        if (cached != null)
            return cached;

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId, enforceDailyLimit: false);

        if (analysis == null)
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto());
            analysis = await _context.LessonAiAnalyses
                .FirstOrDefaultAsync(a => a.LessonId == lessonId);
        }

        var savedTranscript = await ReadTranscriptFromFileOrDbAsync(analysis);
        var sourceText = !string.IsNullOrWhiteSpace(savedTranscript)
            ? $"ტრანსკრიპტი:\n{savedTranscript}\n\nშეჯამება: {analysis?.Summary}\nთემები: {analysis?.TopicsAndKeyPoints}"
            : $"გაკვეთილი: {lesson.Title}\nშინაარსი: {lesson.ContentText}\nშეჯამება: {analysis?.Summary}";

        var prompt =
            $"{sourceText}\n\n" +
            "შექმენი ამ გაკვეთილის მოკლე, პრაქტიკული „კონსპექტი / Cheat Sheet“ გამართულ ქართულ ენაზე, მხოლოდ ამ გაკვეთილის რეალურ მასალაზე დაყრდნობით (გარე თემების გარეშე):\n" +
            "- title: კონსპექტის მოკლე სათაური\n" +
            "- keyItems: 4-დან 8-მდე მთავარი თეგი, ბრძანება, ფუნქცია ან ცნება ({ \"label\": \"კოდი/ბრძანება/თეგი\", \"description\": \"მოკლე, ზუსტი განმარტება ქართულად\" })\n" +
            "- quickRules: 3-დან 5-მდე მოკლე დასამახსოვრებელი წესი\n" +
            "დააბრუნე მხოლოდ JSON: {\"title\":\"...\",\"keyItems\":[{\"label\":\"...\",\"description\":\"...\"}],\"quickRules\":[\"...\"]}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, DefaultSystemPrompt, contents, responseMimeType: "application/json", maxOutputTokens: 1100);
        await LogUsageAsync(userId, courseId, lessonId, "CheatSheet", config.Model, pt, ct);

        var parsed = ParseJsonPayload<CheatSheetJsonPayload>(jsonText) ?? new CheatSheetJsonPayload
        {
            Title = $"{lesson.Title} — კონსპექტი",
            KeyItems = new List<CheatSheetItemDto>(),
            QuickRules = new List<string> { analysis?.Summary ?? lesson.Title }
        };

        var normalized = new CheatSheetJsonPayload
        {
            Title = string.IsNullOrWhiteSpace(parsed.Title) ? $"{lesson.Title} — კონსპექტი" : parsed.Title.Trim(),
            KeyItems = (parsed.KeyItems ?? new())
                .Where(i => !string.IsNullOrWhiteSpace(i.Label) || !string.IsNullOrWhiteSpace(i.Description))
                .Take(10)
                .Select(i => new CheatSheetItemDto
                {
                    Label = (i.Label ?? string.Empty).Trim(),
                    Description = (i.Description ?? string.Empty).Trim()
                })
                .ToList(),
            QuickRules = (parsed.QuickRules ?? new())
                .Where(r => !string.IsNullOrWhiteSpace(r))
                .Take(6)
                .Select(r => r.Trim())
                .ToList()
        };

        var serialized = JsonSerializer.Serialize(normalized, JsonOptions);
        if (analysis == null)
        {
            analysis = new LessonAiAnalysis
            {
                LessonId = lessonId,
                Summary = lesson.Title,
                TopicsAndKeyPoints = lesson.Title,
                CheatSheetJson = serialized,
                SourceType = "LessonContext",
                AnalyzedAt = DateTime.UtcNow
            };
            _context.LessonAiAnalyses.Add(analysis);
        }
        else
        {
            analysis.CheatSheetJson = serialized;
            analysis.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();

        return new LessonCheatSheetDto
        {
            LessonId = lessonId,
            Title = normalized.Title,
            KeyItems = normalized.KeyItems,
            QuickRules = normalized.QuickRules,
            IsCached = false
        };
    }

    public async Task<LessonAiAnalysisDto> AnalyzeVideoUrlAsync(Guid userId, ExtractVideoUrlRequestDto dto)
    {
        var videoUrl = dto.VideoUrl?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(videoUrl))
            throw new ArgumentException("ვიდეოს მისამართი სავალდებულოა.");

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, null);

        var uploadResult = await TryUploadLessonVideoToGeminiAsync(apiKey, videoUrl, $"draft_{Guid.NewGuid():N}");
        if (!uploadResult.HasValue)
            throw new InvalidOperationException("ვიდეო ფაილის ჩამოტვირთვა/ანალიზი ვერ მოხერხდა ამ მისამართიდან.");

        var transcriptPrompt =
            "უყურე და მოუსმინე ამ ვიდეო ფაილს თავიდან ბოლომდე. " +
            "ამოიღე და ჩამოწერე ვიდეოში არსებული სრული ტექსტი/ტრანსკრიპტი დროის ნიშნულებით ([00:00] ფორმატში): " +
            "ყველა ნათქვამი ფრაზა, სიმღერის ტექსტი, ეკრანზე ნაჩვენები წარწერები, კოდი ან მოქმედებები.";

        var transcriptContents = new List<object>
        {
            new
            {
                role = "user",
                parts = new object[]
                {
                    new { fileData = new { mimeType = uploadResult.Value.MimeType, fileUri = uploadResult.Value.FileUri } },
                    new { text = transcriptPrompt }
                }
            }
        };

        var (extractedTranscript, tPt, tCt) = await CallGeminiAsync(
            apiKey,
            config.Model,
            "შენ ხარ პროფესიონალი ვიდეო-ტრანსკრიბერი. ამოიღე მხოლოდ რეალური ვიდეოდან ტექსტი.",
            transcriptContents,
            maxOutputTokens: 3000);

        var tempLesson = new Lesson
        {
            Id = Guid.Empty,
            Title = dto.LessonTitle ?? "ვიდეო გაკვეთილი",
            DurationMinutes = Math.Max(1, dto.DurationMinutes),
            VideoUrl = videoUrl
        };
        var prompt = BuildVideoAnalysisJsonPrompt(tempLesson, extractedTranscript, true);
        var (jsonText, aPt, aCt) = await CallGeminiAsync(
            apiKey,
            config.Model,
            "შენ ხარ ზუსტი ვიდეო-ანალიზატორი. გააანალიზე მხოლოდ მოცემული ტრანსკრიპტი.",
            new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } },
            responseMimeType: "application/json",
            maxOutputTokens: 2000);

        var parsed = ParseJsonPayload<VideoAnalysisJsonPayload>(jsonText) ?? new VideoAnalysisJsonPayload
        {
            Summary = jsonText,
            TopicsAndKeyPoints = extractedTranscript
        };

        var timestamps = NormalizeTimestamps(parsed.KeyTimestamps, tempLesson.DurationMinutes);
        await LogUsageAsync(userId, null, null, "ExtractVideoUrl", config.Model, tPt + aPt, tCt + aCt);

        return new LessonAiAnalysisDto
        {
            LessonId = Guid.Empty,
            Summary = (parsed.Summary ?? string.Empty).Trim(),
            TopicsAndKeyPoints = (parsed.TopicsAndKeyPoints ?? string.Empty).Trim(),
            TranscriptText = extractedTranscript.Trim(),
            PracticeConcept = (parsed.PracticeConcept ?? string.Empty).Trim(),
            KeyTimestamps = timestamps,
            SourceType = "GeminiVideoFile",
            AnalyzedAt = DateTime.UtcNow
        };
    }

    public async Task PreAnalyzeCourseVideosAsync(Guid courseId, Guid triggeredByUserId)
    {
        var config = await LoadInternalConfigAsync();
        if (!config.IsEnabled || string.IsNullOrWhiteSpace(ResolveApiKey(config)))
            return;

        var lessonsWithVideos = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
            .Where(l => l.Section != null && l.Section.CourseId == courseId && !string.IsNullOrWhiteSpace(l.VideoUrl))
            .Select(l => new { l.Id, l.VideoUrl })
            .ToListAsync();

        foreach (var les in lessonsWithVideos)
        {
            try
            {
                var existing = await _context.LessonAiAnalyses.AsNoTracking()
                    .FirstOrDefaultAsync(a => a.LessonId == les.Id);

                var needsRun = existing == null ||
                               string.IsNullOrWhiteSpace(existing.TranscriptText) ||
                               !string.Equals(existing.AnalyzedVideoUrl, les.VideoUrl, StringComparison.OrdinalIgnoreCase);

                if (needsRun)
                {
                    await AnalyzeLessonVideoAsync(triggeredByUserId, les.Id, new AnalyzeLessonVideoRequestDto { ForceRefresh = true });
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Background pre-analysis failed for lesson {LessonId}", les.Id);
            }
        }
    }

    public async Task<AiResponseDto> GenerateTimestampNoteAsync(Guid userId, Guid lessonId, int seconds)
    {
        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        if (lesson == null) throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        var courseId = lesson.Section?.CourseId;
        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, courseId);

        // Ensure video is analyzed first so the timestamp note reflects the REAL video content
        var hasAnalysis = await _context.LessonAiAnalyses.AsNoTracking().AnyAsync(a => a.LessonId == lessonId);
        if (!hasAnalysis)
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto { ForceRefresh = false });
        }

        var contextBlock = await BuildCourseLessonContextAsync(courseId, lessonId, userId, includeStudentProject: false);

        var mins = Math.Max(0, seconds) / 60;
        var secs = Math.Max(0, seconds) % 60;
        var formattedTime = $"{mins:D2}:{secs:D2}";

        var prompt =
            $"სტუდენტი უყურებს ვიდეოს დროის ნიშნულზე {formattedTime}. " +
            "ახსენი მხოლოდ და უშუალოდ ის ნაბიჯი, კოდი ან კონცეფცია, რაც ვიდეოს ამ მონაკვეთში ხდება და იხსნება (დაეყრდენი მხოლოდ ვიდეოს ტრანსკრიპტსა და მომენტებს). " +
            "არავითარ შემთხვევაში არ ახსენო და არ დაუკავშირო სტუდენტის ინდივიდუალური პროექტი ან დავალება. " +
            "დაუწერე მოკლე, 2-3 წინადადებიანი ზუსტი განმარტება ქართულ ენაზე.";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (reply, pt, ct) = await CallGeminiAsync(apiKey, config.Model, BuildSystemInstruction(config.SystemPrompt, contextBlock), contents, maxOutputTokens: 450);
        await LogUsageAsync(userId, courseId, lessonId, "TimestampNote", config.Model, pt, ct);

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

    public async Task<StudentCourseProjectDto?> GetCourseProjectAsync(Guid userId, Guid courseId)
    {
        var project = await _context.StudentCourseProjects.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId && p.CourseId == courseId);

        if (project == null) return null;
        return new StudentCourseProjectDto
        {
            CourseId = project.CourseId,
            ProjectTitle = project.ProjectTitle,
            ProjectDescription = project.ProjectDescription,
            UpdatedAt = project.UpdatedAt ?? project.CreatedAt
        };
    }

    public async Task<List<SuggestedProjectIdeaDto>> SuggestCourseProjectsAsync(Guid userId, Guid courseId)
    {
        var course = await _context.Courses.AsNoTracking()
            .Include(c => c.Sections)
                .ThenInclude(s => s.Lessons)
            .FirstOrDefaultAsync(c => c.Id == courseId);
        if (course == null) throw new KeyNotFoundException("კურსი ვერ მოიძებნა.");

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);

        var syllabus = string.Join("\n", course.Sections
            .OrderBy(s => s.OrderIndex)
            .Select(s => $"- {s.Title}: " + string.Join(", ", s.Lessons.OrderBy(l => l.OrderIndex).Select(l => l.Title))));

        var prompt =
            $"კურსი: {course.Title} ({course.Level})\n" +
            $"აღწერა: {course.Description}\n" +
            $"სილაბუსი:\n{syllabus}\n\n" +
            "შემოთავაზე 4 განსხვავებული, თანამედროვე და სტუდენტისთვის საინტერესო პრაქტიკული პროექტის იდეა ქართულ ენაზე, რომელსაც სტუდენტი ნაბიჯ-ნაბიჯ ააწყობს ამ კურსის გავლისას.\n" +
            "მნიშვნელოვანია: მოერიდე ბანალურ Todo/საყიდლების სიის აპებს! იყოს რეალური და მრავალფეროვანი პროექტები (მაგ. მუსიკალური, ელ-კომერციის, ტურიზმის, ფინტექის, მედიის ან სხვა კურსთან შესაბამისი სფეროებიდან).\n" +
            "დააბრუნე მხოლოდ JSON მასივი ფორმატით: [{\"title\":\"...\",\"description\":\"...\",\"difficulty\":\"საშუალო\"}]";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, DefaultSystemPrompt, contents, responseMimeType: "application/json", maxOutputTokens: 1500);
        await LogUsageAsync(userId, courseId, null, "SuggestProjects", config.Model, pt, ct);

        var ideas = ParseJsonPayload<List<SuggestedProjectIdeaDto>>(jsonText);
        if (ideas == null || ideas.Count == 0)
        {
            throw new InvalidOperationException("AI-მ პროექტის იდეების დაგენერირება ვერ შეძლო.");
        }

        return ideas.Take(5).ToList();
    }

    public async Task<StudentCourseProjectDto> SaveCourseProjectAsync(Guid userId, Guid courseId, SaveStudentCourseProjectDto dto)
    {
        var title = dto.ProjectTitle?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("პროექტის დასახელება სავალდებულოა.");
        if (title.Length > 200)
            throw new ArgumentException("პროექტის დასახელება არ უნდა აღემატებოდეს 200 სიმბოლოს.");

        var courseExists = await _context.Courses.AsNoTracking().AnyAsync(c => c.Id == courseId);
        if (!courseExists) throw new KeyNotFoundException("კურსი ვერ მოიძებნა.");

        await EnsureUserCanReadLessonAiAsync(userId, courseId);

        var existing = await _context.StudentCourseProjects
            .FirstOrDefaultAsync(p => p.UserId == userId && p.CourseId == courseId);

        if (existing == null)
        {
            existing = new StudentCourseProject
            {
                UserId = userId,
                CourseId = courseId,
                ProjectTitle = title,
                ProjectDescription = (dto.ProjectDescription ?? string.Empty).Trim(),
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            _context.StudentCourseProjects.Add(existing);
        }
        else
        {
            existing.ProjectTitle = title;
            existing.ProjectDescription = (dto.ProjectDescription ?? string.Empty).Trim();
            existing.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();

        return new StudentCourseProjectDto
        {
            CourseId = existing.CourseId,
            ProjectTitle = existing.ProjectTitle,
            ProjectDescription = existing.ProjectDescription,
            UpdatedAt = existing.UpdatedAt ?? existing.CreatedAt
        };
    }

    public async Task<StudentLessonTaskDto?> GetLessonTaskAsync(Guid userId, Guid lessonId)
    {
        var task = await _context.StudentLessonTasks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.UserId == userId && t.LessonId == lessonId);
        return task == null ? null : MapTaskDto(task);
    }

    public async Task<StudentLessonTaskDto> GenerateLessonTaskAsync(Guid userId, Guid lessonId)
    {
        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        if (lesson == null || lesson.Section == null)
            throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        var courseId = lesson.Section.CourseId;
        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);

        // Ensure cached video analysis (with extracted transcript) exists
        var analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lessonId);
        if (analysis == null || (string.IsNullOrWhiteSpace(analysis.TranscriptText) && !string.IsNullOrWhiteSpace(lesson.VideoUrl)))
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto { ForceRefresh = analysis != null });
            analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lessonId);
        }

        var project = await _context.StudentCourseProjects.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId && p.CourseId == courseId);

        var projectTitle = project?.ProjectTitle ?? "პერსონალური სასწავლო პროექტი";
        var projectDesc = project?.ProjectDescription ?? "პრაქტიკული აპლიკაცია ვიდეოს თემებზე დაყრდნობით";

        var previousTasks = await _context.StudentLessonTasks
            .AsNoTracking()
            .Include(t => t.Lesson)
                .ThenInclude(l => l!.Section)
            .Where(t => t.UserId == userId
                && t.LessonId != lessonId
                && t.Lesson != null
                && t.Lesson.Section != null
                && t.Lesson.Section.CourseId == courseId)
            .OrderBy(t => t.Lesson!.Section!.OrderIndex)
            .ThenBy(t => t.Lesson!.OrderIndex)
            .Select(t => new { LessonTitle = t.Lesson!.Title, t.TaskTitle, t.TaskInstructions, t.IsCompleted })
            .ToListAsync();

        var continuityBlock = previousTasks.Count > 0
            ? "წინა გაკვეთილებზე ამავე პროექტზე უკვე გაცემული ეტაპები (ახალი დავალება უნდა იყოს ამავე პროექტის, საქაღალდისა და ფაილების ლოგიკური გაგრძელება და განვითარება, და არა თავიდან დაწყება):\n" +
              string.Join("\n", previousTasks.Select((t, i) =>
              {
                  var snippet = string.IsNullOrWhiteSpace(t.TaskInstructions)
                      ? string.Empty
                      : " — " + t.TaskInstructions.Replace("\r", " ").Replace("\n", " ").Trim();
                  if (snippet.Length > 220) snippet = snippet[..220] + "...";
                  return $"{i + 1}. [{t.LessonTitle}] {t.TaskTitle} ({(t.IsCompleted ? "შესრულებულია" : "მიმდინარე")}){snippet}";
              })) +
              "\n\n"
            : string.Empty;

        var savedTranscript = await ReadTranscriptFromFileOrDbAsync(analysis);
        var isVideoAnalyzed = analysis != null && string.Equals(analysis.SourceType, "GeminiVideoFile", StringComparison.OrdinalIgnoreCase);
        var sourceDesc = isVideoAnalyzed
            ? $"ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{savedTranscript}\n\n" +
              $"ვიდეოს შეჯამება: {analysis!.Summary}\n" +
              $"ვიდეოში ნაჩვენები/გაჟღერებული თემები: {analysis.TopicsAndKeyPoints}\n" +
              $"მთავარი კონცეფცია: {analysis.PracticeConcept}"
            : $"კურსი: {lesson.Section.Course?.Title}\n" +
              $"გაკვეთილი: {lesson.Title}\n" +
              $"ტრანსკრიპტი/მასალა: {savedTranscript}\n" +
              $"შეჯამება: {analysis?.Summary}\n" +
              $"თემები: {analysis?.TopicsAndKeyPoints}\n" +
              $"კონცეფცია: {analysis?.PracticeConcept}";

        var prompt =
            $"{sourceDesc}\n\n" +
            $"სტუდენტის არჩეული პროექტი: {projectTitle}\n" +
            $"პროექტის აღწერა: {projectDesc}\n\n" +
            $"{continuityBlock}" +
            "შექმენი კონკრეტული, შესრულებადი პრაქტიკული დავალება გამართულ ქართულ ენაზე შემდეგი მკაცრი წესებით:\n" +
            "1. მკაცრი თემატური საზღვრები: გამოიყენე მხოლოდ და მხოლოდ ის თეგები, ფაილები, ინსტრუმენტები და ცნებები, რაც უშუალოდ ამ ვიდეოშია ახსნილი. არავითარ შემთხვევაში არ გადაახტე წინ (მაგ. თუ ვიდეო მხოლოდ საქაღალდის, index.html-ის, UTF-8-ის და <title>-ის შექმნაზეა, არ მოითხოვო CSS, JavaScript, <audio>, API ან ბექენდი).\n" +
            "2. პროფესიონალური დასახელებები და პროექტზე მორგება: ნუ დააკოპირებ ბრმად ვიდეოში ნახსენებ სადემონსტრაციო სახელებს (მაგ. 'მულტიმედია პროექტი'). საქაღალდის სახელები, ფაილების სახელები და ტექნიკური იდენტიფიკატორები აუცილებლად დაწერე სუფთა ინგლისურად, kebab-case სტილით (მაგ: `music-streaming-platform`, `index.html`) — არასოდეს გამოიყენო ლათინური ასოებით დაწერილი ქართული სიტყვები („Georglish“, მაგ. `musikaluri-proeqti`). ადამიანისთვის ხილული ტექსტი (მაგ. `<title>` ტეგის შიგთავსი) მოარგე სტუდენტის პროექტს გამართულ ქართულად (მაგ. `მუსიკალური სტრიმინგ პლატფორმა`).\n" +
            "3. პროექტის უწყვეტი განვითარება: თუ წინა გაკვეთილებზე უკვე იყო ეტაპები, გააგრძელე და განავითარე ზუსტად იგივე ინგლისური სახელის მქონე საქაღალდე და ფაილები ამ ვიდეოს ახალი ცოდნით.\n" +
            "4. მკაფიო ინსტრუქცია და შემოწმების ფორმატი: დაწერე მოკლე, ლოგიკური, ორთოგრაფიულად გამართული ნაბიჯები (1, 2, 3...) ზუსტად იმ თანმიმდევრობით, როგორც დეველოპერი მუშაობს. ბოლოს სთხოვე სტუდენტს, ქვედა ტექსტურ ველში ჩასვას თავისი კოდი/HTML ან ფაილების სტრუქტურა შესამოწმებლად (არ მოითხოვო სქრინშოტის ატვირთვა).\n" +
            "დააბრუნე JSON: {\"taskTitle\":\"...\",\"taskInstructions\":\"ნაბიჯ-ნაბიჯ ინსტრუქცია ქართულად (1, 2, 3... პუნქტებად + რა კოდი/ტექსტი ჩასვას შესამოწმებლად)\"}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, DefaultSystemPrompt, contents, responseMimeType: "application/json", maxOutputTokens: 1600);
        await LogUsageAsync(userId, courseId, lessonId, "GenerateTask", config.Model, pt, ct);

        var parsed = ParseJsonPayload<GeneratedTaskJsonPayload>(jsonText) ?? new GeneratedTaskJsonPayload
        {
            TaskTitle = $"დავალება: {lesson.Title} ({projectTitle})",
            TaskInstructions = jsonText
        };

        var existing = await _context.StudentLessonTasks
            .FirstOrDefaultAsync(t => t.UserId == userId && t.LessonId == lessonId);

        if (existing == null)
        {
            existing = new StudentLessonTask
            {
                UserId = userId,
                LessonId = lessonId,
                ProjectTitleSnapshot = projectTitle,
                TaskTitle = (parsed.TaskTitle ?? lesson.Title).Trim(),
                TaskInstructions = (parsed.TaskInstructions ?? string.Empty).Trim(),
                IsCompleted = false,
                CreatedAt = DateTime.UtcNow
            };
            _context.StudentLessonTasks.Add(existing);
        }
        else
        {
            existing.ProjectTitleSnapshot = projectTitle;
            existing.TaskTitle = (parsed.TaskTitle ?? lesson.Title).Trim();
            existing.TaskInstructions = (parsed.TaskInstructions ?? string.Empty).Trim();
            existing.StudentSubmission = null;
            existing.AiFeedback = null;
            existing.IsCompleted = false;
            existing.CompletedAt = null;
            existing.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
        return MapTaskDto(existing);
    }

    public async Task<StudentLessonTaskDto> SubmitLessonTaskAsync(Guid userId, Guid lessonId, SubmitLessonTaskDto dto)
    {
        var submission = dto.Submission?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(submission))
            throw new ArgumentException("გთხოვთ შეიყვანოთ თქვენი პასუხი ან კოდი.");
        if (submission.Length > 8000)
            throw new ArgumentException("ნამუშევარი არ უნდა აღემატებოდეს 8000 სიმბოლოს.");

        var task = await _context.StudentLessonTasks
            .FirstOrDefaultAsync(t => t.UserId == userId && t.LessonId == lessonId);
        if (task == null)
            throw new KeyNotFoundException("ჯერ დააგენერირეთ გაკვეთილის დავალება.");

        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        var courseId = lesson?.Section?.CourseId;
        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);
        var contextBlock = await BuildCourseLessonContextAsync(courseId, lessonId, userId, includeStudentProject: true);

        var prompt =
            $"დავალება ({task.ProjectTitleSnapshot}): {task.TaskTitle}\n" +
            $"ინსტრუქცია:\n{task.TaskInstructions}\n\n" +
            $"სტუდენტის წარმოდგენილი ნამუშევარი:\n{submission}\n\n" +
            "შეაფასე სტუდენტის ნამუშევარი მეგობრულად და კონსტრუქციულად ქართულ ენაზე: " +
            "აღნიშნე რა გააკეთა სწორად, და თუ რამე აკლია ან გაუმჯობესება სჭირდება, მიეცი კონკრეტული რჩევა.\n" +
            "დააბრუნე JSON: {\"passed\": true/false, \"feedback\": \"დეტალური უკუკავშირი ქართულად\"}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, BuildSystemInstruction(config.SystemPrompt, contextBlock), contents, responseMimeType: "application/json", maxOutputTokens: 1500);
        await LogUsageAsync(userId, courseId, lessonId, "SubmitTask", config.Model, pt, ct);

        var parsed = ParseJsonPayload<TaskReviewJsonPayload>(jsonText) ?? new TaskReviewJsonPayload
        {
            Passed = true,
            Feedback = jsonText
        };

        task.StudentSubmission = submission;
        task.AiFeedback = (parsed.Feedback ?? string.Empty).Trim();
        task.IsCompleted = parsed.Passed;
        task.CompletedAt = parsed.Passed ? DateTime.UtcNow : null;
        task.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return MapTaskDto(task);
    }

    public async Task<GeneratedLessonQuizDto> GenerateLessonQuizAsync(Guid userId, Guid? lessonId, GenerateQuizRequestDto dto)
    {
        var count = Math.Clamp(dto.QuestionCount, 2, 30);
        Guid? courseId = null;
        string lessonTitle = dto.FallbackTitle?.Trim() ?? "გაკვეთილის ტესტი";
        string contextSummary = dto.FallbackContentText?.Trim() ?? string.Empty;

        if (lessonId.HasValue && lessonId.Value != Guid.Empty)
        {
            var lesson = await _context.Lessons.AsNoTracking()
                .Include(l => l.Section)
                    .ThenInclude(s => s!.Course)
                .FirstOrDefaultAsync(l => l.Id == lessonId.Value);

            if (lesson != null)
            {
                courseId = lesson.Section?.CourseId;
                lessonTitle = lesson.Title;
                var analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lesson.Id);
                if (analysis == null || (string.IsNullOrWhiteSpace(analysis.TranscriptText) && !string.IsNullOrWhiteSpace(lesson.VideoUrl)))
                {
                    await AnalyzeLessonVideoAsync(userId, lesson.Id, new AnalyzeLessonVideoRequestDto { ForceRefresh = analysis != null });
                    analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lesson.Id);
                }

                var savedTranscript = await ReadTranscriptFromFileOrDbAsync(analysis);
                var isVideoAnalyzed = analysis != null && string.Equals(analysis.SourceType, "GeminiVideoFile", StringComparison.OrdinalIgnoreCase);
                contextSummary = isVideoAnalyzed
                    ? $"ვიდეოდან ამოღებული სრული ტრანსკრიპტი და ტექსტი:\n{savedTranscript}\n\n" +
                      $"ვიდეოს შეჯამება:\n{analysis!.Summary}\n\n" +
                      $"თემები და დეტალები:\n{analysis.TopicsAndKeyPoints}\n\n" +
                      $"დროის ნიშნულები: {analysis.KeyTimestampsJson}"
                    : $"კურსი: {lesson.Section?.Course?.Title}\n" +
                      $"გაკვეთილი: {lesson.Title}\n" +
                      $"ტრანსკრიპტი/ტექსტი:\n{savedTranscript}\n\n" +
                      $"ვიდეოს ანალიზი: {analysis?.Summary}\n" +
                      $"თემები და პუნქტები: {analysis?.TopicsAndKeyPoints}\n" +
                      $"დამატებითი მასალა: {lesson.ContentText}";
            }
        }

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId);

        if (string.IsNullOrWhiteSpace(contextSummary))
        {
            contextSummary = $"გაკვეთილის თემა: {lessonTitle}. ვიდეო: {dto.FallbackVideoUrl}";
        }

        var prompt =
            $"{contextSummary}\n\n" +
            $"მნიშვნელოვანი წესი: შეადგინე ზუსტად {count} სატესტო კითხვა (Multiple Choice) ქართულ ენაზე **მხოლოდ და უშუალოდ ზემოთ მოცემული ვიდეოს რეალური შინაარსის მიხედვით**! არ მოიგონო პროგრამირების ან სხვა თემის კითხვები, თუ ვიდეოში სხვა რამ ხდება (მაგ. სიმღერა, საუბარი, ისტორია ან სხვა სიუჟეტი).\n" +
            "თითოეულ კითხვას ჰქონდეს ზუსტად 4 სავარაუდო პასუხი (options), სწორი პასუხის ინდექსი (correctIndex: 0..3) და მოკლე ახსნა (explanation).\n" +
            "დააბრუნე მხოლოდ JSON: {\"title\":\"...\",\"questions\":[{\"questionText\":\"...\",\"options\":[\"...\",\"...\",\"...\",\"...\"],\"correctIndex\":0,\"explanation\":\"...\"}]}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var quizSystem = "შენ ხარ საგანმანათლებლო ტესტების გენერატორი. კითხვებს ადგენ მხოლოდ მოცემულ ვიდეოზე/ტექსტზე დაყრდნობით. უპასუხე ქართულ ენაზე.";
        var (jsonText, pt, ct) = await CallGeminiAsync(apiKey, config.Model, quizSystem, contents, responseMimeType: "application/json", maxOutputTokens: 2400);
        await LogUsageAsync(userId, courseId, lessonId, "GenerateQuiz", config.Model, pt, ct);

        var parsed = ParseJsonPayload<GeneratedQuizJsonPayload>(jsonText);
        if (parsed == null || parsed.Questions == null || parsed.Questions.Count == 0)
            throw new InvalidOperationException("AI-მ ტესტის კითხვების გენერირება ვერ შეძლო.");

        var normalizedQuestions = parsed.Questions
            .Where(q => !string.IsNullOrWhiteSpace(q.QuestionText) && q.Options != null && q.Options.Count >= 2)
            .Select(q => new GeneratedQuizQuestionDto
            {
                QuestionText = q.QuestionText.Trim(),
                Options = q.Options.Take(4).Select(o => o.Trim()).ToList(),
                CorrectIndex = Math.Clamp(q.CorrectIndex, 0, Math.Min(3, q.Options.Count - 1)),
                Explanation = (q.Explanation ?? string.Empty).Trim()
            })
            .ToList();

        return new GeneratedLessonQuizDto
        {
            LessonId = lessonId ?? Guid.Empty,
            Title = string.IsNullOrWhiteSpace(parsed.Title) ? $"AI ტესტი: {lessonTitle}" : parsed.Title.Trim(),
            Questions = normalizedQuestions
        };
    }

    public async Task EnsureLessonQuizBankAsync(Guid lessonId, Guid userId)
    {
        var lesson = await _context.Lessons
            .Include(l => l.Section)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null || string.Equals(lesson.LessonType, "Quiz", StringComparison.OrdinalIgnoreCase))
            return;

        var hasQuizQuestions = await _context.Quizzes
            .AsNoTracking()
            .Where(q => q.LessonId == lessonId)
            .SelectMany(q => q.Questions)
            .AnyAsync();

        if (hasQuizQuestions)
            return;

        var config = await LoadInternalConfigAsync();
        var apiKey = ResolveApiKey(config);
        if (!config.IsEnabled || string.IsNullOrWhiteSpace(apiKey))
            return;

        var analysis = await _context.LessonAiAnalyses
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.LessonId == lessonId);

        if (analysis != null && !string.IsNullOrWhiteSpace(analysis.TranscriptText))
        {
            await EnsureAutoLessonQuizBankAsync(
                lesson,
                analysis.TranscriptText,
                analysis.Summary,
                analysis.TopicsAndKeyPoints,
                apiKey,
                config.Model,
                userId);
            return;
        }

        if (!string.IsNullOrWhiteSpace(lesson.VideoUrl))
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto());
        }
    }

    public async Task<List<CourseSearchResultDto>> SearchCourseContentAsync(Guid userId, Guid courseId, string query)
    {
        var trimmed = (query ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
            return new List<CourseSearchResultDto>();

        var hasAccess = await _courseAccessService.HasCourseAccessAsync(userId, courseId);
        if (!hasAccess)
            throw new UnauthorizedAccessException("ამ კურსზე წვდომა არ გაქვთ.");

        var lessons = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
            .Where(l => l.Section != null && l.Section.CourseId == courseId)
            .OrderBy(l => l.Section!.OrderIndex)
            .ThenBy(l => l.OrderIndex)
            .Select(l => new
            {
                l.Id,
                l.Title,
                l.VideoUrl,
                l.ContentText,
                SectionTitle = l.Section != null ? l.Section.Title : string.Empty
            })
            .ToListAsync();

        var lessonIds = lessons.Select(l => l.Id).ToList();
        var analysesByLesson = await _context.LessonAiAnalyses.AsNoTracking()
            .Where(a => lessonIds.Contains(a.LessonId))
            .ToDictionaryAsync(a => a.LessonId);

        var results = new List<CourseSearchResultDto>();
        var timestampRegex = new System.Text.RegularExpressions.Regex(@"\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]");

        foreach (var lesson in lessons)
        {
            analysesByLesson.TryGetValue(lesson.Id, out var analysis);
            var hasRealVideo = !string.IsNullOrWhiteSpace(lesson.VideoUrl);

            if (analysis != null && hasRealVideo)
            {
                if (!string.IsNullOrWhiteSpace(analysis.KeyTimestampsJson))
                {
                    try
                    {
                        var moments = JsonSerializer.Deserialize<List<VideoKeyTimestampDto>>(analysis.KeyTimestampsJson, JsonOptions) ?? new();
                        foreach (var m in moments)
                        {
                            if ((m.Title?.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ?? false) ||
                                (m.Note?.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ?? false) ||
                                (m.Timestamp?.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ?? false))
                            {
                                results.Add(new CourseSearchResultDto
                                {
                                    LessonId = lesson.Id,
                                    LessonTitle = lesson.Title,
                                    SectionTitle = lesson.SectionTitle,
                                    MatchType = "moment",
                                    Snippet = string.IsNullOrWhiteSpace(m.Note) ? (m.Title ?? string.Empty) : $"{m.Title} — {m.Note}",
                                    TimestampLabel = m.Timestamp,
                                    Seconds = m.Seconds
                                });
                            }
                        }
                    }
                    catch { /* ignore malformed json */ }
                }

                var transcript = await ReadTranscriptFromFileOrDbAsync(analysis);
                if (!string.IsNullOrWhiteSpace(transcript))
                {
                    var lines = transcript.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                    var transcriptMatches = 0;
                    foreach (var rawLine in lines)
                    {
                        var line = rawLine.Trim();
                        if (!line.Contains(trimmed, StringComparison.OrdinalIgnoreCase)) continue;

                        int? seconds = null;
                        string? tsLabel = null;
                        var match = timestampRegex.Match(line);
                        if (match.Success)
                        {
                            var hrs = match.Groups[1].Success ? int.Parse(match.Groups[1].Value) : 0;
                            var mins = int.Parse(match.Groups[2].Value);
                            var secs = int.Parse(match.Groups[3].Value);
                            seconds = (hrs * 3600) + (mins * 60) + secs;
                            tsLabel = hrs > 0 ? $"{hrs:00}:{mins:00}:{secs:00}" : $"{mins:00}:{secs:00}";
                        }

                        var snippet = line.Length > 180 ? line[..180] + "..." : line;
                        results.Add(new CourseSearchResultDto
                        {
                            LessonId = lesson.Id,
                            LessonTitle = lesson.Title,
                            SectionTitle = lesson.SectionTitle,
                            MatchType = "transcript",
                            Snippet = snippet,
                            TimestampLabel = tsLabel,
                            Seconds = seconds
                        });
                        transcriptMatches++;
                        if (transcriptMatches >= 3) break;
                    }
                }

                if ((analysis.Summary?.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (analysis.TopicsAndKeyPoints?.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ?? false))
                {
                    var source = (analysis.Summary?.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ?? false)
                        ? analysis.Summary!
                        : analysis.TopicsAndKeyPoints!;
                    results.Add(new CourseSearchResultDto
                    {
                        LessonId = lesson.Id,
                        LessonTitle = lesson.Title,
                        SectionTitle = lesson.SectionTitle,
                        MatchType = "summary",
                        Snippet = source.Length > 180 ? source[..180] + "..." : source
                    });
                }
            }

            if (lesson.Title.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ||
                (!string.IsNullOrWhiteSpace(lesson.ContentText) && lesson.ContentText.Contains(trimmed, StringComparison.OrdinalIgnoreCase)))
            {
                var snippet = !string.IsNullOrWhiteSpace(lesson.ContentText) && lesson.ContentText.Contains(trimmed, StringComparison.OrdinalIgnoreCase)
                    ? (lesson.ContentText.Length > 180 ? lesson.ContentText[..180] + "..." : lesson.ContentText)
                    : lesson.Title;
                results.Add(new CourseSearchResultDto
                {
                    LessonId = lesson.Id,
                    LessonTitle = lesson.Title,
                    SectionTitle = lesson.SectionTitle,
                    MatchType = "lesson",
                    Snippet = snippet
                });
            }
        }

        return results.Take(40).ToList();
    }

    private async Task EnsureAutoLessonQuizBankAsync(
        Lesson lesson,
        string transcriptText,
        string? summary,
        string? topics,
        string apiKey,
        string model,
        Guid userId)
    {
        if (string.Equals(lesson.LessonType, "Quiz", StringComparison.OrdinalIgnoreCase))
            return;

        var existingQuiz = await _context.Quizzes
            .Include(q => q.Questions)
            .FirstOrDefaultAsync(q => q.LessonId == lesson.Id);

        if (existingQuiz != null && existingQuiz.Questions.Count > 0)
            return;

        var contextSummary =
            $"გაკვეთილი: {lesson.Title}\n\n" +
            $"ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{transcriptText}\n\n" +
            $"შეჯამება:\n{summary}\n\n" +
            $"ძირითადი თემები:\n{topics}";

        var prompt =
            $"{contextSummary}\n\n" +
            "მნიშვნელოვანი წესი: შეადგინე 25 უნიკალური საგამოცდო კითხვა (Multiple Choice) ქართულ ენაზე **მხოლოდ და უშუალოდ ზემოთ მოცემული ვიდეოს რეალური შინაარსისა და ტრანსკრიპტის მიხედვით**! " +
            "არ მოიგონო პროგრამირების ან სხვა თემის კითხვები, თუ ვიდეოში სხვა რამ ხდება. კითხვები იყოს მრავალფეროვანი, რათა გამოცდაზე შემთხვევითად შერჩეული 15 კითხვა სრულად ამოწმებდეს გაკვეთილის ცოდნას.\n" +
            "თითოეულ კითხვას ჰქონდეს ზუსტად 4 სავარაუდო პასუხი (options), სწორი პასუხის ინდექსი (correctIndex: 0..3) და მოკლე ახსნა (explanation).\n" +
            "დააბრუნე მხოლოდ JSON: {\"title\":\"...\",\"questions\":[{\"questionText\":\"...\",\"options\":[\"...\",\"...\",\"...\",\"...\"],\"correctIndex\":0,\"explanation\":\"...\"}]}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var quizSystem = "შენ ხარ საგანმანათლებლო საგამოცდო კითხვების ბანკის გენერატორი. კითხვებს ადგენ მხოლოდ მოცემულ ვიდეოზე/ტრანსკრიპტზე დაყრდნობით. უპასუხე ქართულ ენაზე.";

        var (jsonText, pt, ct) = await CallGeminiAsync(
            apiKey,
            model,
            quizSystem,
            contents,
            responseMimeType: "application/json",
            maxOutputTokens: 4500);

        await LogUsageAsync(userId, lesson.Section?.CourseId, lesson.Id, "AutoQuizBank", model, pt, ct);

        var parsed = ParseJsonPayload<GeneratedQuizJsonPayload>(jsonText);
        if (parsed?.Questions == null || parsed.Questions.Count == 0)
            return;

        var validQuestions = parsed.Questions
            .Where(q => !string.IsNullOrWhiteSpace(q.QuestionText) && q.Options != null && q.Options.Count >= 2)
            .ToList();

        if (validQuestions.Count == 0)
            return;

        var quiz = existingQuiz;
        if (quiz == null)
        {
            quiz = new Quiz
            {
                Id = Guid.NewGuid(),
                LessonId = lesson.Id,
                Title = string.IsNullOrWhiteSpace(parsed.Title) ? $"გამოცდა: {lesson.Title}" : parsed.Title.Trim(),
                Description = "AI-ის მიერ ვიდეოს შინაარსიდან ავტომატურად გენერირებული საგამოცდო კითხვების ბანკი (თითო მცდელობაზე შემთხვევითი 15 კითხვა).",
                PassingScorePercentage = 70,
                CreatedAt = DateTime.UtcNow
            };
            _context.Quizzes.Add(quiz);
        }

        for (var i = 0; i < validQuestions.Count; i++)
        {
            var q = validQuestions[i];
            var options = q.Options.Take(4).Select(o => o.Trim()).ToList();
            var correctIdx = Math.Clamp(q.CorrectIndex, 0, Math.Max(0, options.Count - 1));

            var question = new QuizQuestion
            {
                Id = Guid.NewGuid(),
                QuizId = quiz.Id,
                QuestionText = q.QuestionText.Trim(),
                Explanation = string.IsNullOrWhiteSpace(q.Explanation) ? string.Empty : q.Explanation.Trim(),
                OrderIndex = i + 1,
                Options = options.Select((optText, optIdx) => new QuizOption
                {
                    Id = Guid.NewGuid(),
                    OptionText = optText,
                    IsCorrect = optIdx == correctIdx
                }).ToList()
            };
            _context.QuizQuestions.Add(question);
        }

        await _context.SaveChangesAsync();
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

        if (!HasAiAccess(user, config.RequireAiSubscription))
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

            if (analysis != null && string.Equals(analysis.SourceType, "GeminiVideoFile", StringComparison.OrdinalIgnoreCase))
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

    private static string BuildVideoAnalysisJsonPrompt(Lesson lesson, string? manualTranscript, bool hasRealVideoFile)
    {
        var duration = lesson.DurationMinutes > 0 ? lesson.DurationMinutes : 10;
        var extra = !string.IsNullOrWhiteSpace(manualTranscript)
            ? $"\nვიდეოს ტრანსკრიპტი/აღწერა:\n{manualTranscript.Trim()}"
            : string.Empty;

        if (hasRealVideoFile)
        {
            return
                $"ქვემოთ მოცემულია ვიდეოდან ამოღებული სრული ტრანსკრიპტი:\n{manualTranscript}\n\n" +
                $"კრიტიკული წესი: გააანალიზე მხოლოდ და უშუალოდ ზემოთ მოცემული ვიდეოს ტრანსკრიპტი. არ მოიგონო ისეთი თემები, რაც ტრანსკრიპტში არ არის!\n" +
                "დააბრუნე სტრუქტურირებული ანალიზი ქართულ ენაზე მხოლოდ JSON ფორმატით:\n" +
                "{\n" +
                "  \"summary\": \"ვიდეოს რეალური შინაარსის ზუსტი შეჯამება (3-5 წინადადება)\",\n" +
                "  \"topicsAndKeyPoints\": \"ტრანსკრიპტში არსებული კონკრეტული თემები, ფრაზები, სიმღერის ტექსტი ან სცენები\",\n" +
                "  \"practiceConcept\": \"მთავარი იდეა ან პრაქტიკული დასკვნა უშუალოდ ამ ვიდეოდან\",\n" +
                "  \"keyTimestamps\": [\n" +
                "    { \"timestamp\": \"00:15\", \"seconds\": 15, \"title\": \"მომენტის სათაური\", \"note\": \"რა ხდება/ისმის ამ წამზე ვიდეოში\" }\n" +
                "  ]\n" +
                "}\n" +
                $"შექმენი 4-6 ზუსტი keyTimestamps პუნქტი ტრანსკრიპტში მითითებული დროების მიხედვით.";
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
        IsCompleted = entity.IsCompleted,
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
        public string? Feedback { get; set; }
    }

    private sealed class GeneratedQuizJsonPayload
    {
        public string? Title { get; set; }
        public List<GeneratedQuizQuestionDto>? Questions { get; set; }
    }
}
