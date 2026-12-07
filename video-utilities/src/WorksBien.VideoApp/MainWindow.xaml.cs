using Microsoft.UI;
using Microsoft.UI.Windowing;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using System.Runtime.InteropServices;
using System.Globalization;
using Windows.Graphics;
using Windows.Services.Store;
using Windows.Storage.Pickers;
using WorksBien.Video.Core;
using WinRT.Interop;

namespace WorksBien.VideoApp;

public sealed partial class MainWindow : Window
{
    private readonly ProductProfile _profile;
    private readonly Dictionary<string, Control> _optionControls = new(StringComparer.OrdinalIgnoreCase);
    private readonly VideoProcessor _processor = new(new ExternalProcess());
    private readonly StorePurchaseService _purchaseService;
    private string? _inputPath;
    private bool _busy;

    public MainWindow(ProductProfile profile, string? demoState)
    {
        _profile = profile;
        _purchaseService = new StorePurchaseService(profile);
        InitializeComponent();
        Title = profile.Title;
        ProductTitle.Text = profile.Title;
        ProductTagline.Text = profile.Tagline;
        ProductGlyph.Glyph = GlyphFor(profile.Operation);
        SystemBackdrop = new MicaBackdrop { Kind = Microsoft.UI.Composition.SystemBackdrops.MicaKind.BaseAlt };
        ExtendsContentIntoTitleBar = true;
        ConfigureTitleBar();
        BuildOptions();
        ApplyLocalization();
        if (!string.IsNullOrWhiteSpace(demoState)) ApplyDemoState(demoState);
    }

    private void ConfigureTitleBar()
    {
        var handle = WindowNative.GetWindowHandle(this);
        var id = Win32Interop.GetWindowIdFromWindow(handle);
        var appWindow = AppWindow.GetFromWindowId(id);
        appWindow.Resize(new SizeInt32(1280, 820));
        appWindow.TitleBar.PreferredHeightOption = TitleBarHeightOption.Tall;
        appWindow.TitleBar.ButtonBackgroundColor = Colors.Transparent;
        appWindow.TitleBar.ButtonInactiveBackgroundColor = Colors.Transparent;
    }

    private void BuildOptions()
    {
        foreach (var option in _profile.Options)
        {
            var stack = new StackPanel { Spacing = 7 };
            stack.Children.Add(new TextBlock { Text = option.Label, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold });
            Control control;
            if (option.Type.Equals("choice", StringComparison.OrdinalIgnoreCase))
            {
                var combo = new ComboBox { HorizontalAlignment = HorizontalAlignment.Stretch };
                foreach (var choice in option.Choices ?? []) combo.Items.Add(choice);
                combo.SelectedItem = option.Default;
                if (combo.SelectedIndex < 0) combo.SelectedIndex = 0;
                control = combo;
            }
            else
            {
                control = new TextBox
                {
                    Text = option.Default,
                    PlaceholderText = option.Hint ?? string.Empty,
                    HorizontalAlignment = HorizontalAlignment.Stretch
                };
            }
            stack.Children.Add(control);
            OptionsPanel.Children.Add(stack);
            _optionControls[option.Key] = control;
        }
    }

    private void ApplyLocalization()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "localization", "app-strings.json");
        if (!File.Exists(path)) return;
        var l = JsonLocalizer.Load(path, CultureInfo.CurrentUICulture);
        NewProjectNav.Content = l["newProject"];
        PrivacyTitle.Text = l["privacyTitle"];
        PrivacyBody.Text = l["privacyBody"];
        CreateHeading.Text = l["createHeading"];
        CreateIntro.Text = l["createIntro"];
        SourceLabel.Text = l["sourceVideo"].ToUpper(CultureInfo.CurrentUICulture);
        InputFileName.Text = l["noVideo"];
        ChooseButton.Content = l["chooseVideo"];
        SettingsLabel.Text = l["exportSettings"].ToUpper(CultureInfo.CurrentUICulture);
        PreviewButton.Content = l["preview"];
        ExportButton.Content = l["unlockExport"];
    }

    private async void ChooseVideo_Click(object sender, RoutedEventArgs e)
    {
        var picker = new FileOpenPicker();
        InitializeWithWindow.Initialize(picker, WindowNative.GetWindowHandle(this));
        picker.FileTypeFilter.Add(".mp4");
        picker.FileTypeFilter.Add(".mov");
        picker.FileTypeFilter.Add(".mkv");
        picker.FileTypeFilter.Add(".avi");
        picker.FileTypeFilter.Add(".webm");
        var file = await picker.PickSingleFileAsync();
        if (file is null) return;
        _inputPath = file.Path;
        InputFileName.Text = file.Name;
        InputFileDetails.Text = $"{Math.Max(0.1, (await file.GetBasicPropertiesAsync()).Size / 1048576d):0.0} MB  •  Ready to process";
        StatusTitle.Text = "Ready to preview";
        StatusBody.Text = "Review the settings, then create a short preview or unlock the final export.";
        PreviewButton.IsEnabled = ExportButton.IsEnabled = true;
    }

    private async void Preview_Click(object sender, RoutedEventArgs e) => await ProcessAsync(preview: true);

    private async void Export_Click(object sender, RoutedEventArgs e)
    {
        if (!await _purchaseService.HasExportEntitlementAsync())
        {
            var purchase = await _purchaseService.RequestExportAsync();
            if (!purchase)
            {
                SetStatus("Export not unlocked", "No charge was made. You can keep editing and previewing.", false);
                return;
            }
        }
        await ProcessAsync(preview: false);
    }

    private async Task ProcessAsync(bool preview)
    {
        if (_busy || string.IsNullOrWhiteSpace(_inputPath)) return;
        var savePicker = new FileSavePicker { SuggestedFileName = $"{Path.GetFileNameWithoutExtension(_inputPath)}-{_profile.Slug}{(preview ? "-preview" : string.Empty)}" };
        savePicker.FileTypeChoices.Add("MP4 video", [".mp4"]);
        InitializeWithWindow.Initialize(savePicker, WindowNative.GetWindowHandle(this));
        var output = await savePicker.PickSaveFileAsync();
        if (output is null) return;

        _busy = true;
        ToggleControls(false);
        Progress.Visibility = Visibility.Visible;
        SetStatus(preview ? "Creating your preview…" : "Creating your export…", "You can keep this window open while processing finishes.", true);
        try
        {
            var request = new ProcessingRequest(_inputPath, output.Path, ReadOptions(), preview);
            var progress = new Progress<double>(p => Progress.Value = p * 100);
            var result = await _processor.ProcessAsync(_profile, request, progress, CancellationToken.None);
            await _purchaseService.CompleteConsumableAsync();
            SetStatus("Your video is ready", result.Summary, true);
            StatusGlyph.Glyph = "\uE73E";
        }
        catch (Exception ex)
        {
            SetStatus("We could not finish this video", ex.Message, false);
            StatusGlyph.Glyph = "\uEA39";
        }
        finally
        {
            _busy = false;
            Progress.Visibility = Visibility.Collapsed;
            ToggleControls(true);
        }
    }

    private Dictionary<string, string> ReadOptions() => _optionControls.ToDictionary(
        x => x.Key,
        x => x.Value switch
        {
            TextBox text => text.Text,
            ComboBox combo => combo.SelectedItem?.ToString() ?? string.Empty,
            _ => string.Empty
        }, StringComparer.OrdinalIgnoreCase);

    private void ToggleControls(bool enabled)
    {
        ChooseButton.IsEnabled = enabled;
        PreviewButton.IsEnabled = enabled && _inputPath is not null;
        ExportButton.IsEnabled = enabled && _inputPath is not null;
    }

    private void SetStatus(string title, string body, bool positive)
    {
        StatusTitle.Text = title;
        StatusBody.Text = body;
        StatusGlyph.Foreground = positive
            ? (Brush)Application.Current.Resources["AccentTextFillColorPrimaryBrush"]
            : new SolidColorBrush(Colors.OrangeRed);
    }

    private void ApplyDemoState(string state)
    {
        _inputPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyVideos), "city-drive.mp4");
        InputFileName.Text = "city-drive.mp4";
        InputFileDetails.Text = "184.7 MB  •  02:14  •  1080p";
        PreviewButton.IsEnabled = ExportButton.IsEnabled = true;
        if (state.Equals("done", StringComparison.OrdinalIgnoreCase))
        {
            StatusTitle.Text = "Your video is ready";
            StatusBody.Text = DemoSuccessText(_profile.Operation);
            StatusGlyph.Glyph = "\uE73E";
            Progress.Value = 100;
        }
        else if (state.Equals("processing", StringComparison.OrdinalIgnoreCase))
        {
            StatusTitle.Text = "Creating your export…";
            StatusBody.Text = "Processing locally. Your video is not uploaded.";
            Progress.Value = 68;
            Progress.Visibility = Visibility.Visible;
        }
        else
        {
            StatusTitle.Text = "Ready to preview";
            StatusBody.Text = "Your settings are valid. Create a free preview before export.";
        }
    }

    private static string GlyphFor(string operation) => operation switch
    {
        "date-time-stamp" => "\uE823",
        "remove-silence" => "\uE8C6",
        "censor-swear-words" => "\uE74F",
        "translate-subtitles" => "\uF2B7",
        "repair-corrupt-video" => "\uE90F",
        "dashcam-gps" => "\uE707",
        _ => "\uE7C5"
    };

    private static string DemoSuccessText(string operation) => operation switch
    {
        "remove-silence" => "Removed 9 silent sections and saved 01:47.",
        "censor-swear-words" => "Muted 6 timed segments. Your original is unchanged.",
        "translate-subtitles" => "Translated 118 subtitle cues and created a clean MP4.",
        "repair-corrupt-video" => "Rebuilt the video container and recovered playable streams.",
        "dashcam-gps" => "Created the clip, GPS copy and verified evidence report.",
        _ => "Added the date and time stamp to a clean MP4 export."
    };
}

internal sealed class StorePurchaseService(ProductProfile profile)
{
    private StoreContext? _context;
    private string? _pendingConsumableId;

    public async Task<bool> HasExportEntitlementAsync()
    {
        if (Environment.GetEnvironmentVariable("WORKSBIEN_DEV_UNLOCK") == "1") return true;
        if (string.IsNullOrWhiteSpace(profile.Monetization.DurableStoreId)) return false;
        try
        {
            _context ??= StoreContext.GetDefault();
            var license = await _context.GetAppLicenseAsync();
            return license.AddOnLicenses.TryGetValue(profile.Monetization.DurableStoreId, out var addOn) && addOn.IsActive;
        }
        catch { return false; }
    }

    public async Task<bool> RequestExportAsync()
    {
        if (Environment.GetEnvironmentVariable("WORKSBIEN_DEV_UNLOCK") == "1") return true;
        var storeId = profile.Monetization.ConsumableStoreId;
        if (string.IsNullOrWhiteSpace(storeId)) return false;
        try
        {
            _context ??= StoreContext.GetDefault();
            var result = await _context.RequestPurchaseAsync(storeId);
            if (result.Status is StorePurchaseStatus.Succeeded or StorePurchaseStatus.AlreadyPurchased)
            {
                _pendingConsumableId = storeId;
                return true;
            }
        }
        catch { }
        return false;
    }

    public async Task CompleteConsumableAsync()
    {
        if (_context is null || _pendingConsumableId is null) return;
        var trackingId = Guid.NewGuid();
        await _context.ReportConsumableFulfillmentAsync(_pendingConsumableId, 1, trackingId);
        _pendingConsumableId = null;
    }
}
