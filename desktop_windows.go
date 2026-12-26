//go:build windows

package main

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unicode/utf16"
	"unsafe"

	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
)

var (
	desktopMu      sync.RWMutex
	desktopView    webview.WebView
	windowMini     nativeMiniState
	user32         = windows.NewLazySystemDLL("user32.dll")
	getWindowLong  = user32.NewProc("GetWindowLongPtrW")
	setWindowLong  = user32.NewProc("SetWindowLongPtrW")
	getWindowRect  = user32.NewProc("GetWindowRect")
	setWindowPos   = user32.NewProc("SetWindowPos")
	setWindowAttr  = user32.NewProc("SetLayeredWindowAttributes")
	releaseCapture = user32.NewProc("ReleaseCapture")
	sendMessage    = user32.NewProc("SendMessageW")
	setProcessDpiAwarenessContext = user32.NewProc("SetProcessDpiAwarenessContext")
	getThreadDpiAwarenessContext  = user32.NewProc("GetThreadDpiAwarenessContext")
	areDpiAwarenessContextsEqual  = user32.NewProc("AreDpiAwarenessContextsEqual")
)

type nativeMiniState struct {
	hwnd    windows.HWND
	style   uintptr
	exStyle uintptr
	rect    nativeRect
	active  bool
}

type nativeRect struct {
	Left, Top, Right, Bottom int32
}

const (
	gwlStyle        int32   = -16
	gwlExStyle      int32   = -20
	wsPopup         uintptr = 0x80000000
	wsVisible       uintptr = 0x10000000
	wsExLayered     uintptr = 0x00080000
	lwaAlpha        uintptr = 0x00000002
	swpNoActivate   uintptr = 0x0010
	swpShowWindow   uintptr = 0x0040
	swpFrameChanged uintptr = 0x0020
	wmNCLButtonDown uintptr = 0x00A1
	htCaption       uintptr = 2
	dpiAwarenessContextPerMonitorAwareV2 uintptr = ^uintptr(3)
)

const powershellPerMonitorDPIAwareness = `
$ProgressPreference = 'SilentlyContinue'
$WarningPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PetTrackerDpiAwareness {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")]
  public static extern IntPtr GetThreadDpiAwarenessContext();
  [DllImport("user32.dll")]
  public static extern bool AreDpiAwarenessContextsEqual(IntPtr first, IntPtr second);
}
'@
$dpiContext = [IntPtr](-4)
if (-not [PetTrackerDpiAwareness]::SetProcessDpiAwarenessContext($dpiContext) -and
    -not [PetTrackerDpiAwareness]::AreDpiAwarenessContextsEqual([PetTrackerDpiAwareness]::GetThreadDpiAwarenessContext(), $dpiContext)) {
  throw 'Per-Monitor-DPI-Awareness-V2 konnte nicht aktiviert werden.'
}
`

func enablePerMonitorV2DPIAwareness() error {
	if err := setProcessDpiAwarenessContext.Find(); err != nil {
		return fmt.Errorf("SetProcessDpiAwarenessContext ist nicht verfügbar: %w", err)
	}
	result, _, callErr := setProcessDpiAwarenessContext.Call(dpiAwarenessContextPerMonitorAwareV2)
	if result != 0 {
		return nil
	}
	if err := getThreadDpiAwarenessContext.Find(); err != nil {
		return fmt.Errorf("DPI-Awareness-Kontext konnte nicht geprüft werden: %w", err)
	}
	currentContext, _, _ := getThreadDpiAwarenessContext.Call()
	if currentContext != 0 {
		if err := areDpiAwarenessContextsEqual.Find(); err != nil {
			return fmt.Errorf("DPI-Awareness-Kontext konnte nicht geprüft werden: %w", err)
		}
		equal, _, _ := areDpiAwarenessContextsEqual.Call(currentContext, dpiAwarenessContextPerMonitorAwareV2)
		if equal != 0 {
			return nil
		}
	}
	if callErr == syscall.Errno(0) {
		return fmt.Errorf("SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) wurde abgelehnt")
	}
	return fmt.Errorf("SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) fehlgeschlagen: %v", callErr)
}

func runDesktopWindow(target string) error {
	if err := enablePerMonitorV2DPIAwareness(); err != nil {
		return err
	}
	cacheDir, err := os.UserCacheDir()
	if err != nil {
		return fmt.Errorf("WebView2-Datenordner konnte nicht bestimmt werden: %w", err)
	}
	dataPath := filepath.Join(cacheDir, "PetTracker", "WebView")
	if err := os.MkdirAll(dataPath, 0o755); err != nil {
		return fmt.Errorf("WebView2-Datenordner konnte nicht angelegt werden: %w", err)
	}
	w := webview.NewWithOptions(webview.WebViewOptions{
		DataPath:      dataPath,
		WindowOptions: webview.WindowOptions{Title: "PetTracker", Width: 1440, Height: 920, Center: true},
	})
	if w == nil {
		return fmt.Errorf("WebView2-Fenster konnte nicht erstellt werden. Bitte installiere die Microsoft Edge WebView2 Runtime.")
	}
	desktopMu.Lock()
	desktopView = w
	desktopMu.Unlock()
	defer w.Destroy()
	defer func() {
		desktopMu.Lock()
		desktopView = nil
		desktopMu.Unlock()
	}()
	w.Navigate(target)
	w.Run()
	return nil
}

func setDesktopHUD(mini bool) error {
	desktopMu.RLock()
	w := desktopView
	desktopMu.RUnlock()
	if w == nil {
		return fmt.Errorf("das PetTracker-Desktopfenster ist nicht verfügbar")
	}
	done := make(chan error, 1)
	w.Dispatch(func() {
		done <- applyDesktopHUD(windows.HWND(uintptr(w.Window())), mini)
	})
	select {
	case err := <-done:
		return err
	case <-time.After(10 * time.Second):
		return fmt.Errorf("Zeitüberschreitung beim Umschalten des Desktopfensters")
	}
}

func startDesktopWindowDrag() error {
	desktopMu.RLock()
	w := desktopView
	desktopMu.RUnlock()
	if w == nil {
		return fmt.Errorf("das PetTracker-Desktopfenster ist nicht verfügbar")
	}
	done := make(chan error, 1)
	w.Dispatch(func() {
		hwnd := windows.HWND(uintptr(w.Window()))
		if !windowMini.active || windowMini.hwnd != hwnd {
			done <- fmt.Errorf("das Mini-HUD ist nicht aktiv")
			return
		}
		releaseCapture.Call()
		sendMessage.Call(uintptr(hwnd), wmNCLButtonDown, htCaption, 0)
		done <- nil
	})
	select {
	case err := <-done:
		return err
	case <-time.After(30 * time.Second):
		return fmt.Errorf("Zeitüberschreitung beim Verschieben des Mini-HUDs")
	}
}

func windowLongProc(set bool) *windows.LazyProc {
	if runtime.GOARCH == "386" {
		if set {
			return user32.NewProc("SetWindowLongW")
		}
		return user32.NewProc("GetWindowLongW")
	}
	if set {
		return setWindowLong
	}
	return getWindowLong
}

func getLong(hwnd windows.HWND, index int32) (uintptr, error) {
	value, _, callErr := windowLongProc(false).Call(uintptr(hwnd), uintptr(uint32(index)))
	if value == 0 && callErr != syscall.Errno(0) {
		return 0, fmt.Errorf("Fensterstil konnte nicht gelesen werden: %w", callErr)
	}
	return value, nil
}

func setLong(hwnd windows.HWND, index int32, value uintptr) error {
	previous, _, callErr := windowLongProc(true).Call(uintptr(hwnd), uintptr(uint32(index)), value)
	if previous == 0 && callErr != syscall.Errno(0) {
		return fmt.Errorf("Fensterstil konnte nicht geändert werden: %w", callErr)
	}
	return nil
}

func applyDesktopHUD(hwnd windows.HWND, mini bool) error {
	if mini && windowMini.active && windowMini.hwnd == hwnd {
		return nil
	}
	if !mini && (!windowMini.active || windowMini.hwnd != hwnd) {
		return nil
	}

	if mini {
		style, err := getLong(hwnd, gwlStyle)
		if err != nil {
			return err
		}
		exStyle, err := getLong(hwnd, gwlExStyle)
		if err != nil {
			return err
		}
		var rect nativeRect
		ok, _, callErr := getWindowRect.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&rect)))
		if ok == 0 {
			return fmt.Errorf("Fenstergröße konnte nicht gelesen werden: %w", callErr)
		}
		windowMini = nativeMiniState{hwnd: hwnd, style: style, exStyle: exStyle, rect: rect, active: true}
		if err := setLong(hwnd, gwlStyle, wsPopup|wsVisible); err != nil {
			windowMini = nativeMiniState{}
			return err
		}
		if err := setLong(hwnd, gwlExStyle, exStyle|wsExLayered); err != nil {
			_ = setLong(hwnd, gwlStyle, style)
			windowMini = nativeMiniState{}
			return err
		}
		ok, _, callErr = setWindowAttr.Call(uintptr(hwnd), 0, 255, lwaAlpha)
		if ok == 0 {
			_ = setLong(hwnd, gwlStyle, style)
			_ = setLong(hwnd, gwlExStyle, exStyle)
			windowMini = nativeMiniState{}
			return fmt.Errorf("Fenstertransparenz konnte nicht gesetzt werden: %w", callErr)
		}
		if err := positionWindow(hwnd, ^uintptr(0), 28, 28, 580, 230, swpFrameChanged|swpShowWindow|swpNoActivate); err != nil {
			_ = setLong(hwnd, gwlStyle, style)
			_ = setLong(hwnd, gwlExStyle, exStyle)
			windowMini = nativeMiniState{}
			return err
		}
		return nil
	}

	state := windowMini
	if err := setLong(hwnd, gwlStyle, state.style); err != nil {
		return err
	}
	if err := setLong(hwnd, gwlExStyle, state.exStyle); err != nil {
		_ = setLong(hwnd, gwlStyle, wsPopup|wsVisible)
		return err
	}
	if err := positionWindow(hwnd, ^uintptr(1), int(state.rect.Left), int(state.rect.Top),
		int(state.rect.Right-state.rect.Left), int(state.rect.Bottom-state.rect.Top),
		swpFrameChanged|swpShowWindow); err != nil {
		return err
	}
	windowMini = nativeMiniState{}
	return nil
}

func positionWindow(hwnd windows.HWND, insertAfter uintptr, x, y, width, height int, flags uintptr) error {
	ok, _, callErr := setWindowPos.Call(uintptr(hwnd), insertAfter, uintptr(x), uintptr(y),
		uintptr(width), uintptr(height), flags)
	if ok == 0 {
		return fmt.Errorf("Fensterposition konnte nicht geändert werden: %w", callErr)
	}
	return nil
}

func runPowerShell(script string) ([]byte, error) {
	return runPowerShellContext(context.Background(), script)
}

func runOCRPowerShell(script string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return runPowerShellContext(ctx, script)
}

func runPowerShellContext(ctx context.Context, script string) ([]byte, error) {
	encoded := utf16.Encode([]rune(script))
	bytes := make([]byte, len(encoded)*2)
	for i, value := range encoded {
		binary.LittleEndian.PutUint16(bytes[i*2:], value)
	}
	command := base64.StdEncoding.EncodeToString(bytes)
	cmd := exec.CommandContext(ctx, "powershell.exe", "-NoProfile", "-NonInteractive", "-STA", "-EncodedCommand", command)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	output, err := cmd.CombinedOutput()
	if err != nil {
		if ctx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("PowerShell-OCR-Zeitüberschreitung")
		}
		message := strings.TrimSpace(string(output))
		if message == "" {
			message = err.Error()
		}
		return nil, fmt.Errorf("PowerShell-OCR fehlgeschlagen: %s", message)
	}
	return output, nil
}

func calibrateOCRRegion() (ocrRect, error) {
	script := powershellPerMonitorDPIAwareness + `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$form.Bounds = $bounds
$form.TopMost = $true
$form.Opacity = 0.24
$form.BackColor = [System.Drawing.Color]::Black
$form.Cursor = [System.Windows.Forms.Cursors]::Cross
$form.KeyPreview = $true
$label = New-Object System.Windows.Forms.Label
$label.Text = 'Ziehe den Bereich um die Bucks-Anzeige. ESC bricht ab.'
$label.AutoSize = $true
$label.ForeColor = [System.Drawing.Color]::White
$label.BackColor = [System.Drawing.Color]::Transparent
$label.Font = New-Object System.Drawing.Font('Segoe UI', 18, [System.Drawing.FontStyle]::Bold)
$label.Left = 30
$label.Top = 30
$form.Controls.Add($label)
$script:startPoint = $null
$script:selection = $null
$form.Add_MouseDown({
  param($sender, $event)
  if ($event.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
    $script:startPoint = $event.Location
    $script:selection = [System.Drawing.Rectangle]::new($event.X, $event.Y, 1, 1)
  }
})
$form.Add_MouseMove({
  param($sender, $event)
  if ($null -ne $script:startPoint) {
    $left = [Math]::Min($script:startPoint.X, $event.X)
    $top = [Math]::Min($script:startPoint.Y, $event.Y)
    $script:selection = [System.Drawing.Rectangle]::new($left, $top, [Math]::Abs($script:startPoint.X - $event.X), [Math]::Abs($script:startPoint.Y - $event.Y))
    $form.Invalidate()
  }
})
$form.Add_Paint({
  param($sender, $event)
  if ($null -ne $script:selection) {
    $pen = [System.Drawing.Pen]::new([System.Drawing.Color]::Cyan, 3)
    $event.Graphics.DrawRectangle($pen, $script:selection)
    $pen.Dispose()
  }
})
$form.Add_MouseUp({
  param($sender, $event)
  if ($null -ne $script:startPoint -and $event.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
    $left = [Math]::Min($script:startPoint.X, $event.X)
    $top = [Math]::Min($script:startPoint.Y, $event.Y)
    $width = [Math]::Abs($script:startPoint.X - $event.X)
    $height = [Math]::Abs($script:startPoint.Y - $event.Y)
    if ($width -ge 16 -and $height -ge 12) {
      [Console]::Out.WriteLine(('{0},{1},{2},{3}' -f ($bounds.Left + $left), ($bounds.Top + $top), $width, $height))
      $form.Close()
    }
    $script:startPoint = $null
  }
})
$form.Add_KeyDown({
  param($sender, $event)
  if ($event.KeyCode -eq [System.Windows.Forms.Keys]::Escape) { $form.Close() }
})
[void]$form.ShowDialog()
$form.Dispose()
`
	output, err := runPowerShell(script)
	if err != nil {
		return ocrRect{}, err
	}
	for _, line := range strings.Split(strings.TrimSpace(string(output)), "\n") {
		parts := strings.Split(strings.TrimSpace(line), ",")
		if len(parts) != 4 {
			continue
		}
		values := make([]int, 4)
		valid := true
		for i, part := range parts {
			values[i], err = strconv.Atoi(strings.TrimSpace(part))
			if err != nil {
				valid = false
				break
			}
		}
		if valid {
			rect := ocrRect{X: values[0], Y: values[1], Width: values[2], Height: values[3]}
			if err := validateOCRRect(rect); err == nil {
				return rect, nil
			}
		}
	}
	return ocrRect{}, fmt.Errorf("Auswahl abgebrochen oder ungültig")
}

func readScreenBucks(rect ocrRect) (int64, string, error) {
	if err := validateOCRRect(rect); err != nil {
		return 0, "", err
	}
	if !ocrProcessMu.TryLock() {
		return 0, "", errOCRBusy
	}
	defer ocrProcessMu.Unlock()
	script := fmt.Sprintf(powershellPerMonitorDPIAwareness+`
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataWriter, Windows.Storage.Streams, ContentType = WindowsRuntime]
function AwaitOperation($operation, [Type]$resultType) {
  $method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation' + [char]96 + '1')
  } | Select-Object -First 1
  if ($null -eq $method) { throw 'Windows Runtime async bridge is unavailable.' }
  $task = $method.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $task.Wait()
  return $task.Result
}
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) { throw 'Kein Windows-OCR-Sprachpaket ist installiert.' }
$bitmap = New-Object System.Drawing.Bitmap(%d, %d)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$scaledBitmap = New-Object System.Drawing.Bitmap((%d * 3), (%d * 3), [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$scaledGraphics = [System.Drawing.Graphics]::FromImage($scaledBitmap)
$memory = New-Object System.IO.MemoryStream
$stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
$writer = New-Object Windows.Storage.Streams.DataWriter($stream)
$previewMemory = New-Object System.IO.MemoryStream
$attributes = New-Object System.Drawing.Imaging.ImageAttributes
try {
  $graphics.CopyFromScreen(%d, %d, 0, 0, $bitmap.Size, [System.Drawing.CopyPixelOperation]::SourceCopy)
  $bitmap.Save($previewMemory, [System.Drawing.Imaging.ImageFormat]::Png)
  $preview = [Convert]::ToBase64String($previewMemory.ToArray())
  $stepX = [Math]::Max(1, [int][Math]::Floor($bitmap.Width / 20.0))
  $stepY = [Math]::Max(1, [int][Math]::Floor($bitmap.Height / 20.0))
  $luminance = 0.0
  $samples = 0
  for ($y = 0; $y -lt $bitmap.Height; $y += $stepY) {
    for ($x = 0; $x -lt $bitmap.Width; $x += $stepX) {
      $pixel = $bitmap.GetPixel($x, $y)
      $luminance += 0.299 * $pixel.R + 0.587 * $pixel.G + 0.114 * $pixel.B
      $samples++
    }
  }
  $darkBanner = ($luminance / [Math]::Max(1, $samples)) -lt 145
  $contrast = 6.0
  $threshold = 155.0 / 255.0
  $polarity = if ($darkBanner) { -1.0 } else { 1.0 }
  $offset = if ($darkBanner) { 0.5 + $contrast * $threshold } else { 0.5 - $contrast * $threshold }
  $red = [single](0.299 * $contrast * $polarity)
  $green = [single](0.587 * $contrast * $polarity)
  $blue = [single](0.114 * $contrast * $polarity)
  $matrix = New-Object System.Drawing.Imaging.ColorMatrix
  $matrix.Matrix00 = $red; $matrix.Matrix01 = $red; $matrix.Matrix02 = $red
  $matrix.Matrix10 = $green; $matrix.Matrix11 = $green; $matrix.Matrix12 = $green
  $matrix.Matrix20 = $blue; $matrix.Matrix21 = $blue; $matrix.Matrix22 = $blue
  $matrix.Matrix33 = 1.0; $matrix.Matrix44 = 1.0
  $matrix.Matrix40 = [single]$offset; $matrix.Matrix41 = [single]$offset; $matrix.Matrix42 = [single]$offset
  $attributes.SetColorMatrix($matrix)
  $scaledGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $scaledGraphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  $scaledGraphics.DrawImage($bitmap, [System.Drawing.Rectangle]::new(0, 0, $scaledBitmap.Width, $scaledBitmap.Height),
    0, 0, $bitmap.Width, $bitmap.Height, [System.Drawing.GraphicsUnit]::Pixel, $attributes)
  $scaledBitmap.Save($memory, [System.Drawing.Imaging.ImageFormat]::Png)
  $writer.WriteBytes([byte[]]$memory.ToArray())
  $null = AwaitOperation ($writer.StoreAsync()) ([UInt32])
  $null = AwaitOperation ($writer.FlushAsync()) ([Boolean])
  $writer.DetachStream() | Out-Null
  $decoder = AwaitOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $softwareBitmap = AwaitOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  try {
    $result = AwaitOperation ($engine.RecognizeAsync($softwareBitmap)) ([Windows.Media.Ocr.OcrResult])
    $text = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes([string]$result.Text))
    $capture = [ordered]@{ text = $text; preview = $preview }
    [Console]::Out.WriteLine((ConvertTo-Json -InputObject $capture -Compress))
  } finally { $softwareBitmap.Dispose() }
} finally {
  $attributes.Dispose()
  $previewMemory.Dispose()
  $writer.Dispose()
  $stream.Dispose()
  $memory.Dispose()
  $scaledGraphics.Dispose()
  $scaledBitmap.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
}`, rect.Width, rect.Height, rect.Width, rect.Height, rect.X, rect.Y)
	output, err := runOCRPowerShell(script)
	if err != nil {
		return 0, "", err
	}
	return parseOCRCapture(output)
}

func showDesktopError(err error) {
	message, messageErr := windows.UTF16PtrFromString(err.Error())
	if messageErr != nil {
		message, _ = windows.UTF16PtrFromString("PetTracker konnte nicht gestartet werden.")
	}
	title, _ := windows.UTF16PtrFromString("PetTracker")
	windows.MessageBox(0, message, title, windows.MB_OK|windows.MB_ICONERROR)
}
