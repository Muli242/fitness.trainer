import { Component, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { WorkoutService } from '../core/workout.service';
import { TrainingService } from '../core/training.service';
import { Training, formatHms, workoutSeconds } from '../core/models';
import { KebabComponent, KebabItem, fromKebab } from '../shared/kebab.component';
import { FolderListComponent } from '../shared/folder-list.component';

@Component({
  selector: 'app-training-list', standalone: true, imports: [KebabComponent, FolderListComponent],
  template: `
    <app-folder-list #list [items]="ts.trainings()" [source]="ts" openKey="ft_folders_open" [sortable]="true"
      newLabel="Neues Training" newLink="/trainings/new" newIcon="🏋️" emptyText="Noch keine Trainings vorhanden. Ein Training fasst mehrere Workouts zusammen."
      (reorder)="ts.moveTo($event.fromId, $event.toId)" (move)="ts.setFolder($event.id, $event.folderId)">
      <ng-template #card let-t>
        <article class="card clickable" data-drag tabindex="0" (click)="open(t, $event)" (keydown.enter)="open(t, $event)">
          @if (t.image) { <img class="card-img" [src]="t.image" alt=""> }
          <h2><span class="drag-handle" aria-label="Verschieben (ziehen)" title="Ziehen zum Sortieren">⠿</span><span class="ttl">{{ t.name }}</span><app-kebab [items]="menu(t)" /></h2>
          <div class="stats">
            <div class="stat-box"><span class="stat-label">Dauer</span><span class="stat-value">{{ fmt(total(t)) }}</span></div>
            <div class="stat-div"></div>
            <div class="stat-box"><span class="stat-label">Workouts</span><span class="stat-value">{{ t.workoutIds.length }}</span></div>
          </div>
        </article>
      </ng-template>
    </app-folder-list>`,
})
export class TrainingListComponent {
  ts = inject(TrainingService); private ps = inject(WorkoutService); private router = inject(Router); fmt = formatHms;
  list = viewChild.required<FolderListComponent>('list');

  total(t: Training) { return t.workoutIds.reduce((s, id) => s + workoutSeconds(this.ps.get(id)), 0); }
  open(t: Training, e: Event) { if (!fromKebab(e) && !(e.target as HTMLElement).closest('.drag-handle')) this.router.navigate(['/trainings', t.id]); }

  menu(t: Training): KebabItem[] {
    // Nachbarn in derselben Liste (Ordner bzw. oberste Ebene) für „nach oben/unten“
    const sibs = this.ts.trainings().filter(x => (x.folderId && this.ts.folder(x.folderId) ? x.folderId : '') === (t.folderId && this.ts.folder(t.folderId) ? t.folderId : '')), i = sibs.findIndex(x => x.id === t.id);
    return [
      { label: 'Öffnen', run: () => this.router.navigate(['/trainings', t.id]) },
      { label: 'Bearbeiten', run: () => this.router.navigate(['/trainings', t.id, 'edit']) },
      { label: 'In Ordner verschieben …', run: () => this.list().askMove(t) },
      ...(i > 0 ? [{ label: '↑ Nach oben', run: () => this.ts.moveTo(t.id, sibs[i - 1].id) }] : []),
      ...(i < sibs.length - 1 ? [{ label: '↓ Nach unten', run: () => this.ts.moveTo(t.id, sibs[i + 1].id) }] : []),
      { label: 'Löschen', danger: true, run: () => { if (confirm(`„${t.name}“ wirklich löschen?`)) this.ts.remove(t.id); } },
    ];
  }
}
