package main

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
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

//go:embed events/*.json
var eventPresetFS embed.FS

// Werden beim Release-Build per -ldflags gesetzt (siehe .github/workflows/release.yml)
var (
	version = "1.4.5"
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
	imageCacheLocks      sync.Map
	imageCacheTrimMu     sync.Mutex
	eventPresetsMu       sync.Mutex
	eventPresetBaseURL   = "https://raw.githubusercontent.com/Xanilu/PetTracker/main/events"
	ocrProcessMu         sync.Mutex
	ocrPreviewMu         sync.Mutex
	lastOCRPreview       time.Time
)

type ocrRect struct {
	X      int `json:"x"`
	Y      int `json:"y"`
	Width  int `json:"width"`
	Height int `json:"height"`
}

var (
	ocrNumberPattern = regexp.MustCompile(`\d{1,3}(?:[,. ]\d{3})+|\d+`)
	errOCRBusy       = errors.New("OCR läuft bereits")
)

func parseBucksOCR(text string) (int64, error) {
	matches := ocrNumberPattern.FindAllString(text, -1)
	if len(matches) == 0 {
		return 0, fmt.Errorf("keine Zahl im OCR-Ergebnis erkannt")
	}
	clean := strings.NewReplacer(",", "", ".", "", " ", "")
	digits := ""
	for _, match := range matches {
		candidate := clean.Replace(match)
		if len(candidate) > len(digits) {
			digits = candidate
		}
	}
	value, err := strconv.ParseInt(digits, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("OCR-Zahl ist ungültig: %w", err)
	}
	return value, nil
}

func validateOCRRect(rect ocrRect) error {
	if rect.X < 0 || rect.Y < 0 || rect.Width < 16 || rect.Height < 12 ||
		rect.Width > 4096 || rect.Height > 4096 || int64(rect.Width)*int64(rect.Height) > 1_000_000 {
		return fmt.Errorf("ungültiger OCR-Bildschirmausschnitt")
	}
	return nil
}

type ocrCaptureOutput struct {
	Text    string `json:"text"`
	Preview string `json:"preview"`
}

func parseOCRCapture(output []byte) (int64, string, error) {
	if jsonStart := bytes.IndexByte(output, '{'); jsonStart >= 0 {
		output = output[jsonStart:]
	}
	var capture ocrCaptureOutput
	if err := json.Unmarshal(output, &capture); err != nil {
		return 0, "", fmt.Errorf("OCR-Ausgabe konnte nicht gelesen werden: %w", err)
	}
	text, err := base64.StdEncoding.DecodeString(capture.Text)
	if err != nil {
		return 0, "", fmt.Errorf("OCR-Text ist ungültig: %w", err)
	}
	preview, err := base64.StdEncoding.DecodeString(capture.Preview)
	if err != nil {
		return 0, "", fmt.Errorf("OCR-Vorschaubild ist ungültig: %w", err)
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(preview))
	if err != nil || format != "png" || config.Width < 1 || config.Height < 1 ||
		int64(config.Width)*int64(config.Height) > 1_000_000 {
		return 0, "", fmt.Errorf("OCR-Vorschaubild ist kein gültiges PNG")
	}
	value, err := parseBucksOCR(string(text))
	if err != nil {
		return 0, "", err
	}
	return value, capture.Preview, nil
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

func validImagePayload(mediaType string, data []byte) bool {
	if len(data) <= 100 {
		return false
	}
	if _, err := imageMediaType(mediaType); err != nil {
		return false
	}
	switch mediaType {
	case "image/png", "image/jpeg", "image/gif":
		config, decodedType, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || decodedType != strings.TrimPrefix(mediaType, "image/") ||
			config.Width < 1 || config.Height < 1 || int64(config.Width)*int64(config.Height) > 16<<20 {
			return false
		}
		_, decodedType, err = image.Decode(bytes.NewReader(data))
		return err == nil && decodedType == strings.TrimPrefix(mediaType, "image/")
	case "image/webp":
		return len(data) >= 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP"
	case "image/avif":
		return len(data) >= 12 && string(data[4:8]) == "ftyp" && bytes.Contains(data[:64], []byte("avif"))
	default:
		return false
	}
}

const maxImageCacheBytes int64 = 150 << 20

type imageCacheEntry struct {
	key     string
	size    int64
	modTime time.Time
}

func trimImageCache(dir, keepKey string) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return fmt.Errorf("Bildcache konnte nicht gelesen werden: %w", err)
	}
	cache := make([]imageCacheEntry, 0, len(entries))
	var total int64
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".image") {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			return fmt.Errorf("Bildcache-Eintrag konnte nicht gelesen werden: %w", err)
		}
		key := strings.TrimSuffix(entry.Name(), ".image")
		cache = append(cache, imageCacheEntry{key: key, size: info.Size(), modTime: info.ModTime()})
		total += info.Size()
	}
	sort.Slice(cache, func(i, j int) bool { return cache[i].modTime.Before(cache[j].modTime) })
	for _, entry := range cache {
		if total <= maxImageCacheBytes {
			break
		}
		if entry.key == keepKey {
			continue
		}
		for _, suffix := range []string{".image", ".type"} {
			cachePath := filepath.Join(dir, entry.key+suffix)
			if err := os.Remove(cachePath); err != nil && !os.IsNotExist(err) {
				return fmt.Errorf("alter Bildcache-Eintrag konnte nicht entfernt werden: %w", err)
			}
		}
		total -= entry.size
	}
	if total > maxImageCacheBytes {
		return fmt.Errorf("Bildcache überschreitet die maximale Größe")
	}
	return nil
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
	for _, cachePath := range []string{imagePath, typePath} {
		if err := os.Remove(cachePath); err != nil && !os.IsNotExist(err) {
			return nil, "", fmt.Errorf("ungültiger Bildcache konnte nicht entfernt werden: %w", err)
		}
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
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
	req.Header.Set("Accept", "image/avif,image/webp,image/apng,image/*,*/*;q=0.8")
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
	if len(body) > 8<<20 || !validImagePayload(mediaType, body) {
		return nil, "", fmt.Errorf("Fandom-Antwort ist kein gültiges Bild oder kleiner als 101 Bytes")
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
	imageCacheTrimMu.Lock()
	err = trimImageCache(dir, key)
	imageCacheTrimMu.Unlock()
	if err != nil {
		return nil, "", err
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
	w.Header().Set("Cache-Control", "public, max-age=86400")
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

func allowOCRPreviewRequest() bool {
	ocrPreviewMu.Lock()
	defer ocrPreviewMu.Unlock()
	if time.Since(lastOCRPreview) < 2*time.Second {
		return false
	}
	lastOCRPreview = time.Now()
	return true
}

func handleOCRPreview(w http.ResponseWriter, r *http.Request) {
	if !method(w, r, http.MethodPost) {
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	body, err := io.ReadAll(io.LimitReader(r.Body, 1025))
	if err != nil || len(body) > 1024 {
		http.Error(w, "ungültige OCR-Vorschau-Anfrage", http.StatusBadRequest)
		return
	}
	var request struct {
		Rect ocrRect `json:"rect"`
	}
	if err := json.Unmarshal(body, &request); err != nil {
		http.Error(w, "ungültige OCR-Vorschau-Anfrage", http.StatusBadRequest)
		return
	}
	if err := validateOCRRect(request.Rect); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if !allowOCRPreviewRequest() {
		http.Error(w, "OCR-Abfrage ist zu häufig", http.StatusTooManyRequests)
		return
	}
	value, preview, err := readScreenBucks(request.Rect)
	if err != nil {
		status := http.StatusBadGateway
		if errors.Is(err, errOCRBusy) {
			status = http.StatusTooManyRequests
		}
		http.Error(w, "Zahl konnte nicht erkannt werden: "+err.Error(), status)
		return
	}
	jsonOut(w, map[string]any{"value": value, "preview": preview})
}

func handleOCRRead(w http.ResponseWriter, r *http.Request) {
	if !method(w, r, http.MethodPost) {
		return
	}
	w.Header().Set("Cache-Control", "no-store")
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
	bucks, preview, err := readScreenBucks(rect)
	if err != nil {
		status := http.StatusBadGateway
		if errors.Is(err, errOCRBusy) {
			status = http.StatusTooManyRequests
		}
		http.Error(w, "Währung konnte nicht erkannt werden: "+err.Error(), status)
		return
	}
	jsonOut(w, map[string]any{"bucks": bucks, "preview": preview})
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
	if err != nil || !validStateJSON(b) {
		return
	}
	bd := filepath.Join(dataDir, "Backups")
	if err := os.MkdirAll(bd, 0o755); err != nil {
		log.Printf("PetTracker backup: Backup-Ordner konnte nicht angelegt werden: %v", err)
		return
	}
	name := filepath.Join(bd, "PetTracker-Daten_"+time.Now().Format("2006-01-02_15-04-05")+".json")
	if err := os.WriteFile(name, b, 0o644); err != nil {
		log.Printf("PetTracker backup: Backup konnte nicht geschrieben werden: %v", err)
		return
	}
	entries, err := os.ReadDir(bd)
	if err != nil {
		log.Printf("PetTracker backup: Backups konnten nicht aufgeräumt werden: %v", err)
		return
	}
	var names []string
	for _, e := range entries {
		if strings.HasPrefix(e.Name(), "PetTracker-Daten_") && strings.HasSuffix(e.Name(), ".json") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)
	for len(names) > 20 {
		if err := os.Remove(filepath.Join(bd, names[0])); err != nil {
			log.Printf("PetTracker backup: Altes Backup konnte nicht entfernt werden: %v", err)
			return
		}
		names = names[1:]
	}
}

func validStateJSON(data []byte) bool {
	var state map[string]json.RawMessage
	if json.Unmarshal(data, &state) != nil || state == nil {
		return false
	}
	var profiles []json.RawMessage
	if json.Unmarshal(state["profiles"], &profiles) != nil || profiles == nil {
		return false
	}
	for _, profile := range profiles {
		var record map[string]json.RawMessage
		if json.Unmarshal(profile, &record) != nil || record == nil {
			return false
		}
	}
	return true
}

func latestValidBackup() ([]byte, error) {
	dir := filepath.Join(dataDir, "Backups")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("Backup-Ordner konnte nicht gelesen werden: %w", err)
	}
	var names []string
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasPrefix(entry.Name(), "PetTracker-Daten_") && strings.HasSuffix(entry.Name(), ".json") {
			names = append(names, entry.Name())
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(names)))
	var readErrors []string
	for _, name := range names {
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			readErrors = append(readErrors, fmt.Sprintf("%s: %v", name, err))
			continue
		}
		if validStateJSON(data) {
			return data, nil
		}
	}
	if len(readErrors) > 0 {
		return nil, fmt.Errorf("kein gültiges Backup gefunden; Lesefehler: %s", strings.Join(readErrors, "; "))
	}
	return nil, fmt.Errorf("kein gültiges PetTracker-Backup gefunden")
}

func preserveCorruptDataFile() error {
	data, err := os.ReadFile(dataFile)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("vorhandene Datendatei konnte vor der Wiederherstellung nicht gelesen werden: %w", err)
	}
	if validStateJSON(data) {
		return nil
	}
	target := dataFile + ".corrupt"
	if _, err := os.Stat(target); err == nil {
		target += "." + time.Now().Format("20060102-150405")
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("Name für beschädigte Datendatei konnte nicht geprüft werden: %w", err)
	}
	if err := os.Rename(dataFile, target); err != nil {
		return fmt.Errorf("beschädigte Datendatei konnte nicht gesichert werden: %w", err)
	}
	return nil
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
		if os.IsNotExist(err) {
			b = []byte("{}")
		} else if err != nil {
			http.Error(w, "Datendatei konnte nicht gelesen werden: "+err.Error(), http.StatusInternalServerError)
			return
		} else if !validStateJSON(b) {
			http.Error(w, "Datendatei ist beschädigt oder kein gültiges PetTracker-Backup.", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Write(b)
	case http.MethodPut:
		b, err := io.ReadAll(io.LimitReader(r.Body, 64<<20))
		if err != nil || !validStateJSON(b) {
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

func handleRestoreBackup(w http.ResponseWriter, r *http.Request) {
	if !method(w, r, http.MethodPost) {
		return
	}
	mu.Lock()
	defer mu.Unlock()
	data, err := latestValidBackup()
	if err != nil {
		http.Error(w, "Backup konnte nicht wiederhergestellt werden: "+err.Error(), http.StatusNotFound)
		return
	}
	tmp := dataFile + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		http.Error(w, "Wiederhergestellte Datendatei konnte nicht geschrieben werden: "+err.Error(), http.StatusInternalServerError)
		return
	}
	if err := preserveCorruptDataFile(); err != nil {
		_ = os.Remove(tmp)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if err := os.Rename(tmp, dataFile); err != nil {
		_ = os.Remove(tmp)
		http.Error(w, "Wiederhergestellte Datendatei konnte nicht ersetzt werden: "+err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(data)
}

type eventPresetIndex struct {
	Version int              `json:"version"`
	Presets []eventPresetRef `json:"presets"`
}

type eventPresetRef struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Version int    `json:"version"`
	File    string `json:"file"`
}

type eventPreset struct {
	ID        string            `json:"id"`
	Name      string            `json:"name"`
	Version   int               `json:"version"`
	Currency  string            `json:"currency"`
	Ends      string            `json:"ends"`
	Pets      []eventPresetPet  `json:"pets"`
	Boxes     []eventPresetBox  `json:"boxes"`
	Checklist []eventPresetTask `json:"checklist"`
}

type eventPresetPet struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Emoji  string  `json:"emoji"`
	Price  int64   `json:"price"`
	Rarity string  `json:"rarity"`
	Goal   int     `json:"goal"`
	Source string  `json:"source,omitempty"`
	BoxID  string  `json:"boxId,omitempty"`
	Chance float64 `json:"chance,omitempty"`
}

type eventPresetBox struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Emoji string `json:"emoji"`
	Price int64  `json:"price"`
}

type eventPresetTask struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

var (
	eventPresetIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,63}$`)
	eventCurrencyPattern = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9 -]{0,31}$`)
)

func decodeStrictJSON(data []byte, target any) error {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	var trailing any
	if err := decoder.Decode(&trailing); err != io.EOF {
		return fmt.Errorf("zusätzliche Daten nach JSON-Dokument")
	}
	return nil
}

func validateEventPresetIndex(index eventPresetIndex) error {
	if index.Version != 1 || len(index.Presets) == 0 || len(index.Presets) > 100 {
		return fmt.Errorf("ungültiger Event-Preset-Index")
	}
	seen := make(map[string]bool, len(index.Presets))
	for _, preset := range index.Presets {
		if !eventPresetIDPattern.MatchString(preset.ID) || preset.Name == "" || len(preset.Name) > 100 ||
			preset.Version < 1 || preset.File != preset.ID+".json" || seen[preset.ID] {
			return fmt.Errorf("ungültiger Eintrag im Event-Preset-Index")
		}
		seen[preset.ID] = true
	}
	return nil
}

func validateEventPreset(preset eventPreset) error {
	if !eventPresetIDPattern.MatchString(preset.ID) || preset.Name == "" || len(preset.Name) > 100 ||
		preset.Version < 1 || !eventCurrencyPattern.MatchString(preset.Currency) || len(preset.Pets) == 0 || len(preset.Pets) > 500 ||
		len(preset.Boxes) > 100 {
		return fmt.Errorf("ungültiges Event-Preset")
	}
	if preset.Ends != "" {
		if _, err := time.Parse("2006-01-02", preset.Ends); err != nil {
			return fmt.Errorf("ungültiges Event-Enddatum")
		}
	}
	seenBoxes := make(map[string]bool, len(preset.Boxes))
	for _, box := range preset.Boxes {
		if !eventPresetIDPattern.MatchString(box.ID) || box.Name == "" || len(box.Name) > 100 ||
			len(box.Emoji) > 24 || box.Price < 0 || seenBoxes[box.ID] {
			return fmt.Errorf("ungültige Box-Daten im Event-Preset")
		}
		seenBoxes[box.ID] = true
	}
	seenPets := make(map[string]bool, len(preset.Pets))
	for _, pet := range preset.Pets {
		if !eventPresetIDPattern.MatchString(pet.ID) || pet.Name == "" || len(pet.Name) > 100 ||
			len(pet.Emoji) > 24 || pet.Price < 0 || pet.Goal < 1 || pet.Goal > 100000 ||
			pet.Rarity == "" || len(pet.Rarity) > 32 || seenPets[pet.ID] ||
			(pet.Source != "" && pet.Source != "shop" && pet.Source != "box") ||
			(pet.Source == "box" && (!seenBoxes[pet.BoxID] || pet.Chance <= 0 || pet.Chance > 1)) {
			return fmt.Errorf("ungültige Pet-Daten im Event-Preset")
		}
		seenPets[pet.ID] = true
	}
	if len(preset.Checklist) > 100 {
		return fmt.Errorf("zu viele Checklisten-Einträge im Event-Preset")
	}
	seenTasks := make(map[string]bool, len(preset.Checklist))
	for _, task := range preset.Checklist {
		if !eventPresetIDPattern.MatchString(task.ID) || task.Label == "" || len(task.Label) > 120 || seenTasks[task.ID] {
			return fmt.Errorf("ungültiger Checklisten-Eintrag im Event-Preset")
		}
		seenTasks[task.ID] = true
	}
	return nil
}

func fetchEventPresetJSON(name string) ([]byte, error) {
	request, err := http.NewRequest(http.MethodGet, strings.TrimRight(eventPresetBaseURL, "/")+"/"+url.PathEscape(name), nil)
	if err != nil {
		return nil, fmt.Errorf("Event-Preset-Anfrage konnte nicht erstellt werden: %w", err)
	}
	request.Header.Set("Accept", "application/json")
	request.Header.Set("User-Agent", "PetTracker/"+version)
	response, err := (&http.Client{Timeout: 8 * time.Second}).Do(request)
	if err != nil {
		return nil, fmt.Errorf("Event-Presets konnten nicht von GitHub geladen werden: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("GitHub antwortet für Event-Presets mit HTTP %d", response.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, (2<<20)+1))
	if err != nil {
		return nil, fmt.Errorf("Event-Preset-Antwort konnte nicht gelesen werden: %w", err)
	}
	if len(data) > 2<<20 {
		return nil, fmt.Errorf("Event-Preset-Antwort ist zu groß")
	}
	return data, nil
}

func eventPresetCacheDirectory() (string, error) {
	base := os.Getenv("APPDATA")
	if base == "" {
		var err error
		base, err = os.UserConfigDir()
		if err != nil {
			return "", fmt.Errorf("Event-Preset-Cache-Ordner konnte nicht bestimmt werden: %w", err)
		}
	}
	dir := filepath.Join(base, "PetTracker", "event-presets")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("Event-Preset-Cache-Ordner konnte nicht angelegt werden: %w", err)
	}
	return dir, nil
}

func readEventPresetCache(name string) ([]byte, error) {
	dir, err := eventPresetCacheDirectory()
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		return nil, err
	}
	return data, nil
}

func writeEventPresetCache(name string, data []byte) error {
	dir, err := eventPresetCacheDirectory()
	if err != nil {
		return err
	}
	target := filepath.Join(dir, name)
	temp := target + ".tmp"
	if err := os.WriteFile(temp, data, 0o600); err != nil {
		return fmt.Errorf("Event-Preset-Cache konnte nicht geschrieben werden: %w", err)
	}
	_ = os.Remove(target)
	if err := os.Rename(temp, target); err != nil {
		_ = os.Remove(temp)
		return fmt.Errorf("Event-Preset-Cache konnte nicht veröffentlicht werden: %w", err)
	}
	return nil
}

func loadEventPresetIndex() (eventPresetIndex, []byte, error) {
	data, remoteErr := fetchEventPresetJSON("index.json")
	if remoteErr == nil {
		var index eventPresetIndex
		if err := decodeStrictJSON(data, &index); err == nil {
			if err := validateEventPresetIndex(index); err == nil {
				if cacheErr := writeEventPresetCache("index.json", data); cacheErr != nil {
					log.Printf("Event-Presets: Cache konnte nicht aktualisiert werden: %v", cacheErr)
				}
				return index, data, nil
			} else {
				remoteErr = err
			}
		} else {
			remoteErr = err
		}
	}
	for _, cached := range []struct {
		read func() ([]byte, error)
	}{
		{read: func() ([]byte, error) { return readEventPresetCache("index.json") }},
		{read: func() ([]byte, error) { return eventPresetFS.ReadFile("events/index.json") }},
	} {
		cachedData, err := cached.read()
		if err != nil {
			continue
		}
		var index eventPresetIndex
		if decodeStrictJSON(cachedData, &index) == nil && validateEventPresetIndex(index) == nil {
			return index, cachedData, nil
		}
	}
	return eventPresetIndex{}, nil, fmt.Errorf("Event-Preset-Index nicht verfügbar: %w", remoteErr)
}

func loadEventPreset(ref eventPresetRef) (eventPreset, error) {
	data, remoteErr := fetchEventPresetJSON(ref.File)
	if remoteErr == nil {
		var preset eventPreset
		if err := decodeStrictJSON(data, &preset); err != nil {
			remoteErr = err
		} else if err := validateEventPreset(preset); err != nil {
			remoteErr = err
		} else if preset.ID != ref.ID || preset.Version != ref.Version {
			remoteErr = fmt.Errorf("Event-Preset stimmt nicht mit dem Index überein")
		} else {
			if cacheErr := writeEventPresetCache(ref.File, data); cacheErr != nil {
				log.Printf("Event-Presets: Cache konnte nicht aktualisiert werden: %v", cacheErr)
			}
			return preset, nil
		}
	}
	for _, cached := range []struct {
		read func() ([]byte, error)
	}{
		{read: func() ([]byte, error) { return readEventPresetCache(ref.File) }},
		{read: func() ([]byte, error) { return eventPresetFS.ReadFile("events/" + ref.File) }},
	} {
		cachedData, err := cached.read()
		if err != nil {
			continue
		}
		var preset eventPreset
		if decodeStrictJSON(cachedData, &preset) == nil && validateEventPreset(preset) == nil &&
			preset.ID == ref.ID && preset.Version == ref.Version {
			return preset, nil
		}
	}
	return eventPreset{}, fmt.Errorf("Event-Preset %q nicht verfügbar: %w", ref.ID, remoteErr)
}

func handleEventPresets(w http.ResponseWriter, r *http.Request) {
	if !method(w, r, http.MethodGet) {
		return
	}
	eventPresetsMu.Lock()
	defer eventPresetsMu.Unlock()
	index, _, err := loadEventPresetIndex()
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	id := r.URL.Query().Get("id")
	if id == "" {
		jsonOut(w, index)
		return
	}
	if !eventPresetIDPattern.MatchString(id) {
		http.Error(w, "ungültige Event-Preset-ID", http.StatusBadRequest)
		return
	}
	for _, ref := range index.Presets {
		if ref.ID == id {
			preset, err := loadEventPreset(ref)
			if err != nil {
				http.Error(w, err.Error(), http.StatusBadGateway)
				return
			}
			jsonOut(w, preset)
			return
		}
	}
	http.NotFound(w, r)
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
	mux.Handle("/api/state/restore", requireLocalPost(protectAPI(http.HandlerFunc(handleRestoreBackup))))
	mux.Handle("/api/events/presets", protectAPI(http.HandlerFunc(handleEventPresets)))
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
	mux.Handle("/api/ocr/preview", requireLocalPost(protectAPI(http.HandlerFunc(handleOCRPreview))))
	mux.Handle("/api/ocr/read", requireLocalPost(protectAPI(http.HandlerFunc(handleOCRRead))))
	mux.Handle("/api/window/drag", requireLocalPost(protectAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := startDesktopWindowDrag(); err != nil {
			http.Error(w, "Mini-HUD konnte nicht verschoben werden: "+err.Error(), http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))))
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
	mux.Handle("/api/update/apply", requireLocalPost(protectAPI(http.HandlerFunc(handleUpdateApply))))
	static := http.FileServer(http.FS(sub))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" && r.URL.Query().Get("session") != "" {
			if !method(w, r, http.MethodGet) || subtle.ConstantTimeCompare([]byte(r.URL.Query().Get("session")), []byte(apiToken)) != 1 {
				http.Error(w, "Sitzung nicht gültig", http.StatusUnauthorized)
				return
			}
			http.SetCookie(w, &http.Cookie{Name: "PetTrackerSession", Value: apiToken, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode})
			http.Redirect(w, r, "/", http.StatusSeeOther)
			return
		}
		static.ServeHTTP(w, r)
	})
	if runtime.GOOS != "windows" {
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
	}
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
