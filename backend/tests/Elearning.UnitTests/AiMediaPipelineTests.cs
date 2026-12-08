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

        var window = AiAssistantService.ExtractTranscriptWindow(transcript, targetSeconds: 24 * 60 + 15, radiusSeconds: 90, durationMinutes: 60);

        Assert.Contains("[23:30]", window);
        Assert.Contains("[24:15]", window);
        Assert.Contains("[25:10]", window);
        Assert.DoesNotContain("[00:10]", window);
        Assert.DoesNotContain("[45:00]", window);
    }
}
