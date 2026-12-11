import { Injectable, effect, signal } from '@angular/core';
import { applySystemBars } from './system-bars';

export type Theme = 'dark' | 'training' | 'blue' | 'forest';
export interface ThemeInfo { id: Theme; name: string; text: string; mode: 'dark' | 'light'; colors: [bg: string, surface: string, accent: string]; bar: string; }

/** Designs; Farben im Detail: styles.css (Blöcke :root[data-theme='…']). Neues Design: Block dort + Eintrag hier + Skript in index.html */
export const THEMES: ThemeInfo[] = [
  { id: 'dark', name: 'Dojo Dunkel', text: 'Schiefergrau, Glas-Flächen, rotes Leuchten', mode: 'dark', colors: ['#0f172a', '#1e293b', '#ef4444'], bar: '#0f172a' },
  { id: 'training', name: 'Trainingsplan', text: 'Hell und sportlich, Petrol', mode: 'light', colors: ['#f8f9fa', '#ffffff', '#0e7a65'], bar: '#f8f9fa' },
  { id: 'blue', name: 'Hell & Blau', text: 'Schlicht, blauer Akzent, kein Leuchten', mode: 'light', colors: ['#f3f6fb', '#ffffff', '#1d4ed8'], bar: '#f3f6fb' },
  { id: 'forest', name: 'Wald Dunkel', text: 'Dunkles Grün, grüner Akzent', mode: 'dark', colors: ['#0b1a14', '#14291f', '#4ade80'], bar: '#0b1a14' },
];

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly themes = THEMES;
  readonly theme = signal<Theme>(this.initial());
  constructor() {
    effect(() => {
      const id = this.theme(), t = THEMES.find(x => x.id === id) ?? THEMES[0], d = document.documentElement.dataset;
      d['theme'] = t.id; d['mode'] = t.mode;
      try { localStorage.setItem('ft_theme', t.id); } catch { /* ignorieren */ }
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.bar);
      applySystemBars(t.bar, t.mode === 'light');   // APK: Status- und Navigationsleiste in App-Farbe, Symbolfarbe passend
    });
  }
  private initial(): Theme {
    try { let s = localStorage.getItem('ft_theme'); if (s === 'light') s = 'training';   // entfallenes Design → helles Trainingsplan-Design
      if (THEMES.some(t => t.id === s)) return s as Theme; } catch { /* ignorieren */ }
    return 'dark';
  }
}
