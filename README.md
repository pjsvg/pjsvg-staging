> **Staging copy** for review. The real repository is https://github.com/pjsvg/pjsvg.

# pjsvg

pjsvg draws maps in SVG. You write positions and paths in longitude and latitude with `pjsvg:` elements and attributes, and the command `pjsvgp` projects them with [PROJ](https://proj.org/) and writes ordinary SVG coordinates (`d`, `x`, `y`). It can also draw GeoJSON data, cut at the edge of the map and clipped to an area.

- Website: https://pjsvg.net/ ([Usage](https://pjsvg.net/usage.html), [Reference](https://pjsvg.net/reference.html), [Samples](https://pjsvg.net/samples.html), [Demo](https://pjsvg.net/demo.html))
- Releases: https://github.com/pjsvg/pjsvg/releases/latest
- Browser and Node.js: the npm package [`@pjsvg/web`](https://www.npmjs.com/package/@pjsvg/web) (WebAssembly)
- For coding agents: [AGENTS.md](AGENTS.md)

## Install

```sh
curl -fsSL https://github.com/pjsvg/pjsvg/releases/latest/download/install.sh | bash
```

The script asks whether to install for the system (`/usr/local/bin`; RHEL-family 9 and 10, Debian 12 and 13, Ubuntu 24.04, on x86_64 or aarch64; installs libproj with `sudo`) or for the user (`~/.local/bin`; any Linux on x86_64 or aarch64 with glibc 2.28 or later, including Amazon Linux 2023; no packages, no `sudo`). Add `bash -s -- --system` or `bash -s -- --local` to choose without the question. With Node.js 22 or later you can also run the WebAssembly build from npm: `npx @pjsvg/cli input.svg -o output.svg` (or `npm install -g @pjsvg/cli`). Its input files must be inside the current directory. See [Usage](https://pjsvg.net/usage.html#install) for details.

## Example

Input (`basic.svg`):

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

`pjsvgp basic.svg > basic.out.svg` writes:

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

The output keeps the `pjsvg:` markup, so you can edit it and run `pjsvgp` again.

## About this repository

This repository holds the releases and the website. The source code of pjsvg is not published here.

- `docs/` is the website (https://pjsvg.net/). It is replaced automatically; changes made here are lost.
- Pull requests are not accepted.

## Reporting bugs

Issues are for bug reports only. Use the bug report form and include the version (`pjsvgp --version`, or the version of `@pjsvg/web`), how you installed it, a minimal input SVG, the command, the expected and actual output, and the standard error of `pjsvgp -dd`. For how to use pjsvg, see the [Reference](https://pjsvg.net/reference.html) and the [Samples](https://pjsvg.net/samples.html).

## License

MIT. See [LICENSE](https://github.com/pjsvg/pjsvg/blob/main/LICENSE).
