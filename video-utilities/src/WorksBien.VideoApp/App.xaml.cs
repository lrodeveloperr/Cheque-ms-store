using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Media.Imaging;
using System.Globalization;
using System.Runtime.InteropServices.WindowsRuntime;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;
using WorksBien.Video.Core;

namespace WorksBien.VideoApp;

public partial class App : Application
{
    private Window? _window;

    public App()
    {
        InitializeComponent();
        UnhandledException += (_, eventArgs) =>
        {
            var path = Environment.GetEnvironmentVariable("WORKSBIEN_CRASH_LOG");
            if (!string.IsNullOrWhiteSpace(path))
                File.WriteAllText(path, eventArgs.Exception.ToString());
        };
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        TraceStage("App: launch entered");
        var cultureArgument = Environment.GetCommandLineArgs()
            .FirstOrDefault(x => x.StartsWith("--culture=", StringComparison.OrdinalIgnoreCase))?
            .Split('=', 2)[1];
        if (!string.IsNullOrWhiteSpace(cultureArgument))
        {
            var culture = CultureInfo.GetCultureInfo(cultureArgument);
            CultureInfo.DefaultThreadCurrentCulture = culture;
            CultureInfo.DefaultThreadCurrentUICulture = culture;
        }
        var profilePath = Path.Combine(AppContext.BaseDirectory, "product.json");
        var profile = ProductProfileLoader.Load(profilePath);
        TraceStage("App: profile loaded");
        var demoState = Environment.GetCommandLineArgs()
            .FirstOrDefault(x => x.StartsWith("--demo=", StringComparison.OrdinalIgnoreCase))?
            .Split('=', 2)[1];
        var capturePath = Environment.GetCommandLineArgs()
            .FirstOrDefault(x => x.StartsWith("--capture=", StringComparison.OrdinalIgnoreCase))?
            .Split('=', 2)[1];
        _window = new MainWindow(profile, demoState);
        TraceStage("App: window constructed");
        _window.Activate();
        TraceStage("App: window activated");
        if (!string.IsNullOrWhiteSpace(capturePath)) _ = CaptureWindowAsync(_window, capturePath);
    }

    private static async Task CaptureWindowAsync(Window window, string outputPath)
    {
        try
        {
            TraceStage("App: capture scheduled");
            await Task.Delay(1200);
            if (window.Content is not FrameworkElement root) throw new InvalidOperationException("The app content is not ready.");
            root.Measure(new Windows.Foundation.Size(1280, 820));
            root.Arrange(new Windows.Foundation.Rect(0, 0, 1280, 820));
            root.UpdateLayout();
            var render = new RenderTargetBitmap();
            await render.RenderAsync(root, 1280, 820);
            var pixels = (await render.GetPixelsAsync()).ToArray();
            using var memory = new InMemoryRandomAccessStream();
            var encoder = await BitmapEncoder.CreateAsync(BitmapEncoder.PngEncoderId, memory);
            encoder.SetPixelData(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Premultiplied, (uint)render.PixelWidth, (uint)render.PixelHeight, 96, 96, pixels);
            await encoder.FlushAsync();
            memory.Seek(0);
            Directory.CreateDirectory(Path.GetDirectoryName(outputPath) ?? ".");
            await using var source = memory.AsStreamForRead();
            await using var destination = File.Create(outputPath);
            await source.CopyToAsync(destination);
            TraceStage("App: capture written");
            window.Close();
        }
        catch (Exception exception)
        {
            var path = Environment.GetEnvironmentVariable("WORKSBIEN_CRASH_LOG");
            if (!string.IsNullOrWhiteSpace(path)) File.AppendAllText(path, exception + Environment.NewLine);
        }
    }

    private static void TraceStage(string message)
    {
        var path = Environment.GetEnvironmentVariable("WORKSBIEN_CRASH_LOG");
        if (!string.IsNullOrWhiteSpace(path)) File.AppendAllText(path, $"{DateTimeOffset.UtcNow:O} {message}{Environment.NewLine}");
    }
}
