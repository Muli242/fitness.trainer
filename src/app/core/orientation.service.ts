import { Injectable, signal } from '@angular/core';

export type OrientationMode = 'auto' | 'portrait' | 'landscape';
export const ORIENTATIONS: { id: OrientationMode; name: string }[] = [
  { id: 'auto', name: 'Automatisch (dem Gerät folgen)' }, { id: 'portrait', name: 'Hochformat (vertikal) fest' }, { id: 'landscape', name: 'Querformat (horizontal) fest' },
];
const KEY = 'ft_orientation';

/** Feste Bildschirmausrichtung. Gilt je Gerät (wird bewusst nicht exportiert) und wirkt in der installierten App (PWA). */
@Injectable({ providedIn: 'root' })
export class OrientationService {
  readonly mode = signal<OrientationMode>(this.read());
  /** 'ok' | 'nicht unterstützt' | 'nur in der installierten App' */
  readonly status = signal<'ok' | 'unsupported' | 'blocked'>('ok');

  constructor() {
    this.apply();
    // Sperre bei Rückkehr in die App erneut setzen (manche Geräte geben sie im Hintergrund frei)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.apply(); });
  }
  set(m: OrientationMode) {
    this.mode.set(m);
    try { localStorage.setItem(KEY, m); } catch { /* ignorieren */ }
    this.apply();
  }
  private read(): OrientationMode {
    try { const v = localStorage.getItem(KEY); return v === 'portrait' || v === 'landscape' ? v : 'auto'; } catch { return 'auto'; }
  }
  private async apply() {
    const o = screen.orientation as any;
    if (!o?.lock) { this.status.set(this.mode() === 'auto' ? 'ok' : 'unsupported'); return; }
    try {
      if (this.mode() === 'auto') o.unlock?.(); else await o.lock(this.mode());
      this.status.set('ok');
    } catch { this.status.set('blocked'); }   // z. B. im normalen Browser-Tab: Sperre nur als installierte App möglich
  }
}
