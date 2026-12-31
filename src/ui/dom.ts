type Child = Node | string | null | false | undefined;
type Props = Record<string, unknown>;

/** Baut ein Element. `on…` wird zum Ereignis, `class`, `aria-…` und Ähnliches zum Attribut. Texte werden nie als HTML gelesen. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value') (el as unknown as HTMLInputElement).value = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.filter((c): c is Node | string => !!c || c === ''));
  return el;
}

const PATHS = {
  ansehen: '<path d="M4 3l6.5 16 2.3-6.7L19.5 10z"/>',
  land: '<path d="M3 12.500c1-4 4.500-3.500 6-6s5-3 6.500-.5 5.500 2 5.500 5.500-3.500 3-5 4.500-3.500 2-6 1-7.500-.5-7-4.500z"/><path d="M2.500 20.500c2.400-2 4 1.500 6.400 0s4 1.500 6.300 0 3.900 1.500 6.300 0" opacity=".5"/>',
  meer: '<path d="M2.500 8c2.400-2.500 4 2.500 6.400 0s4 2.500 6.300 0 3.900 2.500 6.300 0M2.500 13c2.400-2.500 4 2.500 6.400 0s4 2.500 6.300 0 3.900 2.500 6.300 0M2.500 18c2.400-2.500 4 2.500 6.400 0s4 2.500 6.300 0 3.900 2.500 6.300 0"/>',
  schatz: '<path d="M7 4.500h10l4 5.500-9 10.500L3 10z"/><path d="M3 10h18M9 10l3 10.500L15 10l-2.500-5.500h-1z"/>',
  klima: '<circle cx="9" cy="9" r="3.500"/><path d="M9 2.500V3.500M2.500 9h1M4.400 4.400l.7.700M13.600 4.400l-.7.700M4.400 13.600l.7-.7"/><path d="M10.500 20.500h7a3.500 3.500 0 00.300-7 5 5 0 00-9.300 1.800 2.700 2.700 0 002 5.200z"/>',
  stift: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/><path d="M13.500 7l3.500 3.500"/>',
  schritt: '<path d="M5 4.500l10 7.500-10 7.500z" fill="currentColor"/><path d="M18.500 5v14" stroke-width="3"/>',
  heben: '<path d="M2.5 19.5l6.2-10 3.3 5 2.2-3.2 7.3 8.2z"/><path d="M17 8V2.5M14.3 5L17 2.3 19.7 5"/>',
  senken: '<path d="M2.5 9.5h4c1.6 0 2.4 9 5.5 9s3.9-9 5.5-9h4"/><path d="M12 2.5v8M9.3 8l2.7 2.7L14.7 8"/>',
  glaetten: '<path d="M2.5 8c2.4-4 4 4 6.4 0s4 4 6.3 0 3.9 4 6.3 0" opacity=".5"/><path d="M2.5 16.5c4-2.6 8 1.4 19 0"/>',
  platten: '<path d="M3 5.5l6.5-2 2 5.5-3 4.5L3 12z"/><path d="M14.5 4L21 6v8l-6.5-1.5-1-4z"/><path d="M4 16l5-1.5 5 1.5 5.5 1-2 3.5H6z"/>',
  natur: '<path d="M12 21v-7M12 14c-5 0-7.5-2.6-7.5-6.5C8.5 7.5 12 9.5 12 14zM12 12c0-5 3-8 8-8 0 5-3 8-8 8z"/>',
  karte: '<rect x="2.5" y="6" width="19" height="12" rx="1"/><path d="M8.8 6v12M15.2 6v12M2.5 12h19"/>',
  globus: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5.5 5-5.5 13 0 18M12 3c5.5 5 5.5 13 0 18"/>',
  relief: '<path d="M2 18.500l5.5-9 3.5 5 3-4.5 7 8.500z"/><path d="M2 18.500l3 2.500h14l2-2.5"/>',
  linksrum: '<path d="M5 5v5h5"/><path d="M5.5 10A7.5 7.5 0 1112 19.5"/>',
  rechtsrum: '<path d="M19 5v5h-5"/><path d="M18.5 10A7.5 7.5 0 1012 19.5"/>',
  abend: '<path d="M2.500 17h19M6.500 17a5.500 5.500 0 0111 0M12 4.500v3M4.500 9.500l1.800 1.500M19.500 9.500l-1.800 1.500M7 20.500h10"/>',
  mond: '<path d="M19.500 14.500A8 8 0 119.500 4.500a6.500 6.500 0 0010 10z"/>',
  flacher: '<path d="M3 17h18M12 5v8M8.5 9.500L12 13l3.5-3.5"/>',
  steiler: '<path d="M3 17h18M12 13V5M8.5 8.500L12 5l3.5 3.5"/>',
  diagramm: '<path d="M4 4v16h16"/><path d="M8 16v-4M12.5 16V7M17 16v-6" stroke-width="2.6"/>',
  zurueck: '<path d="M8.5 4.5L4 9l4.5 4.5"/><path d="M4.5 9H14a5.5 5.5 0 010 11h-3"/>',
  schicksal: '<path d="M13 3L5 13.5h6L10 21l9-11.500h-6.500z"/>',
  reise: '<circle cx="5.500" cy="18.500" r="2.500"/><path d="M8 18.500h7.500a3.500 3.500 0 000-7H9a3 3 0 010-6h4"/><path d="M14 5.500a3 3 0 116 0c0 2-3 5-3 5s-3-3-3-5z"/>',
  suche: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  seite: '<path d="M14.5 5L8 12l6.5 7"/>',
  vorblatt: '<path d="M9 5l7 7-7 7"/>',
  zurueckblatt: '<path d="M15 5l-7 7 7 7"/>',
  vor: '<path d="M15.5 4.5L20 9l-4.5 4.5"/><path d="M19.5 9H10a5.5 5.5 0 000 11h3"/>',
  menue: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  start: '<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor"/>',
  spulen: '<path d="M4 5l8 7-8 7zM12.5 5l8 7-8 7z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.2"/>',
  zu: '<path d="M6 6l12 12M18 6L6 18"/>',
  welt: '<path d="M4 5h16M4 10h10M4 15h16M4 20h7"/>',
  ebenen: '<path d="M12 3.5l9 4.7-9 4.7-9-4.7z"/><path d="M3.5 12.2l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>',
  reich: '<path d="M6 21V3.500M6 4.500c4-2.500 7 2.500 12.500 0v8.500c-5.500 2.500-8.500-2.500-12.500 0"/>',
  volk: '<circle cx="8.500" cy="8" r="3.200"/><path d="M2.500 19.500c0-4 2.500-6 6-6s6 2 6 6"/><path d="M15 5a3.200 3.200 0 010 6M17 13.800c2.800.6 4.500 2.500 4.500 5.700"/>',
  stadt: '<path d="M3 20.500h18M4.500 20.500V10l3.500-3.500L11.500 10v10.500M11.500 20.500V4.500h2V7h2V4.500h2v16M8 13.500v2.500"/>',
  wuerfel: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
} as const;
export type Icon = keyof typeof PATHS;

export function icon(name: Icon): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = PATHS[name];
  return s;
}
/** Tauscht das Zeichen nur, wenn es ein anderes ist. Verschwände es mitten im Klick, ginge der Klick verloren. */
export function setIcon(btn: HTMLElement, name: Icon) {
  if (btn.dataset.icon === name) return;
  btn.dataset.icon = name;
  btn.querySelector('svg')?.replaceWith(icon(name));
}

export const nf = new Intl.NumberFormat('de-DE');
export const age = (t: number) => (t >= 1000 ? `${nf.format(Math.round(t / 10) / 100)} Mrd. Jahre` : `${nf.format(Math.round(t))} Mio. Jahre`);

/** Meldet die Zurück-Geste auf Android, wo der Browser das kann. Liefert die Abmeldung. Am Rechner bleibt es bei der Escape-Taste. */
export function onBack(run: () => void): (() => void) | undefined {
  type Watcher = EventTarget & { destroy(): void };
  const Make = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher;
  if (!Make || !matchMedia('(pointer: coarse)').matches) return undefined;
  const w = new Make();
  w.addEventListener('close', run);
  return () => { w.removeEventListener('close', run); w.destroy(); };
}

/** Sprungmarken zu den Abschnitten einer langen Seite in der Leiste rechts */
export function jumps(heads: HTMLElement[], short = (t: string) => t): HTMLElement {
  const jump = (to: HTMLElement) => { const box = to.closest<HTMLElement>('.panel'), bar = box?.querySelector<HTMLElement>('.sheetbar'); if (box) box.scrollTop += to.getBoundingClientRect().top - box.getBoundingClientRect().top - (bar?.offsetHeight ?? 0) - 10; };
  return h('nav', { class: 'jump', 'aria-label': 'Abschnitte dieser Seite' }, ...heads.map((x) => h('button', { type: 'button', onclick: () => jump(x) }, short(x.textContent!))));
}
