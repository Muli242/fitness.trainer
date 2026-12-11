import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { WorkoutService } from '../core/workout.service';
import { WORKOUT_TYPES, formatDuration, workoutCounts, workoutSeconds, Workout } from '../core/models';
import { KebabComponent, KebabItem, fromKebab } from '../shared/kebab.component';
import { DragListDirective, DragReorder } from '../shared/drag-list.directive';

@Component({
  selector: 'app-workout-list', standalone: true, imports: [RouterLink, KebabComponent, DragListDirective],
  template: `
    <div class="filters span-all">
      <select class="search-bar" aria-label="Typ filtern" (change)="type.set($any($event.target).value)">
        <option value="" [selected]="!type()">Alle Typen</option>
        @for (t of types; track t) { <option [value]="t" [selected]="type() === t">{{ t }}</option> }
      </select>
    </div>
    <div class="tgrid span-all" appDragList (reorder)="onReorder($event)">
    @for (p of list(); track p.id) {
      <article class="card clickable" data-drag tabindex="0" (click)="open(p, $event)" (keydown.enter)="open(p, $event)">
        <h2><span class="drag-handle" aria-label="Verschieben (ziehen)" title="Ziehen zum Sortieren">⠿</span><span class="ttl">{{ p.name }}</span><app-kebab [items]="menu(p)" /></h2>
        @if (p.description) { <p class="muted sub-text">{{ p.description }}</p> }
        <div class="stats">
          <div class="stat-box"><span class="stat-label">Dauer</span><span class="stat-value">{{ fmt(total(p)) }}</span></div>
          <div class="stat-div"></div>
          <div class="stat-box"><span class="stat-label">Übungen</span><span class="stat-value">{{ counts(p).exercises }}</span></div>
          <div class="stat-div"></div>
          <div class="stat-box"><span class="stat-label">Pausen</span><span class="stat-value">{{ counts(p).pauses }}</span></div>
          @if (counts(p).rounds > 1) { <div class="stat-div"></div>
          <div class="stat-box"><span class="stat-label">Runden</span><span class="stat-value">{{ counts(p).rounds }}</span></div> }
        </div>
      </article>
    }
    </div>
    @if (!list().length) {
      <div class="card center span-all"><h2>Bereit</h2><p class="muted sub-text">Noch keine Workouts vorhanden.</p></div>
    }
    <a class="fab" routerLink="/workouts/new" aria-label="Neues Workout" title="Neues Workout">+</a>`,
})
export class WorkoutListComponent {
  ps = inject(WorkoutService); types = WORKOUT_TYPES; type = signal('');
  list = computed(() => this.ps.workouts().filter(w => !this.type() || (w.type ?? 'none') === this.type())); private router = inject(Router); fmt = formatDuration;
  total = workoutSeconds; counts = workoutCounts;
  onReorder(r: DragReorder) { const l = this.list(); if (l[r.from] && l[r.to]) this.ps.moveTo(l[r.from].id, l[r.to].id); }
  open(p: Workout, e: Event) { if (!fromKebab(e) && !(e.target as HTMLElement).closest('.drag-handle')) this.router.navigate(['/workouts', p.id]); }
  menu(p: Workout): KebabItem[] {
    const l = this.list(), i = l.findIndex(x => x.id === p.id);
    return [
      { label: 'Öffnen', run: () => this.router.navigate(['/workouts', p.id]) },
      { label: 'Bearbeiten', run: () => this.router.navigate(['/workouts', p.id, 'edit']) },
      { label: 'Duplizieren', run: () => this.router.navigate(['/workouts', 'new'], { queryParams: { copy: p.id } }) },
      ...(i > 0 ? [{ label: '↑ Nach oben', run: () => this.ps.swap(p.id, l[i - 1].id) }] : []),
      ...(i < l.length - 1 ? [{ label: '↓ Nach unten', run: () => this.ps.swap(p.id, l[i + 1].id) }] : []),
      { label: 'Löschen', danger: true, run: () => { if (confirm(`„${p.name}“ wirklich löschen?`)) this.ps.remove(p.id); } },
    ];
  }
}
