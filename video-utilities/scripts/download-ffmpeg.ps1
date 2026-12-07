param([string]$Destination = (Join-Path $PSScriptRoot "..\vendor\ffmpeg\bin"))

$ErrorActionPreference = "Stop"
$destinationPath = [IO.Path]::GetFullPath($Destination)
New-Item -ItemType Directory -Force -Path $destinationPath | Out-Null
if ((Test-Path (Join-Path $destinationPath "ffmpeg.exe")) -and (Test-Path (Join-Path $destinationPath "ffprobe.exe"))) { exit 0 }

$tempRoot = Join-Path ([IO.Path]::GetTempPath()) ("worksbien-ffmpeg-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tempRoot | Out-Null
try {
    $archive = Join-Path $tempRoot "ffmpeg.zip"
    Invoke-WebRequest "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip" -OutFile $archive
    Expand-Archive $archive -DestinationPath $tempRoot
    $bin = Get-ChildItem $tempRoot -Directory | Where-Object Name -Like "ffmpeg-*" | Select-Object -First 1 | ForEach-Object { Join-Path $_.FullName "bin" }
    if (-not $bin) { throw "FFmpeg archive layout was not recognized." }
    Copy-Item (Join-Path $bin "ffmpeg.exe") $destinationPath
    Copy-Item (Join-Path $bin "ffprobe.exe") $destinationPath
} finally {
    Remove-Item $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
}

