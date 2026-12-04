import { Injectable, signal } from '@angular/core';

export type SoundId = 'off' | 'beep' | 'tick' | 'bell' | 'gong' | 'alarm' | 'chime' | 'fanfare';
export const SOUNDS: { id: SoundId; name: string }[] = [
  { id: 'off', name: 'Aus' }, { id: 'beep', name: 'Piepton' }, { id: 'tick', name: 'Tick (kurz)' }, { id: 'bell', name: 'Boxglocke' },
  { id: 'gong', name: 'Gong' }, { id: 'alarm', name: 'Alarm' }, { id: 'chime', name: 'Glockenspiel' }, { id: 'fanfare', name: 'Fanfare' },
];

/** Ereignisse, für die je ein eigener Ton gewählt werden kann */
export type SoundEvent = 'exStart' | 'half' | 'roundEnd' | 'pauseStart' | 'workoutEnd' | 'exCd' | 'pauseCd' | 'trainingEnd';
export const SOUND_EVENTS: { id: SoundEvent; label: string; cd?: 'exCdSec' | 'pauseCdSec' }[] = [
  { id: 'exStart', label: 'Übungsbeginn' },
  { id: 'half', label: 'Halbzeit der Übung' },
  { id: 'roundEnd', label: 'Runde beendet' },
  { id: 'pauseStart', label: 'Pause beginnt' },
  { id: 'workoutEnd', label: 'Workout beendet' },
  { id: 'exCd', label: 'Countdown zum Übungsende', cd: 'exCdSec' },
  { id: 'pauseCd', label: 'Countdown zum Pausenende', cd: 'pauseCdSec' },
  { id: 'trainingEnd', label: 'Training beendet (alle Workouts abgehakt)' },
];
export interface SoundCfg { sounds: Record<SoundEvent, SoundId>; exCdSec: number; pauseCdSec: number; }
const KEY = 'ft_sounds', LEGACY = 'ft_sound';
const DEFAULTS = (): SoundCfg => ({
  sounds: { exStart: 'beep', half: 'off', roundEnd: 'beep', pauseStart: 'beep', workoutEnd: 'gong', exCd: 'tick', pauseCd: 'tick', trainingEnd: 'fanfare' },
  exCdSec: 0, pauseCdSec: 0,   // 0 = kein Countdown
});
const isSound = (v: unknown): v is SoundId => SOUNDS.some(s => s.id === v);
const sec = (v: unknown) => { const n = Math.round(Number(v)); return isFinite(n) ? Math.min(5, Math.max(0, n)) : 0; };

/** Signaltöne, live per WebAudio erzeugt – keine Audiodateien, daher frei von Lizenzfragen und offline verfügbar */
@Injectable({ providedIn: 'root' })
export class SoundService {
  readonly cfg = signal<SoundCfg>(this.read());
  /** Vibration zusätzlich zum Ton (nur Geräte mit Unterstützung) */
  readonly vibration = signal<boolean>(localStorage.getItem('ft_vibrate') !== '0');
  setVibration(on: boolean) { this.vibration.set(on); try { localStorage.setItem('ft_vibrate', on ? '1' : '0'); } catch { /* ignorieren */ } }

  private read(): SoundCfg {
    const d = DEFAULTS();
    try {
      const old = localStorage.getItem(LEGACY);   // früher ein Ton für alle Signale
      if (isSound(old)) { d.sounds.exStart = d.sounds.roundEnd = d.sounds.pauseStart = old; }
      return this.merge(d, JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch { return d; }
  }
  /** übernimmt nur gültige Werte */
  private merge(base: SoundCfg, raw: any): SoundCfg {
    if (!raw || typeof raw !== 'object') return base;
    for (const e of SOUND_EVENTS) if (isSound(raw.sounds?.[e.id])) base.sounds[e.id] = raw.sounds[e.id];
    if (raw.exCdSec !== undefined) base.exCdSec = sec(raw.exCdSec);
    if (raw.pauseCdSec !== undefined) base.pauseCdSec = sec(raw.pauseCdSec);
    return base;
  }
  private save(c: SoundCfg) { this.cfg.set(c); try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* ignorieren */ } }
  setSound(e: SoundEvent, id: SoundId) { const c = this.cfg(); this.save({ ...c, sounds: { ...c.sounds, [e]: id } }); }
  setSeconds(k: 'exCdSec' | 'pauseCdSec', n: number) { this.save({ ...this.cfg(), [k]: sec(n) }); }
  /** für Import aus einer Settings-Datei */
  apply(raw: unknown) { this.save(this.merge(DEFAULTS(), raw)); }

  private ac?: AudioContext;
  /** gemeinsamer AudioContext; muss per Tipp-Geste freigeschaltet werden (iOS) */
  unlock(): AudioContext | undefined {
    try { this.ac ??= new AudioContext(); if (this.ac.state === 'suspended') void this.ac.resume(); return this.ac; } catch { return undefined; }
  }
  private vibrate(ms: number) { if (this.vibration()) navigator.vibrate?.(ms); }

  /** Ton des Ereignisses abspielen */
  playEvent(e: SoundEvent) { this.play(this.cfg().sounds[e]); }

  /** kurzer Tick (Start-Countdown) */
  tick() { const c = this.unlock(); if (c) this.tone(c, c.currentTime, 660, 0.15, 0.3); this.vibrate(30); }

  /** einen bestimmten Ton abspielen (auch Probehören) */
  play(id: SoundId) {
    const c = this.unlock(), t = c ? c.currentTime + 0.02 : 0;
    if (c) switch (id) {
      case 'beep': this.tone(c, t, 880, 0.6, 0.3); break;
      case 'tick': this.tone(c, t, 1000, 0.09, 0.28); break;
      case 'bell': for (let i = 0; i < 3; i++) this.bell(c, t + i * 0.3, 880); break;
      case 'gong': this.bell(c, t, 110, 3.2, [1, 1.5, 2, 2.76, 4.07], 0.05); break;
      case 'alarm': for (let i = 0; i < 6; i++) this.tone(c, t + i * 0.16, i % 2 ? 660 : 880, 0.14, 0.12, 'square'); break;
      case 'chime': [784, 988, 1175, 1568].forEach((f, i) => this.tone(c, t + i * 0.14, f, 0.9, 0.22)); break;
      case 'fanfare': ([[0, 523, .14], [.16, 523, .14], [.32, 523, .14], [.48, 659, .3], [.82, 523, .14], [.98, 659, .14], [1.14, 784, .9]] as [number, number, number][])
        .forEach(([d, f, l]) => this.brass(c, t + d, f, l)); break;
    }
    if (id !== 'off') this.vibrate(id === 'tick' ? 30 : id === 'beep' ? 200 : 300);
  }

  private tone(c: AudioContext, t: number, f: number, dur: number, vol: number, type: OscillatorType = 'sine', attack = 0.005) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.00001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.00001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  /** Glocke: mehrere unharmonische Teiltöne mit unterschiedlicher Abklingzeit */
  private bell(c: AudioContext, t: number, f: number, dur = 1.4, ratios = [1, 2.76, 5.4, 8.93], attack = 0.003) {
    ratios.forEach((r, i) => this.tone(c, t, f * r, dur / (1 + i * 0.7), 0.28 / (1 + i * 0.6), 'sine', attack));
  }
  /** Blechbläser-ähnlicher Ton (Fanfare): Sägezahn durch Tiefpass */
  private brass(c: AudioContext, t: number, f: number, dur: number) {
    const fl = c.createBiquadFilter(), g = c.createGain();
    fl.type = 'lowpass'; fl.frequency.value = 2400;
    g.gain.setValueAtTime(0.00001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.03);
    g.gain.setValueAtTime(0.16, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.00001, t + dur + 0.12);
    fl.connect(g); g.connect(c.destination);
    for (const [m, type] of [[1, 'sawtooth'], [1.004, 'square']] as [number, OscillatorType][]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f * m; o.connect(fl); o.start(t); o.stop(t + dur + 0.15);
    }
  }
}
