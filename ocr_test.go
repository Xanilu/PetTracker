package main

import "testing"

func TestParseBucksOCR(t *testing.T) {
	tests := []struct {
		name string
		text string
		want int64
	}{
		{name: "comma grouped", text: "Bucks 12,345", want: 12345},
		{name: "space grouped", text: "B$ 1 234", want: 1234},
		{name: "period grouped", text: "850", want: 850},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, err := parseBucksOCR(test.text)
			if err != nil {
				t.Fatalf("parseBucksOCR() error = %v", err)
			}
			if got != test.want {
				t.Fatalf("parseBucksOCR() = %d, want %d", got, test.want)
			}
		})
	}
	if _, err := parseBucksOCR("kein Wert"); err == nil {
		t.Fatal("parseBucksOCR() accepted text without a number")
	}
}

func TestValidateOCRRect(t *testing.T) {
	if err := validateOCRRect(ocrRect{X: 20, Y: 10, Width: 240, Height: 60}); err != nil {
		t.Fatalf("valid OCR rectangle rejected: %v", err)
	}
	for _, rect := range []ocrRect{
		{X: -1, Y: 0, Width: 240, Height: 60},
		{X: 0, Y: 0, Width: 15, Height: 60},
		{X: 0, Y: 0, Width: 2000, Height: 1000},
	} {
		if err := validateOCRRect(rect); err == nil {
			t.Fatalf("invalid OCR rectangle accepted: %+v", rect)
		}
	}
}

func TestAllowedFandomImage(t *testing.T) {
	valid := "https://static.wikia.nocookie.net/adoptme/images/1/1e/Butterfly_AM.png/revision/latest/scale-to-width-down/144"
	if _, err := allowedFandomImage(valid); err != nil {
		t.Fatalf("valid Fandom image rejected: %v", err)
	}
	for _, rawURL := range []string{
		"http://static.wikia.nocookie.net/adoptme/images/a.png",
		"https://static.wikia.nocookie.net.evil.example/adoptme/images/a.png",
		"https://example.com/adoptme/images/a.png",
		"https://static.wikia.nocookie.net/other/images/a.png",
		"https://static.wikia.nocookie.net/adoptme/images/../private",
	} {
		if _, err := allowedFandomImage(rawURL); err == nil {
			t.Errorf("allowedFandomImage(%q) unexpectedly succeeded", rawURL)
		}
	}
}
