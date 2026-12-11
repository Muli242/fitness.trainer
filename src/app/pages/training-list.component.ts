import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { WorkoutService } from '../core/workout.service';
import { TrainingService } from '../core/training.service';
import { Folder, Training, formatHms, workoutSeconds } from '../core/models';
import { KebabComponent, KebabItem, fromKebab } from '../shared/kebab.component';
import { DragListDirective, DragReorder } from '../shared/drag-list.directive';

const OPEN_KEY = 'ft_folders_open';

@Component({
  selector: 'app-training-list', standalone: true, host: { '(document:keydown.escape)': 'fabOpen.set(false)' }, imports: [RouterLink, NgTemplateOutlet, KebabComponent, DragListDirective],
  template: `
    @if (ts.folders().length) {
      <div class="span-all folders" appDragList (reorder)="onFolders($event)">
        @for (f of ts.folders(); track f.id) {
          <section class="folder" data-drag>
            <div class="folder-head" role="button" tabindex="0" [attr.aria-expanded]="isOpen(f.id)" (click)="headClick(f.id, $event)" (keydown.enter)="headClick(f.id, $event)">
              <span class="drag-handle" aria-label="Ordner verschieben (ziehen)" title="Ziehen zum Sortieren">⠿</span>
              <span class="folder-ico" aria-hidden="true">{{ isOpen(f.id) ? '📂' : '📁' }}</span>
              <span class="ttl">{{ f.name }}</span>
              <span class="badge">{{ inFolder(f.id).length }}</span>
              <app-kebab [items]="folderMenu(f)" />
            </div>
            @if (isOpen(f.id)) {
              <div class="folder-body" appDragList (reorder)="onTrainings(f.id, $event)">
                @for (t of inFolder(f.id); track t.id) { <ng-container *ngTemplateOutlet="card; context: { $implicit: t }" /> }
              </div>
              @if (!inFolder(f.id).length) { <p class="muted small folder-empty">Ordner ist leer. Training über das Menü ⋮ → „In Ordner verschieben“ hierher legen.</p> }
            }
          </section>
        }
      </div>
    }

    <div class="tgrid span-all" appDragList (reorder)="onTrainings('', $event)">
      @for (t of rootTrainings(); track t.id) { <ng-container *ngTemplateOutlet="card; context: { $implicit: t }" /> }
    </div>
    @if (!ts.trainings().length && !ts.folders().length) {
      <div class="card center span-all"><h2>Bereit</h2><p class="muted sub-text">Noch keine Trainings vorhanden. Ein Training fasst mehrere Workouts zusammen.</p></div>
    }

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

    @if (moving(); as m) {
      <div class="overlay" (click)="moving.set(null)">
        <div class="dialog" role="dialog" aria-modal="true" aria-label="In Ordner verschieben" (click)="$event.stopPropagation()">
          <h3>„{{ m.name }}“ verschieben nach</h3>
          <button class="kebab-item" type="button" [class.cur]="!m.folderId" (click)="moveTo(m, undefined)">📋 Oberste Ebene (kein Ordner)</button>
          @for (f of ts.folders(); track f.id) {
            <button class="kebab-item" type="button" [class.cur]="m.folderId === f.id" (click)="moveTo(m, f.id)">📁 {{ f.name }}</button>
          }
          <button class="kebab-item" type="button" (click)="moveToNew(m)">＋ Neuer Ordner …</button>
          <div class="row"><button class="btn secondary" type="button" (click)="moving.set(null)">Abbrechen</button></div>
        </div>
      </div>
    }
    @if (fabOpen()) {
      <div class="fab-backdrop" (click)="fabOpen.set(false)"></div>
      <div class="fab-actions" role="menu">
        <button class="fab-act" type="button" role="menuitem" (click)="fabOpen.set(false); newFolder()"><span class="fab-lbl">Neuer Ordner</span><span class="fab-mini">📁</span></button>
        <a class="fab-act" role="menuitem" routerLink="/trainings/new"><span class="fab-lbl">Neues Training</span><span class="fab-mini">🏋️</span></a>
      </div>
    }
    <button class="fab" type="button" (click)="fabOpen.set(!fabOpen())" [class.open]="fabOpen()" [attr.aria-expanded]="fabOpen()" aria-haspopup="menu" aria-label="Neu anlegen" title="Neu anlegen">+</button>`,
})
export class TrainingListComponent {
  ts = inject(TrainingService); private ps = inject(WorkoutService); private router = inject(Router); fmt = formatHms;
  moving = signal<Training | null>(null); fabOpen = signal(false);
  private openSet = signal<Set<string>>(this.readOpen());
  rootTrainings = computed(() => this.ts.trainings().filter(t => !t.folderId || !this.ts.folder(t.folderId)));
  inFolder = (id: string) => this.ts.trainings().filter(t => t.folderId === id);

  private readOpen() { try { return new Set<string>(JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]')); } catch { return new Set<string>(); } }
  isOpen(id: string) { return this.openSet().has(id); }
  toggle(id: string) {
    this.openSet.update(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    try { localStorage.setItem(OPEN_KEY, JSON.stringify([...this.openSet()])); } catch { /* ignorieren */ }
  }
  headClick(id: string, e: Event) { if (!fromKebab(e) && !(e.target as HTMLElement).closest('.drag-handle')) this.toggle(id); }

  total(t: Training) { return t.workoutIds.reduce((s, id) => s + workoutSeconds(this.ps.get(id)), 0); }
  open(t: Training, e: Event) { if (!fromKebab(e) && !(e.target as HTMLElement).closest('.drag-handle')) this.router.navigate(['/trainings', t.id]); }

  /** Reihenfolge innerhalb einer Liste (Ordner oder oberste Ebene) per Drag & Drop */
  onTrainings(folderId: string, r: DragReorder) {
    const l = folderId ? this.inFolder(folderId) : this.rootTrainings();
    if (l[r.from] && l[r.to]) this.ts.moveTo(l[r.from].id, l[r.to].id);
  }
  onFolders(r: DragReorder) { this.ts.reorderFolders(r.from, r.to); }

  newFolder() { const n = prompt('Name des neuen Ordners:')?.trim(); if (n) { const f = this.ts.addFolder(n); this.openSet.update(s => new Set(s).add(f.id)); } }
  moveTo(t: Training, folderId?: string) {
    this.ts.setFolder(t.id, folderId); this.moving.set(null);
    if (folderId && !this.isOpen(folderId)) this.toggle(folderId);
  }
  moveToNew(t: Training) {
    const n = prompt('Name des neuen Ordners:')?.trim();
    if (n) this.moveTo(t, this.ts.addFolder(n).id);
  }

  folderMenu(f: Folder): KebabItem[] {
    return [
      { label: this.isOpen(f.id) ? 'Zuklappen' : 'Aufklappen', run: () => this.toggle(f.id) },
      { label: 'Umbenennen', run: () => { const n = prompt('Neuer Name des Ordners:', f.name)?.trim(); if (n) this.ts.renameFolder(f.id, n); } },
      { label: 'Löschen', danger: true, run: () => {
        const n = this.inFolder(f.id).length;
        if (confirm(`Ordner „${f.name}“ löschen?${n ? ` Die ${n} Training${n > 1 ? 's' : ''} darin bleiben erhalten und landen auf oberster Ebene.` : ''}`)) this.ts.removeFolder(f.id);
      } },
    ];
  }
  menu(t: Training): KebabItem[] {
    const l = t.folderId && this.ts.folder(t.folderId) ? this.inFolder(t.folderId) : this.rootTrainings(), i = l.findIndex(x => x.id === t.id);
    return [
      { label: 'Öffnen', run: () => this.router.navigate(['/trainings', t.id]) },
      { label: 'Bearbeiten', run: () => this.router.navigate(['/trainings', t.id, 'edit']) },
      { label: 'In Ordner verschieben …', run: () => this.moving.set(t) },
      ...(i > 0 ? [{ label: '↑ Nach oben', run: () => this.ts.moveTo(t.id, l[i - 1].id) }] : []),
      ...(i < l.length - 1 ? [{ label: '↓ Nach unten', run: () => this.ts.moveTo(t.id, l[i + 1].id) }] : []),
      { label: 'Löschen', danger: true, run: () => { if (confirm(`„${t.name}“ wirklich löschen?`)) this.ts.remove(t.id); } },
    ];
  }
}
