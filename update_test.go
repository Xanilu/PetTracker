package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestNewer(t *testing.T) {
	cases := []struct {
		latest, current string
		want            bool
	}{
		{"v1.2.0", "1.1.0", true}, {"1.1.0", "1.1.0", false}, {"v1.0.9", "1.1.0", false},
		{"2.0.0", "1.9.9", true}, {"1.10.0", "1.9.0", true}, {"v1.2.0", "dev", false}, {"1.2.0-beta", "1.1.0", true},
	}
	for _, c := range cases {
		if got := newer(c.latest, c.current); got != c.want {
			t.Errorf("newer(%q,%q)=%v, erwartet %v", c.latest, c.current, got, c.want)
		}
	}
}

func TestRepoValidation(t *testing.T) {
	repo = ""
	for _, ok := range []string{"besitzer/PetTracker", "a-b/c_d.e"} {
		if _, err := pickRepo(ok); err != nil {
			t.Errorf("%q sollte gültig sein", ok)
		}
	}
	for _, bad := range []string{"", "../evil", "a/b/c", "nur-name", "a b/c"} {
		if _, err := pickRepo(bad); err == nil {
			t.Errorf("%q sollte ungültig sein", bad)
		}
	}
}

func TestDoUpdateRejectsMissingOrEmptyChecksumBeforeBinary(t *testing.T) {
	oldVersion := version
	version = "1.0.0"
	t.Cleanup(func() { version = oldVersion })
	for _, tc := range []struct {
		name          string
		includeSHA    bool
		shaSize       int64
		shaContent    string
		wantErrorText string
	}{
		{"missing checksum asset", false, 0, "", "fehlt"},
		{"empty checksum asset", true, 0, "", "leer"},
		{"empty checksum response", true, 1, "", "leer"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var server *httptest.Server
			server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				switch r.URL.Path {
				case "/repos/owner/repo/releases/latest":
					assets := []map[string]any{{"name": assetName(), "browser_download_url": server.URL + "/binary", "size": 100000}}
					if tc.includeSHA {
						assets = append(assets, map[string]any{"name": assetName() + ".sha256", "browser_download_url": server.URL + "/checksum", "size": tc.shaSize})
					}
					json.NewEncoder(w).Encode(map[string]any{"tag_name": "v2.0.0", "assets": assets})
				case "/checksum":
					w.Write([]byte(tc.shaContent))
				case "/binary":
					http.Error(w, "unexpected binary request", http.StatusInternalServerError)
				default:
					http.NotFound(w, r)
				}
			}))
			defer server.Close()
			t.Setenv("PETTRACKER_API_BASE", server.URL)

			err := doUpdate("owner/repo")
			if err == nil || !strings.Contains(err.Error(), tc.wantErrorText) {
				t.Fatalf("got error %v, want one containing %q", err, tc.wantErrorText)
			}
		})
	}
}

func TestHostCheck(t *testing.T) {
	if !hostOK("https://github.com/x/y/releases/download/v1/a.exe") || !hostOK("https://objects.githubusercontent.com/a") {
		t.Error("GitHub-Hosts müssen erlaubt sein")
	}
	for _, bad := range []string{"http://github.com/a", "https://evil.com/github.com", "https://github.com.evil.com/a"} {
		if hostOK(bad) {
			t.Errorf("%q darf nicht erlaubt sein", bad)
		}
	}
}

func TestParseSHA256(t *testing.T) {
	want := strings.Repeat("a", 64)
	if got, err := parseSHA256(want + "  PetTracker.exe\n"); err != nil || got != want {
		t.Fatalf("valid checksum: got %q, err %v", got, err)
	}
	for _, input := range []string{"", "\n", "abc", strings.Repeat("z", 64)} {
		if _, err := parseSHA256(input); err == nil {
			t.Errorf("parseSHA256(%q) should reject invalid input", input)
		}
	}
}

func TestProtectAPIRequiresSessionAndSameOrigin(t *testing.T) {
	apiToken = strings.Repeat("a", 64)
	h := protectAPI(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	for _, tc := range []struct {
		name, cookie, origin string
		want                 int
	}{
		{"missing session", "", "", http.StatusUnauthorized},
		{"valid session", apiToken, "http://127.0.0.1:47831", http.StatusNoContent},
		{"foreign origin", apiToken, "https://attacker.example", http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:47831/api/info", nil)
			if tc.cookie != "" {
				r.AddCookie(&http.Cookie{Name: "PetTrackerSession", Value: tc.cookie})
			}
			if tc.origin != "" {
				r.Header.Set("Origin", tc.origin)
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != tc.want {
				t.Fatalf("got status %d, want %d", w.Code, tc.want)
			}
		})
	}
}

func TestRequireLocalPost(t *testing.T) {
	apiToken = strings.Repeat("a", 64)
	h := requireLocalPost(protectAPI(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})))
	for _, tc := range []struct {
		name, method, host, origin, cookie string
		want                               int
	}{
		{"get rejected", http.MethodGet, "127.0.0.1:47831", "http://127.0.0.1:47831", apiToken, http.StatusMethodNotAllowed},
		{"missing origin", http.MethodPost, "127.0.0.1:47831", "", apiToken, http.StatusForbidden},
		{"foreign origin", http.MethodPost, "127.0.0.1:47831", "https://attacker.example", apiToken, http.StatusForbidden},
		{"secure scheme rejected", http.MethodPost, "127.0.0.1:47831", "https://127.0.0.1:47831", apiToken, http.StatusForbidden},
		{"origin path rejected", http.MethodPost, "127.0.0.1:47831", "http://127.0.0.1:47831/", apiToken, http.StatusForbidden},
		{"non-loopback origin", http.MethodPost, "example.com:47831", "http://example.com:47831", apiToken, http.StatusForbidden},
		{"missing session", http.MethodPost, "127.0.0.1:47831", "http://127.0.0.1:47831", "", http.StatusUnauthorized},
		{"valid local post", http.MethodPost, "127.0.0.1:47831", "http://127.0.0.1:47831", apiToken, http.StatusNoContent},
		{"valid localhost post", http.MethodPost, "localhost:47831", "http://localhost:47831", apiToken, http.StatusNoContent},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest(tc.method, "http://"+tc.host+"/api/open-folder", nil)
			if tc.origin != "" {
				r.Header.Set("Origin", tc.origin)
			}
			if tc.cookie != "" {
				r.AddCookie(&http.Cookie{Name: "PetTrackerSession", Value: tc.cookie})
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != tc.want {
				t.Fatalf("got status %d, want %d", w.Code, tc.want)
			}
		})
	}
}
