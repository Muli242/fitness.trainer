import { Injectable, signal } from '@angular/core';
import { Training } from './models';
import { FolderStore } from './folder-store';
import { moveItem } from '../shared/drag-list.directive';
import { ImportResult } from './file-io';

const KEY = 'ft_trainings', FKEY = 'ft_folders';
const IMG = /^data:image\/(jpeg|png|webp|gif);base64,/;

@Injectable({ providedIn: 'root' })
export class TrainingService {
  readonly trainings = signal<Training[]>(this.read());
  private fs = new FolderStore(FKEY);
  readonly folders = this.fs.folders;
  folder(id?: string) { return this.fs.folder(id); }
  addFolder(name: string) { return this.fs.add(name); }
  renameFolder(id: string, name: string) { this.fs.rename(id, name); }
  /** Ordner löschen; seine Trainings landen wieder auf oberster Ebene */
  removeFolder(id: string) {
    this.fs.remove(id);
    this.persist(this.trainings().map(t => t.folderId === id ? (({ folderId, ...r }) => r)(t) : t));
  }
  reorderFolders(from: number, to: number) { this.fs.reorder(from, to); }
  /** Training in einen Ordner (oder auf oberste Ebene = undefined) verschieben */
  setFolder(id: string, folderId?: string) {
    this.persist(this.trainings().map(t => t.id !== id ? t : folderId ? { ...t, folderId } : (({ folderId: _f, ...r }) => r)(t)));
  }
  /** Training `fromId` an die Position von `toId` setzen (Reihenfolge innerhalb von Ordnern ergibt sich daraus) */
  moveTo(fromId: string, toId: string) {
    const l = this.trainings(), a = l.findIndex(t => t.id === fromId), b = l.findIndex(t => t.id === toId);
    if (a >= 0 && b >= 0) this.persist(moveItem(l, a, b));
  }
  private read(): Training[] {
    try { return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as any[]).map(t => t.workoutIds ? t : { ...t, workoutIds: t.planIds ?? [] }); } catch { return []; }
  }
  /** false = Speicher voll (Bilder sind groß) */
  private persist(list: Training[]): boolean {
    try { localStorage.setItem(KEY, JSON.stringify(list)); this.trainings.set(list); return true; } catch { return false; }
  }
  get(id: string) { return this.trainings().find(t => t.id === id); }
  save(t: Training): boolean {
    const l = this.trainings();
    return this.persist(l.some(x => x.id === t.id) ? l.map(x => x.id === t.id ? t : x) : [...l, t]);
  }
  /** verschiebt ein Training in der Liste (delta −1 = nach oben, +1 = nach unten) */
  move(id: string, delta: number) {
    const l = [...this.trainings()], i = l.findIndex(t => t.id === id), j = i + delta;
    if (i < 0 || j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; this.persist(l);
  }
  remove(id: string) { this.persist(this.trainings().filter(t => t.id !== id)); }
  newId() { return crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2); }

  exportData() { return { app: 'fitness-trainer', version: 2, folders: this.folders(), trainings: this.trainings() }; }
  importData(raw: any): ImportResult {
    this.fs.merge(raw?.folders);
    const list = Array.isArray(raw) ? raw : raw?.trainings;
    if (!Array.isArray(list)) throw new Error('Keine Trainings in der Datei gefunden.');
    const res: ImportResult = { added: 0, updated: 0, skipped: 0 };
    let all = [...this.trainings()];
    for (const item of list) {
      const t = this.normalize(item);
      if (!t) { res.skipped++; continue; }
      if (all.some(x => x.id === t.id)) { all = all.map(x => x.id === t.id ? t : x); res.updated++; } else { all.push(t); res.added++; }
    }
    const known = new Set(this.folders().map(f => f.id));   // Verweis auf unbekannten Ordner → oberste Ebene
    all = all.map(t => t.folderId && !known.has(t.folderId) ? (({ folderId, ...r }) => r)(t) : t);
    if (!this.persist(all)) throw new Error('Speicher voll – Import nicht möglich (zu viele oder zu große Bilder).');
    return res;
  }
  private normalize(t: any): Training | null {
    if (!t || typeof t.name !== 'string' || !t.name.trim() || !Array.isArray(t.workoutIds ?? t.planIds)) return null;   // planIds = alte Daten
    const workoutIds = (t.workoutIds ?? t.planIds).filter((x: unknown): x is string => typeof x === 'string');
    if (!workoutIds.length) return null;
    const image = typeof t.image === 'string' && IMG.test(t.image) && t.image.length < 2_000_000 ? t.image : undefined;
    return { id: typeof t.id === 'string' && t.id ? t.id : this.newId(), name: t.name.trim(),
      description: typeof t.description === 'string' ? t.description : '', workoutIds, ...(image ? { image } : {}), ...(t.showStartAll === true ? { showStartAll: true } : {}),
      ...(typeof t.folderId === 'string' && t.folderId ? { folderId: t.folderId } : {}) };
  }
}
