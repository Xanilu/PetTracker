//go:build !windows

package main

import (
	"fmt"
	"os"
)

func runDesktopWindow(string) error {
	return fmt.Errorf("das native PetTracker-Fenster wird nur unter Windows unterstützt")
}

func showDesktopError(err error) {
	fmt.Fprintln(os.Stderr, err)
}
