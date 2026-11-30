# 0001 — Local-first rewrite: Svelte, TypeScript, on-device cutout

- **Status:** accepted, started (phase 2 shell)
- **Date:** 2026-11-30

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

- The editorial look: the magazine cover, the passport and the labels.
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

## Experiment: on-device cut-out (2026-11-30)

The test page is `experiments/cutout/index.html` in the old `wardrobe-app` repository. Start it with the `cutout-test` entry in
`.claude/launch.json` and pick photos. It compares three models on the same photo:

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
6. **Release.** README with screenshots and one-line install, APK on GitHub Releases, a
   license, a post on r/selfhosted, an awesome-selfhosted entry.

## Risks

- **Speed on the phone is unknown.** If b0 takes more than a few seconds on a mid-range phone,
  try fp16 + WebGPU. Otherwise keep the server cut-out as an optional feature of the sync server.
- **Re-verification.** Rewriting with AI is fast, but every check already done on the real
  device (sheets, Android back, photo flow, flat lay) has to be done again.
- **Sync is the hardest part.** It comes last. Until then: one device plus export and import.
- **Browser storage can be evicted.** On the web, ask for persistent storage and remind the
  user to export. Native SQLite on Capacitor doesn't have this problem.
- **The portfolio goals change.** The Kubernetes and DevOps showcase in CONTEXT.md shrinks to a
  single small sync container. That is on purpose, but CONTEXT.md needs updating when work
  starts.

## Repository

The new app lives in a **new private repository** (`sabel`), started 2026-11-30. It becomes
public at release, so the public history has none of the old stacks and nothing about the
owner's server. The old `wardrobe-app` repository stays private as the archive of the old app, which stays
deployed until the new one does everything it does.

## Open questions

- License: MIT for reach, or AGPL so that hosted copies stay open?
- Keep the name Sabel for the public release?
