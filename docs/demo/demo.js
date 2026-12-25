// pjsvg demo: the page (D-051). Loads @pjsvg/web from jsDelivr (D-050), builds a pjsvg
// document with build.js, processes it in the browser and shows the SVG.
import {
  PRESETS,
  DEFAULT_LAT0,
  ProjStringError,
  boundsDocument,
  clipOf,
  presetSeam,
  seamOf,
  fit,
  zoomFrame,
  panFrame,
  buildDocument,
  outputSize,
  aspectOf,
  presetProjString,
  NS_SVG,
} from './build.js';

// The version must be the version of web/package.json (scripts/site_check.py checks it. D-050 §2).
const CDN = 'https://cdn.jsdelivr.net/npm/@pjsvg/web@0.7.0/';
// ?dev: load pjsvg.js and pjsvg_web.wasm from demo/dev/ on the same origin, to check a local build.
const BASE = new URLSearchParams(location.search).has('dev') ? new URL('dev/', import.meta.url).href : CDN;

const JA = document.documentElement.lang === 'ja';
const T = JA
  ? {
      loading: '読み込み中…',
      loadFailed: (u) => `pjsvg を読み込めませんでした（${u}）。ページを読み込み直してください。必要なブラウザ: Chrome 137、Firefox 131、Safari 18.4 以降。`,
      done: (ms) => `処理: ${ms} ms`,
      failed: (c) => `処理に失敗しました（終了コード ${c}）`,
      noBounds: 'この投影法と範囲では、地図の範囲を求められませんでした。',
      readFailed: (n) => `ファイルを読めませんでした: ${n}`,
      data: (n, kb) => `データ: ${n}（${kb} KB）`,
      proj: {
        empty: 'PROJ の文字列を書いてください。',
        syntax: (t) => `PROJ の文字列を読めません: ${t}（+名前=値 か +名前 を空白で区切って書きます）`,
        duplicate: (t) => `同じ名前が 2 回あります: ${t}`,
        pipeline: (t) => `パイプライン（+proj=pipeline、+step）は使えません: ${t}`,
      },
    }
  : {
      loading: 'Loading…',
      loadFailed: (u) => `Could not load pjsvg (${u}). Reload the page. Requires Chrome 137, Firefox 131, Safari 18.4 or later.`,
      done: (ms) => `Processed in ${ms} ms`,
      failed: (c) => `Processing failed (exit status ${c})`,
      noBounds: 'The extent of the map could not be found for this projection and area.',
      readFailed: (n) => `Could not read the file: ${n}`,
      data: (n, kb) => `Data: ${n} (${kb} KB)`,
      proj: {
        empty: 'Write a PROJ string.',
        syntax: (t) => `Cannot read the PROJ string: ${t} (write +name=value or +name, separated by spaces)`,
        duplicate: (t) => `The same name appears twice: ${t}`,
        pipeline: (t) => `Pipelines (+proj=pipeline, +step) cannot be used: ${t}`,
      },
    };

const $ = (id) => document.getElementById(id);
const ui = {
  controls: $('controls'),
  preset: $('preset'),
  lon0: $('lon0'),
  lon0Value: $('lon0-value'),
  lat0: $('lat0'),
  lat0Value: $('lat0-value'),
  lat0Row: $('lat0-row'),
  lon0Row: $('lon0-row'),
  customRow: $('custom-row'),
  customHint: $('custom-hint'),
  proj: $('proj'),
  clip: $('clip'),
  seamMode: $('seam-mode'),
  seamValue: $('seam-value'),
  step: $('step'),
  world: $('world'),
  file: $('file'),
  clear: $('clear'),
  save: $('save'),
  width: $('size-width'),
  height: $('size-height'),
  lock: $('size-lock'),
  map: $('map'),
  canvas: $('canvas'),
  zoomIn: $('zoom-in'),
  zoomOut: $('zoom-out'),
  zoomReset: $('zoom-reset'),
  status: $('status'),
  messages: $('messages'),
  dataName: $('data-name'),
  source: $('source'),
};

let pj = null;
let worldText = null;
let user = null; // { name, text }
let output = null;
let busy = false;
let pending = false;
let lastPreset = null;
// The current scale and translate (D-051 addendum 2). Fitted again when the projection or the size changes.
let view = null;
let viewKey = null;
// The bounds of the projection (found once for each projection), and the size of the picture last drawn.
let bounds = null;
let boundsKey = null;
let lastSize = null;

function setStatus(text, error = false) {
  ui.status.textContent = text;
  ui.status.classList.toggle('error', error);
}

function options() {
  const preset = ui.preset.value;
  return {
    preset,
    lon0: Number(ui.lon0.value),
    lat0: Number(ui.lat0.value),
    step: Number(ui.step.value),
    world: ui.world.checked,
    proj: ui.proj.value,
    clip: ui.clip.value,
    seamMode: ui.seamMode.value,
    seamValue: ui.seamValue.value,
  };
}

// Switching to the custom projection starts from the preset shown before (D-051 addendum 1).
function presetChanged() {
  const id = ui.preset.value;
  if (PRESETS[id].custom && lastPreset && !PRESETS[lastPreset].custom) {
    const o = { ...options(), preset: lastPreset };
    ui.proj.value = presetProjString(o) || '+proj=robin +lon_0=0 +R=6371000';
    ui.clip.value = clipOf(o) ?? '';
    const s = presetSeam(o);
    ui.seamMode.value = s.seamMode;
    ui.seamValue.value = s.seamValue;
  }
  lastPreset = id;
  schedule();
}

function render() {
  const o = options();
  ui.lon0Value.textContent = `${o.lon0}°`;
  ui.lat0Value.textContent = `${o.lat0}°`;
  const custom = Boolean(PRESETS[o.preset].custom);
  ui.lat0Row.hidden = !PRESETS[o.preset].lat0;
  ui.lon0Row.hidden = custom;
  ui.seamValue.disabled = o.seamMode !== 'value';
  ui.customRow.hidden = !custom;
  ui.customHint.hidden = !custom;
  const t0 = performance.now();
  const key = JSON.stringify([o.preset, o.lon0, o.lat0, custom ? o.proj : '', custom ? o.clip : '', custom ? seamOf(o) : '']);
  if (key !== boundsKey) {
    bounds = null;
    boundsKey = key;
  }
  if (!bounds) {
    // The extent of the map in its projection (D-051 §4).
    let projs;
    try {
      projs = pj.parseProjections(boundsDocument(o));
    } catch (e) {
      if (e instanceof ProjStringError) {
        const m = T.proj[e.reason];
        setStatus(typeof m === 'function' ? m(e.token) : m, true);
        ui.messages.hidden = true;
        return;
      }
      throw e;
    }
    let b;
    try {
      b = projs.map.bounds(clipOf(o) ?? undefined, { seam: seamOf(o) ?? undefined });
    } finally {
      projs.map.dispose();
    }
    if (!b) {
      setStatus(T.noBounds, true);
      return;
    }
    bounds = b;
  }
  const size = sizeOf(bounds);
  const sizeKey = JSON.stringify([key, size]);
  // Fit the map into the size again when the projection or the size changes; zoom and pan are kept otherwise.
  if (!view || viewKey !== sizeKey) {
    view = fit(bounds, size);
    viewKey = sizeKey;
  }
  draw(o, view, t0);
}

// The size of the picture from the fields (the height follows the width with the aspect ratio kept).
function sizeOf(b) {
  const num = (el) => (el.value.trim() === '' ? NaN : Number(el.value));
  const size = outputSize(aspectOf(b), num(ui.width), num(ui.height), ui.lock.checked);
  ui.height.disabled = ui.lock.checked;
  if (ui.lock.checked) ui.height.value = String(size.height);
  return size;
}

function draw(o, frame, t0) {
  const doc = buildDocument({ ...o, user: user ? user.name : null, frame });
  ui.source.textContent = doc;
  const files = { 'data/world.geo.json': worldText };
  if (user) files[`data/${user.name}`] = user.text;
  const r = pj.processString(doc, { files });
  const ms = Math.round(performance.now() - t0);
  ui.messages.textContent = r.errors;
  ui.messages.hidden = r.errors === '';
  if (r.exitCode !== 0) {
    setStatus(T.failed(r.exitCode), true);
    return;
  }
  // Parse as SVG (scripts in it would not run; the document is ours apart from the data).
  const parsed = new DOMParser().parseFromString(r.output, 'image/svg+xml');
  const svg = parsed.documentElement;
  if (svg.namespaceURI !== NS_SVG || svg.localName !== 'svg') {
    setStatus(T.failed(r.exitCode), true);
    return;
  }
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('role', 'img');
  // The canvas has the size of the picture in pixels (CSS), so the map is shown as the saved image.
  ui.canvas.style.width = `${frame.width}px`;
  ui.canvas.style.height = `${frame.height}px`;
  lastSize = { width: frame.width, height: frame.height };
  ui.canvas.querySelector('svg')?.remove();
  ui.canvas.prepend(document.importNode(svg, true));
  output = r.output;
  ui.save.disabled = false;
  setStatus(T.done(ms));
}

// Process again after a change; changes made while processing run once afterwards.
function schedule() {
  if (!pj) return;
  if (busy) {
    pending = true;
    return;
  }
  busy = true;
  requestAnimationFrame(() => {
    try {
      render();
    } catch (e) {
      setStatus(String(e && e.message ? e.message : e), true);
    } finally {
      busy = false;
      if (pending) {
        pending = false;
        schedule();
      }
    }
  });
}

async function useFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    // The name goes into the document as data/<name>; keep it simple.
    const name = file.name.replace(/[^\w.\-]+/g, '_') || 'data.geojson';
    user = { name, text };
    ui.dataName.textContent = T.data(name, Math.ceil(file.size / 1024));
    ui.clear.hidden = false;
    schedule();
  } catch {
    setStatus(T.readFailed(file.name), true);
  }
}

function wire() {
  ui.preset.addEventListener('change', presetChanged);
  for (const el of [ui.step, ui.world, ui.proj, ui.clip, ui.seamMode, ui.seamValue, ui.lock]) el.addEventListener('change', schedule);
  for (const el of [ui.width, ui.height]) el.addEventListener('input', schedule);
  // Dragging the corner of the canvas changes the size of the picture: the fields follow it.
  new ResizeObserver(() => {
    if (!lastSize) return;
    const w = ui.canvas.clientWidth;
    const h = ui.canvas.clientHeight;
    if (!(w > 0 && h > 0) || (w === lastSize.width && h === lastSize.height)) return;
    ui.width.value = String(w);
    if (!ui.lock.checked) ui.height.value = String(h);
    schedule();
  }).observe(ui.canvas);
  ui.controls.addEventListener('submit', (e) => {
    e.preventDefault();
    schedule();
  });
  for (const el of [ui.lon0, ui.lat0]) el.addEventListener('input', schedule);
  ui.file.addEventListener('change', () => useFile(ui.file.files[0]));
  ui.clear.addEventListener('click', () => {
    user = null;
    ui.file.value = '';
    ui.dataName.textContent = '';
    ui.clear.hidden = true;
    schedule();
  });
  ui.save.addEventListener('click', () => {
    if (!output) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([output], { type: 'image/svg+xml' }));
    a.download = 'pjsvg-demo.svg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  wireView();
  ui.map.addEventListener('dragover', (e) => {
    e.preventDefault();
    ui.map.classList.add('drop');
  });
  ui.map.addEventListener('dragleave', () => ui.map.classList.remove('drop'));
  ui.map.addEventListener('drop', (e) => {
    e.preventDefault();
    ui.map.classList.remove('drop');
    useFile(e.dataTransfer.files[0]);
  });
}

// The point of the viewBox under a client position.
function viewPoint(clientX, clientY) {
  const svg = ui.canvas.querySelector('svg');
  const r = svg.getBoundingClientRect();
  return [((clientX - r.left) * view.width) / r.width, ((clientY - r.top) * view.height) / r.height, view.width / r.width];
}

function zoomAt(k, px, py) {
  if (!view) return;
  view = zoomFrame(view, k, px, py);
  schedule();
}

// Zoom with the wheel or the buttons, pan by dragging (D-051 addendum 2).
function wireView() {
  const map = ui.map;
  map.addEventListener(
    'wheel',
    (e) => {
      if (!view || !ui.canvas.querySelector('svg')) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const [px, py] = viewPoint(e.clientX, e.clientY);
      zoomAt(Math.exp(-dy * 0.002), px, py);
    },
    { passive: false },
  );
  let drag = null;
  map.addEventListener('pointerdown', (e) => {
    const svg = ui.canvas.querySelector('svg');
    if (!view || !svg || e.button !== 0 || !svg.contains(e.target)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, svg, unit: viewPoint(e.clientX, e.clientY)[2] };
    map.setPointerCapture(e.pointerId);
    map.classList.add('dragging');
  });
  map.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // Move the picture at once; the map is drawn again when the button is released.
    drag.svg.style.transform = `translate(${e.clientX - drag.x}px, ${e.clientY - drag.y}px)`;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) * drag.unit;
    const dy = (e.clientY - drag.y) * drag.unit;
    map.classList.remove('dragging');
    const moved = Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 0;
    drag = null;
    if (moved && e.type === 'pointerup') {
      view = panFrame(view, dx, dy);
      schedule();
    } else {
      ui.canvas.querySelector('svg')?.style.removeProperty('transform');
    }
  };
  map.addEventListener('pointerup', end);
  map.addEventListener('pointercancel', end);
  ui.zoomIn.addEventListener('click', () => view && zoomAt(2, view.width / 2, view.height / 2));
  ui.zoomOut.addEventListener('click', () => view && zoomAt(0.5, view.width / 2, view.height / 2));
  ui.zoomReset.addEventListener('click', () => {
    view = null;
    schedule();
  });
}

async function main() {
  ui.lat0.value = String(DEFAULT_LAT0);
  lastPreset = ui.preset.value;
  setStatus(T.loading);
  wire();
  try {
    const [mod, world] = await Promise.all([
      import(BASE + 'pjsvg.js'),
      fetch(new URL('../examples/data/world.geo.json', import.meta.url)).then((r) => {
        if (!r.ok) throw new Error(`world.geo.json: ${r.status}`);
        return r.text();
      }),
    ]);
    worldText = world;
    pj = await mod.createPjsvg(BASE + 'pjsvg_web.wasm');
  } catch (e) {
    setStatus(T.loadFailed(BASE), true);
    ui.messages.textContent = String(e && e.message ? e.message : e);
    ui.messages.hidden = false;
    return;
  }
  schedule();
}

main();
