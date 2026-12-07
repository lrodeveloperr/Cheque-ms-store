using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace WorksBien.Video.Core;

public static partial class SubtitleTools
{
    [GeneratedRegex(@"(?ms)^(\d+)\s*\r?\n(\d{2}:\d{2}:\d{2},\d{3})\s+-->\s+(\d{2}:\d{2}:\d{2},\d{3})\s*\r?\n(.+?)(?=\r?\n\r?\n|\z)")]
    private static partial Regex SrtCueRegex();

    public static IReadOnlyList<SubtitleCue> ParseSrt(string content) =>
        SrtCueRegex().Matches(content).Select(m => new SubtitleCue(
            int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture),
            ParseTime(m.Groups[2].Value),
            ParseTime(m.Groups[3].Value),
            Regex.Replace(m.Groups[4].Value.Trim(), @"\s*\r?\n\s*", " "))).ToList();

    public static IReadOnlyList<(TimeSpan Start, TimeSpan End)> FindCensoredRanges(
        IEnumerable<SubtitleCue> cues,
        IEnumerable<string> bannedWords)
    {
        var patterns = bannedWords.Select(Regex.Escape).Where(x => x.Length > 0).ToArray();
        if (patterns.Length == 0) return [];
        var regex = new Regex($@"\b({string.Join("|", patterns)})\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        return cues.Where(c => regex.IsMatch(c.Text)).Select(c => (c.Start, c.End)).ToList();
    }

    public static string WriteSrt(IEnumerable<SubtitleCue> cues)
    {
        var output = new StringBuilder();
        foreach (var cue in cues)
        {
            output.AppendLine(cue.Index.ToString(CultureInfo.InvariantCulture));
            output.Append(FormatTime(cue.Start)).Append(" --> ").AppendLine(FormatTime(cue.End));
            output.AppendLine(cue.Text).AppendLine();
        }
        return output.ToString();
    }

    private static TimeSpan ParseTime(string value) =>
        TimeSpan.ParseExact(value, @"hh\:mm\:ss\,fff", CultureInfo.InvariantCulture);

    private static string FormatTime(TimeSpan value) => value.ToString(@"hh\:mm\:ss\,fff", CultureInfo.InvariantCulture);
}

