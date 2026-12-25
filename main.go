package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

//go:embed web/*
var webFS embed.FS

// Werden beim Release-Build per -ldflags gesetzt (siehe .github/workflows/release.yml)
var (
	version = "1.3.0"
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
	imageCacheLocks   sync.Map
	ocrRequestMu      sync.Mutex
	lastOCRRequest    time.Time
)

type ocrRect struct {
	X      int `json:"x"`
	Y      int `json:"y"`
	Width  int `json:"width"`
	Height int `json:"height"`
}

var ocrNumberPattern = regexp.MustCompile(`[0-9][0-9,.\s]*`)

func parseBucksOCR(text string) (int64, error) {
	var best string
	var bestValue int64
	for _, match := range ocrNumberPattern.FindAllString(text, -1) {
		digits := strings.Map(func(r rune) rune {
			if r >= '0' && r <= '9' {
				return r
			}
			return -1
		}, match)
		if digits == "" {
			continue
		}
		value, err := strconv.ParseInt(digits, 10, 64)
		if err != nil {
			continue
		}
		if len(digits) > len(best) || (len(digits) == len(best) && value > bestValue) {
			best, bestValue = digits, value
		}
	}
	if best == "" {
		return 0, fmt.Errorf("keine Bucks-Zahl im OCR-Ergebnis erkannt")
	}
	return bestValue, nil
}

func validateOCRRect(rect ocrRect) error {
	if rect.X < 0 || rect.Y < 0 || rect.Width < 16 || rect.Height < 12 ||
		rect.Width > 4096 || rect.Height > 4096 || int64(rect.Width)*int64(rect.Height) > 1_000_000 {
		return fmt.Errorf("ungültiger OCR-Bildschirmausschnitt")
	}
	return nil
}

func allowedFandomImage(rawURL string) (*url.URL, error) {
	u, err := url.Parse(rawURL)
	if err != nil || u.Scheme != "https" || !strings.EqualFold(u.Hostname(), "static.wikia.nocookie.net") ||
		u.Port() != "" || u.User != nil || u.Fragment != "" {
		return nil, fmt.Errorf("nur Adopt-Me-Bilder von static.wikia.nocookie.net sind erlaubt")
	}
	cleanPath := path.Clean(u.Path)
	if cleanPath != u.Path || !strings.HasPrefix(cleanPath, "/adoptme/images/") {
		return nil, fmt.Errorf("ungültiger Adopt-Me-Bildpfad")
	}
	return u, nil
}

func imageCacheDirectory() (string, error) {
	base := os.Getenv("APPDATA")
	if base == "" {
		var err error
		base, err = os.UserConfigDir()
		if err != nil {
			return "", fmt.Errorf("Cache-Ordner konnte nicht bestimmt werden: %w", err)
		}
	}
	dir := filepath.Join(base, "PetTracker", "cache")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("Cache-Ordner konnte nicht angelegt werden: %w", err)
	}
	return dir, nil
}

func imageMediaType(value string) (string, error) {
	mediaType, _, err := mime.ParseMediaType(value)
	if err != nil {
		return "", fmt.Errorf("ungültiger Bildtyp")
	}
	switch mediaType {
	case "image/png", "image/jpeg", "image/gif", "image/webp", "image/avif":
		return mediaType, nil
	default:
		return "", fmt.Errorf("nicht unterstützter Bildtyp")
	}
}

func cachedFandomImage(rawURL string) ([]byte, string, error) {
	u, err := allowedFandomImage(rawURL)
	if err != nil {
		return nil, "", err
	}
	sum := sha256.Sum256([]byte(u.String()))
	key := hex.EncodeToString(sum[:])
	lockValue, _ := imageCacheLocks.LoadOrStore(key, &sync.Mutex{})
	lock := lockValue.(*sync.Mutex)
	lock.Lock()
	defer lock.Unlock()

	dir, err := imageCacheDirectory()
	if err != nil {
		return nil, "", err
	}
	imagePath := filepath.Join(dir, key+".image")
	typePath := filepath.Join(dir, key+".type")
	data, imageErr := os.ReadFile(imagePath)
	mediaTypeBytes, typeErr := os.ReadFile(typePath)
	if imageErr == nil && typeErr == nil && len(data) > 0 && len(data) <= 8<<20 {
		mediaType, err := imageMediaType(string(mediaTypeBytes))
		if err == nil {
			return data, mediaType, nil
		}
	}
	if imageErr != nil && !os.IsNotExist(imageErr) {
		return nil, "", fmt.Errorf("Cache-Bild konnte nicht gelesen werden: %w", imageErr)
	}
	if typeErr != nil && !os.IsNotExist(typeErr) {
		return nil, "", fmt.Errorf("Cache-Metadaten konnten nicht gelesen werden: %w", typeErr)
	}

	client := &http.Client{
		Timeout: 15 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 3 {
				return fmt.Errorf("zu viele Bild-Weiterleitungen")
			}
			_, err := allowedFandomImage(req.URL.String())
			return err
		},
	}
	req, err := http.NewRequest(http.MethodGet, u.String(), nil)
	if err != nil {
		return nil, "", fmt.Errorf("Bildanfrage konnte nicht erstellt werden: %w", err)
	}
	req.Header.Set("User-Agent", "PetTracker/1.3.0")
	resp, err := client.Do(req)
	if err != nil {
		return nil, "", fmt.Errorf("Fandom-Bild konnte nicht geladen werden: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("Fandom-Bild antwortete mit HTTP %d", resp.StatusCode)
	}
	mediaType, err := imageMediaType(resp.Header.Get("Content-Type"))
	if err != nil {
		return nil, "", err
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, (8<<20)+1))
	if err != nil {
		return nil, "", fmt.Errorf("Fandom-Bild konnte nicht gelesen werden: %w", err)
	}
	if len(body) == 0 || len(body) > 8<<20 {
		return nil, "", fmt.Errorf("Fandom-Bild ist leer oder zu groß")
	}

	imageTemp := imagePath + ".tmp"
	typeTemp := typePath + ".tmp"
	_ = os.Remove(imageTemp)
	_ = os.Remove(typeTemp)
	if err := os.WriteFile(imageTemp, body, 0o600); err != nil {
		return nil, "", fmt.Errorf("Cache-Bild konnte nicht geschrieben werden: %w", err)
	}
	if err := os.WriteFile(typeTemp, []byte(mediaType), 0o600); err != nil {
		_ = os.Remove(imageTemp)
		return nil, "", fmt.Errorf("Cache-Metadaten konnten nicht geschrieben werden: %w", err)
	}
	_ = os.Remove(imagePath)
	_ = os.Remove(typePath)
	if err := os.Rename(imageTemp, imagePath); err != nil {
		_ = os.Remove(imageTemp)
		_ = os.Remove(typeTemp)
		return nil, "", fmt.Errorf("Cache-Bild konnte nicht veröffentlicht werden: %w", err)
	}
	if err := os.Rename(typeTemp, typePath); err != nil {
		_ = os.Remove(imagePath)
		_ = os.Remove(typeTemp)
		return nil, "", fmt.Errorf("Cache-Metadaten konnten nicht veröffentlicht werden: %w", err)
	}
	return body, mediaType, nil
}

func handleImageCache(w http.ResponseWriter, r *http.Request) {
	if !method(w, r, http.MethodGet) {
		return
	}
	data, mediaType, err := cachedFandomImage(r.URL.Query().Get("url"))
	if err != nil {
		log.Printf("PetTracker image cache: %v", err)
		http.Error(w, "Bild konnte nicht geladen werden", http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", mediaType)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, max-age=86400")
	_, _ = w.Write(data)
}

func readPersistedOCRState() (bool, ocrRect, error) {
	mu.Lock()
	data, err := os.ReadFile(dataFile)
	mu.Unlock()
	if err != nil {
		return false, ocrRect{}, fmt.Errorf("gespeicherte OCR-Einstellungen konnten nicht gelesen werden: %w", err)
	}
	var state struct {
		Meta struct {
			OCR struct {
				Enabled bool    `json:"enabled"`
				Rect    ocrRect `json:"rect"`
			} `json:"ocr"`
		} `json:"meta"`
		ActiveProfile string `json:"activeProfile"`
		Profiles      []struct {
			ID       string `json:"id"`
			Sessions []struct {
				EndTs *int64 `json:"endTs"`
			} `json:"sessions"`
		} `json:"profiles"`
	}
	if err := json.Unmarshal(data, &state); err != nil {
		return false, ocrRect{}, fmt.Errorf("gespeicherte OCR-Einstellungen sind ungültig: %w", err)
	}
	active := false
	for _, profile := range state.Profiles {
		if profile.ID != state.ActiveProfile {
			continue
		}
		for _, session := range profile.Sessions {
			if session.EndTs == nil {
				active = true
				break
			}
		}
		break
	}
	return active && state.Meta.OCR.Enabled, state.Meta.OCR.Rect, nil
}

func handleOCRCalibrate(w http.ResponseWriter, r *http.Request) {
	rect, err := calibrateOCRRegion()
	if err != nil {
		http.Error(w, "OCR-Bereich konnte nicht festgelegt werden: "+err.Error(), http.StatusBadRequest)
		return
	}
	if err := validateOCRRect(rect); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	jsonOut(w, map[string]ocrRect{"rect": rect})
}

func handleOCRRead(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	ocrRequestMu.Lock()
	if time.Since(lastOCRRequest) < 2*time.Second {
		ocrRequestMu.Unlock()
		http.Error(w, "OCR-Abfrage ist zu häufig", http.StatusTooManyRequests)
		return
	}
	lastOCRRequest = time.Now()
	ocrRequestMu.Unlock()

	active, rect, err := readPersistedOCRState()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if !active {
		http.Error(w, "OCR ist deaktiviert oder es läuft keine Session", http.StatusConflict)
		return
	}
	if err := validateOCRRect(rect); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	bucks, err := readScreenBucks(rect)
	if err != nil {
		http.Error(w, "Bucks konnten nicht erkannt werden: "+err.Error(), http.StatusBadGateway)
		return
	}
	jsonOut(w, map[string]int64{"bucks": bucks})
}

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
	mux.Handle("/api/img-cache", protectAPI(http.HandlerFunc(handleImageCache)))
	mux.Handle("/api/ocr/calibrate", requireLocalPost(protectAPI(http.HandlerFunc(handleOCRCalibrate))))
	mux.Handle("/api/ocr/read", requireLocalPost(protectAPI(http.HandlerFunc(handleOCRRead))))
	mux.Handle("/api/window/hud", requireLocalPost(protectAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := setDesktopHUD(true); err != nil {
			http.Error(w, "Mini-HUD konnte nicht aktiviert werden: "+err.Error(), http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))))
	mux.Handle("/api/window/restore", requireLocalPost(protectAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := setDesktopHUD(false); err != nil {
			http.Error(w, "Normales Fenster konnte nicht wiederhergestellt werden: "+err.Error(), http.StatusInternalServerError)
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
