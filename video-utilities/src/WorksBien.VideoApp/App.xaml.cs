using Microsoft.UI.Xaml;
using System.Globalization;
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
        _window = new MainWindow(profile, demoState);
        TraceStage("App: window constructed");
        _window.Activate();
        TraceStage("App: window activated");
    }

    private static void TraceStage(string message)
    {
        var path = Environment.GetEnvironmentVariable("WORKSBIEN_CRASH_LOG");
        if (!string.IsNullOrWhiteSpace(path)) File.AppendAllText(path, $"{DateTimeOffset.UtcNow:O} {message}{Environment.NewLine}");
    }
}
