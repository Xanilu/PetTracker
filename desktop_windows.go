//go:build windows

package main

import (
	"fmt"
	"os"
	"path/filepath"

	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
)

func runDesktopWindow(target string) error {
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
	defer w.Destroy()
	w.Navigate(target)
	w.Run()
	return nil
}

func showDesktopError(err error) {
	message, messageErr := windows.UTF16PtrFromString(err.Error())
	if messageErr != nil {
		message, _ = windows.UTF16PtrFromString("PetTracker konnte nicht gestartet werden.")
	}
	title, _ := windows.UTF16PtrFromString("PetTracker")
	windows.MessageBox(0, message, title, windows.MB_OK|windows.MB_ICONERROR)
}
