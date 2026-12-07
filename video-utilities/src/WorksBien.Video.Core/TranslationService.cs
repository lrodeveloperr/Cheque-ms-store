using System.Net.Http.Json;
using System.Text.Json;

namespace WorksBien.Video.Core;

public interface ITranslationService
{
    Task<string> TranslateAsync(string text, string source, string target, CancellationToken cancellationToken);
}

public sealed class LibreTranslateService(HttpClient client, Uri endpoint, string? apiKey) : ITranslationService
{
    public async Task<string> TranslateAsync(string text, string source, string target, CancellationToken cancellationToken)
    {
        var response = await client.PostAsJsonAsync(endpoint, new
        {
            q = text,
            source,
            target,
            format = "text",
            api_key = apiKey ?? string.Empty
        }, cancellationToken);
        response.EnsureSuccessStatusCode();
        using var document = JsonDocument.Parse(await response.Content.ReadAsStreamAsync(cancellationToken));
        return document.RootElement.GetProperty("translatedText").GetString() ?? text;
    }
}

