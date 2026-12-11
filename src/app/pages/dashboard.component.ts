import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ExerciseService } from '../core/exercise.service';
import { LastUsedService } from '../core/last-used.service';
import { WorkoutService } from '../core/workout.service';
import { TrainingService } from '../core/training.service';
import { formatDuration, formatHms, workoutSeconds } from '../core/models';

interface Last { kind: 'training' | 'workout'; name: string; image?: string; seconds: number; play: string[]; }

@Component({
  selector: 'app-dashboard', standalone: true, imports: [RouterLink],
  template: `
    <p class="muted">{{ greeting }}</p>
    <h2>Bereit fürs Training?</h2>
    @if (last(); as l) {
      <h3>Zuletzt trainiert</h3>
      <article class="card clickable last" tabindex="0" role="link" [attr.aria-label]="l.name + ' starten'"
               (click)="start(l)" (keydown.enter)="start(l)">
        @if (l.image) { <img class="card-img" [src]="l.image" alt=""> }
        <div class="last-title">{{ l.name }}</div>
        <div class="muted">{{ l.kind === 'training' ? 'Training' : 'Workout' }} · {{ l.kind === 'training' ? hms(l.seconds) : fmt(l.seconds) }}</div>
      </article>
    } @else {
      <p class="muted sub-text">Noch nichts trainiert. Lege ein Training an oder starte ein Workout.</p>
    }

    <h3>Bereiche</h3>
    <div class="tiles">
      <a class="tile" routerLink="/trainings"><span class="t-ico">🏋️</span><span class="t-txt">Trainings<small>{{ ts.trainings().length }} gespeichert</small></span><span class="t-go">›</span></a>
      <a class="tile" routerLink="/workouts"><span class="t-ico">⏱️</span><span class="t-txt">Workouts<small>{{ ps.workouts().length }} gespeichert</small></span><span class="t-go">›</span></a>
      <a class="tile" routerLink="/exercises"><span class="t-ico">🤸</span><span class="t-txt">Übungen<small>{{ es.exercises().length }} im Nachschlagewerk</small></span><span class="t-go">›</span></a>
    </div>`,
})
export class DashboardComponent {
  ts = inject(TrainingService); ps = inject(WorkoutService); es = inject(ExerciseService); private lu = inject(LastUsedService); private router = inject(Router);
  start(l: Last) { this.router.navigate(l.play); }
  fmt = formatDuration; hms = formatHms;
  greeting = (() => { const h = new Date().getHours(); return h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend'; })();

  /** zuletzt gestartetes Training bzw. Workout – nur, wenn es noch existiert */
  last = computed<Last | undefined>(() => {
    const l = this.lu.last();
    if (!l) return undefined;
    if (l.kind === 'training') {
      const t = this.ts.get(l.id);
      // einzelnes Workout aus dem Training gestartet → Training öffnen (dort das nächste Workout wählen), sonst gleich Timer des ganzen Trainings
      return t && { kind: 'training', name: t.name, image: t.image, play: l.single ? ['/trainings', t.id] : ['/trainings', t.id, 'play'],
        seconds: t.workoutIds.reduce((s, id) => s + workoutSeconds(this.ps.get(id)), 0) };
    }
    const p = this.ps.get(l.id);
    return p && { kind: 'workout', name: p.name, seconds: workoutSeconds(p), play: ['/workouts', p.id, 'play'] };
  });
}
