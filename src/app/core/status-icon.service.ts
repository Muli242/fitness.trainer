import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';

const KEY = 'ft_status_icon', ID = 4711;

/**
 * App-Symbol in der Statusleiste von Android, solange die App im Hintergrund ist (eine stille, dauerhafte Benachrichtigung).
 * Kommt die App wieder nach vorn, verschwindet sie. Nur in der APK; im Browser passiert nichts. Abschaltbar in den Settings.
 */
@Injectable({ providedIn: 'root' })
export class StatusIconService {
  readonly native = Capacitor.isNativePlatform();
  readonly enabled = signal(this.read());
  private active = true;
  private seq = 0;

  constructor() {
    if (!this.native) return;
    App.addListener('appStateChange', s => { this.active = s.isActive; this.sync(); }).catch(() => { /* ignorieren */ });
    this.hide();                                    // Überbleibsel einer beendeten App wegräumen
    if (this.enabled()) this.ensurePermission();    // Android 13+: einmal nachfragen, solange die App vorn ist
  }
  set(on: boolean) {
    this.enabled.set(on);
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignorieren */ }
    if (this.native && on) this.ensurePermission();
    this.sync();
  }
  private read() { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } }

  private async ensurePermission(): Promise<boolean> {
    try {
      let p = await LocalNotifications.checkPermissions();
      if (p.display === 'prompt' || p.display === 'prompt-with-rationale') p = await LocalNotifications.requestPermissions();
      return p.display === 'granted';
    } catch { return false; }
  }
  private sync() {
    const n = ++this.seq;
    if (this.enabled() && !this.active) this.show(n); else this.hide();
  }
  private async show(n: number) {
    try {
      if (!(await this.ensurePermission()) || n !== this.seq) return;   // zwischenzeitlich wieder vorn → nichts anzeigen
      await LocalNotifications.schedule({ notifications: [{
        id: ID, title: 'Fitness Trainer', body: 'Läuft im Hintergrund – zum Öffnen tippen.', ongoing: true, autoCancel: false,
      }] });
      if (n !== this.seq) this.hide();
    } catch { /* ignorieren */ }
  }
  private async hide() {
    try { await LocalNotifications.cancel({ notifications: [{ id: ID }] }); } catch { /* ignorieren */ }
  }
}
