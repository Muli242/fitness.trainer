#!/usr/bin/env python3
"""Passt das mit `npx cap add android` erzeugte Android-Projekt an.

Der Ordner android/ wird bei jedem Build neu erzeugt – Änderungen gehören deshalb in dieses Skript, nicht in android/ selbst.
Aufruf (aus dem Projektordner, nach `cap add android`, vor `cap sync`): python3 scripts/prepare-android.py

Was passiert:
  1. MainActivity: Pinch-Zoom in der WebView einschalten (ohne +/- Knöpfe)
  2. Berechtigungen: VIBRATE (Vibration beim Signalton), WAKE_LOCK (Bildschirm anlassen im Timer), POST_NOTIFICATIONS (Statusleisten-Symbol)
  3. Version: versionName aus src/app/core/app-info.ts, versionCode aus GITHUB_RUN_NUMBER bzw. Zeitstempel
  4. Feste Debug-Signatur (scripts/debug.keystore), damit neue APKs über die alte installiert werden können
  5. Startbild: einfarbig dunkel (die App zeigt danach ihren eigenen Splash) statt Capacitor-Logo
  6. Status-/Navigationsleiste: Plugin „ThemeBars“ (Farbe + Symbolfarbe je Design, Aufruf in src/app/core/system-bars.ts)
  7. Statusleisten-Symbol der Benachrichtigung (Hantel als Vektor, res/drawable/ic_stat_ft.xml)
  8. Symbole: App-Icon aus public/icons (benötigt Pillow, sonst Standard-Symbol)
"""
import os, pathlib, re, sys, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
AND = ROOT / 'android'
BG = '#0f172a'


def read(p): return pathlib.Path(p).read_text(encoding='utf-8')
def write(p, s): pathlib.Path(p).write_text(s, encoding='utf-8')
def die(msg): sys.exit(f'prepare-android: {msg}')


if not AND.is_dir(): die('Ordner android/ fehlt – zuerst `npx cap add android` ausführen.')
app_id = re.search(r"appId:\s*'([^']+)'", read(ROOT / 'capacitor.config.ts')).group(1)

# 1) MainActivity mit Zoom
java_dir = AND / 'app/src/main/java' / pathlib.Path(*app_id.split('.'))
java_dir.mkdir(parents=True, exist_ok=True)
write(java_dir / 'MainActivity.java', f'''package {app_id};

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
  @Override
  public void onCreate(Bundle savedInstanceState) {{
    registerPlugin(ThemeBarsPlugin.class);   // Status-/Navigationsleiste einfärben
    super.onCreate(savedInstanceState);
    startService(new Intent(this, TaskCleanupService.class));   // räumt die Statusleisten-Meldung auf, wenn die App weggewischt wird
  }}

  @Override
  public void onDestroy() {{
    if (isFinishing()) {{   // App wirklich beendet (nicht nur im Hintergrund)
      ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).cancel(TaskCleanupService.NOTIFICATION_ID);
    }}
    super.onDestroy();
  }}

  @Override
  public void onStart() {{
    super.onStart();
    // Pinch-Zoom wie im Browser: aufziehen, lesen, wieder zusammenziehen
    WebSettings s = getBridge().getWebView().getSettings();
    s.setSupportZoom(true);
    s.setBuiltInZoomControls(true);
    s.setDisplayZoomControls(false);   // keine +/- Knöpfe, nur die Geste
  }}
}}
''')

# Dienst: entfernt die Statusleisten-Meldung, sobald die App aus der Übersicht weggewischt wird (id wie in status-icon.service.ts)
write(java_dir / 'TaskCleanupService.java', f'''package {app_id};

import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;

public class TaskCleanupService extends Service {{
  public static final int NOTIFICATION_ID = 4711;

  @Override
  public IBinder onBind(Intent intent) {{ return null; }}

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {{ return START_NOT_STICKY; }}

  @Override
  public void onTaskRemoved(Intent rootIntent) {{
    ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).cancel(NOTIFICATION_ID);
    stopSelf();
    super.onTaskRemoved(rootIntent);
  }}
}}
''')

# Plugin: Farbe der Status- und Navigationsleiste + passende Symbolfarbe
write(java_dir / 'ThemeBarsPlugin.java', f'''package {app_id};

import android.graphics.Color;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ThemeBars")
public class ThemeBarsPlugin extends Plugin {{
  @PluginMethod
  public void set(final PluginCall call) {{
    final String color = call.getString("color", "{BG}");
    final boolean light = Boolean.TRUE.equals(call.getBoolean("light", false));   // heller Hintergrund → dunkle Symbole
    getActivity().runOnUiThread(new Runnable() {{
      @Override
      public void run() {{
        try {{
          Window w = getActivity().getWindow();
          int c = Color.parseColor(color);
          w.setStatusBarColor(c);
          w.setNavigationBarColor(c);
          WindowInsetsControllerCompat ctl = WindowCompat.getInsetsController(w, w.getDecorView());
          ctl.setAppearanceLightStatusBars(light);
          ctl.setAppearanceLightNavigationBars(light);
          call.resolve();
        }} catch (Exception e) {{
          call.reject(e.getMessage());
        }}
      }}
    }});
  }}
}}
''')

# 2) Berechtigungen
mf = AND / 'app/src/main/AndroidManifest.xml'
m = read(mf)
perm = '<uses-permission android:name="android.permission.INTERNET" />'
extra = ''.join(f'\n    <uses-permission android:name="android.permission.{p}" />' for p in ('VIBRATE', 'WAKE_LOCK', 'POST_NOTIFICATIONS') if p not in m)
if perm in m and extra: m = m.replace(perm, perm + extra)
svc = '<service android:name=".TaskCleanupService" android:exported="false" android:stopWithTask="false" />'
if 'TaskCleanupService' not in m: m = m.replace('</application>', f'    {svc}\n    </application>')
write(mf, m)

# 3) Version + 4) feste Debug-Signatur
gr = AND / 'app/build.gradle'
g = read(gr)
ver = re.search(r"APP_VERSION\s*=\s*'([^']*)'", read(ROOT / 'src/app/core/app-info.ts'))
name = (ver.group(1) if ver else '1.0').replace('"', '')
code = int(os.environ.get('GITHUB_RUN_NUMBER') or time.time() // 60)   # steigt mit jedem Build
g = re.sub(r'versionCode\s+\d+', f'versionCode {code}', g, count=1)
g = re.sub(r'versionName\s+"[^"]*"', f'versionName "{name}"', g, count=1)
ks = ROOT / 'scripts/debug.keystore'
if ks.exists() and 'ft-debug-signing' not in g:
    g = re.sub(r'^android \{', '''android {
    // ft-debug-signing: feste Signatur, sonst lässt sich ein neuer Build nicht über den alten installieren
    signingConfigs {
        debug {
            storeFile file('../../scripts/debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }''', g, count=1, flags=re.M)
write(gr, g)

# 5) Startbild einfarbig
res = AND / 'app/src/main/res'
(res / 'values').mkdir(parents=True, exist_ok=True)
write(res / 'values/ft_colors.xml', f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ft_bg">{BG}</color>\n</resources>\n')
st = res / 'values/styles.xml'
if st.exists():
    x = read(st).replace('@drawable/splash', '@color/ft_bg')
    x = re.sub(r'(<style name="AppTheme\.NoActionBar"[^>]*>)', r'\1\n        <item name="android:statusBarColor">@color/ft_bg</item>\n        <item name="android:navigationBarColor">@color/ft_bg</item>', x, count=1)
    write(st, x)

# 7) Kleines Symbol für die Statusleiste: einfarbig weiß auf transparent (Android färbt es selbst)
(res / 'drawable').mkdir(parents=True, exist_ok=True)
write(res / 'drawable/ic_stat_ft.xml', '''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#FFFFFF" android:pathData="M7,11h10v2H7zM5,7h2v10H5zM2.5,9h2v6h-2zM17,7h2v10h-2zM19.5,9h2v6h-2z"/>
</vector>
''')

# 8) Symbole
try:
    from PIL import Image
    icons = ROOT / 'public/icons'
    legacy, fg = Image.open(icons / 'icon-512.png').convert('RGBA'), Image.open(icons / 'icon-maskable-512.png').convert('RGBA')
    for dens, px, fpx in (('mdpi', 48, 108), ('hdpi', 72, 162), ('xhdpi', 96, 216), ('xxhdpi', 144, 324), ('xxxhdpi', 192, 432)):
        d = res / f'mipmap-{dens}'
        if not d.is_dir(): continue
        legacy.resize((px, px), Image.LANCZOS).save(d / 'ic_launcher.png')
        legacy.resize((px, px), Image.LANCZOS).save(d / 'ic_launcher_round.png')
        fg.resize((fpx, fpx), Image.LANCZOS).save(d / 'ic_launcher_foreground.png')
    bgx = res / 'values/ic_launcher_background.xml'
    if bgx.exists(): write(bgx, re.sub(r'#[0-9A-Fa-f]{6,8}', BG, read(bgx)))
except Exception as e:  # noqa: BLE001
    print(f'prepare-android: Icons übersprungen ({e})')

print(f'prepare-android: fertig – {app_id}, Version {name} ({code})')
