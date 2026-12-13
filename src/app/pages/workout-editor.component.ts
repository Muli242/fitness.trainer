import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ExerciseService } from '../core/exercise.service';
import { WorkoutService } from '../core/workout.service';
import { SoundService } from '../core/sound.service';
import { DragListDirective, DragReorder, moveItem } from '../shared/drag-list.directive';
import { Exercise, WorkoutEntry, WorkoutGroup, WorkoutItem, clampRounds, colorEntries, colorOf, expandEntries, formatDuration, isGroup } from '../core/models';

@Component({
  selector: 'app-workout-editor', standalone: true, imports: [FormsModule, DragListDirective],
  template: `
    <section class="card pe-head">
      <h2>{{ id() ? 'Workout bearbeiten' : 'Neuer Workout' }}</h2>
      <label>Name<input class="field" [(ngModel)]="name" placeholder="z. B. Morgen-Mobility"></label>
      @if (ps.folders().length) {
        <label>Ordner<select class="field" [ngModel]="folderId()" (ngModelChange)="folderId.set($event)">
          <option value="">– kein Ordner –</option>
          @for (f of ps.folders(); track f.id) { <option [value]="f.id">{{ f.name }}</option> }
        </select></label>
      }
      <label>Beschreibung<textarea class="field" rows="2" [(ngModel)]="description"></textarea></label>
      <label>Runden (Durchläufe der gesamten Übungsfolge)
        <input class="field" type="number" min="1" max="20" step="1" [ngModel]="rounds()" (ngModelChange)="rounds.set(clamp($event))"></label>
      <div class="summary"><strong>Gesamtdauer:</strong> {{ fmt(total()) }} · {{ exCount() }} Übungen je Runde
        @if (rounds() > 1) { · {{ rounds() }} Runden }</div>
    </section>

    <section class="card pe-flow">
      <h3>Ablauf</h3>
      <div appDragList (reorder)="reorderTop($event)">
      @for (e of colored(); track $index; let i = $index) {
        @if (grp(e); as g) {
          <div class="group" data-drag>
            <div class="item group-head"><div class="gline">
              <span class="drag-handle" aria-label="Gruppe verschieben (ziehen)" title="Ziehen zum Sortieren">⠿</span>
              <button class="icon" (click)="toggleCollapse(g)" [attr.aria-expanded]="!isCollapsed(g)" [attr.aria-label]="isCollapsed(g) ? 'Gruppe ausklappen' : 'Gruppe einklappen'">{{ isCollapsed(g) ? '▸' : '▾' }}</button>
              <input class="search-bar gname" maxlength="40" placeholder="Gruppenname (z. B. Zirkel A)" [ngModel]="g.name" (ngModelChange)="setGroup(i, { name: $event })">
              <button class="icon" (click)="deleteGroup(i)" aria-label="Gruppe löschen" title="Gruppe löschen">🗑</button>
            </div></div>
            @if (isCollapsed(g)) {
              <div class="muted small" style="padding:0 .25rem .4rem">{{ g.items.length }} Einträge · {{ g.rounds }}× · {{ fmt(groupSec(g)) }}</div>
            } @else {
              <div class="item edit"><span class="muted grow">Wiederholungen der Gruppe</span>
                <input class="dur" type="number" min="1" max="20" [ngModel]="g.rounds" (ngModelChange)="setGroup(i, { rounds: clamp($event) })">
                <button class="btn secondary" (click)="addToGroup(g)">＋ Übung</button>
                <button class="btn secondary" (click)="duplicate(i)">⧉ Duplizieren</button>
                <button class="btn secondary" (click)="ungroup(i)">Auflösen</button></div>
              <div appDragList (reorder)="reorderIn(i, $event)">
              @for (it of g.items; track $index; let j = $index) {
                <div class="item sub" data-drag>
                  <span class="drag-handle" aria-label="Verschieben (ziehen)" title="Ziehen zum Sortieren">⠿</span>
                  <span class="sw" [style.background]="col(it)"></span>
                  <span class="grow">{{ label(it) }}</span>
                  @if (!it.pause) { <button class="icon half" [class.off]="it.half === false" [attr.aria-pressed]="it.half !== false" (click)="toggleHalf(i, j)" title="Halbzeitton dieser Übung" aria-label="Halbzeitton dieser Übung">½</button> }
                  <input class="dur" type="number" min="5" step="5" [ngModel]="it.durationSeconds" (ngModelChange)="setDur(i, j, $event)"> s
                  <button class="icon" (click)="removeIn(i, j)" aria-label="Entfernen">✕</button>
                </div>
              }
              </div>
            }
          </div>
        } @else {
          <div class="item" data-drag>
            <span class="drag-handle" aria-label="Verschieben (ziehen)" title="Ziehen zum Sortieren">⠿</span>
            <input type="checkbox" [checked]="sel().has(i)" (change)="toggle(i)" aria-label="Für Gruppe auswählen">
            <span class="sw" [style.background]="col(leaf(e))"></span>
            <span class="grow">{{ label(leaf(e)) }}</span>
            @if (!leaf(e).pause) { <button class="icon half" [class.off]="leaf(e).half === false" [attr.aria-pressed]="leaf(e).half !== false" (click)="toggleHalf(i, -1)" title="Halbzeitton dieser Übung" aria-label="Halbzeitton dieser Übung">½</button> }
            <input class="dur" type="number" min="5" step="5" [ngModel]="leaf(e).durationSeconds" (ngModelChange)="setDur(i, -1, $event)"> s
            <button class="icon" (click)="remove(i)" aria-label="Entfernen">✕</button>
          </div>
        }
      }
      </div>
      @if (!entries().length) { <p class="muted">Noch keine Übungen – unten hinzufügen.</p> }
      <div class="row">
        <button class="btn secondary" (click)="addPause()">⏸ Pause einfügen</button>
        <button class="btn secondary" (click)="groupSel()" [disabled]="sel().size < 1">▣ Auswahl gruppieren ({{ sel().size }})</button>
      </div>
      @if (sel().size && groups().length) {
        <select class="search-bar" aria-label="Auswahl einer bestehenden Gruppe hinzufügen" (change)="moveSelToGroup($any($event.target).value); $any($event.target).value = ''">
          <option value="">↳ Auswahl in bestehende Gruppe verschieben …</option>
          @for (g of groups(); track g.id) { <option [value]="g.id">{{ g.name || 'Gruppe ohne Namen' }}</option> }
        </select>
      }
      <p class="muted small" style="text-align:center;margin-top:.5rem">Einzelne Einträge per Häkchen auswählen und zu einer Gruppe zusammenfassen. Eine Gruppe lässt sich mehrfach wiederholen. Mit ⠿ ziehst du Einträge in die gewünschte Reihenfolge, ½ schaltet den Halbzeitton einer Übung ein/aus@if (!halfGlobal()) { (in den Settings ist der Halbzeitton derzeit ausgeschaltet) }.</p>
    </section>

    <section class="card pe-add">
      <h3>Übungen hinzufügen</h3>
      @if (groups().length) {
        <label>Hinzufügen zu
          <select class="field" [ngModel]="addTo()" (ngModelChange)="addTo.set($event)">
            <option value="">Ende des Ablaufs</option>
            @for (g of groups(); track g.id) { <option [value]="g.id">Gruppe: {{ g.name || 'ohne Namen' }}</option> }
          </select></label>
      }
      <input class="search-bar" type="search" placeholder="Suchen…" [ngModel]="q()" (ngModelChange)="q.set($event)">
      @for (ex of filtered(); track ex.id) {
        <div class="item"><span class="grow"><strong>{{ ex.name }}</strong><br><small class="muted">{{ ex.target }}</small></span>
          <button class="btn secondary" (click)="add(ex)">+ Hinzufügen</button></div>
      }
    </section>

    <div class="row sticky">
      <button class="btn primary" [disabled]="!name.trim() || !entries().length" (click)="save()">💾 Speichern</button>
      <button class="btn secondary" (click)="router.navigate(['/workouts'])">Abbrechen</button>
    </div>`,
})
export class WorkoutEditorComponent {
  es = inject(ExerciseService); private snd = inject(SoundService); ps = inject(WorkoutService); router = inject(Router); private route = inject(ActivatedRoute);
  fmt = formatDuration; clamp = clampRounds;
  id = signal<string | undefined>(undefined);
  name = ''; description = ''; folderId = signal('');
  entries = signal<WorkoutEntry[]>([]);
  rounds = signal(1);
  sel = signal<Set<number>>(new Set());
  q = signal('');
  addTo = signal('');   // '' = Ende des Ablaufs, sonst Gruppen-id
  groups = computed(() => this.entries().filter(isGroup));
  halfGlobal = computed(() => this.snd.cfg().sounds.half !== 'off');
  filtered = computed(() => this.es.search(this.q()));
  colored = computed(() => colorEntries(this.entries()));
  total = computed(() => expandEntries(this.entries(), this.rounds()).reduce((s, i) => s + (i.durationSeconds || 0), 0));
  exCount = computed(() => expandEntries(this.entries(), 1).filter(i => !i.pause).length);

  constructor() {
    const id = this.route.snapshot.paramMap.get('id'), copyOf = this.route.snapshot.queryParamMap.get('copy');
    const p = this.ps.get(id ?? copyOf ?? '');
    if (p) {
      // Duplikat: wie ein neues Workout (ohne id), wird erst beim Speichern angelegt
      if (id) this.id.set(p.id);
      this.name = id ? p.name : `${p.name} (Kopie)`.slice(0, 80); this.description = p.description; this.folderId.set(p.folderId && this.ps.folder(p.folderId) ? p.folderId : '');   // Kopie bleibt im selben Ordner
       this.rounds.set(clampRounds(p.rounds ?? 1));
      this.entries.set(p.items.map(e => isGroup(e) ? { ...e, id: id ? (e.id ?? this.gid()) : this.gid(), items: e.items.map(i => ({ ...i })) } : { ...e }));
    }
  }
  collapsed = signal<Set<string>>(new Set());
  isCollapsed(g: WorkoutGroup) { return !!g.id && this.collapsed().has(g.id); }
  toggleCollapse(g: WorkoutGroup) { if (!g.id) return; this.collapsed.update(s => { const n = new Set(s); n.has(g.id!) ? n.delete(g.id!) : n.add(g.id!); return n; }); }
  groupSec(g: WorkoutGroup) { return g.items.reduce((s, i) => s + i.durationSeconds, 0) * g.rounds; }
  private gid() { return crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2); }
  /** Gruppe samt Übungen direkt dahinter duplizieren */
  duplicate(i: number) {
    this.edit(l => { const g = l[i] as WorkoutGroup;
      l.splice(i + 1, 0, { ...g, id: this.gid(), name: g.name ? `${g.name} (Kopie)`.slice(0, 40) : '', items: g.items.map(it => ({ ...it })) }); return l; });
  }
  grp(e: WorkoutEntry): WorkoutGroup | null { return isGroup(e) ? e : null; }
  leaf(e: WorkoutEntry): WorkoutItem { return e as WorkoutItem; }
  col(i: WorkoutItem) { return colorOf(i); }
  label(i: WorkoutItem) { return i.pause ? '⏸ Pause' : (this.es.byId(i.exerciseId!)?.name ?? 'Unbekannte Übung'); }

  private edit(f: (l: WorkoutEntry[]) => WorkoutEntry[]) { this.entries.update(l => f([...l])); this.sel.set(new Set()); }
  /** hängt einen Eintrag ans Ende des Ablaufs bzw. – falls gewählt – ans Ende einer bestehenden Gruppe */
  private append(item: WorkoutItem) {
    const gid = this.addTo();
    this.entries.update(l => gid && l.some(e => isGroup(e) && e.id === gid)
      ? l.map(e => isGroup(e) && e.id === gid ? { ...e, items: [...e.items, item] } : e)
      : [...l, item]);
  }
  add(e: Exercise) { this.append({ exerciseId: e.id, durationSeconds: e.durationSeconds ?? 20 }); }
  addPause() { this.append({ pause: true, durationSeconds: this.es.pause().durationSeconds ?? 30 }); }
  /** Button „＋ Übung“ in einer Gruppe: Ziel setzen und zur Auswahl springen */
  addToGroup(g: WorkoutGroup) {
    if (!g.id) return;
    this.addTo.set(g.id);
    setTimeout(() => document.querySelector('.pe-add')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  deleteGroup(i: number) {
    const g = this.entries()[i] as WorkoutGroup;
    if (!confirm(`Gruppe „${g.name || 'ohne Namen'}“ mit ${g.items.length} Eintr${g.items.length === 1 ? 'ag' : 'ägen'} löschen? (Zum Behalten der Übungen stattdessen „Auflösen“ wählen.)`)) return;
    if (g.id && this.addTo() === g.id) this.addTo.set('');
    this.edit(l => l.filter((_, x) => x !== i));
  }
  /** Ausgewählte Einzeleinträge ans Ende einer bestehenden Gruppe verschieben */
  moveSelToGroup(gid: string) {
    const s = this.sel(); if (!gid || !s.size) return;
    this.edit(l => {
      const moved = [...s].sort((a, b) => a - b).map(i => l[i] as WorkoutItem);
      return l.filter((_, i) => !s.has(i)).map(e => isGroup(e) && e.id === gid ? { ...e, items: [...e.items, ...moved] } : e);
    });
  }
  /** Drag & Drop */
  reorderTop(r: DragReorder) { this.edit(l => moveItem(l, r.from, r.to)); }
  reorderIn(i: number, r: DragReorder) {
    this.entries.update(l => l.map((e, x) => x === i ? { ...(e as WorkoutGroup), items: moveItem((e as WorkoutGroup).items, r.from, r.to) } : e));
  }
  /** Halbzeitton einer Übung: Standard = an; gespeichert wird nur „aus“ */
  toggleHalf(i: number, j: number) {
    const flip = (it: WorkoutItem): WorkoutItem => { const { half, ...r } = it; return half === false ? r : { ...r, half: false }; };
    this.entries.update(l => l.map((e, x) => x !== i ? e : j < 0 ? flip(e as WorkoutItem) : { ...(e as WorkoutGroup), items: (e as WorkoutGroup).items.map((it, y) => y === j ? flip(it) : it) }));
  }
  remove(i: number) { this.edit(l => l.filter((_, x) => x !== i)); }
  setDur(i: number, j: number, v: number) {
    const d = Math.max(0, Math.round(+v || 0));
    this.entries.update(l => l.map((e, x) => x !== i ? e : j < 0 ? { ...(e as WorkoutItem), durationSeconds: d }
      : { ...(e as WorkoutGroup), items: (e as WorkoutGroup).items.map((it, y) => y === j ? { ...it, durationSeconds: d } : it) }));
  }
  setGroup(i: number, patch: Partial<WorkoutGroup>) { this.entries.update(l => l.map((e, x) => x === i ? { ...(e as WorkoutGroup), ...patch } : e)); }
  removeIn(i: number, j: number) {   // letzte Übung entfernt = Gruppe verschwindet
    this.edit(l => l.flatMap((e, x) => { if (x !== i) return [e]; const it = (e as WorkoutGroup).items.filter((_, y) => y !== j); return it.length ? [{ ...(e as WorkoutGroup), items: it }] : []; }));
  }
  toggle(i: number) { this.sel.update(s => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; }); }
  /** Ausgewählte Einzeleinträge → eine Gruppe an der Position des ersten Eintrags */
  groupSel() {
    const s = this.sel(), idx = [...s].sort((a, b) => a - b);
    if (!idx.length) return;
    this.edit(l => {
      const items = idx.map(i => l[i] as WorkoutItem), n = idx.length;
      const g: WorkoutGroup = { id: this.gid(), name: `Gruppe ${l.filter(isGroup).length + 1}`, rounds: 1, items };
      return l.flatMap((e, i) => i === idx[0] ? [g] : s.has(i) ? [] : [e]).slice(0, l.length - n + 1);
    });
  }
  ungroup(i: number) { this.edit(l => l.flatMap((e, x) => x === i ? (e as WorkoutGroup).items : [e])); }

  save() {
    this.ps.save({ id: this.id() ?? this.ps.newId(), name: this.name.trim(), description: this.description.trim(), items: this.entries(), rounds: this.rounds(), ...(this.folderId() ? { folderId: this.folderId() } : {}) });
    this.router.navigate(['/workouts']);
  }
}
