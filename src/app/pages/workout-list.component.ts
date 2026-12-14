import { Component, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { WorkoutService } from '../core/workout.service';
import { formatDuration, workoutCounts, workoutSeconds, Workout } from '../core/models';
import { KebabComponent, KebabItem, fromKebab } from '../shared/kebab.component';
import { FolderListComponent } from '../shared/folder-list.component';

@Component({
  selector: 'app-workout-list', standalone: true, imports: [KebabComponent, FolderListComponent],
  template: `
    <app-folder-list #list [items]="ps.workouts()" [source]="ps" openKey="ft_workout_folders_open" [sortable]="true"
      newLabel="Neues Workout" newLink="/workouts/new" newIcon="⏱️" extraLabel="Quick Edit Workout" extraLink="/workouts/quick" extraIcon="⚡" emptyText="Noch keine Workouts vorhanden."
      (reorder)="ps.moveTo($event.fromId, $event.toId)" (move)="ps.setFolder($event.id, $event.folderId)">
      <ng-template #card let-p>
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
      </ng-template>
    </app-folder-list>`,
})
export class WorkoutListComponent {
  ps = inject(WorkoutService); private router = inject(Router); fmt = formatDuration;
  list = viewChild.required<FolderListComponent>('list');
  total = workoutSeconds; counts = workoutCounts;
  open(p: Workout, e: Event) { if (!fromKebab(e) && !(e.target as HTMLElement).closest('.drag-handle')) this.router.navigate(['/workouts', p.id]); }
  menu(p: Workout): KebabItem[] {
    const key = (w: Workout) => w.folderId && this.ps.folder(w.folderId) ? w.folderId : '';
    const sibs = this.ps.workouts().filter(x => key(x) === key(p)), i = sibs.findIndex(x => x.id === p.id);
    return [
      { label: 'Öffnen', run: () => this.router.navigate(['/workouts', p.id]) },
      { label: 'Bearbeiten', run: () => this.router.navigate(['/workouts', p.id, 'edit']) },
      { label: 'Duplizieren', run: () => this.router.navigate(['/workouts', 'new'], { queryParams: { copy: p.id } }) },
      { label: 'In Ordner verschieben …', run: () => this.list().askMove(p) },
      ...(i > 0 ? [{ label: '↑ Nach oben', run: () => this.ps.moveTo(p.id, sibs[i - 1].id) }] : []),
      ...(i < sibs.length - 1 ? [{ label: '↓ Nach unten', run: () => this.ps.moveTo(p.id, sibs[i + 1].id) }] : []),
      { label: 'Löschen', danger: true, run: () => { if (confirm(`„${p.name}“ wirklich löschen?`)) this.ps.remove(p.id); } },
    ];
  }
}
