import { Injectable, signal } from '@angular/core';

export type SoundId = 'off' | 'beep' | 'tick' | 'bell' | 'gong' | 'alarm' | 'chime' | 'fanfare'
  | 'whistle' | 'referee' | 'airhorn' | 'horn' | 'bowl' | 'wood' | 'cowbell' | 'bike' | 'triple';
export const SOUNDS: { id: SoundId; name: string }[] = [
  { id: 'off', name: 'Aus' }, { id: 'beep', name: 'Piepton' }, { id: 'tick', name: 'Tick (kurz)' }, { id: 'bell', name: 'Boxglocke' },
  { id: 'gong', name: 'Gong' }, { id: 'alarm', name: 'Alarm' }, { id: 'chime', name: 'Glockenspiel' }, { id: 'fanfare', name: 'Fanfare' },
  { id: 'whistle', name: 'Trillerpfeife' }, { id: 'referee', name: 'Schiedsrichterpfeife' }, { id: 'airhorn', name: 'Druckluft-Fanfare' },
  { id: 'horn', name: 'Signal-Horn' }, { id: 'bowl', name: 'Klangschale' }, { id: 'wood', name: 'Holzblock' }, { id: 'cowbell', name: 'Kuhglocke' },
  { id: 'bike', name: 'Fahrradklingel' }, { id: 'triple', name: 'Dreifach-Piep' },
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
      case 'whistle': this.whistle(c, t, 3000, 1.1, 32, 0.22); break;                                  // Trillerpfeife: ein langer Triller
      case 'referee': ([[0, .16], [.26, .16], [.52, .85]] as [number, number][])                        // Pfiff – Pfiff – Pfiiiff
        .forEach(([d, l]) => this.whistle(c, t + d, 2650, l, 20, 0.22, 0.07)); break;
      case 'airhorn': this.horn(c, t, [370, 466, 554], 1.3, 0.08, 2600, 'sawtooth', 0.07); break;       // Druckluft-Fanfare: lauter Dreiklang
      case 'horn': [0, 0.42].forEach(d => this.horn(c, t + d, [420, 525], 0.32, 0.1, 1700, 'square', 0.03)); break;   // Signal-Horn: zweimal „Tuut“
      case 'bowl': this.bowl(c, t); break;
      case 'wood': this.tone(c, t, 1180, 0.07, 0.45, 'triangle', 0.001); this.tone(c, t, 1900, 0.04, 0.15, 'sine', 0.001); break;
      case 'cowbell': this.cowbell(c, t); break;
      case 'bike': [0, 0.14].forEach(d => this.bell(c, t + d, 2400, 0.8, [1, 2.32, 4.2], 0.002)); break;
      case 'triple': [0, 0.2, 0.4].forEach(d => this.tone(c, t + d, 1000, 0.12, 0.3, 'sine', 0.004)); break;
    }
    if (id !== 'off') this.vibrate(id === 'tick' || id === 'wood' ? 30 : id === 'beep' || id === 'triple' ? 200 : 300);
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
  /** Pfeife: Sinus mit schnellem Triller (die „Erbse“) und etwas Atemrauschen */
  private whistle(c: AudioContext, t: number, f: number, dur: number, trillHz: number, vol: number, glide = 0) {
    const o = c.createOscillator(), tg = c.createGain(), g = c.createGain(), lfo = c.createOscillator(), la = c.createGain(), lf = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * (1 - glide), t); o.frequency.linearRampToValueAtTime(f, t + 0.05);
    lfo.type = 'triangle'; lfo.frequency.value = trillHz;
    tg.gain.value = 0.6; la.gain.value = 0.4; lfo.connect(la); la.connect(tg.gain);   // Lautstärke pendelt zwischen 0,2 und 1
    lf.gain.value = f * 0.012; lfo.connect(lf); lf.connect(o.frequency);               // Tonhöhe schwankt leicht mit
    g.gain.setValueAtTime(0.00001, t); g.gain.linearRampToValueAtTime(vol, t + 0.025);
    g.gain.setValueAtTime(vol, t + Math.max(0.03, dur - 0.06)); g.gain.exponentialRampToValueAtTime(0.00001, t + dur);
    o.connect(tg); tg.connect(g); g.connect(c.destination);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    this.noise(c, t, dur, f, 4, vol * 0.25);
  }
  /** gefiltertes Rauschen (Atem bei der Pfeife) */
  private noise(c: AudioContext, t: number, dur: number, f: number, q: number, vol: number) {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0.00001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(c.destination); src.start(t);
  }
  /** Hupe: mehrere Töne gleichzeitig (Akkord), Tonhöhe fällt am Anfang kurz ein, Tiefpass gegen Schärfe */
  private horn(c: AudioContext, t: number, freqs: number[], dur: number, vol: number, cut: number, type: OscillatorType, bend: number) {
    const fl = c.createBiquadFilter(), g = c.createGain();
    fl.type = 'lowpass'; fl.frequency.value = cut;
    g.gain.setValueAtTime(0.00001, t); g.gain.linearRampToValueAtTime(vol, t + 0.025);
    g.gain.setValueAtTime(vol, t + dur - 0.06); g.gain.exponentialRampToValueAtTime(0.00001, t + dur);
    fl.connect(g); g.connect(c.destination);
    for (const f of freqs) {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f * (1 - bend), t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
      o.connect(fl); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  /** Klangschale: Grundton plus unharmonische Obertöne, je leicht verstimmt doppelt (das sanfte Schweben), lange Ausklingzeit */
  private bowl(c: AudioContext, t: number, f = 294) {
    ([[1, 6, 0.22], [1.004, 6, 0.18], [2.71, 3.5, 0.1], [2.716, 3.5, 0.08], [5.1, 1.8, 0.04]] as [number, number, number][])
      .forEach(([r, d, v]) => this.tone(c, t, f * r, d, v, 'sine', 0.012));
  }
  /** Kuhglocke: zwei Rechteckwellen durch Bandpass, kurzer Ausklang */
  private cowbell(c: AudioContext, t: number) {
    const fl = c.createBiquadFilter(), g = c.createGain();
    fl.type = 'bandpass'; fl.frequency.value = 800; fl.Q.value = 2.5;
    g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.00001, t + 0.45);
    fl.connect(g); g.connect(c.destination);
    for (const f of [560, 845]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(fl); o.start(t); o.stop(t + 0.5); }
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
