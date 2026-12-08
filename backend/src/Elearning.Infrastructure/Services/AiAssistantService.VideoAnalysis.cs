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
        if (entity == null) return null;

        var result = MapAnalysisDto(entity);
        result.StudyMaterials = await TryReadCachedStudyMaterialsAsync(lessonId, lesson.VideoUrl);
        return result;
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
            var cachedResult = MapAnalysisDto(existing);
            cachedResult.StudyMaterials = await TryReadCachedStudyMaterialsAsync(lessonId, lesson.VideoUrl);
            return cachedResult;
        }

        string? uploadedFileUri = null;
        string? uploadedMime = null;
        string sourceType = !string.IsNullOrWhiteSpace(dto.ManualTranscript) ? "ManualTranscript" : "LessonContext";
        int promptTokens = 0;
        int completionTokens = 0;
        string extractedTranscript = (dto.ManualTranscript ?? string.Empty).Trim();
        bool hasRealVideoContent = false;

        // Smart media pipeline:
        // 1) ffmpeg mono 32kbps MP3 audio-only in 15-min chunks (~9x fewer tokens, supports 1-3+ hour lectures)
        // 2) Legacy Gemini Video Files API fallback (when ffmpeg is unavailable and file <= 150 MB)
        if (string.IsNullOrWhiteSpace(extractedTranscript) && !string.IsNullOrWhiteSpace(lesson.VideoUrl))
        {
            var audioResult = await TryExtractAndTranscribeAudioChunksAsync(apiKey, config.Model, lesson.VideoUrl, lesson.Id.ToString("N"));
            if (audioResult.HasValue && !string.IsNullOrWhiteSpace(audioResult.Value.Transcript))
            {
                extractedTranscript = audioResult.Value.Transcript;
                promptTokens += audioResult.Value.PromptTokens;
                completionTokens += audioResult.Value.CompletionTokens;
                sourceType = "GeminiAudioChunks";
                hasRealVideoContent = true;
            }
            else
            {
                var videoUploadResult = await TryUploadLessonVideoToGeminiAsync(apiKey, lesson.VideoUrl, lesson.Id.ToString("N"));
                if (videoUploadResult.HasValue)
                {
                    uploadedFileUri = videoUploadResult.Value.FileUri;
                    uploadedMime = videoUploadResult.Value.MimeType;
                    sourceType = "GeminiVideoFile";
                    hasRealVideoContent = true;
                }
            }
        }

        // Legacy STEP 1 fallback (only when video was uploaded directly because ffmpeg/captions were unavailable)
        if (!string.IsNullOrWhiteSpace(uploadedFileUri) && string.IsNullOrWhiteSpace(extractedTranscript))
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

        // STEP 2: Extract adaptive visual keyframes (scene-change + interval fallback) so AI also sees on-screen code/slides
        var visualKeyframes = hasRealVideoContent && !string.IsNullOrWhiteSpace(lesson.VideoUrl)
            ? await TryExtractAdaptiveKeyframesAsync(lesson.VideoUrl, lesson.DurationMinutes)
            : new List<(int Seconds, string Timestamp, string Base64Jpeg)>();

        // Run structured AI analysis grounded on the extracted transcript + adaptive screen keyframes
        var promptTranscript = CondenseTranscriptForAnalysisPrompt(extractedTranscript);
        var prompt = BuildVideoAnalysisJsonPrompt(lesson, promptTranscript, hasRealVideoContent, visualKeyframes.Count);
        var analysisSystemPrompt = hasRealVideoContent
            ? "შენ ხარ ზუსტი ვიდეო-ანალიზატორი. გააანალიზე მხოლოდ მოცემული ვიდეო-ტრანსკრიპტი და მიმაგრებული ეკრანის კადრები; არასოდეს მოიგონო თემები, რაც ვიდეოში არ არის. უპასუხე ქართულ ენაზე."
            : DefaultSystemPrompt;

        var analysisParts = new List<object>();
        foreach (var kf in visualKeyframes)
        {
            analysisParts.Add(new { text = $"[ეკრანის კადრი {kf.Timestamp}]" });
            analysisParts.Add(new { inlineData = new { mimeType = "image/jpeg", data = kf.Base64Jpeg } });
        }
        analysisParts.Add(new { text = prompt });

        var analysisContents = new List<object>
        {
            new { role = "user", parts = analysisParts }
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
        InvalidateTimestampNoteCache(lessonId);
        await LogUsageAsync(userId, courseId, lessonId, "AnalyzeVideo", config.Model, promptTokens, completionTokens);

        LessonStudyMaterialsDto? preGeneratedMaterials = null;
        if (hasRealVideoContent && !string.IsNullOrWhiteSpace(transcriptText))
        {
            try
            {
                await EnsureAutoLessonQuizBankAsync(lesson, transcriptText, parsed.Summary, parsed.TopicsAndKeyPoints, apiKey, config.Model, userId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Auto quiz bank generation failed for lesson {LessonId}", lessonId);
            }

            // Pre-generate & cache adaptive study materials ONCE right after real video transcript extraction
            try
            {
                preGeneratedMaterials = await GetOrGenerateLessonStudyMaterialsAsync(userId, lessonId, forceRefresh: false);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Auto study materials pre-generation failed for lesson {LessonId}", lessonId);
            }
        }

        var finalDto = MapAnalysisDto(existing);
        finalDto.StudyMaterials = preGeneratedMaterials ?? await TryReadCachedStudyMaterialsAsync(lessonId, lesson.VideoUrl);
        return finalDto;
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

    public async Task<LessonStudyMaterialsDto> GetOrGenerateLessonStudyMaterialsAsync(Guid userId, Guid lessonId, bool forceRefresh = false)
    {
        var lesson = await _context.Lessons.AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        if (lesson == null)
            throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        var courseId = lesson.Section?.CourseId;
        await EnsureUserCanReadLessonAiAsync(userId, courseId);

        var caller = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        var allowRefresh = forceRefresh && caller != null && (caller.Role == UserRole.Admin || caller.Role == UserRole.Instructor);

        if (!allowRefresh)
        {
            var cached = await TryReadCachedStudyMaterialsAsync(lessonId, lesson.VideoUrl);
            if (cached != null)
                return cached;
        }

        var (config, apiKey, _) = await EnsureUserCanCallAiAsync(userId, courseId, enforceDailyLimit: false);

        var analysis = await _context.LessonAiAnalyses.AsNoTracking()
            .FirstOrDefaultAsync(a => a.LessonId == lessonId);
        if (analysis == null)
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto());
            analysis = await _context.LessonAiAnalyses.AsNoTracking()
                .FirstOrDefaultAsync(a => a.LessonId == lessonId);
        }

        var savedTranscript = await ReadTranscriptFromFileOrDbAsync(analysis);
        var hasRealTranscript = !string.IsNullOrWhiteSpace(savedTranscript);
        var courseTitle = lesson.Section?.Course?.Title ?? string.Empty;
        var sourceText = hasRealTranscript
            ? $"ვიდეოდან ამოღებული რეალური ტრანსკრიპტი:\n{savedTranscript}\n\nვიდეოს შეჯამება: {analysis?.Summary}\nვიდეოს თემები: {analysis?.TopicsAndKeyPoints}"
            : $"კურსი: {courseTitle}\nგაკვეთილი: {lesson.Title}\nშინაარსი: {lesson.ContentText}\nშეჯამება: {analysis?.Summary}";

        var prompt =
            $"{sourceText}\n\n" +
            "კრიტიკული წესები:\n" +
            "1) ზუსტად განსაზღვრე რა რეალურ სასწავლო თემაზეა ზემოთ მოცემული ვიდეოს ტრანსკრიპტი. არ გამოიგონო სხვა თემა!\n" +
            "2) თუ ვიდეო საერთოდ არ არის სასწავლო ლექცია (მაგ., მხოლოდ მუსიკა/სიმღერაა და სასწავლო თემა არ არსებობს), დააბრუნე: " +
            "{\"domainType\":\"general\",\"title\":\"ამ ვიდეოში სასწავლო თემა არ იძებნება\",\"examples\":[{\"title\":\"ვიდეოს რეალური შინაარსი\",\"kind\":\"case\",\"summary\":\"მოკლედ აღწერე რა არის სინამდვილეში ვიდეოში და რომ სასწავლო თემა მასში არ განიხილება.\",\"codeSnippet\":null,\"codeLanguage\":null,\"badExample\":null,\"goodExample\":null,\"steps\":[]}],\"commonPitfalls\":[],\"keyTerms\":[]}\n" +
            "3) თუ ვიდეოში რეალური სასწავლო თემაა — **თავად მოიფიქრე სრულიად ახალი, ორიგინალური და იდეალური პრაქტიკული მაგალითები ზუსტად იმავე თემაზე** (ნუ გადმოაკოპირებ სიტყვასიტყვით ვიდეოში უკვე ნაჩვენებ მაგალითს — შექმენი დამატებითი, პრაქტიკული და სტუდენტისთვის მაქსიმალურად გამოსადეგი ახალი მაგალითები იმავე კონცეფციის გასამყარებლად!):\n" +
            "- domainType: აირჩიე ერთი — \"programming\" (თუ კოდირება/IT-ია), \"design\" (თუ UI/UX ან გრაფიკული დიზაინია), \"business\" (თუ მარკეტინგი/ბიზნესი/მენეჯმენტია), ან \"general\" (სხვა სფერო).\n" +
            "- title: მოკლე, მკაფიო სათაური ქართულად ვიდეოს რეალური თემის მიხედვით.\n" +
            "- examples: 2 ან 3 შენ მიერ მოფიქრებული, სრულიად ახალი და კონკრეტული პრაქტიკული მაგალითი იმავე თემაზე:\n" +
            "  * თუ domainType == \"programming\": გამოიყენე kind=\"code\", შეავსე codeSnippet (სუფთა, მუშა, რეალურ ცხოვრებაში გამოსაყენებელი კოდი), codeLanguage (მაგ: html, css, js, csharp, python) და მოკლე summary.\n" +
            "  * თუ domainType == \"design\" ან \"business\" ან \"general\": არ დაწერო კოდი! გამოიყენე kind=\"comparison\" (შეავსე badExample = არასწორი ვარიანტი და goodExample = სწორი ვარიანტი) ან kind=\"case\" / \"template\" (შეავსე summary და steps: 3-4 კონკრეტული პრაქტიკული ნაბიჯი/პარამეტრი).\n" +
            "- commonPitfalls: 2 ან 3 რეალური შეცდომა, რასაც დამწყებები ზუსტად ამ თემაზე უშვებენ ({ \"mistake\": \"...\", \"fix\": \"როგორ ავირიდოთ თავიდან\" }).\n" +
            "- keyTerms: 3-დან 5-მდე მნიშვნელოვანი ტერმინი ამ თემის გასაღრმავებლად ({ \"term\": \"ტერმინი\", \"explanation\": \"მოკლე ახსნა ქართულად\", \"searchHint\": \"საძიებო ფრაზა ოფიციალურ დოკუმენტაციაში, ლინკის გარეშე\" }). არასოდეს მოიგონო URL ლინკები!\n" +
            "დააბრუნე მხოლოდ JSON: {\"domainType\":\"...\",\"title\":\"...\",\"examples\":[{\"title\":\"...\",\"kind\":\"code|case|template|comparison\",\"summary\":\"...\",\"codeSnippet\":null,\"codeLanguage\":null,\"badExample\":null,\"goodExample\":null,\"steps\":[]}],\"commonPitfalls\":[{\"mistake\":\"...\",\"fix\":\"...\"}],\"keyTerms\":[{\"term\":\"...\",\"explanation\":\"...\",\"searchHint\":\"...\"}]}";

        var contents = new List<object> { new { role = "user", parts = new[] { new { text = prompt } } } };
        var (jsonText, pt, ct) = await CallGeminiAsync(
            apiKey,
            config.Model,
            DefaultSystemPrompt,
            contents,
            responseMimeType: "application/json",
            maxOutputTokens: 2000);
        await LogUsageAsync(userId, courseId, lessonId, "StudyMaterials", config.Model, pt, ct);

        var parsed = ParseJsonPayload<LessonStudyMaterialsDto>(jsonText) ?? new LessonStudyMaterialsDto
        {
            DomainType = "general",
            Title = $"{lesson.Title} — პრაქტიკული მაგალითები"
        };

        var normalized = new LessonStudyMaterialsDto
        {
            LessonId = lessonId,
            DomainType = string.IsNullOrWhiteSpace(parsed.DomainType) ? "general" : parsed.DomainType.Trim().ToLowerInvariant(),
            Title = string.IsNullOrWhiteSpace(parsed.Title) ? $"{lesson.Title} — პრაქტიკული მაგალითები" : parsed.Title.Trim(),
            Examples = (parsed.Examples ?? new())
                .Where(e => !string.IsNullOrWhiteSpace(e.Title) || !string.IsNullOrWhiteSpace(e.Summary))
                .Take(4)
                .Select(e => new StudyExampleItemDto
                {
                    Title = (e.Title ?? string.Empty).Trim(),
                    Kind = string.IsNullOrWhiteSpace(e.Kind) ? "case" : e.Kind.Trim().ToLowerInvariant(),
                    Summary = (e.Summary ?? string.Empty).Trim(),
                    CodeSnippet = string.IsNullOrWhiteSpace(e.CodeSnippet) ? null : e.CodeSnippet.Trim(),
                    CodeLanguage = string.IsNullOrWhiteSpace(e.CodeLanguage) ? null : e.CodeLanguage.Trim(),
                    BadExample = string.IsNullOrWhiteSpace(e.BadExample) ? null : e.BadExample.Trim(),
                    GoodExample = string.IsNullOrWhiteSpace(e.GoodExample) ? null : e.GoodExample.Trim(),
                    Steps = (e.Steps ?? new()).Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => s.Trim()).Take(6).ToList()
                })
                .ToList(),
            CommonPitfalls = (parsed.CommonPitfalls ?? new())
                .Where(p => !string.IsNullOrWhiteSpace(p.Mistake))
                .Take(4)
                .Select(p => new StudyPitfallItemDto
                {
                    Mistake = p.Mistake.Trim(),
                    Fix = (p.Fix ?? string.Empty).Trim()
                })
                .ToList(),
            KeyTerms = (parsed.KeyTerms ?? new())
                .Where(t => !string.IsNullOrWhiteSpace(t.Term))
                .Take(6)
                .Select(t => new StudyTermItemDto
                {
                    Term = t.Term.Trim(),
                    Explanation = (t.Explanation ?? string.Empty).Trim(),
                    SearchHint = string.IsNullOrWhiteSpace(t.SearchHint) ? null : t.SearchHint.Trim()
                })
                .ToList(),
            IsCached = false
        };

        await SaveCachedStudyMaterialsAsync(lessonId, lesson.VideoUrl, normalized);
        return normalized;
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
                .ThenInclude(s => s!.Course)
            .FirstOrDefaultAsync(l => l.Id == lessonId);
        if (lesson == null) throw new KeyNotFoundException("გაკვეთილი ვერ მოიძებნა.");

        var courseId = lesson.Section?.CourseId;
        var safeSeconds = Math.Max(0, seconds);
        var (config, apiKey, usedToday) = await EnsureUserCanCallAiAsync(userId, courseId);

        // 1. Check 30-second bucket persistent cache first -> 0 tokens & instant response!
        var cachedReply = await TryReadCachedTimestampNoteAsync(lessonId, lesson.VideoUrl, safeSeconds);
        if (!string.IsNullOrWhiteSpace(cachedReply))
        {
            return new AiResponseDto
            {
                Reply = cachedReply,
                Model = config.Model,
                UsedToday = usedToday,
                RemainingToday = Math.Max(0, config.DailyLimitPerUser - usedToday),
                DailyLimitPerUser = config.DailyLimitPerUser
            };
        }

        // 2. Ensure video transcript/analysis exists so explanation is grounded on real video content
        var analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lessonId);
        if (analysis == null)
        {
            await AnalyzeLessonVideoAsync(userId, lessonId, new AnalyzeLessonVideoRequestDto { ForceRefresh = false });
            analysis = await _context.LessonAiAnalyses.AsNoTracking().FirstOrDefaultAsync(a => a.LessonId == lessonId);
        }

        // 3. Extract ONLY the previous 90s (+15s buffer) transcript window around the clicked moment
        var fullTranscript = await ReadFullTranscriptForWindowAsync(analysis);
        var windowTranscript = ExtractTranscriptWindow(
            fullTranscript,
            safeSeconds,
            TimestampLookbackSeconds,
            lesson.DurationMinutes,
            TimestampLookaheadSeconds);

        // 4. Capture 1 single JPEG frame at the exact second (~258 tokens) so AI also sees on-screen code/slides
        var frameBase64 = await TryCaptureVideoFrameBase64Async(lesson.VideoUrl, safeSeconds);

        var mins = safeSeconds / 60;
        var secs = safeSeconds % 60;
        var formattedTime = $"{mins:D2}:{secs:D2}";

        var focusedContext = new StringBuilder();
        if (lesson.Section?.Course != null)
            focusedContext.AppendLine($"კურსი: {lesson.Section.Course.Title}");
        focusedContext.AppendLine($"გაკვეთილი: {lesson.Title}");
        if (!string.IsNullOrWhiteSpace(analysis?.Summary))
            focusedContext.AppendLine($"მოკლე შეჯამება: {analysis.Summary}");
        if (!string.IsNullOrWhiteSpace(windowTranscript))
        {
            focusedContext.AppendLine($"\nვიდეოს წინა 90 წამის ტრანსკრიპტი ({formattedTime}-მდე):");
            focusedContext.AppendLine(windowTranscript);
        }
        else if (!string.IsNullOrWhiteSpace(lesson.ContentText))
        {
            focusedContext.AppendLine($"\nგაკვეთილის მასალა: {lesson.ContentText}");
        }

        var styleRules =
            "მკაცრი სტილის წესები:\n" +
            "- არ დაიწყო მისალმებით (არ დაწერო „გამარჯობა“, „მოგესალმები“ და მსგავსი).\n" +
            "- არ მიმართო სტუდენტს მეორე პირში თითქოს მან გააკეთა ეს მოქმედება (არ დაწერო „შენ გახსენი“, „შენი საქაღალდე“).\n" +
            "- დაწერე უშუალოდ მესამე პირში, როგორც ლექციის მიმდინარეობის ზუსტი ახსნა (მაგ: „ამ მომენტში ლექტორი...“, „ვიდეოს ამ მონაკვეთში ნაჩვენებია...“).\n" +
            "- არ ახსენო სტუდენტის ინდივიდუალური პროექტი ან დავალება.\n" +
            "- დაწერე მოკლე, 2-4 წინადადებიანი ზუსტი, საქმიანი განმარტება ქართულ ენაზე.";

        var prompt = !string.IsNullOrWhiteSpace(frameBase64)
            ? $"ლექციის დროის ნიშნულია {formattedTime}. მიმაგრებულია ამ წამის ეკრანის კადრი და წინა 90 წამის ტრანსკრიპტი.\n" +
              "ახსენი ზუსტად ის ნაბიჯი, კოდი, ფაილი ან კონცეფცია, რასაც ლექტორი ამ მომენტში ეკრანზე აკეთებს და ხსნის.\n" +
              styleRules
            : $"ლექციის დროის ნიშნულია {formattedTime}. მოცემულია წინა 90 წამის ტრანსკრიპტი.\n" +
              "ახსენი ზუსტად ის ნაბიჯი, კოდი ან კონცეფცია, რასაც ლექტორი ვიდეოს ამ მონაკვეთში ხსნის.\n" +
              styleRules;

        var parts = new List<object>();
        if (!string.IsNullOrWhiteSpace(frameBase64))
        {
            parts.Add(new { inlineData = new { mimeType = "image/jpeg", data = frameBase64 } });
        }
        parts.Add(new { text = prompt });

        var contents = new List<object> { new { role = "user", parts } };
        var (reply, pt, ct) = await CallGeminiAsync(
            apiKey,
            config.Model,
            BuildSystemInstruction(config.SystemPrompt, focusedContext.ToString()),
            contents,
            maxOutputTokens: 450);

        await SaveCachedTimestampNoteAsync(lessonId, lesson.VideoUrl, safeSeconds, reply);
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
