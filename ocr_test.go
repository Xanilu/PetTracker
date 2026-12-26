package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/png"
	"testing"
)

var _ func(ocrRect) (int64, string, error) = readScreenBucks

func TestParseOCRCaptureWithPowerShellCLIXML(t *testing.T) {
	var encodedPNG bytes.Buffer
	if err := png.Encode(&encodedPNG, image.NewRGBA(image.Rect(0, 0, 1, 1))); err != nil {
		t.Fatalf("encode test PNG: %v", err)
	}
	capture := ocrCaptureOutput{
		Text:    base64.StdEncoding.EncodeToString([]byte("Gingerbread 3,932,404")),
		Preview: base64.StdEncoding.EncodeToString(encodedPNG.Bytes()),
	}
	output, err := json.Marshal(capture)
	if err != nil {
		t.Fatalf("encode OCR capture: %v", err)
	}
	output = append([]byte("#< CLIXML\r\n"), output...)
	value, preview, err := parseOCRCapture(output)
	if err != nil {
		t.Fatalf("parseOCRCapture() error = %v", err)
	}
	if value != 3932404 {
		t.Fatalf("parseOCRCapture() value = %d, want 3932404", value)
	}
	if preview != capture.Preview {
		t.Fatal("parseOCRCapture() changed the preview image")
	}
}

func TestParseOCRCaptureRejectsInvalidPreview(t *testing.T) {
	output, err := json.Marshal(ocrCaptureOutput{
		Text:    base64.StdEncoding.EncodeToString([]byte("2,004")),
		Preview: base64.StdEncoding.EncodeToString([]byte("not a PNG")),
	})
	if err != nil {
		t.Fatalf("encode OCR capture: %v", err)
	}
	if _, _, err := parseOCRCapture(output); err == nil {
		t.Fatal("parseOCRCapture() accepted an invalid preview image")
	}
}

func TestParseBucksOCR(t *testing.T) {
	tests := []struct {
		name string
		text string
		want int64
	}{
		{name: "comma grouped", text: "Bucks 12,345", want: 12345},
		{name: "space grouped", text: "B$ 1 234", want: 1234},
		{name: "period grouped", text: "850", want: 850},
		{name: "first OCR number block", text: "12,345 3", want: 12345},
		{name: "longest OCR number block", text: "3 12,345", want: 12345},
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

func TestValidImagePayload(t *testing.T) {
	var encoded bytes.Buffer
	if err := png.Encode(&encoded, image.NewRGBA(image.Rect(0, 0, 1, 1))); err != nil {
		t.Fatalf("encode test PNG: %v", err)
	}
	validPNG := append(encoded.Bytes(), make([]byte, 101-encoded.Len())...)
	if !validImagePayload("image/png", validPNG) {
		t.Fatal("valid PNG payload was rejected")
	}
	for name, payload := range map[string]struct {
		mediaType string
		data      []byte
	}{
		"short image": {mediaType: "image/png", data: validPNG[:100]},
		"html body":   {mediaType: "image/png", data: bytes.Repeat([]byte("<html>"), 20)},
		"wrong type":  {mediaType: "image/jpeg", data: validPNG},
	} {
		t.Run(name, func(t *testing.T) {
			if validImagePayload(payload.mediaType, payload.data) {
				t.Fatalf("invalid image payload accepted: %s", name)
			}
		})
	}
}
