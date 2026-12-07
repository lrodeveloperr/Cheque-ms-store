using System.Diagnostics;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace WorksBien.Video.Core;

public sealed partial class VideoProcessor(IExternalProcess process, HttpClient? httpClient = null)
{
    private readonly HttpClient _httpClient = httpClient ?? new HttpClient();

    public async Task<ProcessingResult> ProcessAsync(
        ProductProfile product,
        ProcessingRequest request,
        IProgress<double>? progress,
        CancellationToken cancellationToken)
    {
        ValidateInput(request);
        var stopwatch = Stopwatch.StartNew();
        Directory.CreateDirectory(Path.GetDirectoryName(request.OutputPath) ?? ".");
        progress?.Report(0.05);

        var additional = new List<string>();
        var summary = product.Operation switch
        {
            "date-time-stamp" => await AddDateStampAsync(request, cancellationToken),
            "remove-silence" => await RemoveSilenceAsync(request, cancellationToken),
            "censor-swear-words" => await CensorAsync(request, cancellationToken),
            "translate-subtitles" => await TranslateAsync(request, additional, cancellationToken),
            "repair-corrupt-video" => await RepairAsync(request, cancellationToken),
            "dashcam-gps" => await ExportDashcamEvidenceAsync(request, additional, cancellationToken),
            _ => throw new NotSupportedException($"Unknown operation: {product.Operation}")
        };

        progress?.Report(1);
        return new ProcessingResult(request.OutputPath, stopwatch.Elapsed, additional, summary);
    }

    private async Task<string> AddDateStampAsync(ProcessingRequest request, CancellationToken token)
    {
        var text = Option(request, "stampText", "%{localtime:%Y-%m-%d %H\\:%M\\:%S}");
        var position = Option(request, "position", "bottom-right");
        var (x, y) = position switch
        {
            "top-left" => ("24", "24"),
            "top-right" => ("w-tw-24", "24"),
            "bottom-left" => ("24", "h-th-24"),
            _ => ("w-tw-24", "h-th-24")
        };
        var filter = $"drawtext=fontfile='C\\:/Windows/Fonts/segoeui.ttf':text='{EscapeFilter(text)}':x={x}:y={y}:fontsize={Option(request, "fontSize", "36")}:fontcolor=white:borderw=2:bordercolor=black@0.75";
        await RunFfmpegAsync(ForPreview(["-y", "-i", request.InputPath, "-vf", filter, "-c:a", "copy", request.OutputPath], request), token);
        return "Date and time stamp added without changing the original file.";
    }

    private async Task<string> RemoveSilenceAsync(ProcessingRequest request, CancellationToken token)
    {
        var noise = Option(request, "noiseThreshold", "-35dB");
        var minimum = Option(request, "minimumSilence", "0.65");
        var detection = await RunFfmpegRawAsync(["-i", request.InputPath, "-af", $"silencedetect=noise={noise}:d={minimum}", "-f", "null", "-"], token, allowFailure: false);
        var starts = SilenceStartRegex().Matches(detection.StandardError).Select(m => double.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture)).ToArray();
        var ends = SilenceEndRegex().Matches(detection.StandardError).Select(m => double.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture)).ToArray();
        var count = Math.Min(starts.Length, ends.Length);
        if (count == 0)
        {
            File.Copy(request.InputPath, request.OutputPath, true);
            return "No removable silence was detected; a clean copy was created.";
        }

        var expressions = Enumerable.Range(0, count).Select(i => $"between(t,{starts[i].ToString(CultureInfo.InvariantCulture)},{ends[i].ToString(CultureInfo.InvariantCulture)})");
        var remove = string.Join("+", expressions);
        var graph = $"[0:v]select='not({remove})',setpts=N/FRAME_RATE/TB[v];[0:a]aselect='not({remove})',asetpts=N/SR/TB[a]";
        await RunFfmpegAsync(ForPreview(["-y", "-i", request.InputPath, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-c:a", "aac", request.OutputPath], request), token);
        return $"Removed {count} silent section{(count == 1 ? string.Empty : "s")}.";
    }

    private async Task<string> CensorAsync(ProcessingRequest request, CancellationToken token)
    {
        var subtitlePath = Option(request, "subtitleFile", string.Empty);
        if (!File.Exists(subtitlePath))
            throw new InvalidOperationException("Choose an SRT transcript with word-level or sentence-level timing.");
        var words = Option(request, "bannedWords", string.Empty).Split([',', ';', '\n'], StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        var ranges = SubtitleTools.FindCensoredRanges(SubtitleTools.ParseSrt(await File.ReadAllTextAsync(subtitlePath, token)), words);
        if (ranges.Count == 0)
        {
            File.Copy(request.InputPath, request.OutputPath, true);
            return "No selected words were found in the transcript.";
        }
        var enable = string.Join("+", ranges.Select(r => $"between(t,{r.Start.TotalSeconds.ToString(CultureInfo.InvariantCulture)},{r.End.TotalSeconds.ToString(CultureInfo.InvariantCulture)})"));
        var filter = $"volume=enable='{enable}':volume=0";
        await RunFfmpegAsync(ForPreview(["-y", "-i", request.InputPath, "-af", filter, "-c:v", "copy", "-c:a", "aac", request.OutputPath], request), token);
        return $"Muted {ranges.Count} timed segment{(ranges.Count == 1 ? string.Empty : "s")}.";
    }

    private async Task<string> TranslateAsync(ProcessingRequest request, List<string> additional, CancellationToken token)
    {
        var subtitlePath = Option(request, "subtitleFile", string.Empty);
        if (!File.Exists(subtitlePath)) throw new InvalidOperationException("Choose an SRT subtitle file.");
        var endpoint = new Uri(Option(request, "endpoint", "https://libretranslate.com/translate"));
        var source = Option(request, "sourceLanguage", "auto");
        var target = Option(request, "targetLanguage", "en");
        var service = new LibreTranslateService(_httpClient, endpoint, Option(request, "apiKey", string.Empty));
        var cues = SubtitleTools.ParseSrt(await File.ReadAllTextAsync(subtitlePath, token));
        var translated = new List<SubtitleCue>(cues.Count);
        foreach (var cue in cues)
            translated.Add(cue with { Text = await service.TranslateAsync(cue.Text, source, target, token) });
        var translatedSrt = Path.ChangeExtension(request.OutputPath, $".{target}.srt");
        await File.WriteAllTextAsync(translatedSrt, SubtitleTools.WriteSrt(translated), token);
        additional.Add(translatedSrt);
        var escaped = EscapeFilter(translatedSrt.Replace('\\', '/').Replace(":", "\\:"));
        await RunFfmpegAsync(ForPreview(["-y", "-i", request.InputPath, "-vf", $"subtitles='{escaped}'", "-c:a", "copy", request.OutputPath], request), token);
        return $"Translated {translated.Count} subtitle cues to {target}.";
    }

    private async Task<string> RepairAsync(ProcessingRequest request, CancellationToken token)
    {
        var mode = Option(request, "repairMode", "safe-remux");
        IReadOnlyList<string> args = mode == "deep-rebuild"
            ? ["-y", "-fflags", "+genpts+discardcorrupt", "-err_detect", "ignore_err", "-i", request.InputPath, "-map", "0:v:0?", "-map", "0:a:0?", "-c:v", "libx264", "-crf", "19", "-c:a", "aac", "-movflags", "+faststart", request.OutputPath]
            : ["-y", "-fflags", "+genpts+discardcorrupt", "-err_detect", "ignore_err", "-i", request.InputPath, "-map", "0", "-c", "copy", "-movflags", "+faststart", request.OutputPath];
        await RunFfmpegAsync(ForPreview(args, request), token);
        return mode == "deep-rebuild" ? "Rebuilt readable audio and video streams." : "Repaired the container and rebuilt timestamps.";
    }

    private async Task<string> ExportDashcamEvidenceAsync(ProcessingRequest request, List<string> additional, CancellationToken token)
    {
        await RunFfmpegAsync(ForPreview(["-y", "-i", request.InputPath, "-map", "0:v:0?", "-map", "0:a:0?", "-c", "copy", "-movflags", "+faststart", request.OutputPath], request), token);
        var hash = Convert.ToHexString(await SHA256.HashDataAsync(File.OpenRead(request.OutputPath), token));
        var reportPath = Path.ChangeExtension(request.OutputPath, ".evidence.json");
        var sourceGps = Option(request, "gpsFile", string.Empty);
        var copiedGps = string.Empty;
        if (File.Exists(sourceGps))
        {
            copiedGps = Path.Combine(Path.GetDirectoryName(request.OutputPath)!, Path.GetFileName(sourceGps));
            File.Copy(sourceGps, copiedGps, true);
            additional.Add(copiedGps);
        }
        var report = new
        {
            createdUtc = DateTimeOffset.UtcNow,
            sourceFile = Path.GetFileName(request.InputPath),
            exportedFile = Path.GetFileName(request.OutputPath),
            sha256 = hash,
            gpsFile = string.IsNullOrEmpty(copiedGps) ? null : Path.GetFileName(copiedGps)
        };
        await File.WriteAllTextAsync(reportPath, JsonSerializer.Serialize(report, new JsonSerializerOptions { WriteIndented = true }), token);
        additional.Add(reportPath);
        return "Created a playable clip and SHA-256 evidence report.";
    }

    private async Task RunFfmpegAsync(IReadOnlyList<string> args, CancellationToken token)
    {
        var result = await RunFfmpegRawAsync(args, token, false);
        if (!result.Success) throw new InvalidOperationException(LastUsefulLine(result.StandardError));
    }

    private Task<ProcessResult> RunFfmpegRawAsync(IReadOnlyList<string> args, CancellationToken token, bool allowFailure)
    {
        var executable = ResolveTool("ffmpeg.exe", "ffmpeg");
        return RunCheckedAsync(executable, args, token, allowFailure);
    }

    private async Task<ProcessResult> RunCheckedAsync(string executable, IReadOnlyList<string> args, CancellationToken token, bool allowFailure)
    {
        var result = await process.RunAsync(executable, args, token);
        if (!result.Success && !allowFailure) throw new InvalidOperationException(LastUsefulLine(result.StandardError));
        return result;
    }

    private static string ResolveTool(string windowsName, string fallback)
    {
        var bundled = Path.Combine(AppContext.BaseDirectory, "vendor", "ffmpeg", "bin", windowsName);
        return File.Exists(bundled) ? bundled : fallback;
    }

    private static void ValidateInput(ProcessingRequest request)
    {
        if (!File.Exists(request.InputPath)) throw new FileNotFoundException("The selected video no longer exists.", request.InputPath);
        if (Path.GetFullPath(request.InputPath).Equals(Path.GetFullPath(request.OutputPath), StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Choose a new output file. The original is never overwritten.");
    }

    private static string Option(ProcessingRequest request, string key, string fallback) =>
        request.Options.TryGetValue(key, out var value) && !string.IsNullOrWhiteSpace(value) ? value : fallback;

    private static IReadOnlyList<string> ForPreview(IReadOnlyList<string> arguments, ProcessingRequest request)
    {
        if (!request.Preview) return arguments;
        var result = arguments.ToList();
        result.Insert(result.Count - 1, "-t");
        result.Insert(result.Count - 1, "20");
        return result;
    }

    private static string EscapeFilter(string value) => value.Replace("'", "\\'").Replace("%", "\\%");
    private static string LastUsefulLine(string value) => value.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries).LastOrDefault() ?? "Video processing failed.";

    [GeneratedRegex(@"silence_start:\s*([0-9.]+)")]
    private static partial Regex SilenceStartRegex();
    [GeneratedRegex(@"silence_end:\s*([0-9.]+)")]
    private static partial Regex SilenceEndRegex();
}

