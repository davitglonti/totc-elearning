using Elearning.Infrastructure.Services;
using Xunit;

namespace Elearning.UnitTests;

public class AiMediaPipelineTests
{
    [Fact]
    public void ShiftTranscriptTimestamps_ShiftsByChunkOffsetCorrectly()
    {
        var chunk = "[00:10] დასაწყისი\n[02:45] მთავარი მაგალითი";
        var shifted = AiAssistantService.ShiftTranscriptTimestamps(chunk, 900); // +15 min

        Assert.Contains("[15:10] დასაწყისი", shifted);
        Assert.Contains("[17:45] მთავარი მაგალითი", shifted);
    }

    [Fact]
    public void ExtractTranscriptWindow_ReturnsOnlyTargetRadiusLines()
    {
        var transcript = """
        [00:10] შესავალი
        [05:00] მეორე თემა
        [23:30] კოდის დაწერა იწყება
        [24:15] ზუსტად აქ იხსნება async/await
        [25:10] შეცდომების დაჭერა try/catch-ით
        [45:00] შეჯამება
        """;

        var window = AiAssistantService.ExtractTranscriptWindow(transcript, targetSeconds: 24 * 60 + 15, durationMinutes: 60);

        Assert.Contains("[23:30]", window);
        Assert.Contains("[24:15]", window);
        Assert.DoesNotContain("[25:10]", window);
        Assert.DoesNotContain("[00:10]", window);
        Assert.DoesNotContain("[45:00]", window);
    }

    [Fact]
    public void CalculateAdaptiveFrameBudget_ScalesWithVideoLength()
    {
        Assert.Equal(8, AiAssistantService.CalculateAdaptiveFrameBudget(180));   // 3 min
        Assert.Equal(12, AiAssistantService.CalculateAdaptiveFrameBudget(1800)); // 30 min
        Assert.Equal(16, AiAssistantService.CalculateAdaptiveFrameBudget(3600)); // 60 min
    }

    [Fact]
    public void SelectSmartKeyframeTimestamps_DownsamplesDenseScenesEvenly()
    {
        var scenes = Enumerable.Range(1, 40).Select(i => i * 80).ToList(); // 40 scenes across ~53 min
        var picked = AiAssistantService.SelectSmartKeyframeTimestamps(scenes, durationSeconds: 3600, targetCount: 16);

        Assert.Equal(16, picked.Count);
        Assert.Equal(80, picked.First());
        Assert.InRange(picked.Last(), 3100, 3200);
    }

    [Fact]
    public void SelectSmartKeyframeTimestamps_FillsStaticVideosWithIntervalFallback()
    {
        var scenes = new List<int> { 120 }; // Only 1 scene change in a 30-min talking-head video
        var picked = AiAssistantService.SelectSmartKeyframeTimestamps(scenes, durationSeconds: 1800, targetCount: 12);

        Assert.Equal(12, picked.Count);
        Assert.Contains(120, picked);
        Assert.True(picked.SequenceEqual(picked.OrderBy(x => x)));
    }

    [Fact]
    public void IsRealVideoSourceType_RecognizesBothAudioChunksAndLegacyVideoFile()
    {
        Assert.True(AiAssistantService.IsRealVideoSourceType("GeminiAudioChunks"));
        Assert.True(AiAssistantService.IsRealVideoSourceType("GeminiVideoFile"));
        Assert.False(AiAssistantService.IsRealVideoSourceType("LessonContext"));
        Assert.False(AiAssistantService.IsRealVideoSourceType("ManualTranscript"));
        Assert.False(AiAssistantService.IsRealVideoSourceType(null));
    }

    [Fact]
    public void LooksLikeRealTranscript_DistinguishesShortDescriptionsFromTimestampedTranscripts()
    {
        Assert.False(AiAssistantService.LooksLikeRealTranscript("ლექციაში განვიხილავთ ოპერატორებს"));
        Assert.False(AiAssistantService.LooksLikeRealTranscript("   "));
        Assert.True(AiAssistantService.LooksLikeRealTranscript("[00:12] განვიხილოთ Comparison ოპერატორები == და ==="));
        Assert.True(AiAssistantService.LooksLikeRealTranscript(new string('ა', 450)));
    }
}
