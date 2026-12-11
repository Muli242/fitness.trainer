import { Injectable, signal } from '@angular/core';

/** `single` = ein einzelnes Workout innerhalb eines Trainings wurde gestartet (nicht das ganze Training) */
export interface LastUsed { kind: 'training' | 'workout'; id: string; single?: boolean; }
const KEY = 'ft_last';

/** Merkt sich, was zuletzt gestartet wurde (für das Dashboard) */
@Injectable({ providedIn: 'root' })
export class LastUsedService {
  readonly last = signal<LastUsed | null>(this.read());
  set(kind: LastUsed['kind'], id: string, single = false) {
    const v: LastUsed = { kind, id, ...(single ? { single: true } : {}) }; this.last.set(v);
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignorieren */ }
  }
  private read(): LastUsed | null {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (v?.kind === 'plan') v.kind = 'workout';   // alter Wert
      return v && (v.kind === 'training' || v.kind === 'workout') && typeof v.id === 'string' ? { kind: v.kind, id: v.id, ...(v.single === true ? { single: true } : {}) } : null;
    } catch { return null; }
  }
}
