using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Elearning.Domain.Entities;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

public partial class AiAssistantService
{
    private const int AudioChunkDurationSeconds = 900; // 15-minute chunks for long lectures
    private const int TimestampWindowRadiusSeconds = 90; // +-90s transcript window
    private const int TimestampCacheBucketSeconds = 30; // 30s cache bucket per moment
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> TimestampCacheLocks = new();
    private static readonly Regex TimestampLineRegex = new(
        @"\[(?<h>\d{1,2}:)?(?<m>\d{1,2}):(?<s>\d{2})\]",
        RegexOptions.Compiled);

    /// <summary>
    /// Priority 1: If the lesson video is hosted on Bunny Stream and already has WebVTT captions,
    /// fetch and parse them directly (~100x fewer tokens than video upload).
    /// </summary>
    private async Task<string?> TryFetchBunnyCaptionsAsync(string rawVideoUrl)
    {
        if (_bunnyStreamService == null || string.IsNullOrWhiteSpace(rawVideoUrl))
            return null;

        try
        {
            var guid = ExtractBunnyVideoGuid(rawVideoUrl);
            if (string.IsNullOrWhiteSpace(guid))
                return null;

            var cfg = _bunnyStreamService.GetConfig();
            if (string.IsNullOrWhiteSpace(cfg.LibraryId) || string.IsNullOrWhiteSpace(cfg.ApiKey))
                return null;

            using var metaReq = new HttpRequestMessage(
                HttpMethod.Get,
                $"https://video.bunnycdn.com/library/{Uri.EscapeDataString(cfg.LibraryId)}/videos/{Uri.EscapeDataString(guid)}");
            metaReq.Headers.Add("AccessKey", cfg.ApiKey);
            metaReq.Headers.Add("accept", "application/json");

            using var metaResp = await _httpClient.SendAsync(metaReq);
            if (!metaResp.IsSuccessStatusCode)
                return null;

            var metaBody = await metaResp.Content.ReadAsStringAsync();
            using var metaDoc = JsonDocument.Parse(metaBody);
            if (!metaDoc.RootElement.TryGetProperty("captions", out var captionsEl) ||
                captionsEl.ValueKind != JsonValueKind.Array ||
                captionsEl.GetArrayLength() == 0)
            {
                return null;
            }

            var langs = new List<string>();
            foreach (var cap in captionsEl.EnumerateArray())
            {
                if (cap.TryGetProperty("srclang", out var langEl))
                {
                    var lang = langEl.GetString()?.Trim();
                    if (!string.IsNullOrWhiteSpace(lang)) langs.Add(lang);
                }
            }

            if (langs.Count == 0)
                return null;

            // Prefer Georgian, then English, then first available track
            var selectedLang = langs.FirstOrDefault(l => l.StartsWith("ka", StringComparison.OrdinalIgnoreCase))
                ?? langs.FirstOrDefault(l => l.StartsWith("en", StringComparison.OrdinalIgnoreCase))
                ?? langs[0];

            var cdnHost = string.IsNullOrWhiteSpace(cfg.CdnHostname)
                ? "vz-f0959c15-d92.b-cdn.net"
                : cfg.CdnHostname.Trim().Replace("https://", "").Replace("http://", "").TrimEnd('/');

            var vttUrl = $"https://{cdnHost}/{guid}/captions/{Uri.EscapeDataString(selectedLang)}.vtt";
            using var vttResp = await _httpClient.GetAsync(vttUrl);
            if (!vttResp.IsSuccessStatusCode)
                return null;

            var vttRaw = await vttResp.Content.ReadAsStringAsync();
            var parsed = ParseWebVttToTimestampedTranscript(vttRaw);
            return string.IsNullOrWhiteSpace(parsed) ? null : parsed;
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Bunny captions fetch skipped for {VideoUrl}", rawVideoUrl);
            return null;
        }
    }

    private static string? ExtractBunnyVideoGuid(string rawVideoUrl)
    {
        var trimmed = rawVideoUrl.Trim();
        if (Guid.TryParse(trimmed, out _))
            return trimmed;

        if (trimmed.Contains("iframe.mediadelivery.net/embed/", StringComparison.OrdinalIgnoreCase))
        {
            var last = trimmed.Split('?')[0].TrimEnd('/').Split('/').LastOrDefault();
            if (!string.IsNullOrWhiteSpace(last) && Guid.TryParse(last, out _))
                return last;
        }

        return null;
    }

    public static string ParseWebVttToTimestampedTranscript(string vtt)
    {
        if (string.IsNullOrWhiteSpace(vtt)) return string.Empty;

        var lines = vtt.Replace("\r\n", "\n").Split('\n');
        var sb = new StringBuilder();
        string? currentStamp = null;
        var cueText = new StringBuilder();

        void FlushCue()
        {
            var text = Regex.Replace(cueText.ToString(), "<[^>]+>", string.Empty).Trim();
            text = Regex.Replace(text, @"\s+", " ");
            if (!string.IsNullOrWhiteSpace(currentStamp) && !string.IsNullOrWhiteSpace(text))
            {
                sb.AppendLine($"[{currentStamp}] {text}");
            }
            cueText.Clear();
        }

        foreach (var raw in lines)
        {
            var line = raw.Trim();
            if (string.IsNullOrWhiteSpace(line))
            {
                FlushCue();
                currentStamp = null;
                continue;
            }

            if (line.StartsWith("WEBVTT", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("NOTE", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("STYLE", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (line.Contains("-->", StringComparison.Ordinal))
            {
                FlushCue();
                var startPart = line.Split("-->", StringSplitOptions.TrimEntries)[0];
                currentStamp = NormalizeVttTimeToStamp(startPart);
                continue;
            }

            if (currentStamp != null)
            {
                if (cueText.Length > 0) cueText.Append(' ');
                cueText.Append(line);
            }
        }

        FlushCue();
        return sb.ToString().Trim();
    }

    private static string NormalizeVttTimeToStamp(string rawTime)
    {
        var clean = rawTime.Split('.')[0].Split(',')[0].Trim();
        var parts = clean.Split(':');
        if (parts.Length == 3 &&
            int.TryParse(parts[0], out var h) &&
            int.TryParse(parts[1], out var m) &&
            int.TryParse(parts[2], out var s))
        {
            var totalMins = h * 60 + m;
            return $"{totalMins:D2}:{s:D2}";
        }
        if (parts.Length == 2 &&
            int.TryParse(parts[0], out var m2) &&
            int.TryParse(parts[1], out var s2))
        {
            return $"{m2:D2}:{s2:D2}";
        }
        return "00:00";
    }

    /// <summary>
    /// Priority 2: Extract mono 32kbps MP3 audio in 15-minute chunks via ffmpeg and transcribe
    /// each chunk with Gemini (~9x fewer tokens than video and supports 1-3+ hour lectures).
    /// </summary>
    private async Task<(string Transcript, int PromptTokens, int CompletionTokens)?> TryExtractAndTranscribeAudioChunksAsync(
        string apiKey,
        string model,
        string rawVideoUrl,
        string displayTag)
    {
        var mediaInput = ResolveMediaInputForFfmpeg(rawVideoUrl);
        if (string.IsNullOrWhiteSpace(mediaInput))
            return null;

        var tempDir = Path.Combine(Path.GetTempPath(), $"totc_audio_{Guid.NewGuid():N}");
        try
        {
            Directory.CreateDirectory(tempDir);
            var chunkPattern = Path.Combine(tempDir, "chunk_%03d.mp3");

            var args =
                $"-hide_banner -loglevel error -y -i \"{mediaInput}\" " +
                $"-vn -ac 1 -ar 16000 -b:a 32k -f segment -segment_time {AudioChunkDurationSeconds} -reset_timestamps 1 \"{chunkPattern}\"";

            var exitCode = await RunFfmpegProcessAsync(args, timeoutMs: 240_000);
            if (exitCode != 0)
            {
                _logger.LogDebug("ffmpeg audio extraction exited with code {ExitCode} for {Tag}", exitCode, displayTag);
                return null;
            }

            var chunkFiles = Directory.GetFiles(tempDir, "chunk_*.mp3")
                .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (chunkFiles.Count == 0)
                return null;

            var combinedTranscript = new StringBuilder();
            int totalPromptTokens = 0;
            int totalCompletionTokens = 0;

            for (int i = 0; i < chunkFiles.Count; i++)
            {
                var chunkFile = chunkFiles[i];
                var chunkInfo = new FileInfo(chunkFile);
                if (!chunkInfo.Exists || chunkInfo.Length < 256)
                    continue;

                var offsetSeconds = i * AudioChunkDurationSeconds;
                var offsetMin = offsetSeconds / 60;
                var endMin = (offsetSeconds + AudioChunkDurationSeconds) / 60;

                var uploaded = await UploadMediaFileToGeminiAsync(apiKey, chunkFile, "audio/mpeg", $"{displayTag}_c{i:D2}");
                if (!uploaded.HasValue)
                    continue;

                var chunkPrompt = chunkFiles.Count > 1
                    ? $"მოუსმინე ლექციის ამ აუდიო-მონაკვეთს (ნაწილი {i + 1}/{chunkFiles.Count}, ვიდეოს დროის დიაპაზონი {offsetMin:D2}:00 – {endMin:D2}:00). " +
                      "ამოიღე სრული, ზუსტი ტრანსკრიპტი დროის ნიშნულებით ([MM:SS] ფორმატში ამ აუდიო-ნაწყვეტის შიგნით, 00:00-დან დაწყებული). " +
                      "ჩაწერე ყველა ნათქვამი აზრი, ტექნიკური ტერმინი, კოდისა და ნაბიჯების ახსნა. არაფერი მოიგონო!"
                    : "მოუსმინე ამ ლექციის აუდიოს თავიდან ბოლომდე. " +
                      "ამოიღე სრული, ზუსტი ტრანსკრიპტი დროის ნიშნულებით ([MM:SS] ფორმატში). " +
                      "ჩაწერე ყველა ნათქვამი აზრი, ტექნიკური ტერმინი და ნაბიჯი. არაფერი მოიგონო!";

                var contents = new List<object>
                {
                    new
                    {
                        role = "user",
                        parts = new object[]
                        {
                            new { fileData = new { mimeType = "audio/mpeg", fileUri = uploaded.Value.FileUri } },
                            new { text = chunkPrompt }
                        }
                    }
                };

                var systemPrompt =
                    "შენ ხარ პროფესიონალი საგანმანათლებლო აუდიო-ტრანსკრიბერი. " +
                    "დააბრუნე ზუსტი, სუფთა ტრანსკრიპტი [MM:SS] დროის ნიშნულებით მხოლოდ იმის მიხედვით, რაც აუდიოში ისმის.";

                var (rawChunkText, pt, ct) = await CallGeminiAsync(
                    apiKey,
                    model,
                    systemPrompt,
                    contents,
                    maxOutputTokens: 4096);

                totalPromptTokens += pt;
                totalCompletionTokens += ct;

                var normalizedChunk = offsetSeconds > 0
                    ? ShiftTranscriptTimestamps(rawChunkText.Trim(), offsetSeconds)
                    : rawChunkText.Trim();

                if (!string.IsNullOrWhiteSpace(normalizedChunk))
                {
                    if (combinedTranscript.Length > 0) combinedTranscript.AppendLine();
                    combinedTranscript.AppendLine(normalizedChunk);
                }
            }

            var finalTranscript = combinedTranscript.ToString().Trim();
            if (string.IsNullOrWhiteSpace(finalTranscript))
                return null;

            return (finalTranscript, totalPromptTokens, totalCompletionTokens);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Audio-only chunked transcription failed for {Tag}; falling back.", displayTag);
            return null;
        }
        finally
        {
            try
            {
                if (Directory.Exists(tempDir))
                    Directory.Delete(tempDir, recursive: true);
            }
            catch { }
        }
    }

    /// <summary>
    /// Captures a single JPEG frame at the exact video timestamp (~258 Gemini tokens)
    /// so AI timestamp explanations can also see code/slides/diagrams on screen.
    /// </summary>
    private async Task<string?> TryCaptureVideoFrameBase64Async(string? rawVideoUrl, int seconds)
    {
        if (string.IsNullOrWhiteSpace(rawVideoUrl))
            return null;

        var mediaInput = ResolveMediaInputForFfmpeg(rawVideoUrl);
        if (string.IsNullOrWhiteSpace(mediaInput))
            return null;

        var safeSeconds = Math.Max(0, seconds);
        var tempFramePath = Path.Combine(Path.GetTempPath(), $"totc_frame_{Guid.NewGuid():N}.jpg");
        try
        {
            var args =
                $"-hide_banner -loglevel error -y -ss {safeSeconds} -i \"{mediaInput}\" " +
                $"-frames:v 1 -vf \"scale='min(960,iw)':-2\" -q:v 4 \"{tempFramePath}\"";

            var exitCode = await RunFfmpegProcessAsync(args, timeoutMs: 25_000);
            if (exitCode != 0 || !File.Exists(tempFramePath))
                return null;

            var bytes = await File.ReadAllBytesAsync(tempFramePath);
            if (bytes.Length == 0 || bytes.Length > 1_500_000)
                return null;

            return Convert.ToBase64String(bytes);
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Single-frame capture skipped at {Seconds}s", safeSeconds);
            return null;
        }
        finally
        {
            try
            {
                if (File.Exists(tempFramePath))
                    File.Delete(tempFramePath);
            }
            catch { }
        }
    }

    private string? ResolveMediaInputForFfmpeg(string rawVideoUrl)
    {
        var trimmed = rawVideoUrl.Trim();
        var localPath = ResolveLocalVideoPath(trimmed);
        if (!string.IsNullOrWhiteSpace(localPath))
            return localPath;

        var downloadable = ResolveDownloadableVideoUrl(trimmed);
        if (!string.IsNullOrWhiteSpace(downloadable))
            return downloadable;

        // Also support Bunny HLS playlist URL directly if DirectPlayUrl wasn't available
        var guid = ExtractBunnyVideoGuid(trimmed);
        if (!string.IsNullOrWhiteSpace(guid) && _bunnyStreamService != null)
        {
            var playback = _bunnyStreamService.GenerateSignedPlayback(guid, 3600);
            if (!string.IsNullOrWhiteSpace(playback.HlsUrl))
                return playback.HlsUrl;
        }

        return null;
    }

    private async Task<int> RunFfmpegProcessAsync(string arguments, int timeoutMs)
    {
        try
        {
            using var process = new Process
            {
                StartInfo = new ProcessStartInfo
                {
                    FileName = "ffmpeg",
                    Arguments = arguments,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true
                }
            };

            if (!process.Start())
                return -1;

            using var cts = new CancellationTokenSource(timeoutMs);
            try
            {
                await process.WaitForExitAsync(cts.Token);
                return process.ExitCode;
            }
            catch (OperationCanceledException)
            {
                try { process.Kill(entireProcessTree: true); } catch { }
                return -1;
            }
        }
        catch
        {
            // ffmpeg binary not installed in this environment
            return -1;
        }
    }

    private async Task<(string FileUri, string MimeType)?> UploadMediaFileToGeminiAsync(
        string apiKey,
        string localFilePath,
        string mimeType,
        string displayTag)
    {
        var fileInfo = new FileInfo(localFilePath);
        if (!fileInfo.Exists || fileInfo.Length <= 0 || fileInfo.Length > MaxVideoBytesForAnalysis)
            return null;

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

        for (int attempt = 0; attempt < 20 && !string.Equals(state, "ACTIVE", StringComparison.OrdinalIgnoreCase); attempt++)
        {
            if (string.Equals(state, "FAILED", StringComparison.OrdinalIgnoreCase)) return null;
            await Task.Delay(2500);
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

    public static string ShiftTranscriptTimestamps(string transcript, int offsetSeconds)
    {
        if (string.IsNullOrWhiteSpace(transcript) || offsetSeconds <= 0)
            return transcript;

        return TimestampLineRegex.Replace(transcript, match =>
        {
            var secs = ParseTimestampMatchToSeconds(match);
            var shifted = secs + offsetSeconds;
            return $"[{shifted / 60:D2}:{shifted % 60:D2}]";
        });
    }

    /// <summary>
    /// Extracts only the +-radiusSeconds window around targetSeconds from a timestamped transcript,
    /// cutting input tokens by ~20x on 1-hour lectures while focusing AI on the exact moment.
    /// </summary>
    public static string ExtractTranscriptWindow(string fullTranscript, int targetSeconds, int radiusSeconds = TimestampWindowRadiusSeconds, int durationMinutes = 0)
    {
        if (string.IsNullOrWhiteSpace(fullTranscript))
            return string.Empty;

        var minSec = Math.Max(0, targetSeconds - radiusSeconds);
        var maxSec = targetSeconds + radiusSeconds;

        var lines = fullTranscript.Replace("\r\n", "\n").Split('\n');
        var windowLines = new List<string>();
        bool foundAnyTimestamp = false;
        int? lastSeenSec = null;

        foreach (var raw in lines)
        {
            var line = raw.Trim();
            if (string.IsNullOrWhiteSpace(line)) continue;
            if (line.StartsWith("===") || line.StartsWith("GeneratedAtUtc:") || line == "[TRANSCRIPT]")
                continue;
            if (line == "[SUMMARY]" || line == "[TIMESTAMPS]")
                break;

            var m = TimestampLineRegex.Match(line);
            if (m.Success)
            {
                foundAnyTimestamp = true;
                lastSeenSec = ParseTimestampMatchToSeconds(m);
            }

            if (lastSeenSec.HasValue && lastSeenSec.Value >= minSec && lastSeenSec.Value <= maxSec)
            {
                windowLines.Add(line);
            }
        }

        if (windowLines.Count > 0)
        {
            var joined = string.Join('\n', windowLines);
            return joined.Length > 4500 ? joined[..4500] : joined;
        }

        if (foundAnyTimestamp)
        {
            // Nearest timestamped lines if student clicked in a silent gap
            var nearest = lines
                .Select(l => (Line: l.Trim(), Match: TimestampLineRegex.Match(l)))
                .Where(x => x.Match.Success)
                .OrderBy(x => Math.Abs(ParseTimestampMatchToSeconds(x.Match) - targetSeconds))
                .Take(8)
                .Select(x => x.Line)
                .ToList();

            if (nearest.Count > 0)
                return string.Join('\n', nearest);
        }

        // Proportional slice fallback when transcript has no timestamps
        var totalSeconds = Math.Max(60, durationMinutes * 60);
        var ratio = Math.Clamp((double)targetSeconds / totalSeconds, 0.0, 1.0);
        var centerIdx = (int)(fullTranscript.Length * ratio);
        var startIdx = Math.Max(0, centerIdx - 1200);
        var len = Math.Min(2400, fullTranscript.Length - startIdx);
        return fullTranscript.Substring(startIdx, len).Trim();
    }

    private static int ParseTimestampMatchToSeconds(Match match)
    {
        int hours = 0;
        if (match.Groups["h"].Success)
        {
            var hStr = match.Groups["h"].Value.TrimEnd(':');
            int.TryParse(hStr, out hours);
        }
        int.TryParse(match.Groups["m"].Value, out var mins);
        int.TryParse(match.Groups["s"].Value, out var secs);
        return hours * 3600 + mins * 60 + secs;
    }

    private static string CondenseTranscriptForAnalysisPrompt(string transcript, int maxChars = 28000)
    {
        if (string.IsNullOrWhiteSpace(transcript) || transcript.Length <= maxChars)
            return transcript;

        // Sample start, middle, and end evenly so 1-2 hour lectures keep full-arc coverage
        var segmentLen = maxChars / 3;
        var midStart = Math.Max(segmentLen, (transcript.Length - segmentLen) / 2);
        var endStart = Math.Max(midStart + segmentLen, transcript.Length - segmentLen);

        return
            transcript[..segmentLen] +
            "\n\n[... შუა ნაწილი ...]\n\n" +
            transcript.Substring(midStart, Math.Min(segmentLen, transcript.Length - midStart)) +
            "\n\n[... დასკვნითი ნაწილი ...]\n\n" +
            transcript[endStart..];
    }

    private static async Task<string> ReadFullTranscriptForWindowAsync(LessonAiAnalysis? analysis)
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
                    var text = await File.ReadAllTextAsync(fullPath, Encoding.UTF8);
                    if (!string.IsNullOrWhiteSpace(text))
                        return text;
                }
                catch { }
            }
        }

        return analysis.TranscriptText ?? string.Empty;
    }

    private static string GetTimestampCacheFilePath(Guid lessonId)
    {
        var dir = Path.Combine(Directory.GetCurrentDirectory(), "protected_uploads", "transcripts");
        if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
        return Path.Combine(dir, $"ts_cache_{lessonId:N}.json");
    }

    private static string ComputeShortVideoKey(string? videoUrl)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes((videoUrl ?? string.Empty).Trim()));
        return Convert.ToHexString(bytes)[..12];
    }

    private static async Task<string?> TryReadCachedTimestampNoteAsync(Guid lessonId, string? videoUrl, int seconds)
    {
        var path = GetTimestampCacheFilePath(lessonId);
        if (!File.Exists(path)) return null;

        var bucket = Math.Max(0, seconds) / TimestampCacheBucketSeconds;
        var cacheKey = $"{ComputeShortVideoKey(videoUrl)}:{bucket}";

        var sem = TimestampCacheLocks.GetOrAdd(lessonId, _ => new SemaphoreSlim(1, 1));
        await sem.WaitAsync();
        try
        {
            var json = await File.ReadAllTextAsync(path, Encoding.UTF8);
            var map = JsonSerializer.Deserialize<Dictionary<string, string>>(json);
            if (map != null && map.TryGetValue(cacheKey, out var cached) && !string.IsNullOrWhiteSpace(cached))
                return cached;
        }
        catch { }
        finally
        {
            sem.Release();
        }
        return null;
    }

    private static async Task SaveCachedTimestampNoteAsync(Guid lessonId, string? videoUrl, int seconds, string reply)
    {
        if (string.IsNullOrWhiteSpace(reply)) return;
        var path = GetTimestampCacheFilePath(lessonId);
        var bucket = Math.Max(0, seconds) / TimestampCacheBucketSeconds;
        var cacheKey = $"{ComputeShortVideoKey(videoUrl)}:{bucket}";

        var sem = TimestampCacheLocks.GetOrAdd(lessonId, _ => new SemaphoreSlim(1, 1));
        await sem.WaitAsync();
        try
        {
            Dictionary<string, string> map = new();
            if (File.Exists(path))
            {
                try
                {
                    var existing = await File.ReadAllTextAsync(path, Encoding.UTF8);
                    map = JsonSerializer.Deserialize<Dictionary<string, string>>(existing) ?? new();
                }
                catch { }
            }

            map[cacheKey] = reply.Trim();
            var updated = JsonSerializer.Serialize(map);
            await File.WriteAllTextAsync(path, updated, Encoding.UTF8);
        }
        catch { }
        finally
        {
            sem.Release();
        }
    }

    private static void InvalidateTimestampNoteCache(Guid lessonId)
    {
        try
        {
            var path = GetTimestampCacheFilePath(lessonId);
            if (File.Exists(path)) File.Delete(path);
        }
        catch { }
    }
}
