<div align="center">

<img src="static/icon.png" alt="Sabel" width="84" />

# Sabel

### _A wardrobe that lives on your phone._

Local-first wardrobe and outfit builder with on-device garment cut-out.<br />
No account, no cloud lock-in, no server required.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-964b2c?style=flat-square" alt="MIT License" /></a>
  <a href="https://github.com/laurantoce/sabel/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/laurantoce/sabel/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
  <a href="https://github.com/laurantoce/sabel/releases"><img src="https://img.shields.io/github/v/release/laurantoce/sabel?style=flat-square&color=964b2c" alt="Release" /></a>
  <a href="https://laurantoce.github.io/sabel/"><img src="https://img.shields.io/badge/web%20app-try%20live-1b1b19?style=flat-square" alt="Web App" /></a>
</p>

<p>
  <a href="https://laurantoce.github.io/sabel/"><strong>Try the Web App</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/laurantoce/sabel/releases/latest"><strong>Download Android APK</strong></a>
  &nbsp;·&nbsp;
  <a href="server/README.md"><strong>Self-Hosted Sync</strong></a>
</p>

</div>

<br />

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/wardrobe.png" alt="Wardrobe grouped by type, ordered light to dark" />
      <br /><sub><strong>Wardrobe</strong> — light to dark</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/garment.png" alt="Single garment detail styled as a sewn-in label" />
      <br /><sub><strong>Garment</strong> — sewn-in label</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/outfit.png" alt="Outfit flat lay with cut-out pieces" />
      <br /><sub><strong>Outfit</strong> — flat lay</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/profile.png" alt="Profile hub with stamped bag passport" />
      <br /><sub><strong>Profile</strong> — bag passport</sub>
    </td>
  </tr>
</table>

## Why Sabel

Most self-hosted wardrobe apps require Docker, Postgres, object storage and a heavy Python backend
just to get started. Sabel flips the model: **the entire app runs locally on your phone** in
SQLite WASM, including garment background removal.

- **Zero deploy to start.** Open the installable web app or install the Android APK — no account,
  no server, zero background network requests.
- **On-device garment cut-out.** Remove backgrounds from standalone pieces or isolate a worn top,
  bottom or full outfit directly on the phone with openly licensed Apache-2.0 ONNX models.
- **Use what you own.** "Used" strictly means _in a saved outfit_ — never a guess, never a shopping
  feed. Spot unused pieces, look-alikes, brand durability and garments you let go.
- **Editorial minimalism.** Sewn-in garment labels for individual pieces, flat lays for outfits, a
  stamped passport for bags, light and dark mode.
- **Your data, portable.** Export and import your whole wardrobe (SQLite rows + photos) as a single
  zip file at any time.
- **Optional AI & optional sync.** Plug in any OpenAI-compatible AI provider for garment tagging
  and outfit ideas, or self-host the tiny sync container to keep multiple devices in step.

## Get started

### Try in the browser (PWA)

Open **[laurantoce.github.io/sabel](https://laurantoce.github.io/sabel/)** and add it to your home
screen. Your wardrobe and photos stay in your browser's local OPFS storage.

### Install on Android

Download the latest signed APK from
**[GitHub Releases](https://github.com/laurantoce/sabel/releases/latest)**. The app checks for new
releases once a day (can be turned off in Settings).

### Optional multi-device sync

Want your phone and laptop in sync? Run the optional Hono + `node:sqlite` container in
[`server/`](server/README.md):

```bash
cd server
docker compose up -d --build
docker compose logs sabel-sync   # prints the first pairing code
```

Pair devices from **Settings → Sync**. Everything still reads and writes locally first; sync runs
silently in the background.

## Lightness budget

Lightness is treated as a product feature: small download, fast start, no unnecessary traffic.

| Metric                        | Target             | Measured                                                             |
| ----------------------------- | ------------------ | -------------------------------------------------------------------- |
| First-load JavaScript         | < 100 KB gzip      | **61.8 KB** gzip (+ 9.8 KB CSS)                                      |
| Network requests (default)    | zero               | zero (optional daily release check on APK)                           |
| Cut-out models (never in APK) | ~4 MB on first use | **2.36 MB** (`subject`) · **3.84 MB** (worn garments), lazy per mode |
| Stored photo                  | < 150 KB WebP      | WebP, capped at 1600 px                                              |
| APK size                      | < 10 MB            | _measured on first signed release_                                   |
| Sync container                | < 50 MB RAM        | Node 24 + `node:sqlite`, single container                            |

## On-device cut-out

Picking a photo never uploads anything. Cut-out runs in a Web Worker with `onnxruntime-web` (WASM)
only when you tap **Remove background**, and each model is cached offline after first use:

- **No background (`subject`)** — `u2netp-fp16.onnx` (2.36 MB), fp16 weight-compressed from the
  official [U-2-Net](https://github.com/xuebinqin/U-2-Net) `u2netp` weights (Apache-2.0).
- **Garment only (`upper`, `lower`, `full`)** — `sabel-garments-int8.onnx` (3.84 MB, Apache-2.0), a
  MobileNetV3-Large model trained on commercially licensed
  [Fashionpedia](https://fashionpedia.github.io/home/) photos and run with a two-pass zoom crop
  (~0.85 s on desktop WASM).

Full model licenses, pretraining provenance and per-photo dataset credits (`credits-train.csv`) are
documented in [NOTICE](NOTICE).

## AI stylist & backup

- **AI (off by default):** works with Gemini, OpenAI, Ollama, LocalAI or any OpenAI-compatible
  endpoint. Keys stay on your device and are never included in backups — see [docs/ai.md](docs/ai.md).
- **Backup:** one portable `.zip` containing `sabel.json` and `photos/` — format documented in
  [docs/export-format.md](docs/export-format.md).
- **Sync protocol:** last-write-wins per record, photos synced as blobs — see
  [docs/sync.md](docs/sync.md).

## Development

Requires **Node.js 24+**.

```bash
npm install
npm run dev
```

To test the cut-out against local `.onnx` files during development:

```bash
VITE_CUTOUT_MODEL_BASE=http://127.0.0.1:8788 npm run dev
```

Checks and builds:

```bash
npm run check           # svelte-check + service worker typecheck
npm test                # Vitest unit tests
npm run build           # static SPA build
npx playwright test     # e2e tests (phone viewport)
npm run cap:sync        # build and sync android/
```

Sync server:

```bash
cd server && npm install && npm run check && npm test
```

See [CONTEXT.md](CONTEXT.md) for the architecture and [docs/decisions](docs/decisions/) for why
things are built the way they are.

## License

Sabel is open-source software licensed under the [MIT License](LICENSE). Third-party notices and
cut-out model attributions are listed in [NOTICE](NOTICE).

---

<div align="center">
  <sub>Built by <a href="https://github.com/laurantoce">Laurentiu Antoce</a></sub>
</div>
