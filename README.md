<div align="center">

<img src="static/icon.png" alt="Sabel" width="84" />

# Sabel

A wardrobe and outfit app that keeps everything on your phone.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-964b2c?style=flat-square" alt="MIT License" /></a>
  <a href="https://github.com/laurantoce/sabel/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/laurantoce/sabel/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
  <a href="https://github.com/laurantoce/sabel/releases/latest"><img src="https://img.shields.io/github/v/release/laurantoce/sabel?style=flat-square&color=964b2c" alt="Release" /></a>
</p>

<p>
  <a href="https://laurantoce.github.io/sabel/"><strong>Web app</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/laurantoce/sabel/releases/latest"><strong>Android APK</strong></a>
  &nbsp;·&nbsp;
  <a href="server/README.md"><strong>Sync server</strong></a>
</p>

</div>

<br />

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/wardrobe.png" alt="Wardrobe grouped by type, ordered light to dark" />
      <br /><sub>Wardrobe</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/garment.png" alt="A garment shown as a sewn-in label" />
      <br /><sub>Garment</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/outfit.png" alt="An outfit as a flat lay of cut-out pieces" />
      <br /><sub>Outfit</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/profile.png" alt="Profile with the bag passport" />
      <br /><sub>Profile</sub>
    </td>
  </tr>
</table>

## What it does

- Keeps your garments, outfits and bags in SQLite on the device. No account, and no server
  unless you want sync.
- Removes the background from a photo on the device: a single garment, or the top, the bottom or
  the whole outfit someone is wearing.
- Counts a garment as used only when it is in a saved outfit, and shows what you never wear,
  similar pieces and how long brands last.
- Exports and imports the whole wardrobe as one zip.
- Optional: an AI provider of your choice for tagging and outfit ideas, and a small server to
  keep several devices in sync.

## Get started

**Web:** open [laurantoce.github.io/sabel](https://laurantoce.github.io/sabel/) and add it to the
home screen. Data stays in the browser's storage (OPFS); clearing site data deletes it, so export
a backup now and then.

**Android:** install the APK from
[Releases](https://github.com/laurantoce/sabel/releases/latest). The app checks GitHub for a new
version at most once a day; you can turn this off in Settings.

**Sync (optional):** run the container in [`server/`](server/README.md) and pair the devices from
Settings → Sync.

```bash
cd server
docker compose up -d --build
docker compose logs sabel-sync   # prints the first pairing code
```

## Network use

The app makes no requests on its own, with two exceptions:

- the Android update check described above;
- the first time you use background removal, it downloads the model for that mode from this
  site and ONNX Runtime from jsDelivr, then keeps them for offline use. Photos are never
  uploaded.

AI and sync talk only to the addresses you enter.

## Background removal

Runs in a Web Worker with `onnxruntime-web` (WASM, one thread):

| Mode                       | Model                      | Download | Source                                                                                                                                                                                  |
| -------------------------- | -------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No background              | `u2netp-fp16.onnx`         | 2.4 MB   | official [U-2-Net](https://github.com/xuebinqin/U-2-Net) `u2netp` weights, stored in fp16 (Apache-2.0)                                                                                  |
| Upper, lower, whole outfit | `sabel-garments-int8.onnx` | 3.8 MB   | MobileNetV3 Large trained on 8,514 [Fashionpedia](https://fashionpedia.github.io/home/) photos whose license allows commercial use, stored in int8 (Apache-2.0); runs twice, zooming in |
| Both                       | ONNX Runtime WASM          | 14.9 MB  | jsDelivr, once                                                                                                                                                                          |

Worn garments are harder than single ones: check the result and go back to the original photo
when it is wrong. Licenses, pretraining and the per-photo credits (`credits-train.csv`) are in
[NOTICE](NOTICE).

## Size

| What                          | Measured                        |
| ----------------------------- | ------------------------------- |
| JavaScript on first load      | 62 KB gzip, plus 9 KB CSS       |
| Background removal, first use | 17–19 MB, depending on the mode |
| Stored photo                  | WebP, longest side 1600 px      |
| APK                           | 4.3 MB (version 0.1.0)          |
| Sync container                | about 16 MB of RAM when idle    |

## Development

Requires Node.js 24 or later.

```bash
npm install
npm run dev
```

Checks:

```bash
npm run check                           # svelte-check and the service worker types
npm test                                # unit tests (Vitest)
npm run build                           # static build in build/
npx playwright install chromium         # once
npx playwright test                     # end-to-end tests at phone size
npm run cap:sync                        # build and copy into android/
cd server && npm install && npm test    # sync server
```

To try background removal with model files of your own, serve them with CORS and point the app
at them:

```bash
VITE_CUTOUT_MODEL_BASE=http://127.0.0.1:8788 npm run dev
```

[CONTEXT.md](CONTEXT.md) describes the architecture, [docs/decisions](docs/decisions/) the main
choices and [docs/releasing.md](docs/releasing.md) how a release is made.

## License

MIT, see [LICENSE](LICENSE). Third-party licenses and model credits are in [NOTICE](NOTICE).
