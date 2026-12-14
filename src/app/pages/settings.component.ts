import { Component, inject } from '@angular/core';
import { SettingsService } from '../core/settings.service';
import { ThemeService } from '../core/theme.service';
import { ORIENTATIONS, OrientationService } from '../core/orientation.service';
import { SOUNDS, SOUND_EVENTS, SoundService } from '../core/sound.service';
import { StatusIconService } from '../core/status-icon.service';

@Component({
  selector: 'app-settings', standalone: true,
  template: `
    <section class="card">
      <h2>Settings</h2>
      <h3>Start-Countdown</h3>
      <select id="cd" class="search-bar" aria-label="Start-Countdown" (change)="settings.setCountdown(+$any($event.target).value)">
        <option value="0" [selected]="settings.countdown() === 0">Aus</option>
        @for (n of secs; track n) { <option [value]="n" [selected]="settings.countdown() === n">{{ n }} Sekunde{{ n > 1 ? 'n' : '' }}</option> }
      </select>
      <p class="muted">Countdown mit Piepton vor dem Start eines Workouts.</p>

      <h3>Signaltöne</h3>
      <p class="muted">Für jedes Ereignis ein eigener Ton. Die Töne werden in der App erzeugt – keine Fremddateien, keine Lizenzfragen.</p>
      @for (e of events; track e.id) {
        <div class="sound-label">{{ e.label }}</div>
        <div class="sound-row">
          <select class="search-bar" [attr.aria-label]="e.label" (change)="snd.setSound(e.id, $any($event.target).value)">
            @for (s of sounds; track s.id) { <option [value]="s.id" [selected]="snd.cfg().sounds[e.id] === s.id">{{ s.name }}</option> }
          </select>
          @if (e.cd; as k) {
            <select class="search-bar sec" [attr.aria-label]="e.label + ': Sekunden'" (change)="snd.setSeconds(k, +$any($event.target).value)">
              <option value="0" [selected]="snd.cfg()[k] === 0">Aus</option>
              @for (n of cdSecs; track n) { <option [value]="n" [selected]="snd.cfg()[k] === n">{{ n }} s</option> }
            </select>
          }
          <button class="btn secondary" (click)="snd.play(snd.cfg().sounds[e.id])" aria-label="Probehören" title="Probehören">▶</button>
        </div>
      }
      <label class="row check-row"><input type="checkbox" [checked]="snd.vibration()" (change)="snd.setVibration($any($event.target).checked)"> Zusätzlich vibrieren</label>

      <h3>Ausrichtung</h3>
      <select class="search-bar" aria-label="Bildschirmausrichtung" (change)="ori.set($any($event.target).value)">
        @for (o of orients; track o.id) { <option [value]="o.id" [selected]="ori.mode() === o.id">{{ o.name }}</option> }
      </select>
      @if (ori.status() === 'blocked') { <p class="muted">Die Sperre klappt nur in der installierten App (Startbildschirm-Symbol), nicht im Browser-Tab.</p> }
      @else if (ori.status() === 'unsupported') { <p class="muted">Dieses Gerät oder dieser Browser unterstützt keine feste Ausrichtung.</p> }
      @else { <p class="muted">Die App dreht sich dann beim Kippen des Geräts nicht mehr. Gilt nur für dieses Gerät.</p> }

      @if (si.native) {
        <h3>Statusleiste</h3>
        <label class="row check-row"><input type="checkbox" [checked]="si.enabled()" (change)="si.set($any($event.target).checked)"> App-Symbol in der Statusleiste zeigen, wenn die App im Hintergrund ist</label>
        <p class="muted">Ein Tipp auf die Benachrichtigung öffnet die App wieder. Das Symbol hält keinen Timer am Laufen, es zeigt nur an.</p>
      }

      <h3>Design</h3>
      <div class="themes" role="radiogroup" aria-label="Design">
        @for (t of theme.themes; track t.id) {
          <button class="theme-opt" role="radio" [attr.aria-checked]="theme.theme() === t.id" [class.sel]="theme.theme() === t.id" (click)="theme.theme.set(t.id)">
            <span class="swatches"><i [style.background]="t.colors[0]"></i><i [style.background]="t.colors[1]"></i><i [style.background]="t.colors[2]"></i></span>
            <span class="tname">{{ t.name }}</span><small>{{ t.text }}</small>
          </button>
        }
      </div>
    </section>`,
})
export class SettingsComponent {
  settings = inject(SettingsService); theme = inject(ThemeService); snd = inject(SoundService); ori = inject(OrientationService); si = inject(StatusIconService); orients = ORIENTATIONS; sounds = SOUNDS; events = SOUND_EVENTS; cdSecs = [1, 2, 3, 4, 5];
  secs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
}
