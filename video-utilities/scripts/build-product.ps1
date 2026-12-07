param(
    [Parameter(Mandatory = $true)][ValidateSet("date-time-stamp", "remove-silence", "censor-swear-words", "translate-subtitles", "repair-corrupt-video", "dashcam-gps")][string]$Slug,
    [ValidateSet("win-x64", "win-arm64")][string]$RuntimeIdentifier = "win-x64",
    [string]$Configuration = "Release",
    [string]$Version = "1.0.0.0",
    [string]$IdentityName = "",
    [string]$Publisher = "",
    [string]$PublisherDisplayName = "WorksBien Studios Inc"
)

$ErrorActionPreference = "Stop"
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$profilePath = Join-Path $root "products\$Slug\product.json"
$profile = Get-Content $profilePath -Raw | ConvertFrom-Json
$architecture = if ($RuntimeIdentifier -eq "win-arm64") { "arm64" } else { "x64" }
$safeSlug = $Slug.Replace("-", ".")
$isTestIdentity = [string]::IsNullOrWhiteSpace($IdentityName) -or [string]::IsNullOrWhiteSpace($Publisher)
if ([string]::IsNullOrWhiteSpace($IdentityName)) { $IdentityName = "WorksBien.Video.$safeSlug" }
if ([string]::IsNullOrWhiteSpace($Publisher)) { $Publisher = "CN=WorksBien Studios Inc" }

$publishPath = Join-Path $root "artifacts\$Slug\$RuntimeIdentifier\publish"
$packagePath = Join-Path $root "artifacts\$Slug\$RuntimeIdentifier"
Remove-Item $publishPath -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $publishPath | Out-Null

& dotnet publish (Join-Path $root "src\WorksBien.VideoApp\WorksBien.VideoApp.csproj") `
    -c $Configuration -r $RuntimeIdentifier --self-contained true -o $publishPath `
    -p:ProductConfigPath=$profilePath -p:PublishReadyToRun=false
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

$ffmpegSource = Join-Path $root "vendor\ffmpeg\bin"
if (-not (Test-Path (Join-Path $ffmpegSource "ffmpeg.exe"))) { & (Join-Path $PSScriptRoot "download-ffmpeg.ps1") }
$ffmpegTarget = Join-Path $publishPath "vendor\ffmpeg\bin"
New-Item -ItemType Directory -Force -Path $ffmpegTarget | Out-Null
Copy-Item (Join-Path $ffmpegSource "ffmpeg.exe") $ffmpegTarget
Copy-Item (Join-Path $ffmpegSource "ffprobe.exe") $ffmpegTarget
Copy-Item (Join-Path $root "THIRD-PARTY-NOTICES.md") $publishPath

$assetsSource = Join-Path $root "products\$Slug\assets"
$assetsTarget = Join-Path $publishPath "Assets"
New-Item -ItemType Directory -Force -Path $assetsTarget | Out-Null
Copy-Item (Join-Path $assetsSource "*.png") $assetsTarget

function Escape-Xml([string]$value) { return [Security.SecurityElement]::Escape($value) }
$manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
         xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
         xmlns:uap10="http://schemas.microsoft.com/appx/manifest/uap/windows10/10"
         xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
         IgnorableNamespaces="uap uap10 rescap">
  <Identity Name="$(Escape-Xml $IdentityName)" Publisher="$(Escape-Xml $Publisher)" Version="$(Escape-Xml $Version)" ProcessorArchitecture="$architecture" />
  <Properties>
    <DisplayName>$(Escape-Xml $profile.title)</DisplayName>
    <PublisherDisplayName>$(Escape-Xml $PublisherDisplayName)</PublisherDisplayName>
    <Logo>Assets\StoreLogo.png</Logo>
  </Properties>
  <Resources><Resource Language="en-us" /></Resources>
  <Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" /></Dependencies>
  <Applications>
    <Application Id="App" Executable="WorksBien.VideoApp.exe" EntryPoint="Windows.FullTrustApplication" uap10:RuntimeBehavior="packagedClassicApp" uap10:TrustLevel="mediumIL">
      <uap:VisualElements DisplayName="$(Escape-Xml $profile.title)" Description="$(Escape-Xml $profile.tagline)" BackgroundColor="transparent" Square150x150Logo="Assets\Square150x150Logo.png" Square44x44Logo="Assets\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="Assets\Wide310x150Logo.png" Square310x310Logo="Assets\Square310x310Logo.png" />
      </uap:VisualElements>
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust" /><Capability Name="internetClient" /></Capabilities>
</Package>
"@
Set-Content (Join-Path $publishPath "AppxManifest.xml") $manifest -Encoding utf8NoBOM

$makeAppx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Filter MakeAppx.exe -Recurse | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeAppx) { throw "MakeAppx.exe was not found. Install the Windows 11 SDK." }
$suffix = if ($isTestIdentity) { "-ci-unsigned" } else { "-store-identity" }
$msixPath = Join-Path $packagePath "$Slug-$architecture-$Version$suffix.msix"
Remove-Item $msixPath -Force -ErrorAction SilentlyContinue
& $makeAppx.FullName pack /d $publishPath /p $msixPath /o
if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed." }

$certificateBase64 = $env:WORKSBIEN_SIGNING_PFX_BASE64
if (-not [string]::IsNullOrWhiteSpace($certificateBase64)) {
    $pfxPath = Join-Path $env:RUNNER_TEMP "worksbien-signing.pfx"
    [IO.File]::WriteAllBytes($pfxPath, [Convert]::FromBase64String($certificateBase64))
    try {
        $signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Filter signtool.exe -Recurse | Where-Object FullName -Match "\\x64\\" | Sort-Object FullName -Descending | Select-Object -First 1
        & $signtool.FullName sign /fd SHA256 /f $pfxPath /p $env:WORKSBIEN_SIGNING_PFX_PASSWORD $msixPath
        if ($LASTEXITCODE -ne 0) { throw "Package signing failed." }
    } finally {
        Remove-Item $pfxPath -Force -ErrorAction SilentlyContinue
    }
}

$releaseManifest = [ordered]@{
    slug = $Slug
    title = $profile.title
    architecture = $architecture
    version = $Version
    package = [IO.Path]::GetFileName($msixPath)
    testIdentity = $isTestIdentity
    identityName = $IdentityName
    publisher = $Publisher
    sha256 = (Get-FileHash $msixPath -Algorithm SHA256).Hash
    createdUtc = [DateTimeOffset]::UtcNow.ToString("O")
}
$releaseManifest | ConvertTo-Json | Set-Content (Join-Path $packagePath "release-manifest.json") -Encoding utf8NoBOM
Write-Host "Created $msixPath"

