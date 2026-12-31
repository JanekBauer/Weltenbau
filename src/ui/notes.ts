import type { Session } from '../app/session';
import type { Note } from '../core/world';
import { coords } from './describe';
import { ideas } from './ideas';
import { placesOf } from './places';
import { h, icon } from './dom';

/** Arten von Notizen: Name, Farbe und Zeichen auf der Karte. Die Nummern stehen in Weltdateien: nur hinten anfügen. */
export const NOTE_KINDS: [string, string, string][] = [
  ['Ort', '#2f7396', 'M-3.500 4V-1L0-4.500 3.500-1V4Z'], ['Ruine', '#6b6252', 'M-4 4V-3H-2V0H-1V-4H1V0H2V-2H4V4Z'], ['Schatz', '#b07d10', 'M0-4.500L4 0 0 4.500-4 0Z'], ['Gefahr', '#a3195b', 'M-4-2.800L-2.800-4 0-1.200 2.800-4 4-2.800 1.200 0 4 2.800 2.800 4 0 1.200-2.800 4-4 2.800-1.200 0Z'],
  ['Geheimnis', '#5b3f8f', 'M0-4.500A4.500 4.500 0 1 0 .1-4.500ZM0-2A2 2 0 1 1-.1-2Z'], ['Auftrag', '#2d7a4a', 'M-3.500-4.500H-2V-4L4-2-2 .5V4.500H-3.500Z'],
];
const shapes = NOTE_KINDS.map(([, , d]) => d);

/** Nadel mit Zeichen, die Spitze zeigt auf den Ort */
export function drawPin(g: CanvasRenderingContext2D, x: number, y: number, kind: number, chosen: boolean) {
  const [, color] = NOTE_KINDS[kind] ?? NOTE_KINDS[0];
  g.save(); g.translate(x, y); if (chosen) g.scale(1.3, 1.3);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-3, -7, -10, -11, -10, -18); g.arc(0, -18, 10, Math.PI, 0); g.bezierCurveTo(10, -11, 3, -7, 0, 0); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#f7fafa'; g.stroke(); g.fillStyle = color; g.fill();
  g.translate(0, -18); g.scale(1.15, 1.15); g.fillStyle = '#fff'; g.fill(new Path2D(shapes[kind] ?? shapes[0]), 'evenodd'); g.restore();
}

export interface NoteActions { close(): void; move(id: number): void; look(n: Note): void; said(t: string): void }
/** Seite einer Notiz: Titel, Art und Text. Die Felder bleiben beim Auffrischen stehen, sonst verlöre das nächste angetippte Feld den Fokus. */
export class NotePage {
  readonly el = h('div', { class: 'notepage' });
  private id = -1;
  private title = h('input', { type: 'text', class: 'rename', maxlength: 60, placeholder: 'Name', enterkeyhint: 'done', 'aria-label': 'Name der Notiz', autocomplete: 'off' });
  private kind = h('select', { id: 'nz-art' }, ...NOTE_KINDS.map(([t], i) => h('option', { value: i }, t)));
  private text = h('textarea', { id: 'nz-text', rows: 6, maxlength: 4000, placeholder: 'Was sollte man über diesen Ort wissen?' });
  private where = h('p', { class: 'meta' });
  private turn = 0;
  /** Hängt eine Idee an den Text, die zu diesem Ort passt. Jedes Tippen bringt die nächste, die erste ersetzt auch den leeren Titel. */
  private think() {
    const n = this.note, G = this.s.ground;
    if (!n || !G) return;
    const cell = this.s.sphere.locate(...n.at), L = placesOf(this.s), all = ideas(this.s.age, G, cell, L ? L.places.of(cell).flatMap((p) => L.names.get(p.id) ?? []) : []).filter((x) => !n.text.includes(x.text)), x = all[this.turn++ % Math.max(1, all.length)];
    if (!x) return;
    const fresh = !n.text && n.title === 'Neue Notiz';
    this.change({ text: `${n.text}${n.text ? '\n\n' : ''}${x.text}`.slice(0, 4000), ...(fresh ? { title: x.title, kind: x.kind } : {}) });
    this.update(this.id);
  }
  private sheet: HTMLElement;
  private edits: HTMLButtonElement[];
  constructor(private s: Session, act: NoteActions) {
    const { title, kind, text } = this, btn = (t: string, on: () => void) => h('button', { type: 'button', class: 'toggle', onclick: on }, t);
    title.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); title.value = this.note?.title ?? ''; } if (e.key === 'Enter' || e.key === 'Escape') title.blur(); });
    title.addEventListener('change', () => this.change({ title: title.value.trim() || NOTE_KINDS[this.note?.kind ?? 0][0] }));
    kind.addEventListener('change', () => this.change({ kind: +kind.value }));
    text.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); text.blur(); } });
    text.addEventListener('change', () => this.change({ text: text.value }));
    this.edits = [btn('Idee für diesen Ort', () => this.think()), btn('Versetzen', () => act.move(this.id)), btn('Löschen', () => { const id = this.id; s.editNotes((l) => l.filter((x) => x.id !== id)); act.close(); act.said('Die Notiz ist gelöscht. Rückgängig holt sie zurück.'); })];
    this.sheet = h('section', { class: 'place' }, h('header', {}, title, h('button', { type: 'button', class: 'icon', 'aria-label': 'Notiz schließen', onclick: () => act.close() }, icon('zu'))),
      this.where, h('div', { class: 'field' }, h('label', { for: 'nz-art' }, 'Art'), kind), h('div', { class: 'field' }, h('label', { for: 'nz-text' }, 'Text'), text),
      h('div', { class: 'buttons' }, btn('Hinsehen', () => this.note && act.look(this.note)), ...this.edits));
  }
  private get note(): Note | undefined { return this.s.world.notes.find((x) => x.id === this.id); }
  private change(to: Partial<Note>) { const id = this.id; this.s.editNotes((l) => l.map((n) => (n.id === id ? { ...n, ...to } : n))); }
  update(id: number | null) {
    // Wer eine andere Seite öffnet, hat fertig getippt. Erst sichern, dann umbauen, sonst käme die Änderung mitten im Umbau an.
    const f = document.activeElement;
    if (id !== this.id && f instanceof HTMLElement && this.el.contains(f)) f.blur();
    this.el.hidden = id === null;
    if (id === null) { this.sheet.remove(); this.id = -1; return; }
    if (!this.sheet.isConnected) this.el.append(this.sheet);
    const other = id !== this.id;
    this.id = id;
    const n = this.note, off = this.s.busy !== 'nein';
    if (!n) return;
    for (const [f, v] of [[this.title, n.title], [this.kind, String(n.kind)], [this.text, n.text]] as const) { f.disabled = off; if (other || f !== document.activeElement) f.value = v; }
    for (const b of this.edits) b.disabled = off;
    this.where.textContent = coords(n.at);
  }
}
