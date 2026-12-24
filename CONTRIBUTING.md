# Mitmachen

Schön, dass du helfen möchtest! 🐾

* **Fehler oder Ideen:** Erstelle ein [Issue](../../issues/new/choose).
* **Code:** Forke das Repository, erstelle einen Branch und öffne einen Pull Request.

## Entwickeln

```bash
go run .                      # App starten (öffnet ein Fenster)
node tests/logic.test.js      # Rechenlogik testen
go vet ./... && go test ./... # Go-Teil prüfen
```

* Die Oberfläche liegt in `web/` (HTML/CSS/JavaScript ohne Build-Schritt), der Server in `main.go`/`update.go`.
* Texte stehen im Code auf Deutsch. Die englische Übersetzung kommt in `web/i18n-en.js` (Deutsch → Englisch).
* Die Rechenlogik (`web/logic.js`) hat keine Abhängigkeit zur Oberfläche und wird mit `tests/logic.test.js` geprüft – neue Rechenfunktionen bitte mit Test.
* Icon/Logo: `assets/` (`./assets/build-syso.sh <version>` erzeugt die Windows-Ressourcen).

## Versionen veröffentlichen

Siehe [docs/GITHUB-SETUP.md](docs/GITHUB-SETUP.md): Ein Tag wie `v1.2.0` pushen, den Rest macht GitHub Actions.
