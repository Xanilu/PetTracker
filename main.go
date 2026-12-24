package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

//go:embed web/*
var webFS embed.FS

// Werden beim Release-Build per -ldflags gesetzt (siehe .github/workflows/release.yml)
var (
	version = "dev"
	repo    = "" // "besitzer/PetTracker"
)

const (
	preferredPort = 47831
	dataName      = "PetTracker-Daten.json"
)

var (
	dataDir, dataFile string
	mu                sync.Mutex
	lastPing          atomic.Int64
	pinged            atomic.Bool
	started           = time.Now()
	afterUpdate       bool
	exePath           string // Pfad beim Start (nach dem Umbenennen beim Update ist os.Executable() unzuverlässig)
)

func writable(dir string) bool {
	t := filepath.Join(dir, ".schreibtest")
	f, err := os.Create(t)
	if err != nil {
		return false
	}
	f.Close()
	os.Remove(t)
	return true
}

// Datenordner: 1) alter "portabler" Ort neben der exe, falls dort schon Daten liegen, 2) sonst AppData.
func resolveDataDir() string {
	if exe, err := os.Executable(); err == nil {
		d := filepath.Dir(exe)
		if _, err := os.Stat(filepath.Join(d, dataName)); err == nil && writable(d) {
			return d
		}
	}
	base := os.Getenv("APPDATA")
	if base == "" {
		base, _ = os.UserConfigDir()
	}
	d := filepath.Join(base, "PetTracker")
	if err := os.MkdirAll(d, 0o755); err != nil {
		if exe, err := os.Executable(); err == nil {
			return filepath.Dir(exe)
		}
	}
	return d
}

func backupOnStart() {
	b, err := os.ReadFile(dataFile)
	if err != nil || len(b) < 10 {
		return
	}
	bd := filepath.Join(dataDir, "Backups")
	os.MkdirAll(bd, 0o755)
	os.WriteFile(filepath.Join(bd, "PetTracker-Daten_"+time.Now().Format("2006-01-02_15-04-05")+".json"), b, 0o644)
	entries, _ := os.ReadDir(bd)
	var names []string
	for _, e := range entries {
		if strings.HasPrefix(e.Name(), "PetTracker-Daten_") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)
	for len(names) > 20 {
		os.Remove(filepath.Join(bd, names[0]))
		names = names[1:]
	}
}

func jsonOut(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(v)
}

func handleState(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	mu.Lock()
	defer mu.Unlock()
	switch r.Method {
	case http.MethodGet:
		b, err := os.ReadFile(dataFile)
		if err != nil || len(b) < 2 {
			b = []byte("{}")
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Write(b)
	case http.MethodPut:
		b, err := io.ReadAll(io.LimitReader(r.Body, 64<<20))
		var probe map[string]any
		if err != nil || json.Unmarshal(b, &probe) != nil || probe["profiles"] == nil {
			http.Error(w, "ungültige Daten", http.StatusBadRequest)
			return
		}
		tmp := dataFile + ".tmp"
		if err := os.WriteFile(tmp, b, 0o644); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		if err := os.Rename(tmp, dataFile); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	default:
		http.Error(w, "nicht erlaubt", http.StatusMethodNotAllowed)
	}
}

func openFolder(dir string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("explorer", dir).Start()
	case "darwin":
		exec.Command("open", dir).Start()
	default:
		exec.Command("xdg-open", dir).Start()
	}
}

func openWindow(url string) {
	switch runtime.GOOS {
	case "windows":
		pf, pf86, local := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LOCALAPPDATA")
		cands := []string{
			filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`), filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`),
			filepath.Join(pf, `Google\Chrome\Application\chrome.exe`), filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`),
			filepath.Join(local, `Google\Chrome\Application\chrome.exe`),
		}
		profile := filepath.Join(local, "PetTracker", "Fenster")
		for _, c := range cands {
			if _, err := os.Stat(c); err == nil {
				cmd := exec.Command(c, "--app="+url, "--window-size=1440,920", "--user-data-dir="+profile, "--no-first-run", "--no-default-browser-check")
				if cmd.Start() == nil {
					return
				}
			}
		}
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		exec.Command("open", url).Start()
	default:
		exec.Command("xdg-open", url).Start()
	}
}

func alreadyRunning() bool {
	c := http.Client{Timeout: 700 * time.Millisecond}
	resp, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/api/ping", preferredPort))
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return strings.TrimSpace(string(b)) == "pettracker"
}

func listen() net.Listener {
	deadline := time.Now().Add(1 * time.Second)
	if afterUpdate {
		deadline = time.Now().Add(20 * time.Second) // alter Prozess beendet sich gerade
	}
	for {
		ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", preferredPort))
		if err == nil {
			return ln
		}
		if !afterUpdate && alreadyRunning() {
			openWindow(fmt.Sprintf("http://127.0.0.1:%d/", preferredPort))
			os.Exit(0)
		}
		if time.Now().After(deadline) {
			ln, err = net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				os.Exit(1)
			}
			return ln
		}
		time.Sleep(300 * time.Millisecond)
	}
}

func main() {
	if e, err := os.Executable(); err == nil {
		exePath, _ = filepath.EvalSymlinks(e)
	}
	for _, a := range os.Args[1:] {
		if a == "--after-update" {
			afterUpdate = true
		}
	}
	cleanupOld()
	dataDir = resolveDataDir()
	dataFile = filepath.Join(dataDir, dataName)
	backupOnStart()
	ln := listen()
	port := ln.Addr().(*net.TCPAddr).Port
	sub, _ := fs.Sub(webFS, "web")
	mux := http.NewServeMux()
	mux.HandleFunc("/api/state", handleState)
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		lastPing.Store(time.Now().UnixMilli())
		pinged.Store(true)
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, "pettracker")
	})
	mux.HandleFunc("/api/info", func(w http.ResponseWriter, r *http.Request) {
		jsonOut(w, map[string]any{"version": version, "repo": repo, "os": runtime.GOOS, "arch": runtime.GOARCH, "dataDir": dataDir, "dataFile": dataFile})
	})
	mux.HandleFunc("/api/open-folder", func(w http.ResponseWriter, r *http.Request) { openFolder(dataDir); w.WriteHeader(204) })
	mux.HandleFunc("/api/update/check", handleUpdateCheck)
	mux.HandleFunc("/api/update/apply", handleUpdateApply)
	mux.Handle("/", http.FileServer(http.FS(sub)))
	go func() {
		for {
			time.Sleep(2 * time.Second)
			if pinged.Load() {
				if time.Since(time.UnixMilli(lastPing.Load())) > 20*time.Second {
					os.Exit(0)
				}
			} else if time.Since(started) > 3*time.Minute {
				os.Exit(0)
			}
		}
	}()
	if !afterUpdate {
		go func() { time.Sleep(300 * time.Millisecond); openWindow(fmt.Sprintf("http://127.0.0.1:%d/", port)) }()
	}
	http.Serve(ln, mux)
}
