import { Directive, ElementRef, NgZone, OnDestroy, inject, output } from '@angular/core';

export interface DragReorder { from: number; to: number; }

/** Verschiebt ein Listenelement `v` an die Stelle `to` (Reihenfolge der übrigen bleibt) */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const l = [...list];
  if (from < 0 || to < 0 || from >= l.length || to >= l.length || from === to) return l;
  l.splice(to, 0, l.splice(from, 1)[0]);
  return l;
}

/**
 * Drag & Drop zum Umsortieren per Ziehgriff (Maus, Touch, Stift).
 *  - Container: `appDragList` mit `(reorder)="…"`.
 *  - Direkte Kindelemente: Attribut `data-drag`.
 *  - Ziehgriff im Kindelement: Klasse `drag-handle` (nur dort startet das Ziehen, Scrollen bleibt normal).
 * Verschachtelte Listen sind möglich: der Griff gehört zum nächstgelegenen `data-drag`-Element.
 */
@Directive({ selector: '[appDragList]', standalone: true, host: { '[attr.data-dl]': '""' } })
export class DragListDirective implements OnDestroy {
  reorder = output<DragReorder>();
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);

  private items: HTMLElement[] = [];
  private from = -1; private to = -1;
  private item?: HTMLElement; private handle?: HTMLElement; private pid = -1;
  private sx = 0; private sy = 0; private sScroll = 0; private px = 0; private py = 0;
  private orig?: DOMRect;
  private scroller?: HTMLElement | null; private timer?: ReturnType<typeof setInterval>;

  constructor() {
    this.zone.runOutsideAngular(() => this.host.addEventListener('pointerdown', this.down));
  }
  ngOnDestroy() { this.host.removeEventListener('pointerdown', this.down); this.stop(false); }

  private down = (e: PointerEvent) => {
    if (this.item || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const h = (e.target as HTMLElement).closest?.('.drag-handle') as HTMLElement | null;
    const it = h?.closest('[data-drag]') as HTMLElement | null;
    if (!h || !it || it.parentElement !== this.host) return;   // Griff gehört zu einer anderen (inneren/äußeren) Liste
    e.preventDefault();
    this.items = Array.from(this.host.children).filter(c => (c as HTMLElement).hasAttribute('data-drag')) as HTMLElement[];
    this.from = this.to = this.items.indexOf(it);
    this.item = it; this.handle = h; this.pid = e.pointerId; this.orig = it.getBoundingClientRect();
    this.scroller = this.host.closest('main');
    this.sx = e.clientX; this.sy = e.clientY; this.px = e.clientX; this.py = e.clientY; this.sScroll = this.scroller?.scrollTop ?? 0;
    try { h.setPointerCapture(e.pointerId); } catch { /* ignorieren */ }
    it.classList.add('dragging'); this.host.classList.add('drag-active');
    h.addEventListener('pointermove', this.move); h.addEventListener('pointerup', this.up); h.addEventListener('pointercancel', this.cancel);
    this.timer = setInterval(() => this.autoScroll(), 16);
  };

  private place() {
    if (!this.item) return;
    const dy = this.py - this.sy + ((this.scroller?.scrollTop ?? 0) - this.sScroll);
    this.item.style.transform = `translate(${this.px - this.sx}px, ${dy}px)`;
    // Ziel: Element unter dem Zeiger (im Spalt dazwischen bleibt das bisherige Ziel)
    let best = this.to;
    this.items.forEach((el, i) => {
      if (el === this.item) return;
      const b = el.getBoundingClientRect();
      if (this.px >= b.left && this.px <= b.right && this.py >= b.top && this.py <= b.bottom) best = i;
    });
    const q = this.orig, ds = (this.scroller?.scrollTop ?? 0) - this.sScroll;   // zurück über dem Ausgangsplatz = kein Verschieben
    if (q && this.px >= q.left && this.px <= q.right && this.py >= q.top - ds && this.py <= q.bottom - ds) best = this.from;
    this.items.forEach((el, i) => el.classList.toggle('drop-target', i === best && best !== this.from));
    this.to = best;
  }
  private move = (e: PointerEvent) => { if (e.pointerId !== this.pid) return; this.px = e.clientX; this.py = e.clientY; this.place(); };
  private autoScroll() {
    const s = this.scroller; if (!s) return;
    const b = s.getBoundingClientRect(), m = 56, v = this.py < b.top + m ? -(b.top + m - this.py) / 3 : this.py > b.bottom - m ? (this.py - (b.bottom - m)) / 3 : 0;
    if (v) { s.scrollTop += Math.max(-18, Math.min(18, v)); this.place(); }
  }
  private up = (e: PointerEvent) => { if (e.pointerId === this.pid) this.stop(true); };
  private cancel = (e: PointerEvent) => { if (e.pointerId === this.pid) this.stop(false); };

  private stop(commit: boolean) {
    clearInterval(this.timer);
    const { item, handle, from, to } = this;
    handle?.removeEventListener('pointermove', this.move); handle?.removeEventListener('pointerup', this.up); handle?.removeEventListener('pointercancel', this.cancel);
    try { if (handle && this.pid >= 0) handle.releasePointerCapture(this.pid); } catch { /* ignorieren */ }
    item?.classList.remove('dragging'); if (item) item.style.transform = '';
    this.items.forEach(el => el.classList.remove('drop-target')); this.host.classList.remove('drag-active');
    this.item = this.handle = undefined; this.pid = -1; this.items = [];
    if (commit && item && from !== to && to >= 0) this.zone.run(() => this.reorder.emit({ from, to }));
  }
}
