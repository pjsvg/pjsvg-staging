> **Staging copy** for review. The real repository is https://github.com/pjsvg/pjsvg.

# AGENTS.md

Guidance for coding agents that **use** pjsvg: write pjsvg documents, run `pjsvgp`, or embed `@pjsvg/web`. The source code of pjsvg is not in this repository, so there are no build or test instructions here.

The full, authoritative description is the website: [Usage](https://pjsvg.net/usage.html) and [Reference](https://pjsvg.net/reference.html). This file is a summary with links into it.

## This repository

- Releases (binaries, `install.sh`) and the website (`docs/`, served at https://pjsvg.net/).
- Do not edit `docs/`: it is replaced automatically from another repository.
- Pull requests are not accepted. Issues are for bug reports only (see [Reporting bugs](#reporting-bugs)).

## Install

```sh
# Without sudo, or without a terminal (CI, sandboxes): install for the user
curl -fsSL https://github.com/pjsvg/pjsvg/releases/latest/download/install.sh | bash -s -- --local
pjsvgp --version
```

- `--local` puts `pjsvgp` in `~/.local/bin` (Linux on x86_64 or aarch64, glibc 2.28 or later, including Amazon Linux 2023; PROJ is built in). Make sure that directory is on `PATH`.
- `--system` puts it in `/usr/local/bin` and installs libproj from the OS packages (RHEL-family 9 and 10, Debian 12 and 13, Ubuntu 24.04, on x86_64 or aarch64; needs root or passwordless `sudo`).
- Without a terminal, one of `--local` or `--system` is required. Unsupported systems (macOS, architectures other than x86_64 and aarch64, older glibc such as Amazon Linux 2) stop with a message.
- In a browser or Node.js 22+, use the npm package [`@pjsvg/web`](https://www.npmjs.com/package/@pjsvg/web) (`processString(text, { debug, stripGeodata, files })` returns `{ exitCode, output, errors }`, like `pjsvgp -`). Pin an exact version when loading from a CDN.

## Command line

```
pjsvgp [-d | --debug]... [--strip-geodata] [--geodata-dir DIR] <pjsvg_file | ->
pjsvgp --version
```

- Reads one file (`-` for standard input) and writes the processed document to standard output. On any error, standard output is empty.
- `-d` prints the reason for failures that are otherwise silent; `-dd` and `-ddd` print more.
- `--geodata-dir DIR`: where `pjsvg:geodata src="…"` files are looked up (default: the directory of the input file).
- `--strip-geodata`: drop the GeoJSON data and rules, keep the drawn elements. Use it for the final picture only; keep the unstripped file as the source.
- Long options must be written in full.

| Exit status | Meaning |
|---|---|
| 0 | Success (GeoJSON warnings may still be printed to standard error) |
| 1 | Invalid input or usage: XML parse error, unknown option, undefined projection, invalid number, PROJ cannot create the projection, … |
| 2 | Syntax error in a coordinate expression (`pjsvg:position`, `pjsvg:points`, `pjsvg:interpolate`), or in GeoJSON data |
| other | The input file could not be opened (the system error number; 2 for a missing file) |

Some failures exit with status 1 **without any message** (for compatibility with the original pjsvg), for example a reference to an undefined projection. Always run with `-d` while developing; it prints, for example, `Unknown projection: 'merc'`.

## Recommended workflow

1. Write the document (start from an example below or from the [Samples](https://pjsvg.net/samples.html)).
2. Run `pjsvgp -d in.svg > out.svg` and check the exit status. Do not trust `out.svg` unless the status is 0.
3. Read standard error even on success: GeoJSON warnings (skipped features, closed rings) are printed there.
4. To change the map, edit the output (or the input) and run `pjsvgp` again. Running it on its own output gives exactly the same bytes; elements generated from GeoJSON are removed and drawn again.
5. For publishing, run once more with `--strip-geodata`.

## Document basics

- Namespace: `https://pjsvg.net/2021/pjsvg` (any prefix; examples use `pjsvg:`). The earlier URI `http://www.weather-server.com/2021/pjsvg` is treated the same. See [Namespace](https://pjsvg.net/2021/pjsvg.html).
- Coordinates are **longitude, latitude** in degrees, in that order: `pjsvg:position="139.7,35.7"`. In `pjsvg:points`, the comma is only between longitude and latitude; pairs are separated by spaces.
- A projection is PROJ (optional) followed by `scale`, `translate` and `rotate` steps, applied in document order. SVG's y axis points down, so the y scale is usually negative. Write `pjsvg:proj4` first: it replaces everything before it.
- Definitions (`pjsvg:projection`, `pjsvg:geodata`) must come before the elements that refer to them.
- Give every element that needs a projection a `pjsvg:projection` attribute, on itself or an ancestor. (After a definition, the projection also becomes current for the following siblings that name none; do not rely on this.)
- Output coordinates have 3 decimal places by default; `pjsvg:precision` on the root element sets 0 to 12.

A minimal document:

<!-- example: examples/basic.svg -->
```xml
<svg xmlns="http://www.w3.org/2000/svg" xmlns:pjsvg="https://pjsvg.net/2021/pjsvg"
     width="400" height="300" viewBox="0 0 400 300">
  <pjsvg:projection id="japan">
    <pjsvg:proj4 proj="merc" lon_0="137" ellps="WGS84"/>
    <pjsvg:scale x="0.0002" y="-0.0002"/>
    <pjsvg:translate x="200" y="1000"/>
  </pjsvg:projection>
  <g pjsvg:projection="japan" fill="none" stroke="#1f6feb" stroke-width="2">
    <path pjsvg:points="130,31 135,34 139.7,35.7 141,38 141.5,40.5"/>
  </g>
  <defs><circle id="pin" r="5" fill="#d1242f"/></defs>
  <use href="#pin" pjsvg:projection="japan" pjsvg:position="139.7,35.7"/>
</svg>
```

`pjsvgp basic.svg` writes `d` on the path and `x`, `y` on the `use`:

<!-- example: examples/basic.out.svg -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:pjsvg="https://pjsvg.net/2021/pjsvg" width="400" height="300" viewBox="0 0 400 300">
  <pjsvg:projection id="japan">
    <pjsvg:proj4 proj="merc" lon_0="137" ellps="WGS84"/>
    <pjsvg:scale x="0.0002" y="-0.0002"/>
    <pjsvg:translate x="200" y="1000"/>
  </pjsvg:projection>
  <g pjsvg:projection="japan" fill="none" stroke="#1f6feb" stroke-width="2">
    <path pjsvg:points="130,31 135,34 139.7,35.7 141,38 141.5,40.5" d="M 44.153,277.851 L 155.472,199.018 260.113,153.103 289.056,89.377 300.188,17.777"/>
  </g>
  <defs><circle id="pin" r="5" fill="#d1242f"/></defs>
  <use href="#pin" pjsvg:projection="japan" pjsvg:position="139.7,35.7" x="260.113" y="153.103"/>
</svg>
```

## Elements and attributes

| Name | Where | What it does |
|---|---|---|
| [`pjsvg:projection`](https://pjsvg.net/reference.html#projection) (element) | anywhere before use | Defines a projection with `id`; children [`pjsvg:proj4`](https://pjsvg.net/reference.html#proj4) (each attribute becomes `+name=value`), [`scale`, `translate`, `rotate`](https://pjsvg.net/reference.html#transform) |
| [`pjsvg:projection`](https://pjsvg.net/reference.html#projection-attr) (attribute) | any element | Uses that projection for the element and its descendants |
| [`pjsvg:position`](https://pjsvg.net/reference.html#position) | `use`, `text`, `image`, `rect`, … | Projects `lon,lat` into `x` and `y` |
| [`pjsvg:points`](https://pjsvg.net/reference.html#points) | `path` | Projects `lon,lat lon,lat …` (final `z` closes) into `d` |
| [`pjsvg:interpolate`](https://pjsvg.net/reference.html#interpolate) | `path`, geodata `g` | `spline` (Bézier) or `spline(shortlines)` |
| [`pjsvg:eps`](https://pjsvg.net/reference.html#eps) | `path`, geodata `g` | Adds points so long lines follow the projection's curvature (compared with the **squared** distance in output units) |
| [`pjsvg:eps-depth`](https://pjsvg.net/reference.html#eps-depth) | with `pjsvg:eps` | Maximum subdivision depth, 0 to 64 (default 32) |
| [`pjsvg:precision`](https://pjsvg.net/reference.html#precision) | root element | Decimal places, 0 to 12 (default 3) |
| [`pjsvg:geodata`](https://pjsvg.net/reference.html#geodata) (element) | before use | GeoJSON with `id`, inline (use CDATA) or `src` (relative path, no `..`) |
| [`pjsvg:geodata`](https://pjsvg.net/reference.html#geodata-attr) (attribute) | `g` | Draws that data with the `pjsvg:match` rules |
| [`pjsvg:match`](https://pjsvg.net/reference.html#match) | child of a geodata `g` | Chooses features (`property`/`value`, `geometry`) and sets `class`, `class-property`, `class-prefix`, `symbol`; first matching sibling wins; unmatched features are not drawn |
| [`pjsvg:seam`](https://pjsvg.net/reference.html#seam) | geodata `g` | Cuts lines and polygons at a meridian: `auto` (lon_0 + 180) or a longitude |
| [`pjsvg:clip`](https://pjsvg.net/reference.html#clip) | geodata `g` | Keeps only `box(w,s,e,n)`, `circle(lon,lat,r)`, `polygon(…)` or `geodata(id)`, before projecting |
| [`pjsvg:outline`](https://pjsvg.net/reference.html#outline) | geodata `g` | Draws the outline of the area with this class (sea, frame) |
| [`pjsvg:on-error`](https://pjsvg.net/reference.html#on-error) | geodata `g` | `fail` (default) or `skip` points that cannot be projected, with a warning |
| [`pjsvg:generated`](https://pjsvg.net/reference.html#generated-attr) | written by pjsvg | Marks the container of drawn elements; never write it yourself |

`pjsvg:interpolate`, `pjsvg:eps`, `pjsvg:seam`, `pjsvg:clip`, `pjsvg:outline` and `pjsvg:on-error` are not inherited: write them on each element or `g` that needs them.

## Pitfalls

- **`pjsvg:seam="auto"` and no `pjsvg:seam` are entirely different.** Without it, longitudes are neither joined nor cut, and data are projected as they are. With `auto`, lines and polygons are cut at the edge of the map. For world maps in cylindrical and pseudo-cylindrical projections, especially with `lon_0` other than 0, use `auto`. See [Cutting and clipping GeoJSON](https://pjsvg.net/reference.html#cutting).
- **Projections that show part of the Earth** (orthographic, polar stereographic, Lambert azimuthal): use `pjsvg:clip="circle(…)"` and **do not** give `pjsvg:seam`; with a seam, polygons covering the point opposite the circle centre can be clipped wrongly and the outline gets a line along the seam. Typical values: `circle(lon_0,lat_0,89.9)` for orthographic (a little under 90°: points exactly on the horizon may fail), `circle(0,90,90)` for the northern hemisphere. See the [globe example](https://pjsvg.net/reference.html#example-clip).
- **Mercator near the poles** grows without limit: clip with `box(-180,-85,180,85)`.
- **`pjsvg:points` paths are never cut.** A path from 179°E to 179°W runs across the whole map; only GeoJSON data are cut by `pjsvg:seam`. See [Paths that cross 180°](https://pjsvg.net/reference.html#crossing-180).
- **A segment whose ends project to the same point draws nothing** (for example a parallel from −180 to 180 in a polar projection) unless `pjsvg:eps` adds points. See [projecting a parallel](https://pjsvg.net/reference.html#example-parallel).
- **Polygon strokes are drawn along cuts.** To draw coastlines, fill polygons without a stroke and draw lines separately.
- **A world rectangle with four corners disappears** under `pjsvg:seam` (edges longer than 180° are taken the short way); give more points or use `pjsvg:outline`.
- **GeoJSON must be strict JSON** (RFC 8259): no comments, no trailing commas. Positions are `[longitude, latitude]`.
- **Points need a rule with `geometry="point"` and a `symbol`**, otherwise they are not drawn.
- **Do not put your own elements with `pjsvg:generated`** inside a geodata `g`: they are removed on every run.

## Examples

Every example on the website is a file you can download, with its output:

- `https://pjsvg.net/examples/<name>.svg` and `https://pjsvg.net/examples/<name>.out.svg`, where `<name>` is one of `basic`, `spline`, `parallel`, `geodata`, `seam`, `clip`, `clip-polygon`, `world-plain`, `world-robinson`, `world-mercator`, `world-polar`, `europe-antique`.
- The examples that use `src="data/world.geo.json"` need `https://pjsvg.net/examples/data/world.geo.json` next to them (or `--geodata-dir`).
- The [Demo](https://pjsvg.net/demo.html) builds documents for many projections in the browser.

## Reporting bugs

Open an issue with the bug report form only after you have reproduced the problem yourself with a **minimal** input. Include:

- `pjsvgp --version` (or the `@pjsvg/web` version) and how it was installed (system, local, npm);
- the OS;
- the smallest input SVG (and GeoJSON) that shows the problem, and the exact command;
- the expected and actual output, the exit status, and the standard error of `pjsvgp -dd`.

Do not open issues for questions about usage; read the [Reference](https://pjsvg.net/reference.html) first.
