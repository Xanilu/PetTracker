# GitHub einrichten – Schritt für Schritt

Diese Anleitung bringt PetTracker auf GitHub, schaltet die Webseite ein und veröffentlicht die erste Version.
Du brauchst nur einen kostenlosen Account auf [github.com](https://github.com).

## 1. Repository anlegen

1. Oben rechts auf **＋ → New repository**.
2. **Repository name:** `PetTracker`
3. **Description** (zum Kopieren):
   `🐾 Spiel-Tracker für Adopt Me: Sessions, Inventar, Eggs & Events. Kostenlos, ohne Konto, als kleines Programm für Windows, Linux und macOS.`
4. **Public** auswählen. Alles andere (README, .gitignore, License) **nicht** ankreuzen – das ist schon im Projekt.
5. **Create repository**.

## 2. Dateien hochladen

**Einfachster Weg (im Browser):**
1. Die Zip-Datei entpacken. Im Ordner `PetTracker` liegen `README.md`, `main.go`, der Ordner `web` usw.
2. Auf der leeren Repository-Seite auf **uploading an existing file** klicken.
3. **Alle Dateien und Ordner aus dem entpackten Ordner** (nicht den Ordner selbst) ins Browserfenster ziehen. Wichtig: auch der Ordner `.github` muss dabei sein.
4. Unten **Commit changes** klicken.

**Alternative:** Mit [GitHub Desktop](https://desktop.github.com) das Repository klonen, die Dateien hineinkopieren und committen/pushen.

## 3. Repository-Seite einrichten

Auf der Startseite des Repositorys neben „About“ auf das **⚙️** klicken:

* **Description:** wie oben
* **Website:** `https://DEIN-NAME.github.io/PetTracker/` (siehe Schritt 4)
* **Topics:** `adopt-me`, `roblox`, `tracker`, `pet-tracker`, `inventory-manager`, `session-tracker`, `desktop-app`, `windows`, `golang`, `javascript`

**Vorschaubild für Links** (Discord, WhatsApp, Google …): *Settings → General → Social preview → Upload an image* und
`docs/social-preview.png` auswählen (1280×640).

## 4. Webseite einschalten (GitHub Pages)

*Settings → Pages* → bei **Build and deployment** → **Source: Deploy from a branch** →
**Branch: `main`**, Ordner **`/docs`** → **Save**.

Nach ein bis zwei Minuten ist die Seite unter `https://DEIN-NAME.github.io/PetTracker/` erreichbar. Der Download-Button findet automatisch
die neueste Version.

## 5. Erste Version veröffentlichen

Der Workflow baut die Programme und legt das Release an, sobald du eine Versionsnummer („Tag“) erstellst.

**Im Browser:** *Releases → Draft a new release → Choose a tag →* `v1.3.0` eintippen → **Create new tag** → **Publish release**.
(Der Workflow hängt dann die Dateien selbst an. Das Release darf dafür bei der Erstellung leer sein.)

**Mit Git:**
```bash
git tag v1.3.0
git push origin v1.3.0
```

Danach unter **Actions** zuschauen: Der Lauf „Release“ dauert etwa 2 bis 3 Minuten. Fertig ist er, wenn unter **Releases** die Dateien

* `PetTracker-windows-amd64.exe`
* `PetTracker-linux-amd64`
* `PetTracker-darwin-amd64` / `PetTracker-darwin-arm64`
* jeweils mit einer `.sha256`-Datei

stehen.

> Falls der Lauf bei „Release erstellen“ mit einem Berechtigungsfehler endet: *Settings → Actions → General → Workflow permissions →
> „Read and write permissions“* aktivieren und den Lauf erneut starten (Actions → Lauf → Re-run).

## 6. Update-Funktion testen

1. `PetTracker-windows-amd64.exe` aus dem Release starten – diese Datei kennt dein Repository automatisch.
2. Eine neue Version veröffentlichen: im Code etwas ändern (oder nur den `CHANGELOG.md` ergänzen), committen und `v1.3.1` taggen.
3. In der laufenden alten App unter **Einstellungen → Updates → Nach Updates suchen** klicken (oder einfach neu starten): Die App zeigt die Neuerungen und fragt, ob sie aktualisieren soll.

Eine lokal selbst gebaute exe kennt dein Repository nicht. Dort kannst du es unter *Einstellungen → Updates* als `DEIN-NAME/PetTracker` eintragen.

## 7. Regelmäßig

* **Neue Version:** Änderungen committen, neue Nummer taggen (`v1.3.1`), pushen. Alle installierten Apps bieten das Update an.
* **Release-Notizen:** GitHub erzeugt sie automatisch aus den Änderungen (siehe `.github/release.yml`). Die App zeigt sie im Update-Fenster.
* **Icon/Logo ändern:** `assets/logo.svg` bearbeiten, daraus `assets/icon.ico` erzeugen und `./assets/build-syso.sh <version>` ausführen.
