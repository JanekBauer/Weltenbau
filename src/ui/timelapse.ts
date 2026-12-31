import type { Session } from '../app/session';
import { download, fileName } from '../app/storage';
import type { Age } from '../core/history/types';
import { epochAt, epochsOf } from '../core/history/epochs';
import { Atlas } from './atlas';
import { short } from './chart';
import { dialog } from './dialogs';
import { h, icon, nf, setIcon } from './dom';
import { STORY_LAYERS, type StoryLayer } from './layers';
import { moment, videoType } from './retell';
import { line, plain } from './storytext';
import { STEP } from '../core/history/types';

const INK = '#14303f', PAPER = '#f7fafa', RED = '#a3195b';

export function timelapseDialog(s: Session, small: boolean, tell: (e: unknown) => void) {
  const story = s.story!, every = story.frames.length > 1 ? story.frames : [story.now], eras = epochsOf(story), W = small ? 960 : 1280, MAP = W / 2, BAR = small ? 92 : 104, zoom = small ? 1.4 : 1.35;
  const film = h('canvas', { class: 'film', width: W, height: MAP + BAR, role: 'img', 'aria-label': 'Zeitraffer der Geschichte' }), g = film.getContext('2d')!;
  const wait = h('p', { class: 'hint' }, 'Die Karten werden gezeichnet.');
  const layer = h('select', { id: 'zr-ebene', onchange: () => void prepare() }, ...STORY_LAYERS.filter(([k]) => k !== 'handel' && k !== 'preise').map(([k, n]) => h('option', { value: k }, n)));
  let frames = every;
  /** Ganze Geschichte oder ein Zeitalter. Der Stand davor gehört dazu, sonst fehlt der Anfang. */
  const span = h('select', { id: 'zr-zeit', onchange: () => { const e = eras[+span.value]; frames = e ? every.filter((f, i) => (f.year >= e.from || (every[i + 1]?.year ?? 0) > e.from) && f.year <= e.to) : every; if (!frames.length) frames = every; retime(); at = 0; void prepare(); } }, h('option', { value: -1 }, 'Ganze Geschichte'), ...eras.map((e, i) => h('option', { value: i, disabled: every.filter((f) => f.year >= e.from && f.year <= e.to).length < 2 }, `${e.name}, ${e.from} bis ${e.to}`)));
  const long = h('select', { id: 'zr-dauer', onchange: () => { long.blur(); texts = captions(+long.value); if (maps.length) draw(); } }, ...[15, 30, 60].map((v) => h('option', { value: v }, `${v} Sekunden`)));
  const play = h('button', { type: 'button', class: 'icon', 'aria-label': 'Abspielen', onclick: () => (running ? stop() : start()) }, icon('start'));
  const track = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Stelle im Film' }), rec = h('button', { type: 'button', class: 'primary', onclick: () => (recorder ? cancel() : record()) }, 'Video aufnehmen');
  const ready = h('div', { class: 'buttons', hidden: true });
  const d = dialog('Zeitraffer', h('div', { class: 'lapse' }, film, h('div', { class: 'reel' }, play, track), h('div', { class: 'pick' }, h('div', { class: 'field' }, h('label', { for: 'zr-ebene' }, 'Karte zeigt'), layer), eras.length > 1 && h('div', { class: 'field' }, h('label', { for: 'zr-zeit' }, 'Zeit'), span), h('div', { class: 'field' }, h('label', { for: 'zr-dauer' }, 'Länge'), long)), wait, rec, ready));
  d.classList.add('wide');
  let years: number[] = [], until = 0;
  const nowAge: Age = every[every.length - 1];
  const retime = () => { years = frames.length > 1 ? frames.map((f) => f.year) : [frames[0].year, frames[0].year]; until = years[years.length - 1]; };
  retime();
  let atlas: Atlas | null = null, maps: HTMLCanvasElement[] = [], at = 0, running = false, last = 0, tick = 0, recorder: MediaRecorder | null = null, round = 0, open = true;
  /** Je Abschnitt von gut drei Sekunden ein Ereignis, das wichtigste. So bleibt Zeit zum Lesen. */
  const captions = (seconds: number) => {
    const n = Math.max(1, Math.round(seconds / 3.4)), from = years[0], wide = (until - from) / n || 1;
    return Array.from({ length: n }, (_, i) => { const L = story.log.filter((e) => e.weight >= 2 && e.year >= from + i * wide && e.year < from + (i + 1) * wide); const e = L.find((x) => x.weight >= 3) ?? L[0]; return e ? `${e.year}: ${plain(nowAge, e.text)}` : ''; });
  };
  let texts = captions(+long.value);

  const fit = (t: string, w: number) => { if (g.measureText(t).width <= w) return t; let a = t; while (a.length > 4 && g.measureText(a + '…').width > w) a = a.slice(0, -2); return a.trimEnd() + '…'; };
  const draw = () => {
    const m = moment(years, at), a = maps[m.i], b = maps[m.i + 1], u = (W / 960) * (small ? 1.15 : 1);
    g.globalAlpha = 1; g.fillStyle = INK; g.fillRect(0, 0, W, MAP + BAR);
    if (a) g.drawImage(a, 0, 0);
    // Weich, aber nicht die ganze Zeit doppelt: Namen stehen zwischen zwei Ständen meist still
    const mix = Math.min(1, Math.max(0, (m.mix - 0.45) / 0.55));
    if (b && mix > 0) { g.globalAlpha = mix; g.drawImage(b, 0, 0); g.globalAlpha = 1; }
    g.textBaseline = 'middle'; g.fillStyle = PAPER; g.textAlign = 'left';
    g.font = `italic 700 ${34 * u}px "Alegreya", Georgia, serif`; g.fillText(`Jahr ${m.year}`, 20 * u, MAP + BAR / 2);
    const era = epochAt(eras, m.year);
    const x = 190 * u, k = Math.floor(m.year / STEP), sum = (key: string) => line(story.series, key, k, k)[0];
    g.font = `500 ${17 * u}px "Alegreya Sans", sans-serif`; g.globalAlpha = 0.85;
    g.fillText(`${nf.format(sum('reiche'))} Reiche, ${nf.format(sum('staedte'))} Städte, ${short(sum('landvolk') + sum('stadtvolk'))} Menschen`, x, MAP + BAR * 0.3);
    if (era) { g.textAlign = 'right'; g.font = `italic 500 ${18 * u}px "Alegreya", Georgia, serif`; g.fillText(era.name, W - 20 * u, MAP + BAR * 0.3); g.textAlign = 'left'; }
    g.globalAlpha = 1;
    const e = texts[Math.min(texts.length - 1, Math.floor(at * texts.length))];
    if (e) { g.font = `500 ${19 * u}px "Alegreya Sans", sans-serif`; g.fillText(fit(e, W - x - 20 * u), x, MAP + BAR * 0.68); }
    g.fillStyle = RED; g.fillRect(0, MAP, W * at, 4 * u);
    track.value = String(Math.round(at * 1000));
  };
  const step = (now: number) => {
    if (!running) return;
    // Die Uhr zählt nur gezeichnete Zeit. Liegt die Seite im Hintergrund, steht der Film.
    at = Math.min(1, at + Math.min(100, now - last) / 1000 / +long.value); last = now;
    draw();
    if (at >= 1) { stop(); if (recorder) setTimeout(() => recorder?.state !== 'inactive' && recorder?.stop(), 700); return; }
    tick = requestAnimationFrame(step);
  };
  const start = () => { if (!maps.length) return; if (at >= 1) at = 0; running = true; last = performance.now(); setIcon(play, 'pause'); play.setAttribute('aria-label', 'Anhalten'); tick = requestAnimationFrame(step); };
  const stop = () => { running = false; cancelAnimationFrame(tick); setIcon(play, 'start'); play.setAttribute('aria-label', 'Abspielen'); };
  track.addEventListener('input', () => { if (recorder) return; stop(); at = +track.value / 1000; draw(); });

  const lock = (on: boolean) => { for (const x of [play, track, layer, long, span]) x.disabled = on; };
  async function prepare() {
    const mine = ++round, list: HTMLCanvasElement[] = [];
    layer.blur(); span.blur(); texts = captions(+long.value); stop(); maps = []; lock(true); rec.disabled = true; wait.hidden = false; ready.hidden = true;
    try {
      await document.fonts.ready;
      atlas ??= new Atlas(s, W, MAP, zoom);
      for (const [i, f] of frames.entries()) {
        await new Promise((ok) => setTimeout(ok, 0));
        if (mine !== round || !open) return;
        list.push(atlas.picture(f, layer.value as StoryLayer));
        if (!i) { maps = [list[0]]; draw(); }
        wait.textContent = `Karte ${i + 1} von ${frames.length} ist fertig.`;
      }
      maps = list; wait.hidden = true; lock(false); rec.disabled = !type;
      if (!type) { wait.hidden = false; wait.textContent = 'Dieser Browser kann keine Videos aufnehmen. Abspielen geht trotzdem.'; }
      draw();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) start();
    } catch (e) { d.close(); tell(e); }
  }
  const type = typeof MediaRecorder === 'undefined' || !film.captureStream ? undefined : videoType((t) => MediaRecorder.isTypeSupported(t));
  const awake = { lock: null as { release(): Promise<void> } | null };
  function record() {
    stop(); at = 0; draw(); ready.hidden = true;
    const parts: Blob[] = [], stream = film.captureStream(30);
    let r: MediaRecorder;
    try { r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: small ? 4e6 : 7e6 }); } catch { tell(new Error('Dieser Browser kann das Video nicht aufnehmen.')); return; }
    recorder = r;
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onerror = () => { cancel(); tell(new Error('Die Aufnahme ist abgebrochen.')); };
    r.onstop = () => {
      for (const t of stream.getTracks()) t.stop();
      const done = recorder === r && at >= 1;
      if (recorder === r) recorder = null;
      void awake.lock?.release().catch(() => {}); awake.lock = null;
      lock(false); rec.textContent = 'Video aufnehmen'; rec.classList.add('primary'); wait.hidden = true;
      if (done && open) offer(new Blob(parts, { type: type!.split(';')[0] }));
    };
    lock(true); rec.textContent = 'Aufnahme abbrechen'; wait.hidden = false; wait.textContent = `Die Aufnahme dauert ${long.value} Sekunden. Lass dieses Fenster so lange offen.`;
    (navigator as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').then((l) => { if (recorder) awake.lock = l; else void l.release(); }).catch(() => {});
    r.start(1000);
    start(); lock(true);
  }
  function cancel() { const r = recorder; recorder = null; stop(); at = 0; if (r && r.state !== 'inactive') r.stop(); draw(); }
  function offer(video: Blob) {
    const name = fileName(`${s.world.name} Zeitraffer`, video.type.includes('mp4') ? '.mp4' : '.webm'), file = new File([video], name, { type: video.type }), can = !!navigator.canShare?.({ files: [file] });
    ready.hidden = false;
    ready.replaceChildren(h('p', {}, `Das Video ist fertig (${nf.format(+(video.size / 1e6).toFixed(1))} MB).`),
      ...(can ? [h('button', { type: 'button', class: 'toggle', onclick: () => { navigator.share({ files: [file], title: s.world.name }).catch((e: Error) => { if (e.name !== 'AbortError') tell(new Error('Teilen hat nicht geklappt. Sichere das Video und teile es von dort.')); }); } }, 'Video teilen')] : []),
      h('button', { type: 'button', class: 'toggle', onclick: () => { download(name, video).catch(tell); } }, 'Video sichern'));
    ready.scrollIntoView({ block: 'nearest' });
  }
  const hide = () => { if (document.hidden) { if (recorder?.state === 'recording') recorder.pause(); } else if (recorder?.state === 'paused') { last = performance.now(); recorder.resume(); } };
  document.addEventListener('visibilitychange', hide);
  d.addEventListener('close', () => { open = false; round++; cancel(); atlas?.dispose(); atlas = null; maps = []; document.removeEventListener('visibilitychange', hide); });
  void prepare();
}
