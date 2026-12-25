package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"
)

var repoRe = regexp.MustCompile(`^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`)

type release struct {
	Tag    string `json:"tag_name"`
	Name   string `json:"name"`
	Body   string `json:"body"`
	URL    string `json:"html_url"`
	Assets []struct {
		Name string `json:"name"`
		URL  string `json:"browser_download_url"`
		Size int64  `json:"size"`
	} `json:"assets"`
}

func apiBase() string {
	if b := os.Getenv("PETTRACKER_API_BASE"); b != "" { // nur für Tests
		return strings.TrimRight(b, "/")
	}
	return "https://api.github.com"
}

func assetName() string {
	n := fmt.Sprintf("PetTracker-%s-%s", runtime.GOOS, runtime.GOARCH)
	if runtime.GOOS == "windows" {
		n += ".exe"
	}
	return n
}

func semver(v string) [3]int {
	v = strings.TrimPrefix(strings.TrimSpace(v), "v")
	if i := strings.IndexAny(v, "-+"); i >= 0 {
		v = v[:i]
	}
	var out [3]int
	for i, p := range strings.SplitN(v, ".", 3) {
		out[i], _ = strconv.Atoi(p)
	}
	return out
}

func newer(latest, current string) bool {
	if current == "dev" || current == "" {
		return false
	}
	a, b := semver(latest), semver(current)
	for i := 0; i < 3; i++ {
		if a[i] != b[i] {
			return a[i] > b[i]
		}
	}
	return false
}

func pickRepo(r string) (string, error) {
	if repo != "" {
		return repo, nil
	}
	ok := repoRe.MatchString(r)
	for _, p := range strings.Split(r, "/") {
		if p == "." || p == ".." {
			ok = false
		}
	}
	if !ok {
		return "", errors.New("Kein gültiges GitHub-Repository (Format: besitzer/name)")
	}
	return r, nil
}

func fetchLatest(rp string) (*release, error) {
	req, _ := http.NewRequest("GET", apiBase()+"/repos/"+rp+"/releases/latest", nil)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "PetTracker/"+version)
	c := http.Client{Timeout: 12 * time.Second}
	resp, err := c.Do(req)
	if err != nil {
		return nil, errors.New("Keine Verbindung zu GitHub")
	}
	defer resp.Body.Close()
	if resp.StatusCode == 404 {
		return nil, errors.New("Noch kein Release im Repository gefunden")
	}
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("GitHub antwortet mit Status %d", resp.StatusCode)
	}
	var rel release
	if err := json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(&rel); err != nil {
		return nil, err
	}
	return &rel, nil
}

func findAssets(rel *release) (asset, sha string, size, shaSize int64) {
	if rel == nil {
		return
	}
	want := assetName()
	for _, a := range rel.Assets {
		if a.Name == want {
			asset, size = a.URL, a.Size
		}
		if a.Name == want+".sha256" {
			sha, shaSize = a.URL, a.Size
		}
	}
	return
}

func parseSHA256(text string) (string, error) {
	fields := strings.Fields(text)
	if len(fields) == 0 || len(fields[0]) != sha256.Size*2 {
		return "", errors.New("Prüfsummendatei ist leer oder ungültig – Update abgebrochen")
	}
	want := strings.ToLower(fields[0])
	if _, err := hex.DecodeString(want); err != nil {
		return "", errors.New("Prüfsummendatei ist ungültig – Update abgebrochen")
	}
	return want, nil
}

func hostOK(raw string) bool {
	if os.Getenv("PETTRACKER_API_BASE") != "" {
		return true
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" {
		return false
	}
	h := strings.ToLower(u.Hostname())
	return h == "github.com" || strings.HasSuffix(h, ".github.com") || strings.HasSuffix(h, ".githubusercontent.com")
}

func handleUpdateCheck(w http.ResponseWriter, r *http.Request) {
	if !method(w, r, http.MethodGet) {
		return
	}
	out := map[string]any{"current": version, "available": false}
	rp, err := pickRepo(r.URL.Query().Get("repo"))
	if err != nil {
		out["error"] = err.Error()
		jsonOut(w, out)
		return
	}
	rel, err := fetchLatest(rp)
	if err != nil {
		out["error"] = err.Error()
		jsonOut(w, out)
		return
	}
	asset, _, size, _ := findAssets(rel)
	out["latest"] = strings.TrimPrefix(rel.Tag, "v")
	out["notes"] = rel.Body
	out["pageUrl"] = rel.URL
	out["assetFound"] = asset != ""
	out["size"] = size
	out["available"] = newer(rel.Tag, version)
	out["repo"] = rp
	jsonOut(w, out)
}

func handleUpdateApply(w http.ResponseWriter, r *http.Request) {
	if !method(w, r, http.MethodPost) {
		return
	}
	var body struct{ Repo string }
	json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body)
	rp, err := pickRepo(body.Repo)
	if err == nil {
		err = doUpdate(rp)
	}
	if err != nil {
		w.WriteHeader(500)
		jsonOut(w, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	jsonOut(w, map[string]any{"ok": true})
	go func() {
		time.Sleep(900 * time.Millisecond)
		exec.Command(exePath, "--after-update").Start()
		time.Sleep(300 * time.Millisecond)
		os.Exit(0)
	}()
}

func download(rawURL, dest string, limit int64) error {
	if !hostOK(rawURL) {
		return errors.New("Download-Adresse nicht erlaubt")
	}
	req, err := http.NewRequest("GET", rawURL, nil)
	if err != nil {
		return errors.New("Download-Adresse ungültig")
	}
	req.Header.Set("User-Agent", "PetTracker/"+version)
	c := http.Client{Timeout: 5 * time.Minute}
	resp, err := c.Do(req)
	if err != nil {
		return errors.New("Download fehlgeschlagen")
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("Download fehlgeschlagen (Status %d)", resp.StatusCode)
	}
	f, err := os.OpenFile(dest, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
	if err != nil {
		return err
	}
	n, err := io.Copy(f, io.LimitReader(resp.Body, limit))
	f.Close()
	if err != nil || n < 100000 {
		os.Remove(dest)
		return errors.New("Download unvollständig")
	}
	return nil
}

func doUpdate(rp string) error {
	rel, err := fetchLatest(rp)
	if err != nil {
		return err
	}
	if !newer(rel.Tag, version) {
		return errors.New("Du hast schon die neueste Version")
	}
	asset, shaURL, _, shaSize := findAssets(rel)
	if asset == "" {
		return errors.New("Für dein System gibt es in diesem Release keine Datei (" + assetName() + ")")
	}
	if shaURL == "" {
		return errors.New("Prüfsummendatei fehlt – Update abgebrochen")
	}
	if shaSize <= 0 {
		return errors.New("Prüfsummendatei ist leer – Update abgebrochen")
	}
	checksumText, err := download2(shaURL)
	if err != nil {
		return err
	}
	want, err := parseSHA256(string(checksumText))
	if err != nil {
		return err
	}
	exe := exePath
	if exe == "" {
		return errors.New("Programmpfad unbekannt")
	}
	newPath, oldPath := exe+".new", exe+".old"
	if err := download(asset, newPath, 300<<20); err != nil {
		return err
	}
	f, err := os.Open(newPath)
	if err != nil {
		os.Remove(newPath)
		return fmt.Errorf("Update-Datei konnte nicht geprüft werden: %w", err)
	}
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		f.Close()
		os.Remove(newPath)
		return fmt.Errorf("Update-Datei konnte nicht geprüft werden: %w", err)
	}
	if err := f.Close(); err != nil {
		os.Remove(newPath)
		return fmt.Errorf("Update-Datei konnte nicht geschlossen werden: %w", err)
	}
	if hex.EncodeToString(h.Sum(nil)) != want {
		os.Remove(newPath)
		return errors.New("Prüfsumme stimmt nicht – Update abgebrochen")
	}
	os.Remove(oldPath)
	if err := os.Rename(exe, oldPath); err != nil {
		os.Remove(newPath)
		return errors.New("Programm konnte nicht ersetzt werden: " + err.Error())
	}
	if err := os.Rename(newPath, exe); err != nil {
		os.Rename(oldPath, exe)
		return errors.New("Programm konnte nicht ersetzt werden: " + err.Error())
	}
	return nil
}

func download2(rawURL string) ([]byte, error) {
	if !hostOK(rawURL) {
		return nil, errors.New("Download-Adresse nicht erlaubt")
	}
	req, err := http.NewRequest("GET", rawURL, nil)
	if err != nil {
		return nil, errors.New("Prüfsummen-Adresse ungültig")
	}
	req.Header.Set("User-Agent", "PetTracker/"+version)
	c := http.Client{Timeout: 30 * time.Second}
	resp, err := c.Do(req)
	if err != nil {
		return nil, errors.New("Prüfsumme konnte nicht geladen werden")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Prüfsumme konnte nicht geladen werden (Status %d)", resp.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 4096))
	if err != nil {
		return nil, errors.New("Prüfsummendatei konnte nicht gelesen werden")
	}
	if strings.TrimSpace(string(b)) == "" {
		return nil, errors.New("Prüfsummendatei ist leer – Update abgebrochen")
	}
	return b, nil
}

// Reste einer früheren Version aufräumen
func cleanupOld() {
	exe := exePath
	if exe == "" {
		return
	}
	go func() {
		for i := 0; i < 6; i++ {
			if os.Remove(exe+".old") == nil || !fileExists(exe+".old") {
				break
			}
			time.Sleep(3 * time.Second)
		}
		os.Remove(exe + ".new")
	}()
}

func fileExists(p string) bool { _, err := os.Stat(p); return err == nil }
