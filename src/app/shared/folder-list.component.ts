import { NgTemplateOutlet } from '@angular/common';
import { Component, HostListener, Signal, TemplateRef, computed, contentChild, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Folder } from '../core/models';
import { DragListDirective, DragReorder } from './drag-list.directive';
import { KebabComponent, KebabItem, fromKebab } from './kebab.component';

/** Was eine Liste mit Ordnern von ihrem Service braucht (TrainingService, WorkoutService, ExerciseService) */
export interface FolderHost {
  folders: Signal<Folder[]>;
  folder(id?: string): Folder | undefined;
  addFolder(name: string): Folder;
  renameFolder(id: string, name: string): void;
  removeFolder(id: string): void;
  reorderFolders(from: number, to: number): void;
}
interface Entry { id: string; }

/**
 * Liste mit einer Ordner-Ebene, Floating-Menü („Neu“ + „Neuer Ordner“) und Verschieben-Dialog – gemeinsam für Trainings, Workouts und Übungen.
 * Die Karte liefert die aufrufende Seite als `<ng-template #card let-item>`; sie braucht `data-drag` und (bei `sortable`) einen `.drag-handle`.
 * Menüeintrag „In Ordner verschieben …“ ruft `askMove(item)` auf.
 */
@Component({
  selector: 'app-folder-list', standalone: true, imports: [NgTemplateOutlet, RouterLink, KebabComponent, DragListDirective],
  template: `
    @if (!flat() && source().folders().length) {
      <div class="span-all folders" appDragList (reorder)="onFolders($event)">
        @for (f of source().folders(); track f.id) {
          <section class="folder" data-drag>
            <div class="folder-head" role="button" tabindex="0" [attr.aria-expanded]="isOpen(f.id)" (click)="headClick(f.id, $event)" (keydown.enter)="headClick(f.id, $event)">
              <span class="drag-handle" aria-label="Ordner verschieben (ziehen)" title="Ziehen zum Sortieren">⠿</span>
              <span class="folder-ico" aria-hidden="true">{{ isOpen(f.id) ? '📂' : '📁' }}</span>
              <span class="ttl">{{ f.name }}</span>
              <span class="badge">{{ inFolder(f.id).length }}</span>
              <app-kebab [items]="folderMenu(f)" />
            </div>
            @if (isOpen(f.id)) {
              <div class="folder-body" appDragList (reorder)="onItems(f.id, $event)">
                @for (it of inFolder(f.id); track it.id) { <ng-container *ngTemplateOutlet="card(); context: { $implicit: it }" /> }
              </div>
              @if (!inFolder(f.id).length) { <p class="muted small folder-empty">Ordner ist leer. Eintrag über das Menü ⋮ → „In Ordner verschieben“ hierher legen.</p> }
            }
          </section>
        }
      </div>
    }

    <div class="tgrid span-all" appDragList (reorder)="onItems('', $event)">
      @for (it of rootItems(); track it.id) { <ng-container *ngTemplateOutlet="card(); context: { $implicit: it }" /> }
    </div>
    @if (!items().length) { <div class="card center span-all"><h2>Bereit</h2><p class="muted sub-text">{{ emptyText() }}</p></div> }

    @if (moving(); as m) {
      <div class="fl-overlay" (click)="moving.set(null)">
        <div class="fl-dialog" role="dialog" aria-modal="true" aria-label="In Ordner verschieben" (click)="$event.stopPropagation()">
          <h3>Verschieben nach</h3>
          <button class="kebab-item" type="button" [class.cur]="!currentFolder(m)" (click)="moveTo(m, undefined)">📋 Oberste Ebene (kein Ordner)</button>
          @for (f of source().folders(); track f.id) {
            <button class="kebab-item" type="button" [class.cur]="currentFolder(m) === f.id" (click)="moveTo(m, f.id)">📁 {{ f.name }}</button>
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
        @if (extraLabel() && extraLink()) {
          <a class="fab-act" role="menuitem" [routerLink]="extraLink()"><span class="fab-lbl">{{ extraLabel() }}</span><span class="fab-mini">{{ extraIcon() }}</span></a>
        }
        <a class="fab-act" role="menuitem" [routerLink]="newLink()"><span class="fab-lbl">{{ newLabel() }}</span><span class="fab-mini">{{ newIcon() }}</span></a>
      </div>
    }
    <button class="fab" type="button" (click)="fabOpen.set(!fabOpen())" [class.open]="fabOpen()" [attr.aria-expanded]="fabOpen()" aria-haspopup="menu" aria-label="Neu anlegen" title="Neu anlegen">+</button>`,
  styles: [':host{display:contents}'],
})
export class FolderListComponent {
  items = input.required<readonly Entry[]>();
  source = input.required<FolderHost>();
  /** Ordner-id eines Eintrags (Standard: Feld `folderId`) */
  folderOf = input<(it: any) => string | undefined>((it) => it.folderId);
  /** Schlüssel für den Auf-/Zuklapp-Zustand */
  openKey = input.required<string>();
  /** Einträge sind per Drag & Drop sortierbar (Karte braucht `.drag-handle`) */
  sortable = input(false);
  /** Ohne Ordner anzeigen (z. B. bei aktiver Suche) */
  flat = input(false);
  newLabel = input.required<string>();
  newLink = input.required<string>();
  newIcon = input('🏋️');
  /** optionaler zusätzlicher Eintrag im Floating-Menü (z. B. Quick Edit) */
  extraLabel = input('');
  extraLink = input('');
  extraIcon = input('⚡');
  emptyText = input('Noch nichts vorhanden.');
  card = contentChild.required<TemplateRef<any>>('card');

  reorder = output<{ fromId: string; toId: string }>();
  move = output<{ id: string; folderId?: string }>();

  moving = signal<Entry | null>(null);
  fabOpen = signal(false);
  private openSet = signal<Set<string>>(new Set());
  private loaded = false;

  rootItems = computed(() => { const h = this.source(), f = this.folderOf(); return this.flat() ? this.items() : this.items().filter(i => !h.folder(f(i))); });
  inFolder = (id: string) => this.items().filter(i => this.folderOf()(i) === id);
  currentFolder = (i: Entry) => { const f = this.folderOf()(i); return this.source().folder(f) ? f : undefined; };

  @HostListener('document:keydown.escape') esc() { this.fabOpen.set(false); }

  private ensureLoaded() {
    if (this.loaded) return; this.loaded = true;
    try { this.openSet.set(new Set<string>(JSON.parse(localStorage.getItem(this.openKey()) ?? '[]'))); } catch { /* leer */ }
  }
  isOpen(id: string) { this.ensureLoaded(); return this.openSet().has(id); }
  toggle(id: string) {
    this.ensureLoaded();
    this.openSet.update(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    try { localStorage.setItem(this.openKey(), JSON.stringify([...this.openSet()])); } catch { /* ignorieren */ }
  }
  headClick(id: string, e: Event) { if (!fromKebab(e) && !(e.target as HTMLElement).closest('.drag-handle')) this.toggle(id); }

  /** Reihenfolge innerhalb einer Liste (Ordner oder oberste Ebene) */
  onItems(folderId: string, r: DragReorder) {
    const l = folderId ? this.inFolder(folderId) : this.rootItems();
    if (this.sortable() && l[r.from] && l[r.to]) this.reorder.emit({ fromId: l[r.from].id, toId: l[r.to].id });
  }
  onFolders(r: DragReorder) { this.source().reorderFolders(r.from, r.to); }

  newFolder() { const n = prompt('Name des neuen Ordners:')?.trim(); if (n) { const f = this.source().addFolder(n); this.ensureLoaded(); this.toggle(f.id); } }
  /** Menüeintrag „In Ordner verschieben …“ */
  askMove(item: Entry) { this.moving.set(item); }
  moveTo(item: Entry, folderId?: string) {
    this.move.emit({ id: item.id, folderId }); this.moving.set(null);
    if (folderId && !this.isOpen(folderId)) this.toggle(folderId);
  }
  moveToNew(item: Entry) { const n = prompt('Name des neuen Ordners:')?.trim(); if (n) this.moveTo(item, this.source().addFolder(n).id); }

  folderMenu(f: Folder): KebabItem[] {
    return [
      { label: this.isOpen(f.id) ? 'Zuklappen' : 'Aufklappen', run: () => this.toggle(f.id) },
      { label: 'Umbenennen', run: () => { const n = prompt('Neuer Name des Ordners:', f.name)?.trim(); if (n) this.source().renameFolder(f.id, n); } },
      { label: 'Löschen', danger: true, run: () => {
        const n = this.inFolder(f.id).length;
        if (confirm(`Ordner „${f.name}“ löschen?${n ? ` Die ${n} Einträge darin bleiben erhalten und landen auf oberster Ebene.` : ''}`)) this.source().removeFolder(f.id);
      } },
    ];
  }
}
