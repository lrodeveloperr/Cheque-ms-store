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

public sealed class MainWindow : Window
{
    private readonly ProductProfile _profile;
    private readonly Dictionary<string, Control> _optionControls = new(StringComparer.OrdinalIgnoreCase);
    private readonly VideoProcessor _processor = new(new ExternalProcess());
    private readonly StorePurchaseService _purchaseService;
    private string? _inputPath;
    private bool _busy;
    private TextBlock ProductTitle = null!;
    private TextBlock ProductTagline = null!;
    private FontIcon ProductGlyph = null!;
    private Button NewProjectNav = null!;
    private TextBlock PrivacyTitle = null!;
    private TextBlock PrivacyBody = null!;
    private TextBlock CreateHeading = null!;
    private TextBlock CreateIntro = null!;
    private TextBlock SourceLabel = null!;
    private TextBlock InputFileName = null!;
    private TextBlock InputFileDetails = null!;
    private Button ChooseButton = null!;
    private TextBlock SettingsLabel = null!;
    private StackPanel OptionsPanel = null!;
    private FontIcon StatusGlyph = null!;
    private TextBlock StatusTitle = null!;
    private TextBlock StatusBody = null!;
    private ProgressBar Progress = null!;
    private Button PreviewButton = null!;
    private Button ExportButton = null!;

    public MainWindow(ProductProfile profile, string? demoState)
    {
        TraceStage("MainWindow: constructor entered");
        _profile = profile;
        _purchaseService = new StorePurchaseService(profile);
        Content = BuildLayout();
        TraceStage("MainWindow: layout created");
        Title = profile.Title;
        ProductTitle.Text = profile.Title;
        ProductTagline.Text = profile.Tagline;
        ProductGlyph.Glyph = GlyphFor(profile.Operation);
        TraceStage("MainWindow: product bound");
        BuildOptions();
        TraceStage("MainWindow: options built");
        ApplyLocalization();
        TraceStage("MainWindow: localization applied");
        if (!string.IsNullOrWhiteSpace(demoState)) ApplyDemoState(demoState);
        TraceStage("MainWindow: constructor completed");
    }

    private Grid BuildLayout()
    {
        TraceStage("MainWindow: layout start");
        var root = new Grid { Background = Brush(248, 249, 251), RequestedTheme = ElementTheme.Light };
        root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(260) });
        root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

        var sidebar = new Border { Background = Brush(243, 245, 248), BorderBrush = Brush(220, 223, 228), BorderThickness = new Thickness(0, 0, 1, 0) };
        var sideGrid = new Grid { Padding = new Thickness(24, 32, 20, 24) };
        sideGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        sideGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        sideGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        sideGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

        ProductGlyph = new FontIcon { FontSize = 26, Foreground = new SolidColorBrush(Colors.White), Glyph = "\uE7C5" };
        sideGrid.Children.Add(new Border { Width = 56, Height = 56, HorizontalAlignment = HorizontalAlignment.Left, CornerRadius = new CornerRadius(14), Background = Brush(10, 103, 216), Child = ProductGlyph });
        ProductTitle = new TextBlock { FontSize = 20, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold, TextWrapping = TextWrapping.Wrap };
        ProductTagline = new TextBlock { Opacity = 0.68, TextWrapping = TextWrapping.Wrap };
        var identity = new StackPanel { Margin = new Thickness(0, 18, 0, 0), Spacing = 7 };
        identity.Children.Add(ProductTitle); identity.Children.Add(ProductTagline);
        Grid.SetRow(identity, 1); sideGrid.Children.Add(identity);

        NewProjectNav = NavButton("New project", true);
        var navigation = new StackPanel { Margin = new Thickness(0, 34, 0, 0), Spacing = 10 };
        navigation.Children.Add(NewProjectNav); navigation.Children.Add(NavButton("Recent exports", false)); navigation.Children.Add(NavButton("Settings", false));
        Grid.SetRow(navigation, 2); sideGrid.Children.Add(navigation);

        PrivacyTitle = new TextBlock { Text = "PRIVATE BY DESIGN", FontSize = 11, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold, Opacity = 0.55 };
        PrivacyBody = new TextBlock { Text = "Video processing stays on this PC.", FontSize = 12, TextWrapping = TextWrapping.Wrap, Opacity = 0.65 };
        var privacy = new StackPanel { Spacing = 8 };
        privacy.Children.Add(PrivacyTitle); privacy.Children.Add(PrivacyBody);
        Grid.SetRow(privacy, 3); sideGrid.Children.Add(privacy);
        sidebar.Child = sideGrid; root.Children.Add(sidebar);
        TraceStage("MainWindow: sidebar created");

        var page = new Grid { Padding = new Thickness(44, 32, 44, 44), MaxWidth = 1160, HorizontalAlignment = HorizontalAlignment.Stretch };
        for (var index = 0; index < 4; index++) page.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        CreateHeading = new TextBlock { Text = "Create a clean video", FontSize = 34, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold };
        CreateIntro = new TextBlock { Text = "Choose a file, adjust the essentials, then preview before export.", Opacity = 0.68 };
        var header = new StackPanel { Spacing = 8 }; header.Children.Add(CreateHeading); header.Children.Add(CreateIntro); page.Children.Add(header);

        SourceLabel = Eyebrow("SOURCE VIDEO");
        InputFileName = new TextBlock { Text = "No video selected", FontSize = 18, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold, TextTrimming = TextTrimming.CharacterEllipsis };
        InputFileDetails = new TextBlock { Text = "MP4, MOV, MKV, AVI and WebM", Opacity = 0.65 };
        var sourceText = new StackPanel { Spacing = 6 }; sourceText.Children.Add(SourceLabel); sourceText.Children.Add(InputFileName); sourceText.Children.Add(InputFileDetails);
        ChooseButton = new Button { Content = "Choose video", Padding = new Thickness(18, 10, 18, 10), VerticalAlignment = VerticalAlignment.Center };
        ChooseButton.Click += ChooseVideo_Click;
        var sourceGrid = new Grid();
        sourceGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) }); sourceGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        sourceGrid.Children.Add(sourceText); Grid.SetColumn(ChooseButton, 1); sourceGrid.Children.Add(ChooseButton);
        var sourceCard = Card(sourceGrid); sourceCard.Margin = new Thickness(0, 28, 0, 0); Grid.SetRow(sourceCard, 1); page.Children.Add(sourceCard);

        SettingsLabel = Eyebrow("EXPORT SETTINGS");
        OptionsPanel = new StackPanel { Spacing = 14 };
        var optionsStack = new StackPanel { Spacing = 18 }; optionsStack.Children.Add(SettingsLabel); optionsStack.Children.Add(OptionsPanel);
        var optionsCard = Card(optionsStack);
        StatusGlyph = new FontIcon { Glyph = "\uE930", FontSize = 38, HorizontalAlignment = HorizontalAlignment.Left, Foreground = Brush(10, 103, 216) };
        StatusTitle = new TextBlock { Text = "Choose a source video", FontSize = 20, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold, TextWrapping = TextWrapping.Wrap };
        StatusBody = new TextBlock { Text = "Your original file will never be changed.", Opacity = 0.68, TextWrapping = TextWrapping.Wrap };
        Progress = new ProgressBar { Minimum = 0, Maximum = 100, Value = 0, Visibility = Visibility.Collapsed };
        var statusStack = new StackPanel { Spacing = 16 };
        statusStack.Children.Add(Eyebrow("READY WHEN YOU ARE")); statusStack.Children.Add(StatusGlyph); statusStack.Children.Add(StatusTitle); statusStack.Children.Add(StatusBody); statusStack.Children.Add(Progress);
        var statusCard = Card(statusStack);
        var settingsGrid = new Grid { Margin = new Thickness(0, 20, 0, 0), ColumnSpacing = 20 };
        settingsGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(3, GridUnitType.Star) }); settingsGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(2, GridUnitType.Star) });
        settingsGrid.Children.Add(optionsCard); Grid.SetColumn(statusCard, 1); settingsGrid.Children.Add(statusCard); Grid.SetRow(settingsGrid, 2); page.Children.Add(settingsGrid);

        PreviewButton = new Button { Content = "Create free preview", Padding = new Thickness(20, 11, 20, 11), IsEnabled = false };
        PreviewButton.Click += Preview_Click;
        ExportButton = new Button { Content = "Unlock & export", Background = Brush(10, 103, 216), Foreground = new SolidColorBrush(Colors.White), Padding = new Thickness(20, 11, 20, 11), IsEnabled = false };
        ExportButton.Click += Export_Click;
        var actions = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 12, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 24, 0, 0) };
        actions.Children.Add(PreviewButton); actions.Children.Add(ExportButton); Grid.SetRow(actions, 3); page.Children.Add(actions);
        var scroll = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = page }; Grid.SetColumn(scroll, 1); root.Children.Add(scroll);
        TraceStage("MainWindow: content created");
        return root;
    }

    private static Border Card(UIElement child) => new() { Padding = new Thickness(26), CornerRadius = new CornerRadius(16), Background = Brush(255, 255, 255), BorderBrush = Brush(220, 223, 228), BorderThickness = new Thickness(1), Child = child };
    private static Button NavButton(string text, bool enabled) => new() { Content = text, HorizontalAlignment = HorizontalAlignment.Stretch, HorizontalContentAlignment = HorizontalAlignment.Left, IsEnabled = enabled };
    private static TextBlock Eyebrow(string text) => new() { Text = text, FontSize = 11, FontWeight = Microsoft.UI.Text.FontWeights.SemiBold, Opacity = 0.58 };
    private static SolidColorBrush Brush(byte red, byte green, byte blue, byte alpha = 255) => new(Windows.UI.Color.FromArgb(alpha, red, green, blue));
    private static void TraceStage(string message)
    {
        var path = Environment.GetEnvironmentVariable("WORKSBIEN_CRASH_LOG");
        if (!string.IsNullOrWhiteSpace(path)) File.AppendAllText(path, $"{DateTimeOffset.UtcNow:O} {message}{Environment.NewLine}");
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
            ? Brush(10, 103, 216)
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
