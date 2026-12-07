using System.Text.Json.Serialization;

namespace WorksBien.Video.Core;

public sealed record ProductProfile(
    string Slug,
    string Title,
    string Tagline,
    string Operation,
    string Accent,
    string Icon,
    MonetizationProfile Monetization,
    IReadOnlyList<OptionDefinition> Options,
    IReadOnlyDictionary<string, StoreListing> StoreListings);

public sealed record MonetizationProfile(
    string Model,
    string PrimaryPrice,
    string? SecondaryPrice,
    string DurableStoreId,
    string ConsumableStoreId);

public sealed record StoreListing(string Title, string ShortDescription);

public sealed record OptionDefinition(
    string Key,
    string Label,
    string Type,
    string Default,
    IReadOnlyList<string>? Choices = null,
    string? Hint = null);

public sealed record ProcessingRequest(
    string InputPath,
    string OutputPath,
    IReadOnlyDictionary<string, string> Options,
    bool Preview = false);

public sealed record ProcessingResult(
    string OutputPath,
    TimeSpan Duration,
    IReadOnlyList<string> AdditionalFiles,
    string Summary);

public sealed record ProcessResult(int ExitCode, string StandardOutput, string StandardError)
{
    [JsonIgnore] public bool Success => ExitCode == 0;
}

public sealed record SubtitleCue(int Index, TimeSpan Start, TimeSpan End, string Text);

