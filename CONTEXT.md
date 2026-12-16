# Sabel — project context

Context for people and coding agents. See [AGENTS.md](AGENTS.md) for the current state and the
design rules, and [docs/decisions](docs/decisions/) for why things are the way they are.

## What it is

Sabel is a wardrobe app that lives on your phone. You photograph your clothes, Sabel cuts each
garment out on the device, and you build outfits from what you own. An optional AI stylist
answers free-text questions with outfits from your wardrobe.

- **Local first.** The wardrobe, photos and cut-outs stay on the device. No account is needed.
- **Use what you own.** "Used" means "in a saved outfit". Sabel shows what you never use and
  never pushes you to buy.
- **Editorial look.** Garment labels, flat lays for outfits, a passport for bags.
- **Open source**, so people can install it, host the optional parts and extend it.

## Stack

| Part | Choice |
|---|---|
| UI | Svelte 5 (runes) + SvelteKit as a static single-page app, Tailwind v4 tokens in `src/app.css` |
| Mobile | Capacitor 8 (Android; iOS later) |
| Data | SQLite WASM, `opfs-sahpool` VFS, the same code in browser and WebView |
| Cut-out | On the device: `u2netp-fp16` (2.36 MB, Apache-2.0) for standalone garments and `sabel-cutout` MobileNetV3 Large int8 (3.84 MB, Apache-2.0, two-look zoom) for worn garments, via `onnxruntime-web` in a worker; downloaded lazily per mode on first use (`src/lib/cutout/`) |
| AI | Any OpenAI-compatible API, configured by the user, off by default (`src/lib/ai/`, [docs/ai.md](docs/ai.md)) |
| Updates | Service worker on the web; GitHub releases check for the APK ([docs/releasing.md](docs/releasing.md)) |
| Sync | Optional small server in `server/`, Hono + `node:sqlite`, last write wins per record ([docs/sync.md](docs/sync.md)) |
| Tests | Vitest (unit), Playwright (e2e, phone width) |

One language, TypeScript, everywhere.

## Architecture

- **No server is assumed.** Screens read and write only the local database, through
  `src/lib/db/`, with or without sync. Sync will copy rows in the background and never sit
  between a screen and its data. Only screens that are online by nature (the AI stylist) use
  the network, and they say so.
- **Light by design.** The lightness budget in
  [decision 0001](docs/decisions/0001-local-first-rewrite.md#lightness-budget) (APK < 10 MB,
  < 100 KB JS, no network by default) is a feature. Prefer platform features to libraries;
  every new dependency has to earn its weight.
- **Database:** SQLite runs in a dedicated worker (`src/lib/db/worker.ts`; OPFS sync handles are
  worker-only); `src/lib/db/index.ts` is the async `select`/`exec` client for the UI. Without
  OPFS it falls back to memory and warns. Migrations (`migrations.ts`) are an ordered list of
  SQL strings keyed on `PRAGMA user_version`; only append. Every row has a text id
  (`crypto.randomUUID()`) and `updated_at`, which writers must set on every update, so sync
  can be added later. Deletes will need tombstones when sync arrives.
- **SvelteKit 3:** the adapter and compiler options live in `vite.config.ts` (there is no
  `svelte.config.js`). `$lib` no longer exists: import with `#lib/...` (the `imports` map in
  `package.json`) and an explicit extension, e.g. `#lib/i18n/index.svelte.ts`.
- **Routing:** file routes; `ssr = false`, `fallback: index.html`. The **+** in the bottom bar
  adds `?adding=1` to the current section (the profile sends it to the wardrobe for now). `/` redirects to `/wardrobe`.
- **i18n:** typed dictionaries in `src/lib/i18n/`, `t(key)`; language saved on the device.

## Data model

- **Garment**: optional name, type (gives the category), color, materials, brand, purchase date and
  price, photo path, source URL, notes, place (wardrobe, trying, home, gone; `gone_on`, `gone_how`).
- **Outfit**: a named set of garments (`outfit_garments`), season, occasion.

## Running

```
npm install
npm run dev
```

Checks: `npm run check`, `npm test`, `npm run build`, `npx playwright test`.
Android: `npm run cap:sync`, then open `android/` in Android Studio.

### Sync server

Optional, in `server/` (own `package.json`, Hono + `node:sqlite`, protocol in
[docs/sync.md](docs/sync.md)): `cd server && npm install && npm run check && npm test`, or
`docker compose up -d --build` there. See [server/README.md](server/README.md).
