param(
    [Parameter(Mandatory = $true)][string]$Executable,
    [Parameter(Mandatory = $true)][string]$Output,
    [ValidateSet("ready", "processing", "done")][string]$State = "ready",
    [string]$Culture = "en-US"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class NativeCapture {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint flags);
}
"@

$crashLog = Join-Path $env:RUNNER_TEMP ("worksbien-app-crash-" + [Guid]::NewGuid().ToString("N") + ".txt")
$env:WORKSBIEN_CRASH_LOG = $crashLog
$process = Start-Process $Executable -ArgumentList "--demo=$State", "--culture=$Culture" -PassThru
try {
    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    do {
        Start-Sleep -Milliseconds 500
        $process.Refresh()
    } while ($process.MainWindowHandle -eq 0 -and [DateTime]::UtcNow -lt $deadline)
    if ($process.MainWindowHandle -eq 0) {
        $process.Refresh()
        $diagnostic = if (Test-Path $crashLog) { Get-Content $crashLog -Raw } elseif ($process.HasExited) { "Process exited with code $($process.ExitCode)." } else { "Process is running but the hosted runner does not expose its window handle." }
        throw "The app window did not become available. $diagnostic"
    }
    Start-Sleep -Seconds 2
    $rect = New-Object NativeCapture+RECT
    [NativeCapture]::GetWindowRect($process.MainWindowHandle, [ref]$rect) | Out-Null
    $bitmap = New-Object Drawing.Bitmap ($rect.Right - $rect.Left), ($rect.Bottom - $rect.Top)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $hdc = $graphics.GetHdc()
    [NativeCapture]::PrintWindow($process.MainWindowHandle, $hdc, 2) | Out-Null
    $graphics.ReleaseHdc($hdc)
    $graphics.Dispose()
    New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Output))) | Out-Null
    $bitmap.Save([IO.Path]::GetFullPath($Output), [Drawing.Imaging.ImageFormat]::Png)
    $bitmap.Dispose()
} finally {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    Remove-Item $crashLog -Force -ErrorAction SilentlyContinue
    Remove-Item Env:\WORKSBIEN_CRASH_LOG -ErrorAction SilentlyContinue
}

