import { Injectable, inject } from '@angular/core';
import { SettingsService } from './settings.service';
import { SoundService } from './sound.service';
import { THEMES, Theme, ThemeService } from './theme.service';

/** Einstellungen als Teil der Datei „Daten“ exportieren und importieren */
@Injectable({ providedIn: 'root' })
export class SettingsIO {
  private st = inject(SettingsService); private theme = inject(ThemeService); private snd = inject(SoundService);
  snapshot() {
    return { countdown: this.st.countdown(), theme: this.theme.theme(), vibration: this.snd.vibration(), sounds: this.snd.cfg() };
  }
  /** übernimmt nur gültige Werte */
  apply(raw: any) {
    if (!raw || typeof raw !== 'object') throw new Error('Keine Einstellungen in der Datei gefunden.');
    if (raw.countdown !== undefined) this.st.setCountdown(Number(raw.countdown));
    const t = raw.theme === 'light' ? 'training' : raw.theme;   // „Hell & Frisch“ entfällt
    if (THEMES.some(x => x.id === t)) this.theme.theme.set(t as Theme);
    if (typeof raw.vibration === 'boolean') this.snd.setVibration(raw.vibration);
    if (raw.sounds) this.snd.apply(raw.sounds);
  }
}
