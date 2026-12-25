// pjsvg demo: builds the pjsvg document for the map (D-051). No DOM here, so that
// scripts/demo_check.mjs can run it in Node with the WebAssembly module.

export const NS_SVG = 'http://www.w3.org/2000/svg';
export const NS_PJSVG = 'https://pjsvg.net/2021/pjsvg';
export const WIDTH = 960;
const MARGIN = 8;

// The projection presets (D-051 §3). All use a sphere of radius 6371 km.
// proj: the pjsvg:proj4 attributes (null for plain longitude and latitude).
// clip: the pjsvg:clip value for lon_0 and lat_0 (null for the whole world).
// noSeam: no pjsvg:seam (projections that draw part of the Earth in a circle; D-055).
// custom: a PROJ string, a pjsvg:clip value and a pjsvg:seam choice by the user (D-051 addendum 1, D-055).
export const PRESETS = {
  plain: { proj: null, clip: () => null },
  robin: { proj: { proj: 'robin' }, clip: () => null },
  eqearth: { proj: { proj: 'eqearth' }, clip: () => null },
  moll: { proj: { proj: 'moll' }, clip: () => null },
  natearth: { proj: { proj: 'natearth' }, clip: () => null },
  wintri: { proj: { proj: 'wintri' }, clip: () => null },
  merc: { proj: { proj: 'merc' }, clip: (lon0) => `box(${lon0 - 180},-85,${lon0 + 180},85)` },
  ortho: { proj: { proj: 'ortho' }, lat0: true, noSeam: true, clip: (lon0, lat0) => `circle(${lon0},${lat0},89.9)` },
  laea: { proj: { proj: 'laea', lat_0: 90 }, noSeam: true, clip: (lon0) => `circle(${lon0},90,90)` },
  stere: { proj: { proj: 'stere', lat_0: 90 }, noSeam: true, clip: (lon0) => `circle(${lon0},90,90)` },
  custom: { custom: true, proj: null, clip: () => null },
};

export const DEFAULT_LAT0 = 35;

function attr(v) {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// An error in the PROJ string of the user. reason: empty, syntax, duplicate, pipeline.
export class ProjStringError extends Error {
  constructor(reason, token) {
    super(`${reason}: ${token}`);
    this.reason = reason;
    this.token = token;
  }
}

const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

// Reads a PROJ string ("+proj=robin +lon_0=150 +over") into pjsvg:proj4 attributes
// ([[name, value]]; a flag gets the value ''). pjsvg:proj4 writes them back as +name=value.
export function parseProjString(text) {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) throw new ProjStringError('empty', '');
  const out = [];
  const seen = new Set();
  for (const t of tokens) {
    const m = t.match(/^\+?([^=]+)(?:=(.*))?$/);
    if (!m || !KEY.test(m[1])) throw new ProjStringError('syntax', t);
    const key = m[1];
    if (key === 'step' || (key === 'proj' && m[2] === 'pipeline')) throw new ProjStringError('pipeline', t);
    if (seen.has(key)) throw new ProjStringError('duplicate', t);
    seen.add(key);
    out.push([key, m[2] ?? '']);
  }
  return out;
}

// The attributes of a preset (null for plain).
function presetAttrs(o) {
  const p = PRESETS[o.preset].proj;
  if (!p) return null;
  const a = { ...p, lon_0: o.lon0 };
  if (PRESETS[o.preset].lat0) a.lat_0 = o.lat0;
  a.R = 6371000;
  return Object.entries(a);
}

// The PROJ string of a preset, to start a custom one from ('' for plain).
export function presetProjString(o) {
  const a = presetAttrs(o);
  return a ? a.map(([k, v]) => `+${k}=${v}`).join(' ') : '';
}

// o: { preset, lon0, lat0, proj, clip, seamMode, seamValue (custom) }
function attrsOf(o) {
  return PRESETS[o.preset].custom ? parseProjString(o.proj ?? '') : presetAttrs(o);
}

// The value of pjsvg:seam, or null for none (D-055): `auto` (lon_0 + 180) with PROJ, lon_0 + 180 for
// plain, none for the presets that draw part of the Earth in a circle. With a custom projection, the
// user chooses auto (the default), none or a longitude (seamMode 'auto', 'none', 'value'; seamValue).
export function seamOf(o) {
  const p = PRESETS[o.preset];
  if (p.custom) {
    if (o.seamMode === 'none') return null;
    if (o.seamMode === 'value') return String(o.seamValue ?? '').trim();
    return 'auto';
  }
  if (p.noSeam) return null;
  return p.proj ? 'auto' : String(o.lon0 + 180);
}

// The seam of a preset as the custom choice ({ seamMode, seamValue }), to start a custom one from.
export function presetSeam(o) {
  const s = seamOf(o);
  if (s === null) return { seamMode: 'none', seamValue: '' };
  if (s === 'auto') return { seamMode: 'auto', seamValue: '' };
  return { seamMode: 'value', seamValue: s };
}

export function clipOf(o) {
  if (PRESETS[o.preset].custom) return (o.clip ?? '').trim() || null;
  return PRESETS[o.preset].clip(o.lon0, o.lat0);
}

// The pjsvg:proj4 element ('' for plain).
export function proj4Element(o) {
  const a = attrsOf(o);
  if (!a) return '';
  return '<pjsvg:proj4 ' + a.map(([k, v]) => `${k}="${attr(v)}"`).join(' ') + '/>';
}

// A document with only the projection, without scale and translate, for Projection.bounds.
export function boundsDocument(o) {
  return `<svg xmlns="${NS_SVG}" xmlns:pjsvg="${NS_PJSVG}"><pjsvg:projection id="map">${proj4Element(o)}</pjsvg:projection></svg>`;
}

function round(v, n) {
  const f = 10 ** n;
  return Math.round(v * f) / f;
}

// The size of the saved SVG and of the map on the page (its width and height; TASK-081). The viewBox has
// the same size, so the picture is the saved image as it is. width, height: numbers (NaN for an empty field).
// lock: keep the aspect ratio of the map (then height is taken from width). Both are rounded and kept
// between SIZE_MIN and SIZE_MAX. aspect: height / width of the map (from aspectOf).
export const SIZE_MIN = 16;
export const SIZE_MAX = 10000;
export function outputSize(aspect, width, height, lock) {
  const clamp = (v) => Math.min(SIZE_MAX, Math.max(SIZE_MIN, Math.round(v)));
  const a = aspect > 0 ? aspect : 1;
  const w = Number.isFinite(width) ? clamp(width) : WIDTH;
  const h = lock || !Number.isFinite(height) ? clamp(w * a) : clamp(height);
  return { width: w, height: h };
}

// The height / width ratio of the bounds ({ minX, minY, maxX, maxY }).
export function aspectOf(b) {
  return (b.maxY - b.minY) / (b.maxX - b.minX);
}

// scale and translate that fit bounds into the size ({ width, height }), the map centred and north up
// (D-051 §4). The frame has the size, so the viewBox is the picture.
export function fit(b, size) {
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  if (!(w > 0) || !(h > 0)) throw new Error('empty bounds');
  const s = Math.min(Math.max(1, size.width - 2 * MARGIN) / w, Math.max(1, size.height - 2 * MARGIN) / h);
  // A few significant digits are enough for the scale; translate is in output units.
  const scale = Number(s.toPrecision(6));
  return {
    width: size.width,
    height: size.height,
    scale,
    tx: round((size.width - w * scale) / 2 - b.minX * scale, 3),
    ty: round((size.height - h * scale) / 2 + b.maxY * scale, 3),
    zoom: 1,
  };
}

// Zoom and pan on the map change the scale and translate of the projection (D-051 addendum 2).
// The viewBox stays; x = scale * X + tx and y = -scale * Y + ty in its coordinates.
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 256;

// Zoom by k about the point (px, py) of the viewBox: that point stays where it is.
export function zoomFrame(f, k, px, py) {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, f.zoom * k));
  const scale = Number(((f.scale * zoom) / f.zoom).toPrecision(6));
  const r = scale / f.scale;
  return { ...f, zoom, scale, tx: round(px - r * (px - f.tx), 3), ty: round(py - r * (py - f.ty), 3) };
}

// Move by (dx, dy) in the units of the viewBox.
export function panFrame(f, dx, dy) {
  return { ...f, tx: round(f.tx + dx, 3), ty: round(f.ty + dy, 3) };
}

// Meridians and parallels every `step` degrees, with a point every degree (D-051 §5).
export function graticule(step) {
  const lines = [];
  for (let lon = -180; lon < 180; lon += step) {
    const l = [];
    for (let lat = -90; lat <= 90; lat++) l.push([lon, lat]);
    lines.push(l);
  }
  for (let lat = -90 + step; lat < 90; lat += step) {
    const l = [];
    for (let lon = -180; lon <= 180; lon++) l.push([lon, lat]);
    lines.push(l);
  }
  return JSON.stringify({ type: 'MultiLineString', coordinates: lines });
}

export const STYLE = `
    .ocean { fill: #ddf4ff; stroke: #57606a; stroke-width: 0.6; }
    .land { fill: #c8e6c9; stroke: #57606a; stroke-width: 0.3; }
    .graticule { fill: none; stroke: #0969da; stroke-width: 0.4; stroke-opacity: 0.6; }
    .user-area { fill: #d1242f; fill-opacity: 0.3; stroke: #d1242f; stroke-width: 0.8; }
    .user-line { fill: none; stroke: #d1242f; stroke-width: 1.5; }
    .user-point { fill: #d1242f; stroke: #ffffff; stroke-width: 0.8; }`;

// The whole pjsvg document (D-051 §2–§6).
// opts: { preset, lon0, lat0, proj, clip (custom), step (0 = no graticule), world, user (file name or null),
//         frame (from fit: its size is the size of the picture) }
export function buildDocument(opts) {
  const { step, world, user, frame } = opts;
  const seam = seamOf(opts);
  const clip = clipOf(opts);
  const attrs = (s) =>
    `${s !== null ? `pjsvg:seam="${attr(s)}" ` : ''}${clip ? `pjsvg:clip="${attr(clip)}" ` : ''}pjsvg:on-error="skip"`;
  // The outline (the sea) is drawn first, from an empty data set with the chosen seam (D-055).
  const layers = [{ id: 'none', rules: [], seam, outline: true }];
  if (world) layers.push({ id: 'world', rules: ['<pjsvg:match class="land"/>'], seam });
  // Lines only: auto when no seam is chosen, so that a graticule point opposite the centre of a circle
  // clip does not draw a line across it (D-055).
  if (step) layers.push({ id: 'graticule', rules: ['<pjsvg:match class="graticule"/>'], seam: seam ?? 'auto' });
  if (user) {
    layers.push({
      id: 'user',
      rules: [
        '<pjsvg:match geometry="polygon" class="user-area"/>',
        '<pjsvg:match geometry="line" class="user-line"/>',
        '<pjsvg:match geometry="point" class="user-point" symbol="#dot"/>',
      ],
      seam,
    });
  }
  const out = [];
  out.push(`<svg xmlns="${NS_SVG}" xmlns:pjsvg="${NS_PJSVG}"`);
  out.push(`     width="${frame.width}" height="${frame.height}" viewBox="0 0 ${frame.width} ${frame.height}" pjsvg:precision="1">`);
  out.push(`  <style>${STYLE}\n  </style>`);
  out.push('  <defs><circle id="dot" r="3"/></defs>');
  out.push('  <pjsvg:projection id="map">');
  const p4 = proj4Element(opts);
  if (p4) out.push(`    ${p4}`);
  out.push(`    <pjsvg:scale x="${frame.scale}" y="${-frame.scale}"/>`);
  out.push(`    <pjsvg:translate x="${frame.tx}" y="${frame.ty}"/>`);
  out.push('  </pjsvg:projection>');
  if (world) out.push('  <pjsvg:geodata id="world" src="data/world.geo.json"/>');
  if (step) out.push(`  <pjsvg:geodata id="graticule"><![CDATA[${graticule(step)}]]></pjsvg:geodata>`);
  if (user) out.push(`  <pjsvg:geodata id="user" src="data/${attr(user)}"/>`);
  out.push('  <pjsvg:geodata id="none">{"type": "GeometryCollection", "geometries": []}</pjsvg:geodata>');
  out.push('  <g pjsvg:projection="map">');
  for (const l of layers) {
    const outline = l.outline ? ' pjsvg:outline="ocean"' : '';
    if (l.rules.length === 0) {
      out.push(`    <g pjsvg:geodata="${l.id}" ${attrs(l.seam)}${outline}/>`);
      continue;
    }
    out.push(`    <g pjsvg:geodata="${l.id}" ${attrs(l.seam)}${outline}>`);
    for (const r of l.rules) out.push(`      ${r}`);
    out.push('    </g>');
  }
  out.push('  </g>');
  out.push('</svg>');
  return out.join('\n') + '\n';
}
