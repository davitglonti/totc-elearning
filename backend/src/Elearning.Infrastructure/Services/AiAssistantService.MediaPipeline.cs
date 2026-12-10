using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

public partial class AiAssistantService
{
    private const int AudioChunkDurationSeconds = 900; // 15-minute chunks for long lectures
    private const int TimestampLookbackSeconds = 90; // Previous 90s of lecture transcript
    private const int TimestampLookaheadSeconds = 15; // Small +15s buffer so we don't spoil future steps
    private const int TimestampCacheBucketSeconds = 30; // 30s cache bucket per moment
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> TimestampCacheLocks = new();
    private static readonly Regex TimestampLineRegex = new(
        @"\[(?<h>\d{1,2}:)?(?<m>\d{1,2}):(?<s>\d{2})\]",
        RegexOptions.Compiled);

    public static bool IsRealVideoSourceType(string? sourceType)
        => string.Equals(sourceType, "GeminiVideoFile", StringComparison.OrdinalIgnoreCase)
           || string.Equals(sourceType, "GeminiAudioChunks", StringComparison.OrdinalIgnoreCase);

    public static bool LooksLikeRealTranscript(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return false;

        var trimmed = text.Trim();
        return TimestampLineRegex.IsMatch(trimmed) || trimmed.Length >= 400;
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

    /// <summary>
    /// Extract mono 32kbps MP3 audio in 15-minute chunks via ffmpeg and transcribe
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

            var exitCode = await RunFfmpegProcessAsync(args, timeoutMs: 600_000);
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

    private static readonly Regex ShowInfoPtsTimeRegex = new(
        @"pts_time:(?<sec>\d+(?:\.\d+)?)",
        RegexOptions.Compiled);

    /// <summary>
    /// Chooses an optimal keyframe budget based on video duration:
    /// <= 5 min: 8 frames, 5-35 min: 12 frames, 35+ min (1-2h): 16 frames.
    /// </summary>
    public static int CalculateAdaptiveFrameBudget(int durationSeconds)
    {
        if (durationSeconds <= 300) return 8;
        if (durationSeconds <= 2100) return 12;
        return 16;
    }

    /// <summary>
    /// Combines detected scene-change timestamps with evenly spaced interval fallback
    /// so both screen-heavy coding/slide lectures and static talking-head lectures get full coverage.
    /// </summary>
    public static List<int> SelectSmartKeyframeTimestamps(
        IReadOnlyList<int> sceneSeconds,
        int durationSeconds,
        int targetCount)
    {
        var safeDuration = Math.Max(10, durationSeconds);
        var safeTarget = Math.Clamp(targetCount, 2, 20);
        var minGap = Math.Max(6, safeDuration / (safeTarget * 2));

        // 1. Clean and deduplicate scene-change timestamps
        var dedupedScenes = new List<int>();
        foreach (var sec in sceneSeconds.Where(s => s >= 0 && s < safeDuration).OrderBy(s => s))
        {
            if (dedupedScenes.Count == 0 || sec - dedupedScenes[^1] >= minGap)
            {
                dedupedScenes.Add(sec);
            }
        }

        // 2. If enough scene changes were detected, pick an evenly distributed subset across the full arc
        if (dedupedScenes.Count >= safeTarget)
        {
            var picked = new List<int>(safeTarget);
            for (int i = 0; i < safeTarget; i++)
            {
                var idx = (int)Math.Round(i * (dedupedScenes.Count - 1) / (double)(safeTarget - 1));
                var val = dedupedScenes[Math.Clamp(idx, 0, dedupedScenes.Count - 1)];
                if (!picked.Contains(val)) picked.Add(val);
            }
            return picked.OrderBy(s => s).ToList();
        }

        // 3. Hybrid fill: keep all detected scene changes and fill remaining slots evenly across the video
        var combined = new List<int>(dedupedScenes);
        var step = (double)safeDuration / (safeTarget + 1);
        for (int i = 1; i <= safeTarget && combined.Count < safeTarget; i++)
        {
            var candidate = Math.Clamp((int)Math.Round(step * i), 1, Math.Max(1, safeDuration - 1));
            if (combined.All(existing => Math.Abs(existing - candidate) >= Math.Max(4, minGap / 2)))
            {
                combined.Add(candidate);
            }
        }

        return combined.OrderBy(s => s).Take(safeTarget).ToList();
    }

    /// <summary>
    /// Extracts 6-16 adaptive visual keyframes (scene-change detection + interval fallback)
    /// as compact 960px JPEGs (~258 Gemini tokens each) so initial lecture analysis sees
    /// on-screen code, slides, UI, and diagrams without uploading the entire video.
    /// </summary>
    private async Task<List<(int Seconds, string Timestamp, string Base64Jpeg)>> TryExtractAdaptiveKeyframesAsync(
        string? rawVideoUrl,
        int fallbackDurationMinutes)
    {
        var results = new List<(int Seconds, string Timestamp, string Base64Jpeg)>();
        if (string.IsNullOrWhiteSpace(rawVideoUrl))
            return results;

        var mediaInput = ResolveMediaInputForFfmpeg(rawVideoUrl);
        if (string.IsNullOrWhiteSpace(mediaInput))
            return results;

        try
        {
            var durationSeconds = await ProbeVideoDurationSecondsAsync(mediaInput, fallbackDurationMinutes);
            if (durationSeconds <= 0)
                return results;

            var targetCount = CalculateAdaptiveFrameBudget(durationSeconds);
            var detectedScenes = await DetectSceneChangeSecondsAsync(mediaInput, durationSeconds);
            var selectedSeconds = SelectSmartKeyframeTimestamps(detectedScenes, durationSeconds, targetCount);

            if (selectedSeconds.Count == 0)
                return results;

            using var concurrency = new SemaphoreSlim(3, 3);
            var tasks = selectedSeconds.Select(async sec =>
            {
                await concurrency.WaitAsync();
                try
                {
                    var b64 = await TryCaptureVideoFrameBase64Async(rawVideoUrl, sec);
                    if (string.IsNullOrWhiteSpace(b64)) return null;
                    var ts = $"{sec / 60:D2}:{sec % 60:D2}";
                    return ((int Seconds, string Timestamp, string Base64Jpeg)?)(sec, ts, b64);
                }
                finally
                {
                    concurrency.Release();
                }
            });

            var captured = await Task.WhenAll(tasks);
            foreach (var item in captured.Where(x => x.HasValue).Select(x => x!.Value).OrderBy(x => x.Seconds))
            {
                results.Add(item);
            }

            _logger.LogInformation(
                "Extracted {Count} adaptive visual keyframes (detected {SceneCount} scene changes, duration {Duration}s)",
                results.Count,
                detectedScenes.Count,
                durationSeconds);
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Adaptive keyframe extraction skipped");
        }

        return results;
    }

    private async Task<int> ProbeVideoDurationSecondsAsync(string mediaInput, int fallbackDurationMinutes)
    {
        try
        {
            using var process = new Process
            {
                StartInfo = new ProcessStartInfo
                {
                    FileName = "ffprobe",
                    Arguments = $"-v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 \"{mediaInput}\"",
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true
                }
            };

            if (process.Start())
            {
                using var cts = new CancellationTokenSource(15_000);
                var stdout = await process.StandardOutput.ReadToEndAsync(cts.Token);
                await process.WaitForExitAsync(cts.Token);
                if (process.ExitCode == 0 &&
                    double.TryParse(stdout.Trim(), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var parsed) &&
                    parsed > 1)
                {
                    return (int)Math.Round(parsed);
                }
            }
        }
        catch { }

        return Math.Max(60, (fallbackDurationMinutes > 0 ? fallbackDurationMinutes : 10) * 60);
    }

    private async Task<List<int>> DetectSceneChangeSecondsAsync(string mediaInput, int durationSeconds)
    {
        var scenes = new List<int>();
        try
        {
            // Scan at low FPS (1 frame every 1-5s depending on video length) for fast, low-CPU scene-change detection
            var scanFps = durationSeconds > 3600 ? "1/5" : (durationSeconds > 1800 ? "1/3" : (durationSeconds > 600 ? "1/2" : "1"));
            var args = $"-hide_banner -loglevel info -i \"{mediaInput}\" -vf \"fps={scanFps},select='gt(scene,0.28)',showinfo\" -an -f null -";

            using var process = new Process
            {
                StartInfo = new ProcessStartInfo
                {
                    FileName = "ffmpeg",
                    Arguments = args,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    UseShellExecute = false,
                    CreateNoWindow = true
                }
            };

            if (!process.Start())
                return scenes;

            using var cts = new CancellationTokenSource(180_000);
            try
            {
                var stderr = await process.StandardError.ReadToEndAsync(cts.Token);
                await process.WaitForExitAsync(cts.Token);

                foreach (Match match in ShowInfoPtsTimeRegex.Matches(stderr))
                {
                    if (double.TryParse(match.Groups["sec"].Value, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var secVal))
                    {
                        var secInt = (int)Math.Round(secVal);
                        if (secInt >= 0 && secInt < durationSeconds)
                            scenes.Add(secInt);
                    }
                }
            }
            catch (OperationCanceledException)
            {
                try { process.Kill(entireProcessTree: true); } catch { }
            }
        }
        catch { }

        return scenes;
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
    /// Extracts the transcript window [targetSeconds - lookbackSeconds, targetSeconds + lookaheadSeconds]
    /// (default: previous 90s + 15s around the current moment) so AI has full prior context without spoiling later steps.
    /// </summary>
    public static string ExtractTranscriptWindow(
        string fullTranscript,
        int targetSeconds,
        int lookbackSeconds = TimestampLookbackSeconds,
        int durationMinutes = 0,
        int lookaheadSeconds = TimestampLookaheadSeconds)
    {
        if (string.IsNullOrWhiteSpace(fullTranscript))
            return string.Empty;

        var minSec = Math.Max(0, targetSeconds - lookbackSeconds);
        var maxSec = targetSeconds + lookaheadSeconds;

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
        var cacheKey = $"v2:{ComputeShortVideoKey(videoUrl)}:{bucket}";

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
        var cacheKey = $"v2:{ComputeShortVideoKey(videoUrl)}:{bucket}";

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

        try
        {
            var matPath = GetStudyMaterialsCacheFilePath(lessonId);
            if (File.Exists(matPath)) File.Delete(matPath);
        }
        catch { }
    }

    private sealed class CachedStudyMaterialsEnvelope
    {
        public string VideoKey { get; set; } = string.Empty;
        public LessonStudyMaterialsDto Data { get; set; } = new();
    }

    private const string StudyMaterialsCachePrefix = "v4:";

    private static string GetStudyMaterialsCacheFilePath(Guid lessonId)
    {
        var dir = Path.Combine(Directory.GetCurrentDirectory(), "protected_uploads", "transcripts");
        if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
        return Path.Combine(dir, $"materials_{lessonId:N}.json");
    }

    private static LessonStudyMaterialsDto? TryDeserializeStudyMaterialsEnvelope(Guid lessonId, string? videoUrl, string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;

        var expectedKey = $"{StudyMaterialsCachePrefix}{ComputeShortVideoKey(videoUrl)}";
        try
        {
            var env = JsonSerializer.Deserialize<CachedStudyMaterialsEnvelope>(json, JsonOptions);
            if (env?.Data != null && string.Equals(env.VideoKey, expectedKey, StringComparison.Ordinal))
            {
                env.Data.LessonId = lessonId;
                env.Data.IsCached = true;
                return env.Data;
            }
        }
        catch { }
        return null;
    }

    private static string SerializeStudyMaterialsEnvelope(string? videoUrl, LessonStudyMaterialsDto data)
    {
        var env = new CachedStudyMaterialsEnvelope
        {
            VideoKey = $"{StudyMaterialsCachePrefix}{ComputeShortVideoKey(videoUrl)}",
            Data = data
        };
        return JsonSerializer.Serialize(env, JsonOptions);
    }

    private static async Task<LessonStudyMaterialsDto?> TryReadCachedStudyMaterialsAsync(Guid lessonId, string? videoUrl, string? dbJson = null)
    {
        var fromDb = TryDeserializeStudyMaterialsEnvelope(lessonId, videoUrl, dbJson);
        if (fromDb != null) return fromDb;

        var path = GetStudyMaterialsCacheFilePath(lessonId);
        if (!File.Exists(path)) return null;

        try
        {
            var json = await File.ReadAllTextAsync(path, Encoding.UTF8);
            return TryDeserializeStudyMaterialsEnvelope(lessonId, videoUrl, json);
        }
        catch { }
        return null;
    }

    private static async Task SaveCachedStudyMaterialsAsync(Guid lessonId, string? videoUrl, LessonStudyMaterialsDto data)
    {
        try
        {
            var path = GetStudyMaterialsCacheFilePath(lessonId);
            var json = SerializeStudyMaterialsEnvelope(videoUrl, data);
            await File.WriteAllTextAsync(path, json, Encoding.UTF8);
        }
        catch { }
    }
}
