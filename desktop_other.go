//go:build !windows

package main

import (
	"fmt"
	"os"
)

func runDesktopWindow(string) error {
	return fmt.Errorf("das native PetTracker-Fenster wird nur unter Windows unterstützt")
}

func setDesktopHUD(bool) error {
	return fmt.Errorf("der Mini-HUD-Modus wird nur unter Windows unterstützt")
}

func startDesktopWindowDrag() error {
	return fmt.Errorf("das Verschieben des Mini-HUDs wird nur unter Windows unterstützt")
}

func calibrateOCRRegion() (ocrRect, error) {
	return ocrRect{}, fmt.Errorf("die lokale OCR ist nur unter Windows verfügbar")
}

func readScreenBucks(ocrRect) (int64, string, error) {
	return 0, "", fmt.Errorf("die lokale OCR ist nur unter Windows verfügbar")
}

func showDesktopError(err error) {
	fmt.Fprintln(os.Stderr, err)
}
