using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements AI Flashcards with SM-2 Spaced Repetition and cached Skill Gap Radar analytics
/// linking weak concepts directly to exact course lessons and video timestamps.
/// </summary>
public partial class StudentLearningInsightsService : IStudentLearningInsightsService
{
    private const int DefaultDailyGoal = 5;

    private readonly ElearningDbContext _context;
    private readonly IAiAssistantService _aiAssistantService;
    private readonly ICourseAccessService _courseAccessService;
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;

    public StudentLearningInsightsService(
        ElearningDbContext context,
        IAiAssistantService aiAssistantService,
        HttpClient httpClient,
        IConfiguration configuration,
        ICourseAccessService? courseAccessService = null)
    {
        _context = context;
        _aiAssistantService = aiAssistantService;
        _httpClient = httpClient;
        _configuration = configuration;
        _courseAccessService = courseAccessService ?? new CourseAccessService(context);
    }

    private async Task<(string ApiKey, string Model)> ResolveGeminiConfigAsync()
    {
        var defaultModel = (_configuration["Gemini:Model"] ?? "gemini-2.5-flash").Trim();
        var aiJsonSetting = await _context.SiteSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "AiSettingsJson");

        if (!string.IsNullOrWhiteSpace(aiJsonSetting?.Value))
        {
            try
            {
                using var doc = JsonDocument.Parse(aiJsonSetting.Value);
                var root = doc.RootElement;
                var jsonKey = root.TryGetProperty("ApiKey", out var kProp) ? kProp.GetString() : null;
                var jsonModel = root.TryGetProperty("Model", out var mProp) ? mProp.GetString() : null;
                var resolvedModel = !string.IsNullOrWhiteSpace(jsonModel) ? jsonModel.Trim() : defaultModel;
                if (!string.IsNullOrWhiteSpace(jsonKey))
                {
                    return (jsonKey.Trim(), resolvedModel);
                }
            }
            catch
            {
                // Ignore malformed JSON and fall back below
            }
        }

        var dbSetting = await _context.SiteSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "Ai:ApiKey");

        if (!string.IsNullOrWhiteSpace(dbSetting?.Value))
            return (dbSetting.Value.Trim(), defaultModel);

        var envKey = (_configuration["Gemini:ApiKey"] ?? _configuration["GEMINI_API_KEY"] ?? string.Empty).Trim();
        return (envKey, defaultModel);
    }

    private async Task<string?> CallGeminiTextAsync(string apiKey, string model, string prompt)
    {
        var activeModel = string.IsNullOrWhiteSpace(model) ? "gemini-2.5-flash" : model.Trim();
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(activeModel)}:generateContent?key={Uri.EscapeDataString(apiKey)}";

        var payload = new
        {
            contents = new[]
            {
                new
                {
                    role = "user",
                    parts = new[] { new { text = prompt } }
                }
            }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };

        using var resp = await _httpClient.SendAsync(req);
        if (!resp.IsSuccessStatusCode) return null;

        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync());
        if (doc.RootElement.TryGetProperty("candidates", out var candidates) && candidates.GetArrayLength() > 0)
        {
            var first = candidates[0];
            if (first.TryGetProperty("content", out var content) &&
                content.TryGetProperty("parts", out var parts) &&
                parts.GetArrayLength() > 0 &&
                parts[0].TryGetProperty("text", out var textProp))
            {
                return textProp.GetString()?.Trim();
            }
        }
        return null;
    }

    private static List<TimestampMoment> ParseKeyTimestamps(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new List<TimestampMoment>();
        try
        {
            return JsonSerializer.Deserialize<List<TimestampMoment>>(json, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            }) ?? new List<TimestampMoment>();
        }
        catch
        {
            return new List<TimestampMoment>();
        }
    }

    private static int? FindBestTimestamp(List<TimestampMoment> moments, string? textHint, string? fallbackTopic, int fallbackIndex = 0)
    {
        if (moments.Count == 0) return null;

        var tokens = $"{textHint} {fallbackTopic}"
            .ToLowerInvariant()
            .Split(new[] { ' ', ',', '.', '?', '!', ':', ';', '-', '(', ')', '"' }, StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 3)
            .Distinct()
            .ToList();

        TimestampMoment? best = null;
        int bestScore = 0;

        foreach (var m in moments)
        {
            var hay = $"{m.Title} {m.Description}".ToLowerInvariant();
            int score = tokens.Count(tok => hay.Contains(tok));
            if (score > bestScore)
            {
                bestScore = score;
                best = m;
            }
        }

        var safeIdx = Math.Abs(fallbackIndex) % moments.Count;
        return (best ?? moments[safeIdx]).Seconds;
    }

    private static string ComputeSha256(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static string FormatTimestamp(int seconds)
    {
        var safe = Math.Max(0, seconds);
        var mins = safe / 60;
        var secs = safe % 60;
        return $"{mins:D2}:{secs:D2}";
    }

    private sealed class TopicAccumulator
    {
        public Guid CourseId { get; set; }
        public string CourseTitle { get; set; } = string.Empty;
        public Guid LessonId { get; set; }
        public string LessonTitle { get; set; } = string.Empty;
        public string TopicName { get; set; } = string.Empty;
        public int AttemptsCount { get; set; }
        public int ScoreSum { get; set; }
        public int MistakesCount { get; set; }
        public int LapsesCount { get; set; }
        public int TasksCompleted { get; set; }
        public int TasksTotal { get; set; }
        public int BaselineMastery { get; set; } = 60;
        public int? PreferredTimestampSeconds { get; set; }
        public List<string> SampleMistakeTexts { get; } = new();
    }

    private sealed class TimestampMoment
    {
        public int Seconds { get; set; }
        public string Title { get; set; } = string.Empty;
        public string? Description { get; set; }
    }

    private sealed class DraftFlashcard
    {
        public string Question { get; set; } = string.Empty;
        public string Answer { get; set; } = string.Empty;
        public string? Explanation { get; set; }
        public string? TopicTag { get; set; }
        public int? TimestampSeconds { get; set; }
    }
}
