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
