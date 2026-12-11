# Fitness Trainer (Angular 18 PWA)
    npm install
    npm start                             # Entwicklung (Service Worker aus)
    npm run build && npm run serve:prod   # PWA-Test auf http://localhost:8080
Übungen: public/assets/exercises.json (wird beim Start geladen). Workouts & Notizen: localStorage.
Installation auf Handy/Tablet setzt Auslieferung per HTTPS voraus.

## Veröffentlichen (GitHub Pages)
1. Repository auf GitHub anlegen (öffentlich), Projekt pushen (Branch `main`), `package-lock.json` mit committen.
2. Repository → Settings → Pages → Source: **GitHub Actions**.
3. Jeder Push auf `main` startet `.github/workflows/deploy.yml`; die App liegt dann unter `https://<user>.github.io/<repo>/`.

## Designs

Vier Designs (Settings → Design): Dojo Dunkel, Trainingsplan, Hell & Blau, Wald Dunkel. Aufbau und Variablen wie im Karate-Do Trainer
(`--bg-color`, `--card-bg`, `--accent-color`, `--accent-fill` für Flächen mit weißer Schrift, `--accent-glow` …). Neues Design:
1. Block `:root[data-theme='<id>']` in `src/styles.css`
2. Eintrag in `THEMES` in `src/app/core/theme.service.ts` (Name, Vorschaufarben, Statusleistenfarbe)
3. ID im Start-Skript in `src/index.html` ergänzen
Regeln: keine festen Farben in Komponenten, Textfarben mit mindestens 4,5 : 1 Kontrast.

## Signaltöne

Settings → Signaltöne: eigener Ton je Ereignis (Übungsbeginn, Halbzeit, Runde beendet, Pause beginnt, Workout beendet, Countdown zum Übungs- bzw. Pausenende mit 0–5 Sekunden, Training beendet). Alle Töne werden per WebAudio erzeugt (`core/sound.service.ts`). Die Einstellungen lassen sich über „Daten“ mit exportieren und importieren.

## Android-APK (Capacitor)

Dieselbe App läuft zusätzlich als APK (Capacitor-Hülle, `capacitor.config.ts`, App-ID `de.muli242.fitnesstrainer`).
- **Auf GitHub:** Actions → „Android APK bauen“ → Run workflow. Die APK liegt danach als Artefakt `fitness-trainer-apk` am Lauf.
- **Lokal:** `npm install`, `npm run build`, `npx cap add android`, `python scripts/prepare-android.py`, `npx cap sync android`, dann in Android Studio öffnen oder `cd android && gradlew assembleDebug`.
- `android/` wird bei jedem Build neu erzeugt (nicht eingecheckt). Anpassungen gehören in `scripts/prepare-android.py` (Pinch-Zoom der WebView, Berechtigungen Vibration/Wach bleiben, Versionsnummer aus `app-info.ts`, feste Debug-Signatur `scripts/debug.keystore`, Startbild, Icons).
- Die APK hat eigenen Speicher: Daten aus der PWA über *Daten → Exportieren* sichern und in der APK *Importieren*. Export in der APK öffnet das Teilen-Menü (in „Dateien“/Drive speichern).
- In der APK ist der Service Worker aus; Updates kommen durch eine neue APK (Versionsnummer in `src/app/core/app-info.ts` hochzählen).
