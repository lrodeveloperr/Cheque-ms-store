using System.Text.Json;

namespace WorksBien.Video.Core;

public static class ProductProfileLoader
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    public static ProductProfile Load(string path)
    {
        using var stream = File.OpenRead(path);
        return JsonSerializer.Deserialize<ProductProfile>(stream, Options)
            ?? throw new InvalidDataException($"Could not read product profile: {path}");
    }
}

