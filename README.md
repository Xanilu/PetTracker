<p align="center"><img src="assets/logo-256.png" width="120" alt="PetTracker-Logo"></p>
<h1 align="center">PetTracker</h1>
<p align="center"><b>Dein Spiel-Tracker für Adopt Me</b> – Sessions, Inventar, Eggs &amp; Events<br>
<a href="../../releases/latest">⬇ Download</a> · <a href="docs/GITHUB-SETUP.md">GitHub einrichten</a> · <a href="README.en.md">English</a></p>

Dein persönlicher Spiel-Tracker für **Adopt Me** (und jedes andere Spiel mit Geld, Pets und Events):
Sessions und Verdienst im Blick behalten, Inventar verwalten, Eggs & Boxen berechnen und Events ausreizen –
als kleines Programm für deinen PC, ohne Konto, ohne Cloud. Alle Daten bleiben bei dir.

![Übersicht](docs/screenshots/uebersicht.png)

## ✨ Funktionen

| | |
|---|---|
| 🎓 **Einrichtung & Profile** | Beim ersten Start fragt dich die App nach Name, Avatar, Sprache (Deutsch/English) und Ziel. Mehrere Profile mit Profilauswahl und optionaler PIN. |
| ⏱️ **Sessions & Geld** | Session starten, Käufe und Zwischenstände mit einem Klick eintragen, Ende speichern. Käufe werden automatisch aus dem Gewinn herausgerechnet. Chart pro Session (Wasserfall + Kurve), Tagessatz, € pro Stunde, beste Tageszeit. |
| 🎒 **Inventar** | Pets (Normal/Neon/Mega, Fly/Ride), Eggs, Tränke, Spielzeug und mehr. Eggs ausbrüten, **Neon- & Mega-Helfer** (4 → 1). |
| 🥚 **Eggs & Boxen** | Eggs/Boxen mit Preis und Drop-Chancen anlegen. Die App rechnet aus, wie viele du im Schnitt und mit z. B. 90 % Sicherheit brauchst, inklusive Wahrscheinlichkeits-Kurve. |
| 🎯 **Event ausreizen** | Ziele pro Pet (z. B. 21 = 1 Mega + 1 Neon + 1 normal), Kaufliste, Kosten, Planer: „Was schaffe ich bis zum Event-Ende bei X Stunden pro Tag?“ |
| 🤖 **Pip, dein Assistent** | Führt dich durch ein Tutorial, gibt Tipps, kommentiert deine Sessions und macht schlechte Witze. Lässt sich stummschalten. |
| 🚀 **Automatische Updates** | Die App prüft GitHub auf neue Versionen, fragt dich und aktualisiert sich selbst. Deine Daten bleiben erhalten. |

| | |
|---|---|
| ![Session](docs/screenshots/session-detail.png) | ![Eggs & Boxen](docs/screenshots/eggs-boxen.png) |
| ![Inventar](docs/screenshots/inventar.png) | ![Planer](docs/screenshots/planer.png) |

## 📥 Download & Start (Windows)

1. Öffne die [**Releases**](../../releases/latest) und lade **`PetTracker-windows-amd64.exe`** herunter.
2. Lege die Datei in einen eigenen Ordner (z. B. `Dokumente\PetTracker`) und starte sie per Doppelklick.
3. Windows zeigt beim ersten Mal evtl. „Der Computer wurde durch Windows geschützt“, weil das Programm nicht signiert ist.
   Klicke auf **Weitere Informationen → Trotzdem ausführen**. Den Quelltext kannst du hier jederzeit selbst prüfen.

Es öffnet sich ein eigenes App-Fenster (über Microsoft Edge oder Chrome, eines von beiden ist auf Windows 10/11 vorhanden).
Schließt du das Fenster, beendet sich das Programm von selbst.

Für Linux und macOS gibt es ebenfalls Dateien in den Releases (`PetTracker-linux-amd64`, `PetTracker-darwin-arm64`, …);
sie öffnen die App im Browser.

## 💾 Deine Daten

* Gespeichert wird in **`PetTracker-Daten.json`** – unter Windows in `%APPDATA%\PetTracker` (oder neben der exe, falls dort schon eine Datei liegt).
* Bei jedem Start legt die App automatisch ein Backup im Ordner `Backups` an (die letzten 20).
* In den **Einstellungen** kannst du den Ordner öffnen und Backups speichern oder laden.
* Es werden **keine Daten ins Internet gesendet**. Die einzige Verbindung ist die Update-Prüfung bei GitHub.

## 🚀 Updates

Die Release-Version kennt ihr eigenes Repository und prüft beim Start (höchstens alle 6 Stunden), ob es ein neues Release gibt.
Gibt es eins, zeigt die App die Neuerungen und fragt, ob sie aktualisieren soll. Dann:

1. lädt sie die neue Datei von GitHub und prüft die SHA-256-Prüfsumme,
2. benennt sich selbst um, speichert die neue Version an ihrer Stelle und startet neu,
3. löscht die alte Datei – **deine Daten bleiben unberührt**.

Manuell: **Einstellungen → Updates → Nach Updates suchen**.

## 🛠️ Selbst bauen

Voraussetzung: [Go](https://go.dev/dl/) 1.22 oder neuer.

```bash
go run .                                   # starten
go build -ldflags "-s -w -H=windowsgui" .  # Windows-exe (ohne Konsolenfenster)
node tests/logic.test.js                   # Logik-Tests
go test ./...                              # Go-Tests
```

Die Oberfläche liegt als reines HTML/CSS/JavaScript in [`web/`](web) und wird in die exe eingebettet. Sie funktioniert auch
ohne Programm: `web/index.html` im Browser öffnen (Daten dann im Browser, Backup über die Einstellungen).

## 📦 Neue Version veröffentlichen

```bash
git tag v1.2.0
git push origin v1.2.0
```

Der Workflow [`release.yml`](.github/workflows/release.yml) führt die Tests aus, baut alle Dateien (Windows, Linux, macOS),
erstellt Prüfsummen und legt ein GitHub-Release an. Alle installierten Apps bieten dann das Update an.
Wichtig: Die **Versionsnummer kommt aus dem Tag** und das **Repository wird automatisch eingebaut** – du musst nichts eintragen.

## 🌐 Webseite & Repository-Seite

Eine fertige Webseite mit Download-Button liegt in [`docs/`](docs) (GitHub Pages). Eine Schritt-für-Schritt-Anleitung für Repository,
Beschreibung, Topics, Vorschaubild und erstes Release steht in [`docs/GITHUB-SETUP.md`](docs/GITHUB-SETUP.md).

## 🤝 Mitmachen

Fehler, Ideen oder Verbesserungen? Erstelle gern ein Issue oder einen Pull Request – mehr dazu in [CONTRIBUTING.md](CONTRIBUTING.md).
Neue Sprachen: Texte stehen auf Deutsch im Code, Englisch ergänzt [`web/i18n-en.js`](web/i18n-en.js).

## 📄 Lizenz

[MIT](LICENSE). PetTracker ist ein Fan-Projekt und steht in keiner Verbindung zu Adopt Me oder Uplift Games.
