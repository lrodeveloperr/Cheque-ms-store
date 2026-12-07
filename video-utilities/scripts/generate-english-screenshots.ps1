param(
    [Parameter(Mandatory = $true)][string]$Slug,
    [string]$RuntimeIdentifier = "win-x64"
)

$ErrorActionPreference = "Stop"
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$profile = Get-Content (Join-Path $root "products\$Slug\product.json") -Raw | ConvertFrom-Json
$captions = Get-Content (Join-Path $root "store\screenshot-captions.en-US.json") -Raw | ConvertFrom-Json
$productCaptions = $captions.$Slug
$executable = Join-Path $root "artifacts\$Slug\$RuntimeIdentifier\publish\WorksBien.VideoApp.exe"
$outputDir = Join-Path $root "artifacts\$Slug\store-assets\en-US"
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
$states = @("ready", "processing", "done")
for ($index = 0; $index -lt $states.Count; $index++) {
    $raw = Join-Path $outputDir ("raw-" + ($index + 1) + ".png")
    $final = Join-Path $outputDir (("{0:00}" -f ($index + 1)) + ".png")
    & (Join-Path $PSScriptRoot "capture-window.ps1") -Executable $executable -Output $raw -State $states[$index]
    & (Join-Path $PSScriptRoot "compose-store-screenshot.ps1") -Capture $raw -Output $final -Headline $productCaptions[$index].headline -Subheading $productCaptions[$index].subheading -Accent $profile.accent
    Remove-Item $raw -Force
}

