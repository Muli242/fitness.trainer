import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Exercise } from './models';
import { FolderStore } from './folder-store';
import { ImportResult } from './file-io';

const KEY = 'ft_custom_exercises', FKEY = 'ft_exercise_folders', MKEY = 'ft_exercise_folder_map';
const DEFAULT_PAUSE: Exercise = { id: 'pause', name: 'Pause', alt: '', target: 'Erholung', purpose: 'Entspannung, Erholung',
  steps: ['Trinke einen Schluck Wasser.', 'Beruhige deinen Atem.'], durationSeconds: 30 };

/** Feste Übung „Übung“: immer vorhanden, nicht editier- oder löschbar, steckt nicht in Export/Import. Basis für Quick-Edit-Workouts. */
export const FIXED_EXERCISE_ID = 'fixed_uebung';
const FIXED_EXERCISE: Exercise = { id: FIXED_EXERCISE_ID, name: 'Übung', alt: '', target: 'Frei wählbar',
  purpose: 'Platzhalter für eine beliebige Übung – du entscheidest, was du in dieser Zeit machst.',
  steps: ['Führe die Übung aus, die du dir für dieses Intervall vorgenommen hast.'], durationSeconds: 20 };

const str = (v: unknown) => typeof v === 'string' ? v : '';
const pos = (v: unknown) => typeof v === 'number' && isFinite(v) && v > 0 ? Math.round(v) : undefined;

/** Prüft und bereinigt ein importiertes Übungsobjekt; null = ungültig */
function normalize(e: any): Exercise | null {
  if (!e || !str(e.id).trim() || !str(e.name).trim()) return null;
  return {
    id: e.id.trim(), name: e.name.trim(), alt: str(e.alt), target: str(e.target), purpose: str(e.purpose),
    steps: Array.isArray(e.steps) ? e.steps.filter((s: unknown) => typeof s === 'string') : [],
    ...(str(e.note) && { note: e.note }), ...(str(e.safety) && { safety: e.safety }),
    ...(pos(e.durationSeconds) && { durationSeconds: pos(e.durationSeconds) }), ...(pos(e.reps) && { reps: pos(e.reps) }),
  };
}

@Injectable({ providedIn: 'root' })
export class ExerciseService {
  private http = inject(HttpClient);
  private base = signal<Exercise[]>([]);                 // assets/exercises.json
  private custom = signal<Exercise[]>(this.readCustom()); // importierte / eigene Übungen (localStorage)
  // Ordner: Zuordnung Übungs-id → Ordner-id getrennt von den Übungen, damit auch mitgelieferte Übungen einsortiert werden können
  private fs = new FolderStore(FKEY);
  readonly folders = this.fs.folders;
  private folderMap = signal<Record<string, string>>(this.readMap());
  folder(id?: string) { return this.fs.folder(id); }
  folderOf(exerciseId: string): string | undefined { const f = this.folderMap()[exerciseId]; return this.fs.has(f) ? f : undefined; }
  addFolder(name: string) { return this.fs.add(name); }
  renameFolder(id: string, name: string) { this.fs.rename(id, name); }
  removeFolder(id: string) { this.fs.remove(id); this.setMap(Object.fromEntries(Object.entries(this.folderMap()).filter(([, f]) => f !== id))); }
  reorderFolders(from: number, to: number) { this.fs.reorder(from, to); }
  /** Übung in einen Ordner (oder auf oberste Ebene = undefined) verschieben */
  setFolder(exerciseId: string, folderId?: string) {
    const m = { ...this.folderMap() }; folderId ? m[exerciseId] = folderId : delete m[exerciseId]; this.setMap(m);
  }
  private setMap(m: Record<string, string>) { this.folderMap.set(m); try { localStorage.setItem(MKEY, JSON.stringify(m)); } catch { /* ignorieren */ } }
  private readMap(): Record<string, string> {
    try { const o = JSON.parse(localStorage.getItem(MKEY) ?? '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
  }
  /** für den Export: Zuordnung nur für vorhandene Ordner */
  folderMapForExport() { return Object.fromEntries(Object.entries(this.folderMap()).filter(([, f]) => this.fs.has(f))); }
  /** Basisliste, überlagert von importierten Übungen gleicher id */
  readonly exercises = computed(() => {
    const m = new Map<string, Exercise>([[FIXED_EXERCISE_ID, FIXED_EXERCISE]]);   // feste Übung steht vorn und lässt sich nicht überlagern
    this.base().forEach(e => { if (e.id !== FIXED_EXERCISE_ID) m.set(e.id, e); });
    this.custom().forEach(e => { if (e.id !== FIXED_EXERCISE_ID) m.set(e.id, e); });
    return [...m.values()];
  });
  /** Pause als Exercise-ähnliches Objekt (assets/pause.json) */
  readonly pause = signal<Exercise>(DEFAULT_PAUSE);

  async load(): Promise<void> {
    try { this.base.set(await firstValueFrom(this.http.get<Exercise[]>('assets/exercises.json'))); }
    catch (e) { console.error('Übungen konnten nicht geladen werden', e); }
    try { this.pause.set(await firstValueFrom(this.http.get<Exercise>('assets/pause.json'))); }
    catch { /* Standardwerte bleiben */ }
  }
  /** Die feste Übung „Übung“ (nicht editier- oder löschbar) */
  isFixed(id?: string) { return id === FIXED_EXERCISE_ID; }
  byId(id: string) { return this.exercises().find(e => e.id === id); }
  search(q: string): Exercise[] {
    const s = q.trim().toLowerCase();
    if (!s) return this.exercises();
    return this.exercises().filter(e => [e.name, e.alt, e.target, e.purpose, ...e.steps].join(' ').toLowerCase().includes(s));
  }

  /** Übung stammt aus den mitgelieferten Daten (assets/exercises.json) */
  inBase(id: string) { return this.base().some(e => e.id === id); }
  /** Übung wurde in der App angelegt oder überschrieben */
  customList() { return this.custom(); }
  isCustom(id: string) { return this.custom().some(e => e.id === id); }
  /** Neue eindeutige ID aus dem Namen */
  newId(name: string): string {
    const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'uebung';
    let id = slug, n = 2;
    while (this.byId(id) || id === 'pause') id = `${slug}_${n++}`;
    return id;
  }
  /** Speichert (neu oder überschreibend); false = ungültig oder Speicher voll */
  save(ex: Exercise): boolean {
    const n = normalize(ex);
    if (!n || n.id === FIXED_EXERCISE_ID) return false;
    const prev = this.custom();
    this.custom.set([...prev.filter(e => e.id !== n.id), n]);
    if (this.persistCustom()) return true;
    this.custom.set(prev); return false;
  }
  /** Löscht eine eigene Übung; bei überschriebenen Originalen wird das Original wiederhergestellt */
  remove(id: string) {
    if (id === FIXED_EXERCISE_ID) return;
    this.custom.set(this.custom().filter(e => e.id !== id)); this.persistCustom();
    if (!this.byId(id)) this.setFolder(id);   // gelöschte Übung: Ordner-Zuordnung entfernen
  }
  private persistCustom(): boolean { try { localStorage.setItem(KEY, JSON.stringify(this.custom())); return true; } catch { return false; } }

  exportData() { return { app: 'fitness-trainer', version: 2, exerciseFolders: this.folders(), exerciseFolderMap: this.folderMapForExport(), exercises: this.exercises().filter(e => e.id !== FIXED_EXERCISE_ID) }; }
  importData(raw: any): ImportResult {
    this.fs.merge(raw?.exerciseFolders);
    const map = raw?.exerciseFolderMap;
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      const m = { ...this.folderMap() };
      for (const [id, f] of Object.entries(map)) if (typeof f === 'string' && this.fs.has(f)) m[id] = f;
      this.setMap(m);
    }
    const list = Array.isArray(raw) ? raw : raw?.exercises;
    if (!Array.isArray(list)) throw new Error('Keine Übungen in der Datei gefunden.');
    const res: ImportResult = { added: 0, updated: 0, skipped: 0 };
    const known = new Set(this.exercises().map(e => e.id));
    const next = new Map(this.custom().map(e => [e.id, e]));
    for (const item of list) {
      const ex = normalize(item);
      if (!ex || ex.id === FIXED_EXERCISE_ID) { res.skipped++; continue; }
      known.has(ex.id) ? res.updated++ : res.added++;
      known.add(ex.id); next.set(ex.id, ex);
    }
    this.custom.set([...next.values()]);
    localStorage.setItem(KEY, JSON.stringify(this.custom()));
    return res;
  }
  private readCustom(): Exercise[] { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } }
}
