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
  public static void CaptureProcessWindow(int processId, string output) {
    IntPtr window = FindVisibleWindow(processId);
    if (window == IntPtr.Zero || !GetWindowRect(window, out RECT rect)) throw new InvalidOperationException("No persistent app window was available.");
    int width = rect.Right - rect.Left;
    int height = rect.Bottom - rect.Top;
    if (width < 100 || height < 100) throw new InvalidOperationException($"The app window returned an invalid capture size: {width}x{height}.");
    using (var bitmap = new System.Drawing.Bitmap(width, height))
    using (var graphics = System.Drawing.Graphics.FromImage(bitmap)) {
      IntPtr hdc = graphics.GetHdc();
      bool rendered;
      try { rendered = PrintWindow(window, hdc, 2); }
      finally { graphics.ReleaseHdc(hdc); }
      if (!rendered) throw new InvalidOperationException("Windows could not render the app window.");
      bitmap.Save(output, System.Drawing.Imaging.ImageFormat.Png);
    }
  }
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
    Start-Sleep -Seconds 3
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
    $outputPath = [IO.Path]::GetFullPath($Output)
    New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName($outputPath)) | Out-Null
    [NativeCapture]::CaptureProcessWindow($process.Id, $outputPath)
} finally {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    Remove-Item $crashLog -Force -ErrorAction SilentlyContinue
    Remove-Item Env:\WORKSBIEN_CRASH_LOG -ErrorAction SilentlyContinue
}

