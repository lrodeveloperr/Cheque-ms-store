param(
    [Parameter(Mandatory = $true)][string]$Executable,
    [Parameter(Mandatory = $true)][string]$Output,
    [ValidateSet("ready", "processing", "done")][string]$State = "ready",
    [string]$Culture = "en-US"
)

$ErrorActionPreference = "Stop"
$outputPath = [IO.Path]::GetFullPath($Output)
New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName($outputPath)) | Out-Null
Remove-Item $outputPath -Force -ErrorAction SilentlyContinue
$crashLog = Join-Path $env:RUNNER_TEMP ("worksbien-app-capture-" + [Guid]::NewGuid().ToString("N") + ".txt")
$env:WORKSBIEN_CRASH_LOG = $crashLog
$process = Start-Process $Executable -ArgumentList "--demo=$State", "--culture=$Culture", "--capture=$outputPath" -PassThru
try {
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    do {
        Start-Sleep -Milliseconds 500
        $process.Refresh()
    } while (-not (Test-Path $outputPath) -and -not $process.HasExited -and [DateTime]::UtcNow -lt $deadline)

    if (-not (Test-Path $outputPath)) {
        $diagnostic = if (Test-Path $crashLog) { Get-Content $crashLog -Raw } elseif ($process.HasExited) { "Process exited with code $($process.ExitCode)." } else { "The in-app renderer timed out." }
        throw "The app did not create its screenshot. $diagnostic"
    }
    if ((Get-Item $outputPath).Length -lt 10000) { throw "The screenshot file is unexpectedly small." }
} finally {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    Remove-Item $crashLog -Force -ErrorAction SilentlyContinue
    Remove-Item Env:\WORKSBIEN_CRASH_LOG -ErrorAction SilentlyContinue
}
