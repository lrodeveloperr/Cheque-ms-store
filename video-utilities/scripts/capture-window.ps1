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
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint flags);
  public static int GetWindowWidth(IntPtr window) { return GetWindowRect(window, out RECT rect) ? rect.Right - rect.Left : 0; }
  public static int GetWindowHeight(IntPtr window) { return GetWindowRect(window, out RECT rect) ? rect.Bottom - rect.Top : 0; }
  public static IntPtr FindVisibleWindow(int processId) {
    IntPtr result = IntPtr.Zero;
    EnumWindows((window, _) => {
      GetWindowThreadProcessId(window, out uint owner);
      if (owner == (uint)processId && IsWindowVisible(window) && GetWindowRect(window, out RECT rect) && rect.Right - rect.Left > 100 && rect.Bottom - rect.Top > 100) {
        result = window;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return result;
  }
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
        $windowHandle = [NativeCapture]::FindVisibleWindow($process.Id)
    } while ($windowHandle -eq [IntPtr]::Zero -and [DateTime]::UtcNow -lt $deadline)
    if ($windowHandle -eq [IntPtr]::Zero) {
        $process.Refresh()
        $diagnostic = if (Test-Path $crashLog) { Get-Content $crashLog -Raw } elseif ($process.HasExited) { "Process exited with code $($process.ExitCode)." } else { "Process is running but the hosted runner does not expose its window handle." }
        throw "The app window did not become available. $diagnostic"
    }
    Start-Sleep -Seconds 2
    $width = [NativeCapture]::GetWindowWidth($windowHandle)
    $height = [NativeCapture]::GetWindowHeight($windowHandle)
    if ($width -lt 100 -or $height -lt 100) { throw "The app window returned an invalid capture size: ${width}x${height}." }
    $bitmap = New-Object Drawing.Bitmap $width, $height
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $hdc = $graphics.GetHdc()
    if (-not [NativeCapture]::PrintWindow($windowHandle, $hdc, 2)) { throw "Windows could not render the app window." }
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

