param(
    [Parameter(Mandatory = $true)][string]$Capture,
    [Parameter(Mandatory = $true)][string]$Output,
    [Parameter(Mandatory = $true)][string]$Headline,
    [string]$Subheading = "Fast, private processing on your PC.",
    [string]$Accent = "#0A67D8"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$canvas = New-Object Drawing.Bitmap 1920, 1080
$graphics = [Drawing.Graphics]::FromImage($canvas)
$graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::HighQuality
$graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$background = New-Object Drawing.Drawing2D.LinearGradientBrush ([Drawing.Rectangle]::new(0,0,1920,1080)), ([Drawing.ColorTranslator]::FromHtml($Accent)), ([Drawing.Color]::FromArgb(18,22,32)), 18
$graphics.FillRectangle($background, 0, 0, 1920, 1080)
$headlineFont = New-Object Drawing.Font "Segoe UI Variable Display", 54, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
$bodyFont = New-Object Drawing.Font "Segoe UI Variable Text", 25, ([Drawing.FontStyle]::Regular), ([Drawing.GraphicsUnit]::Pixel)
$graphics.DrawString($Headline, $headlineFont, [Drawing.Brushes]::White, 108, 66)
$graphics.DrawString($Subheading, $bodyFont, ([Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(210,255,255,255))), 112, 140)
$image = [Drawing.Image]::FromFile([IO.Path]::GetFullPath($Capture))
$target = [Drawing.Rectangle]::new(108, 214, 1704, 830)
$graphics.DrawImage($image, $target)
New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Output))) | Out-Null
$canvas.Save([IO.Path]::GetFullPath($Output), [Drawing.Imaging.ImageFormat]::Png)
$image.Dispose(); $headlineFont.Dispose(); $bodyFont.Dispose(); $background.Dispose(); $graphics.Dispose(); $canvas.Dispose()

