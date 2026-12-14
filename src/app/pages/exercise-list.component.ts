import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ExerciseService } from '../core/exercise.service';
import { ExerciseActions } from '../core/exercise-actions.service';
import { Exercise } from '../core/models';
import { KebabComponent, KebabItem, fromKebab } from '../shared/kebab.component';
import { FolderListComponent } from '../shared/folder-list.component';

@Component({
  selector: 'app-exercise-list', standalone: true, imports: [FormsModule, KebabComponent, FolderListComponent],
  template: `
    <div class="filters span-all">
      <input class="search-bar" type="search" placeholder="Suchen…" [ngModel]="q()" (ngModelChange)="q.set($event)">
    </div>
    <app-folder-list #list [items]="items()" [source]="es" [folderOf]="folderOf" openKey="ft_exercise_folders_open" [flat]="!!q().trim()"
      newLabel="Neue Übung" newLink="/exercises/new" newIcon="💪" [emptyText]="q().trim() ? 'Keine Übungen gefunden.' : 'Noch keine Übungen vorhanden.'"
      (move)="es.setFolder($event.id, $event.folderId)">
      <ng-template #card let-ex>
        <article class="card clickable ex-card" data-drag tabindex="0" (click)="open(ex, $event)" (keydown.enter)="open(ex, $event)">
          <h2><span class="ttl">{{ ex.name }}</span><app-kebab [items]="menu(ex)" /></h2>
          <div class="ex-target">{{ ex.target }}</div>
          <div class="ex-purpose"><span>{{ ex.purpose }}</span></div>
        </article>
      </ng-template>
    </app-folder-list>`,
})
export class ExerciseListComponent {
  es = inject(ExerciseService); private act = inject(ExerciseActions); private router = inject(Router);
  q = signal('');
  items = computed(() => this.es.search(this.q()));
  list = viewChild.required<FolderListComponent>('list');
  folderOf = (e: Exercise) => this.es.folderOf(e.id);
  open(ex: Exercise, e: Event) { if (!fromKebab(e)) this.router.navigate(['/exercises', ex.id]); }
  menu(ex: Exercise): KebabItem[] {
    const m: KebabItem[] = [
      { label: 'Öffnen', run: () => this.router.navigate(['/exercises', ex.id]) },
      ...(this.es.isFixed(ex.id) ? [] : [{ label: 'Bearbeiten', run: () => this.router.navigate(['/exercises', ex.id, 'edit']) }]),
      { label: 'In Ordner verschieben …', run: () => this.list().askMove(ex) },
    ];
    if (this.act.canRemove(ex)) m.push({ label: this.act.removeLabel(ex), danger: true, run: () => this.act.remove(ex) });
    return m;
  }
}
