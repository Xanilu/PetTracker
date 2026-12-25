# Changelog

## v1.2.0 — 2026-12-25
- Windows startet jetzt in einem eigenständigen Edge-WebView2-Fenster; bei fehlender Runtime erscheint eine Fehlermeldung statt eines externen Browserstarts.
- `/api/open-folder` akzeptiert nur POST-Anfragen mit lokaler Origin-Prüfung; Fehler beim Öffnen des Ordners werden gemeldet.
- Pip spielt seine Onboarding-Hinweise pro Schritt nur einmal ab und blendet die Sprechblase bei weiteren Optionsklicks aus.
- Das Inventar bietet den vollständigen Adopt-Me-Katalog von Fandom (834 Pets und 43 Eggs) als durchsuchbares Vorschaubild-Grid; ausgewählte Bilder bleiben auch beim Zusammenführen mit vorhandenen Items erhalten.
- Updates werden vor dem Binärdownload abgebrochen, wenn die SHA-256-Datei fehlt oder leer ist; fehlerhafte Prüfsummen-Dateien lösen keinen Panic aus.
- Download-Links in der englischen README verweisen direkt auf GitHub.

## 1.1.0
- Einrichtung beim ersten Start: Name, Avatar, Farbe, Sprache (Deutsch/English) und Ziele (Sessions & Geld, Inventar & Eggs, Event ausreizen)
- Profilauswahl beim Start, optional mit PIN
- Neues Inventar mit Kategorien, Pets (Normal/Neon/Mega), Eggs ausbrüten und Neon-/Mega-Helfer
- Eggs und Boxen frei anlegbar (Preis, Drop-Chancen), Rechner mit Wahrscheinlichkeiten
- Pip, der Assistent: Tutorial, Tipps, Sprüche, Konfetti
- Update-Prüfung über GitHub Releases: Die App fragt, lädt, ersetzt sich selbst und behält deine Daten
- Neues Logo und Icon für die exe (mit Versionsinfo), Webseite für GitHub Pages
- Fix: Käufe genau zwischen zwei Sessions wurden doppelt gezählt

## 1.0.0
- Erste Version: Sessions, Geld-Verlauf, Pets-Ziele, Boxen-Rechner, Planer, Statistik
