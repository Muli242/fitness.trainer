import { Injectable, computed, signal } from '@angular/core';
import { AppLauncher } from '@capacitor/app-launcher';
import { Capacitor } from '@capacitor/core';
import { APP_BUILD, APP_REPO } from './app-info';

export interface UpdateInfo { version: string; build: number; url: string; }
const SKIP = 'ft_update_skip';

/** Sucht in den GitHub-Releases nach einer neueren APK (nur in der APK; Tags heißen v1.<Build>) */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  readonly native = Capacitor.isNativePlatform();
  readonly available = signal<UpdateInfo | null>(null);
  readonly status = signal('');
  readonly checking = signal(false);
  private skipped = signal(Number(this.read()) || 0);
  /** Hinweisleiste: nur für Builds, die nicht mit „Später“ weggeklickt wurden */
  readonly banner = computed(() => { const u = this.available(); return u && u.build > this.skipped() ? u : null; });

  constructor() { if (this.native) void this.check(false); }

  async check(manual: boolean) {
    if (!this.native) { this.status.set('Die Update-Suche gibt es nur in der APK.'); return; }
    this.checking.set(true); if (manual) this.status.set('Suche …');
    try {
      const r = await fetch(`https://api.github.com/repos/${APP_REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error(String(r.status));
      const rel = await r.json(), m = /^v?(\d+)\.(\d+)$/.exec(String(rel.tag_name ?? '')), apk = (rel.assets ?? []).find((a: any) => /\.apk$/i.test(a?.name));
      if (!m || !apk) throw new Error('kein APK-Release');
      const build = Number(m[2]);
      if (build > APP_BUILD) { this.available.set({ version: `${m[1]}.${m[2]}`, build, url: apk.browser_download_url });
        if (manual) { this.status.set(`Neue Version ${m[1]}.${m[2]} verfügbar.`); this.skipped.set(0); } }
      else { this.available.set(null); if (manual) this.status.set('Du hast die neueste Version.'); }
    } catch { if (manual) this.status.set('Suche fehlgeschlagen (keine Verbindung?).'); }
    finally { this.checking.set(false); }
  }
  /** Download im Browser starten; installiert wird danach per Tipp auf die geladene APK */
  async download() {
    const u = this.available(); if (!u) return;
    try { await AppLauncher.openUrl({ url: u.url }); } catch { window.open(u.url, '_blank'); }
  }
  /** „Später“: Hinweis für diese Version ausblenden (bei der nächsten Version erscheint er wieder) */
  later() { const u = this.available(); if (!u) return; this.skipped.set(u.build); try { localStorage.setItem(SKIP, String(u.build)); } catch { /* ignorieren */ } }
  private read() { try { return localStorage.getItem(SKIP); } catch { return null; } }
}
