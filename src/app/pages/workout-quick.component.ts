import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { FIXED_EXERCISE_ID } from '../core/exercise.service';
import { WorkoutService } from '../core/workout.service';
import { WorkoutItem, formatDuration } from '../core/models';

const num = (v: unknown, min: number, max: number, def: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || def));

/** Quick Edit Workout: legt in einem Schritt ein Workout aus n gleich langen Übungen („Übung“) mit Pausen dazwischen an. */
@Component({
  selector: 'app-workout-quick', standalone: true, imports: [FormsModule],
  template: `
    <section class="card pe-head">
      <h2>Quick Edit Workout</h2>
      <p class="muted sub-text">Legt ein neues Workout aus gleich langen Übungen mit Pausen an. Die Übungen heißen „Übung“; im Workout-Editor kannst du sie danach jederzeit austauschen.</p>
      <label>Name des Workouts<input class="field" [(ngModel)]="name" maxlength="80" placeholder="z. B. Intervall 8×20"></label>
      @if (ps.folders().length) {
        <label>Ordner<select class="field" [ngModel]="folderId()" (ngModelChange)="folderId.set($event)">
          <option value="">– kein Ordner –</option>
          @for (f of ps.folders(); track f.id) { <option [value]="f.id">{{ f.name }}</option> }
        </select></label>
      }
      <label>Anzahl der Übungen
        <input class="field" type="number" inputmode="numeric" min="1" max="99" step="1" [ngModel]="count()" (ngModelChange)="count.set(clampN($event, 1, 99, 1))"></label>
      <label>Dauer je Übung (Sekunden)
        <input class="field" type="number" inputmode="numeric" min="1" max="3600" step="5" [ngModel]="exSec()" (ngModelChange)="exSec.set(clampN($event, 1, 3600, 20))"></label>
      <label>Dauer der Pausen (Sekunden, 0 = keine Pausen)
        <input class="field" type="number" inputmode="numeric" min="0" max="3600" step="5" [ngModel]="pauseSec()" (ngModelChange)="pauseSec.set(clampN($event, 0, 3600, 0))"></label>
      <label class="row check-row"><input type="checkbox" [ngModel]="noLastPause()" (ngModelChange)="noLastPause.set($event)"> Keine Pause nach der letzten Übung</label>
      <div class="summary"><strong>Gesamtdauer:</strong> {{ fmt(total()) }} · {{ count() }} Übungen · {{ pauses() }} Pausen</div>
    </section>
    <div class="row sticky">
      <button class="btn primary" [disabled]="!name.trim()" (click)="save()">💾 Workout anlegen</button>
      <button class="btn secondary" (click)="router.navigate(['/workouts'])">Abbrechen</button>
    </div>`,
})
export class WorkoutQuickComponent {
  ps = inject(WorkoutService); router = inject(Router);
  fmt = formatDuration; clampN = num;
  name = 'Quick Workout'; folderId = signal('');
  count = signal(8); exSec = signal(20); pauseSec = signal(10); noLastPause = signal(true);
  pauses = computed(() => this.pauseSec() > 0 ? (this.noLastPause() ? this.count() - 1 : this.count()) : 0);
  total = computed(() => this.count() * this.exSec() + this.pauses() * this.pauseSec());

  save() {
    const items: WorkoutItem[] = [];
    for (let i = 0; i < this.count(); i++) {
      items.push({ exerciseId: FIXED_EXERCISE_ID, durationSeconds: this.exSec() });
      if (this.pauseSec() > 0 && (i < this.count() - 1 || !this.noLastPause())) items.push({ pause: true, durationSeconds: this.pauseSec() });
    }
    const id = this.ps.newId();
    this.ps.save({ id, name: this.name.trim().slice(0, 80), description: '', items, rounds: 1, ...(this.folderId() ? { folderId: this.folderId() } : {}) });
    this.router.navigate(['/workouts', id]);
  }
}
