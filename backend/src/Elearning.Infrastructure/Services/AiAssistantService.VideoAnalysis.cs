using System.Text;
using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

public partial class AiAssistantService
{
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
}
