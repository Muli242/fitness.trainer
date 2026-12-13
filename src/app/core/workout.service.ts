import { Injectable, signal } from '@angular/core';
import { WorkoutEntry, WorkoutItem, Workout, clampRounds } from './models';
import { FolderStore } from './folder-store';
import { ImportResult } from './file-io';
import { moveItem } from '../shared/drag-list.directive';

const KEY = 'ft_workouts', FKEY = 'ft_workout_folders';
const LEGACY_KEY = 'ft_plans';   // bis zur Umbenennung Trainingsplan → Workout; bleibt als Sicherung erhalten
@Injectable({ providedIn: 'root' })
export class WorkoutService {
  readonly workouts = signal<Workout[]>(this.read());
  private read(): Workout[] { try { return JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY) ?? '[]'); } catch { return []; } }
  private persist(list: Workout[]) { this.workouts.set(list); localStorage.setItem(KEY, JSON.stringify(list)); }
  private fs = new FolderStore(FKEY);
  readonly folders = this.fs.folders;
  folder(id?: string) { return this.fs.folder(id); }
  addFolder(name: string) { return this.fs.add(name); }
  renameFolder(id: string, name: string) { this.fs.rename(id, name); }
  /** Ordner löschen; seine Workouts landen wieder auf oberster Ebene */
  removeFolder(id: string) { this.fs.remove(id); this.persist(this.workouts().map(w => w.folderId === id ? (({ folderId, ...r }) => r)(w) : w)); }
  reorderFolders(from: number, to: number) { this.fs.reorder(from, to); }
  /** Workout in einen Ordner (oder auf oberste Ebene = undefined) verschieben */
  setFolder(id: string, folderId?: string) {
    this.persist(this.workouts().map(w => w.id !== id ? w : folderId ? { ...w, folderId } : (({ folderId: _f, ...r }) => r)(w)));
  }
  get(id: string) { return this.workouts().find(p => p.id === id); }
  save(p: Workout) {
    const list = this.workouts();
    this.persist(list.some(x => x.id === p.id) ? list.map(x => x.id === p.id ? p : x) : [...list, p]);
  }
  /** vertauscht zwei Workouts in der Reihenfolge */
  swap(a: string, b: string) {
    const l = [...this.workouts()], i = l.findIndex(x => x.id === a), j = l.findIndex(x => x.id === b);
    if (i < 0 || j < 0) return;
    [l[i], l[j]] = [l[j], l[i]]; this.persist(l);
  }
  /** Workout `fromId` an die Position von `toId` setzen (Drag & Drop) */
  moveTo(fromId: string, toId: string) {
    const l = this.workouts(), a = l.findIndex(x => x.id === fromId), b = l.findIndex(x => x.id === toId);
    if (a >= 0 && b >= 0) this.persist(moveItem(l, a, b));
  }
  remove(id: string) { this.persist(this.workouts().filter(p => p.id !== id)); }
  newId() { return crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2); }

  exportData() { return { app: 'fitness-trainer', version: 2, workoutFolders: this.folders(), workouts: this.workouts() }; }
  /** Importiert Workouts; gleiche id = bestehendes Workout wird überschrieben */
  importData(raw: any): ImportResult {
    this.fs.merge(raw?.workoutFolders);
    const list = Array.isArray(raw) ? raw : (raw?.workouts ?? raw?.plans);   // plans = alte Exportdateien
    if (!Array.isArray(list)) throw new Error('Keine Workouts in der Datei gefunden.');
    const res: ImportResult = { added: 0, updated: 0, skipped: 0 };
    let all = [...this.workouts()];
    for (const item of list) {
      const p = this.normalize(item);
      if (!p) { res.skipped++; continue; }
      if (all.some(x => x.id === p.id)) { all = all.map(x => x.id === p.id ? p : x); res.updated++; } else { all.push(p); res.added++; }
    }
    const known = new Set(this.folders().map(f => f.id));   // Verweis auf unbekannten Ordner → oberste Ebene
    all = all.map(w => w.folderId && !known.has(w.folderId) ? (({ folderId, ...r }) => r)(w) : w);
    this.persist(all);
    return res;
  }
  private normalize(p: any): Workout | null {
    if (!p || typeof p.name !== 'string' || !p.name.trim() || !Array.isArray(p.items)) return null;
    const leaf = (i: any): WorkoutItem[] => {
      const d = Number(i?.durationSeconds);
      if (!isFinite(d) || d < 0) return [];
      if (i.pause === true) return [{ pause: true, durationSeconds: Math.round(d) }];
      return typeof i.exerciseId === 'string' ? [{ exerciseId: i.exerciseId, durationSeconds: Math.round(d), ...(i.half === false ? { half: false } : {}) }] : [];
    };
    const items = p.items.flatMap((e: any): WorkoutEntry[] => {
      if (e && Array.isArray(e.items)) {
        const sub = e.items.flatMap(leaf);
        return sub.length ? [{ name: typeof e.name === 'string' ? e.name.trim().slice(0, 40) : '', rounds: clampRounds(e.rounds), items: sub }] : [];
      }
      return leaf(e);
    });
    if (!items.length) return null;
    return { id: typeof p.id === 'string' && p.id ? p.id : this.newId(), name: p.name.trim(),
      description: typeof p.description === 'string' ? p.description : '', items, rounds: clampRounds(p.rounds),
      ...(typeof p.folderId === 'string' && p.folderId ? { folderId: p.folderId } : {}) };
  }
}
