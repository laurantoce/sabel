# 0001 — Local-first rewrite: Svelte, TypeScript, on-device cutout

- **Status:** accepted, started (phase 2 shell)
- **Date:** 2026-11-30, updated 2026-12-02 (distribution, one architecture, lightness budget)

## Context

The goal is to release Sabel as an open source project that people install and use, and that
others can extend. The current app (Angular 22, FastAPI, Postgres, Garage, rembg on the server)
works, but it has these problems for that goal:

- **Hard to run.** You need a server with Docker, Postgres, S3 storage and two rembg models
  (about 350 MB of models in RAM). Most people who would want a wardrobe app won't run that.
- **A crowded space.** [Wardrowbe](https://github.com/Anyesh/wardrowbe) (Next.js + FastAPI,
  MIT, about 900 stars in ten months) already covers "self-hosted wardrobe with AI", with app
  store builds and a $10/month cloud. Sabel would be a second copy of it.
- **The data is private and has one user.** Nothing needs to be shared in real time, so a
  server is not essential.

What sets Sabel apart, and what this rewrite keeps:

- The editorial look: the garment labels, flat lays and the passport.
- "Use what you own": "used" means in a saved outfit, and the app never pushes you to buy.
- The wardrobe lives on your phone, garment cut-outs included. As far as we know, no competitor
  does this.

## Decision

Rewrite Sabel as a **local-first** app. All data and the garment cut-out stay on the device. A
small server is **optional**, for sync between devices and an optional AI proxy. Use a single
language, TypeScript.

| Part | Choice | Replaces |
|---|---|---|
| UI | Svelte 5 + SvelteKit as a static single-page app (adapter-static, no SSR), Tailwind v4 | Angular 22 + @ngrx/signals |
| Mobile | Capacitor (kept) | — |
| Local data | SQLite WASM with the OPFS `opfs-sahpool` VFS, the same code in the browser and the Capacitor WebView. Switch to a native SQLite plugin only if this proves too slow or unreliable on a device. | Postgres via the API |
| Photos | Device storage, synced as blobs | Garage (S3) |
| Cut-out | SegFormer b0 clothes (int8, about 4 MB) for garment labels, MediaPipe for soft edges, both on the device | rembg `u2net` + `u2net_cloth_seg` on the server |
| AI | Any OpenAI-compatible API, set by the user: Gemini, OpenAI, Ollama, LocalAI | Gemini only, key on the server |
| Sync (optional) | Small Hono server + SQLite, one Docker image, last write wins per record | FastAPI + Postgres + Alembic |
| Auth | None without sync. With sync: one owner, a per-device token | Email + password, CLI-managed |

**One architecture, not two.** Screens read and write only the local database, with or
without a server. Sync copies rows between the local database and the server in the
background; it never sits between a screen and its data. The only screens that use the network
are the ones that are online by nature (the AI stylist), and they say so. There is no "server
mode" with its own data path to build and test twice.

What carries over: the design rules and product decisions in [AGENTS.md](../../AGENTS.md),
the data model, the i18n dictionaries, the design tokens in `styles.css`, and the e2e test
scenarios. These serve as the spec for the rewrite.

## Alternatives considered

- **Keep the stack, polish it for release.** Cheapest option, but it stays self-hosted only
  and competes head-on with Wardrowbe.
- **Keep it self-hosted and only swap the stack** (for example Go or Rust + Svelte). Lighter
  containers, same positioning problem. A Go server only pays off once rembg leaves the server,
  and at that point the server does sync and nothing else.
- **React instead of Svelte.** More potential contributors, but more boilerplate, and it is what
  Wardrowbe uses. Svelte is lighter and widely used in self-hosted projects (Immich's web app).
- **Flutter or React Native.** More native, but we would lose the web build and the CSS of the
  current design.
- **Python kept for the cut-out.** Only if the on-device model had failed. The experiment
  below says it did not.
- **CRDTs (Automerge, Yjs) or a sync engine.** Too much for one user with a few devices. Last
  write wins per record is enough until we see real conflicts.
- **Rust for the sync server.** The server is optional and handles a few sync requests a day for
  one person, so Rust's speed is invisible to users, and a second language loses the types and
  sync logic shared with the app. The only real gain is memory (~10 MB vs ~50 MB). Revisit in
  phase 5, against the budget below, for that one component.
- **Rust for the UI** (Leptos or Dioxus in the WebView, Slint or egui native). WASM bundles are
  usually larger than Svelte's JavaScript, native renderers add a native library per CPU
  architecture, and both lose the web build and the CSS design. Not lighter in practice.
- **Electron or Tauri for desktop.** Electron ships a whole Chromium (100+ MB). On a computer the
  installable web app is enough; Tauri only if people ask for a desktop app.
- **Plain PWA without Capacitor.** Lightest, but browser storage can be evicted, iOS limits PWAs,
  and the camera and files depend on the browser. Capacitor uses the system WebView, so it adds
  little weight, and the same build still ships as the web app.

## Distribution: nobody has to deploy anything

| Who | How | Server |
|---|---|---|
| Wants to use it | APK (GitHub Releases, later Play Store), then iOS | none |
| Wants to try it | The same build as a static web app on GitHub Pages; data stays in that browser | none (static files) |
| Wants several devices | Self-hosted sync container | theirs |

Later, maybe: sync through storage people already have (WebDAV, e.g. Nextcloud), so even
several devices need no Sabel server. More work (conflicts and photos as files), so only after
the sync server.

## Lightness budget

Lightness is something people feel, so it is a feature: a small download, a fast start, little
storage, no traffic. Targets, to be published in the README with measured numbers:

| What | Target |
|---|---|
| APK | < 10 MB (the system WebView is not bundled; shrink code and resources, subset fonts) |
| JavaScript on first load | < 100 KB gzip |
| Cold start on a mid-range phone | < 1 s |
| Stored photo | < 150 KB (WebP/AVIF), thumbnail < 20 KB |
| Network requests without AI or sync | zero |
| Cut-out model | downloaded on first use, ~4 MB, never in the APK |
| Sync container | < 50 MB RAM |

Prefer platform features over libraries (OPFS, WebGPU, `<dialog>`, View Transitions). Every
dependency has to earn its weight.

## Compared with Actual Budget

[Actual](https://github.com/actualbudget/actual) (TypeScript, MIT, ~30k stars) is the best-known
open source app with this shape: local data, an optional self-hosted sync server. It shows the
shape works. Sabel aims to do better on these points:

- **No deploy to use it on a phone.** Actual's web and phone use go through a server someone
  hosts (PikaPods, Fly.io, Docker); only its desktop apps run without one. Sabel's phone app
  and web app need no server at all.
- **Lighter stack.** Actual uses React + Redux + TanStack Query, Electron for desktop, and
  absurd-sql (SQLite over IndexedDB, from before OPFS). Sabel uses Svelte runes, no desktop
  shell, and the official SQLite WASM build on OPFS.
- **Simpler sync.** Actual needs CRDTs for shared budgets; a personal wardrobe can use last
  write wins per record.
- **A budget that is published and kept**, not just a lighter start.

## Experiment: on-device cut-out (2026-11-30)

The test page is [`experiments/cutout/index.html`](../../experiments/cutout/index.html). Serve the
folder with any static server (it loads its libraries from CDNs) and pick photos. It compares three models on the same photo:

| Model | Size | Labels | Warm time (desktop browser, WASM, one thread) |
|---|---|---|---|
| MediaPipe selfie multiclass | ~16 MB | background, hair, skin, face, **clothes**, accessories | tens of ms |
| SegFormer b0 clothes (int8) | ~4 MB | upper, pants, skirt, dress, belt, shoes, bag, scarf, hat | ~2.5–3 s |
| SegFormer b2 clothes (int8) | ~29 MB | same as b0 | ~10 s |

Findings:

- MediaPipe gives soft, clean edges, but it has a single "clothes" class. Splitting top and
  bottom at the hip line (via the pose model) was worse than today's `u2net_cloth_seg`.
- **SegFormer b0 looked good to the owner in a quick test.** It separates top, bottom, dress and
  shoes for real. Its edges are hard and it leaves small specks in wrong classes.
- b2 did not look clearly better than b0, for 7× the size and 3–4× the time.
- WebGPU with the int8 models returned empty masks. WASM works.
- **Not measured on a phone.** The owner's PC firewall (a managed network) blocked LAN access.
  Measure on the first Capacitor build of the new app.

Planned improvements, in the new app and not in the test page:

1. Edges: use b0 to choose the garment and MediaPipe's soft background mask for the edge.
2. Specks: keep only the largest connected region per garment.
3. Speed: try b0 fp16 (about 8 MB) on WebGPU, and multi-threaded WASM (needs cross-origin
   isolation, which Capacitor can set).
4. Later, only for a concrete quality problem: fine-tune b0 on Sabel-style photos.

## Phases

Each phase is useful on its own. The current app stays deployed until the new one does
everything it does.

1. **Open export format, in the current app.** One JSON file plus the photos. It gives users a
   way to own their data today, moves existing wardrobes into the new app, and is the basis
   for sync.
2. **New app shell.** Svelte + Vite + Capacitor + SQLite. Port the screens one at a time,
   following the AGENTS.md rules, with the e2e scenarios ported alongside.
3. **On-device cut-out** with the improvements above. First measurement on a real phone.
4. **Configurable AI.** OpenAI-compatible provider, model and key, set in settings; the request
   goes from the device unless a sync server proxies it.
5. **Optional sync server.** Hono + SQLite, one Docker image, last write wins per record,
   photos as blobs.
6. **Release.** README with screenshots and the measured lightness numbers, APK on GitHub
   Releases, the web app on GitHub Pages, a license, a post on r/selfhosted, an
   awesome-selfhosted entry.

## Risks

- **Speed on the phone is unknown.** If b0 takes more than a few seconds on a mid-range phone,
  try fp16 + WebGPU. Otherwise keep the server cut-out as an optional feature of the sync server.
- **Re-verification.** Rewriting with AI is fast, but every check already done on the real
  device (sheets, Android back, photo flow, flat lay) has to be done again.
- **Sync is the hardest part.** It comes last. Until then: one device plus export and import.
- **Browser storage can be evicted.** On the web, ask for persistent storage and remind the
  user to export. In the Capacitor app the WebView's storage is app data and is not evicted
  like a browser's; still to verify on a device.
- **The budget is not enforced yet.** No CI check measures the APK or the bundle for now
  (owner's call, 2026-12-02). Measure by hand at each milestone until a check is worth adding.

## Repository

The new app lives in a **new private repository** (`sabel`), started 2026-11-30. It becomes
public at release, so the public history has none of the old stacks and nothing about the
owner's server. The old `wardrobe-app` repository stays private as the archive of the old app.
The old app was switched off on 2026-12-06.

## Open questions

- License: **MIT** for Sabel (Apache-2.0 for the cut-out models in `sabel-cutout`), decided
  2026-12-16.
- Name: **Sabel** kept for the public release, decided 2026-12-16.
