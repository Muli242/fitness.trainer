import { Capacitor, registerPlugin } from '@capacitor/core';

/** Eigenes Mini-Plugin (Java wird von scripts/prepare-android.py erzeugt): färbt Status- und Navigationsleiste von Android */
interface ThemeBarsPlugin { set(o: { color: string; light: boolean }): Promise<void>; }
const ThemeBars = registerPlugin<ThemeBarsPlugin>('ThemeBars');

/** `light` = heller Hintergrund → dunkle Symbole/Schrift (Uhrzeit, Akku …); sonst helle Symbole. Nur in der APK wirksam. */
export function applySystemBars(color: string, light: boolean) {
  if (!Capacitor.isNativePlatform()) return;
  ThemeBars.set({ color, light }).catch(() => { /* ignorieren */ });
}
