package main

import (
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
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
	version = "1.2.0"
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
	apiToken          string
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

func method(w http.ResponseWriter, r *http.Request, allowed string) bool {
	if r.Method != allowed {
		w.Header().Set("Allow", allowed)
		http.Error(w, "Methode nicht erlaubt", http.StatusMethodNotAllowed)
		return false
	}
	return true
}

func protectAPI(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/ping" {
			next.ServeHTTP(w, r)
			return
		}
		c, err := r.Cookie("PetTrackerSession")
		if err != nil || len(c.Value) != len(apiToken) || subtle.ConstantTimeCompare([]byte(c.Value), []byte(apiToken)) != 1 {
			http.Error(w, "Nicht autorisiert", http.StatusUnauthorized)
			return
		}
		if origin := r.Header.Get("Origin"); origin != "" {
			u, err := url.Parse(origin)
			if err != nil || u.Host != r.Host || (u.Scheme != "http" && u.Scheme != "https") {
				http.Error(w, "Ursprung nicht erlaubt", http.StatusForbidden)
				return
			}
		}
		if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" && site != "none" {
			http.Error(w, "Ursprung nicht erlaubt", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func localOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return false
	}
	u, err := url.Parse(origin)
	if err != nil || u.Scheme != "http" || u.Host == "" || u.Host != r.Host || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
		return false
	}
	host, _, err := net.SplitHostPort(r.Host)
	if err != nil {
		return false
	}
	if ip := net.ParseIP(host); ip != nil {
		return ip.IsLoopback()
	}
	return strings.EqualFold(host, "localhost")
}

func requireLocalPost(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !method(w, r, http.MethodPost) {
			return
		}
		if !localOrigin(r) {
			http.Error(w, "Ursprung nicht erlaubt", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func makeSessionToken() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return ""
	}
	return hex.EncodeToString(b)
}

func handleState(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodGet && r.Method != http.MethodPut {
		w.Header().Set("Allow", "GET, PUT")
		http.Error(w, "Methode nicht erlaubt", http.StatusMethodNotAllowed)
		return
	}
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

func openFolder(dir string) error {
	switch runtime.GOOS {
	case "windows":
		return exec.Command("explorer", dir).Start()
	case "darwin":
		return exec.Command("open", dir).Start()
	default:
		return exec.Command("xdg-open", dir).Start()
	}
}

func openWindow(target string) {
	switch runtime.GOOS {
	case "darwin":
		exec.Command("open", target).Start()
	default:
		exec.Command("xdg-open", target).Start()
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
	apiToken = makeSessionToken()
	if apiToken == "" {
		return
	}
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
	mux.Handle("/api/state", protectAPI(http.HandlerFunc(handleState)))
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		if !method(w, r, http.MethodGet) {
			return
		}
		lastPing.Store(time.Now().UnixMilli())
		pinged.Store(true)
		w.Header().Set("Cache-Control", "no-store")
		io.WriteString(w, "pettracker")
	})
	mux.Handle("/api/info", protectAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !method(w, r, http.MethodGet) {
			return
		}
		jsonOut(w, map[string]any{"version": version, "repo": repo, "os": runtime.GOOS, "arch": runtime.GOARCH, "dataDir": dataDir, "dataFile": dataFile})
	})))
	mux.Handle("/api/open-folder", requireLocalPost(protectAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := openFolder(dataDir); err != nil {
			http.Error(w, "Ordner konnte nicht geöffnet werden: "+err.Error(), http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))))
	mux.Handle("/api/update/check", protectAPI(http.HandlerFunc(handleUpdateCheck)))
	mux.Handle("/api/update/apply", protectAPI(http.HandlerFunc(handleUpdateApply)))
	static := http.FileServer(http.FS(sub))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" && r.URL.Query().Get("session") != "" {
			if !method(w, r, http.MethodGet) || subtle.ConstantTimeCompare([]byte(r.URL.Query().Get("session")), []byte(apiToken)) != 1 {
				http.Error(w, "Sitzung nicht gültig", http.StatusUnauthorized)
				return
			}
			http.SetCookie(w, &http.Cookie{Name: "PetTrackerSession", Value: apiToken, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: 86400})
			http.Redirect(w, r, "/", http.StatusSeeOther)
			return
		}
		static.ServeHTTP(w, r)
	})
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
	go http.Serve(ln, mux)
	url := fmt.Sprintf("http://127.0.0.1:%d/?session=%s", port, apiToken)
	if runtime.GOOS == "windows" {
		if err := runDesktopWindow(url); err != nil {
			showDesktopError(err)
		}
		return
	}
	openWindow(url)
	select {}
}
