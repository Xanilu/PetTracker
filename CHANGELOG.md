# Changelog

## v1.4.5 — 2026-12-26
- Übersicht und Top-Bar können zwischen Bucks und der Währung des aktiven Events wechseln; Geldverlauf, Kaufvorschläge und Planer verwenden die dazugehörigen Daten.
- Event-Boxen aus Presets erscheinen in „Eggs & Boxen“ inklusive ihrer Pet-Drops und Wahrscheinlichkeitsberechnung.
- Der Planer berechnet Event-Ziele und Farmzeit anhand des Einkommens in der Event-Währung.

## v1.4.2 — 2026-12-26
- Das Event-Enddatum stammt jetzt aus dem aktiven Event; die Übersicht zeigt Countdown und Enddatum und führt direkt zum Events-Tab.
- Event-Pets werden nicht mehr in die normalen Bucks-Ziele und Kaufempfehlungen der Übersicht eingerechnet.

## v1.4.0
- Events lassen sich parallel verwalten, archivieren und mit getrennten Währungen, Kontoständen, Zielen und Fortschritten planen.
- Offizielle Event-Presets werden direkt aus dem Repository synchronisiert; Updates ergänzen neue Inhalte, ohne Käufe, Ziele oder Profilfortschritt zu verlieren.
- Eigene Events unterstützen validierten JSON-Import und -Export, Checklisten für einmalige Belohnungen und Minigame-Verdienste pro Minute.
- Der Christmas-2026-Preset enthält Pets, Preise, Seltenheiten, Snow-Globe-Box-Drops und Event-Enddatum.
- OCR-Kontostände und Deltas werden pro Währung und Profil getrennt; manuelle Käufe werden auch bei nachträglicher Erfassung mit OCR-Abzügen abgeglichen.
- OCR-/Datendatei-Recovery und Cache-Verarbeitung wurden stabilisiert; Windows-OCR nutzt ein 10-Sekunden-Timeout.

## v1.3.1 — 2026-12-26
- OCR erkennt gruppierte Zahlen zuverlässig und erfasst manuelle Käufe nicht doppelt.
- Beschädigte Datendateien werden klar gemeldet und können aus dem letzten gültigen Backup wiederhergestellt werden; Backup-Importe werden validiert und migriert.
- Windows-OCR, Bildcache und lokale API-Endpunkte sind besser abgesichert; der Bildcache ist auf 150 MB begrenzt.
- Die Datenablage bleibt auch bei langen Sitzungen verfügbar; Windows beendet sich beim Schließen des WebView-Fensters ohne Ping-Watchdog.

## v1.3.0 — 2026-12-25
- Das Inventar bietet dunkle Suchfelder, Filtertabs für alle 834 Pets und 43 Eggs sowie Seltenheit und Wachstums-Alter für Pets; Neon- und Mega-Pets erhalten animierte Highlights.
- Adopt-Me-Fandom-Bilder werden über einen validierten, streng begrenzten lokalen Cache ausgeliefert; fehlerhafte Bilder erhalten im Inventar und Katalog ein Emoji-Fallback.
- Das rahmenlose Always-on-Top-Mini-HUD ist frei verschiebbar, hat einen gut sichtbaren Vergrößern-Button und zeigt Pips Sprechblase innerhalb der Fensterfläche.
- Die optionale Windows-OCR verarbeitet Bucks- und Gingerbread-Banner mit 3×-Skalierung und hohem Kontrast, zeigt eine Live-Vorschau und bucht stabile Werte als Zwischenstände bzw. generische Käufe. Sie greift nicht auf Roblox-Speicher zu; die Vereinbarkeit mit Roblox-Regeln wird nicht garantiert.

## v1.2.0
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
