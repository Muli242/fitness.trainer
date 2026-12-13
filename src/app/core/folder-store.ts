import { signal } from '@angular/core';
import { Folder } from './models';
import { moveItem } from '../shared/drag-list.directive';

const newId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

/** Ordnerliste (eine Ebene) einer Objektart – für Trainings, Workouts und Übungen jeweils mit eigenem Speicherschlüssel */
export class FolderStore {
  readonly folders = signal<Folder[]>([]);
  constructor(private key: string) { this.folders.set(this.read()); }

  folder(id?: string) { return id ? this.folders().find(f => f.id === id) : undefined; }
  has(id?: string) { return !!this.folder(id); }
  add(name: string): Folder { const f = { id: newId(), name: name.trim().slice(0, 60) }; this.set([...this.folders(), f]); return f; }
  rename(id: string, name: string) { this.set(this.folders().map(f => f.id === id ? { ...f, name: name.trim().slice(0, 60) } : f)); }
  remove(id: string) { this.set(this.folders().filter(f => f.id !== id)); }
  reorder(from: number, to: number) { this.set(moveItem(this.folders(), from, to)); }
  /** Ordner aus einer Datei übernehmen (gleiche id = umbenennen, neue ergänzen) */
  merge(raw: unknown) {
    if (!Array.isArray(raw)) return;
    let all = [...this.folders()];
    for (const f of raw) {
      if (!f || typeof f.id !== 'string' || !f.id || typeof f.name !== 'string' || !f.name.trim()) continue;
      const n = { id: f.id, name: f.name.trim().slice(0, 60) };
      all = all.some(x => x.id === n.id) ? all.map(x => x.id === n.id ? n : x) : [...all, n];
    }
    this.set(all);
  }
  private set(list: Folder[]) { this.folders.set(list); try { localStorage.setItem(this.key, JSON.stringify(list)); } catch { /* ignorieren */ } }
  private read(): Folder[] {
    try { return (JSON.parse(localStorage.getItem(this.key) ?? '[]') as any[]).filter(f => f && typeof f.id === 'string' && typeof f.name === 'string').map(f => ({ id: f.id, name: f.name })); } catch { return []; }
  }
}
