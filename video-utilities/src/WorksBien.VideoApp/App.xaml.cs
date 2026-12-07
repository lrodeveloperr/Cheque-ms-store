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
        var demoState = Environment.GetCommandLineArgs()
            .FirstOrDefault(x => x.StartsWith("--demo=", StringComparison.OrdinalIgnoreCase))?
            .Split('=', 2)[1];
        _window = new MainWindow(profile, demoState);
        _window.Activate();
    }
}
