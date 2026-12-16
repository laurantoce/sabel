# Sabel

A wardrobe that lives on your phone.

Photograph your clothes, cut each garment out on the device, and build outfits from what you own.
Everything stays local in SQLite; no account and no server are needed.

- **Local first.** Wardrobe, outfits, photos and cut-outs stay on your device. Without AI or sync
  configured, the app makes zero data requests.
- **On-device cut-out.** Removes backgrounds and isolates worn garments (upper, lower, full) right
  on the phone using openly licensed ONNX models downloaded on first use.
- **Use what you own.** "Used" means in a saved outfit — never a guess, never a push to buy. Track
  unused pieces, look-alikes, brand durability and pieces you let go.
- **Editorial look.** Garment labels for single pieces, flat lays for outfits, a passport for bags.
- **Optional AI stylist.** Bring any OpenAI-compatible provider (Gemini, OpenAI, Ollama, LocalAI).
  Off by default; keys stay on the device and are never exported.
- **Optional sync.** Keep multiple devices in sync with a small self-hosted Docker container
  (`server/`), or move your wardrobe anytime with one portable zip backup.

## Use Sabel

| How                       | What you need                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------- |
| **Try it in the browser** | Open the static web app (installable PWA) — data stays in your browser                |
| **Android**               | Download the APK from [GitHub Releases](https://github.com/laurantoce/sabel/releases) |
| **Multiple devices**      | Run the optional sync server in [`server/`](server/README.md) with Docker             |

## Lightness budget

Lightness is a feature: small download, fast start, zero background traffic.

| Metric                             | Target             | Measured                                                             |
| ---------------------------------- | ------------------ | -------------------------------------------------------------------- |
| First-load JavaScript              | < 100 KB gzip      | **61.8 KB** gzip (+ 9.8 KB CSS)                                      |
| Network requests without AI / sync | zero               | zero (optional daily release check on APK)                           |
| Cut-out models (never in the APK)  | ~4 MB on first use | **2.36 MB** (`subject`) / **3.84 MB** (worn garments), lazy per mode |
| Stored photo                       | < 150 KB WebP      | WebP, capped at 1600 px                                              |
| APK size                           | < 10 MB            | _measured on first release build_                                    |
| Sync container                     | < 50 MB RAM        | Node 24 + `node:sqlite`, single container                            |

## On-device cut-out

Picking a photo sends nothing. Cut-out runs in a Web Worker with `onnxruntime-web` (WASM) only
when you tap **Remove background**:

- **No background (`subject`)** — `u2netp-fp16.onnx` (2.36 MB), weight-compressed from the official
  [U-2-Net](https://github.com/xuebinqin/U-2-Net) `u2netp` weights (Apache-2.0). Best for garments
  photographed alone.
- **Garment only (`upper`, `lower`, `full`)** — `sabel-garments-int8.onnx` (3.84 MB, Apache-2.0), a
  MobileNetV3-Large model trained on commercially licensed [Fashionpedia](https://fashionpedia.github.io/home/)
  photos, run in two passes (~0.85 s on desktop WASM).

Model licenses, pretraining provenance and per-photo dataset credits (`credits-train.csv`) are
documented in [NOTICE](NOTICE).

## Backup, AI & Sync

- **Backup:** export and import your entire wardrobe (SQLite rows + photos) as one zip file —
  format in [docs/export-format.md](docs/export-format.md).
- **AI:** optional garment field filling and outfit suggestions via any OpenAI-compatible endpoint
  — setup in [docs/ai.md](docs/ai.md).
- **Sync:** optional self-hosted server (Hono + `node:sqlite`, last-write-wins per record, photos
  as blobs) — protocol in [docs/sync.md](docs/sync.md), Docker setup in [server/README.md](server/README.md).

## Development

Requires Node.js 24+.

```bash
npm install
npm run dev
```

To test the cut-out locally against your own hosted `.onnx` files, set `VITE_CUTOUT_MODEL_BASE`:

```bash
VITE_CUTOUT_MODEL_BASE=http://127.0.0.1:8080 npm run dev
```

Checks:

```bash
npm run check           # svelte-check + service worker typecheck
npm test                # Vitest unit tests
npm run build           # static SPA build
npx playwright test     # e2e tests (phone viewport)
```

Android (Capacitor):

```bash
npm run cap:sync        # builds and syncs android/
```

Sync server:

```bash
cd server && npm install && npm run check && npm test
```

See [CONTEXT.md](CONTEXT.md) for the architecture and [docs/decisions](docs/decisions/) for the
design decisions.

## License

Sabel is licensed under the [MIT License](LICENSE). Third-party notices and cut-out model licenses
are listed in [NOTICE](NOTICE).
