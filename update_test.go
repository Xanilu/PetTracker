package main

import "testing"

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
