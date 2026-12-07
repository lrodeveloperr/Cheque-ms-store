using WorksBien.Video.Core;
using Xunit;

namespace WorksBien.Video.Core.Tests;

public sealed class SubtitleToolsTests
{
    [Fact]
    public void ParsesSrtAndFindsWholeWordMatches()
    {
        const string srt = "1\n00:00:01,000 --> 00:00:02,500\nThis is damn loud.\n\n2\n00:00:03,000 --> 00:00:04,000\nA clean line.\n";
        var cues = SubtitleTools.ParseSrt(srt);
        var ranges = SubtitleTools.FindCensoredRanges(cues, ["damn"]);
        Assert.Equal(2, cues.Count);
        Assert.Single(ranges);
        Assert.Equal(TimeSpan.FromSeconds(1), ranges[0].Start);
    }

    [Fact]
    public void SrtRoundTripPreservesTiming()
    {
        var cue = new SubtitleCue(1, TimeSpan.FromMilliseconds(250), TimeSpan.FromMilliseconds(1750), "Hello");
        var parsed = SubtitleTools.ParseSrt(SubtitleTools.WriteSrt([cue]));
        Assert.Equal(cue, Assert.Single(parsed));
    }
}
