using System.Globalization;
using System.Text.Json;

namespace WorksBien.Video.Core;

public sealed class JsonLocalizer
{
    private readonly IReadOnlyDictionary<string, string> _strings;

    private JsonLocalizer(IReadOnlyDictionary<string, string> strings) => _strings = strings;

    public static JsonLocalizer Load(string path, CultureInfo culture)
    {
        using var document = JsonDocument.Parse(File.ReadAllText(path));
        var key = CultureKey(culture);
        if (!document.RootElement.TryGetProperty(key, out var selected))
            selected = document.RootElement.GetProperty("en");
        return new JsonLocalizer(selected.EnumerateObject().ToDictionary(x => x.Name, x => x.Value.GetString() ?? x.Name));
    }

    public string this[string key] => _strings.TryGetValue(key, out var value) ? value : key;

    private static string CultureKey(CultureInfo culture)
    {
        if (culture.Name.Equals("pt-BR", StringComparison.OrdinalIgnoreCase)) return "pt-BR";
        if (culture.Name.StartsWith("zh-Hant", StringComparison.OrdinalIgnoreCase) || culture.Name is "zh-TW" or "zh-HK") return "zh-Hant";
        if (culture.Name.StartsWith("zh", StringComparison.OrdinalIgnoreCase)) return "zh-Hans";
        return culture.TwoLetterISOLanguageName;
    }
}
