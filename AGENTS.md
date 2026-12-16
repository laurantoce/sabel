# Sabel — handoff

Read [CONTEXT.md](CONTEXT.md) for the product, stack and architecture, and
[docs/decisions](docs/decisions/) for why. This file covers where work stopped and how the owner
likes to work. Keep it current.

## State (2026-12-16)

- Phases 2–5 of [decision 0001](docs/decisions/0001-local-first-rewrite.md) are built: every
  screen of the old app, on-device cut-out (`src/lib/cutout/`), configurable AI
  (`src/lib/ai/`, off by default, key never exported), update notification
  (`src/lib/updates/`, service worker on the web, GitHub releases check on the APK,
  [docs/releasing.md](docs/releasing.md)), and the optional sync server (`server/`, Hono +
  `node:sqlite`, background client sync in `src/lib/sync/`, two-device convergence test in CI).
  Version comes only from `package.json`.
- Open-source prep is in place: MIT [LICENSE](LICENSE), [NOTICE](NOTICE), [README.md](README.md),
  GitHub Pages base-path support (`src/lib/paths.ts`, `BASE_PATH` in `vite.config.ts`), and
  `.github/workflows/pages.yml` (pulls `cutout-v1` release assets into `build/cutout/`).
  Measured first-load JS: 61.8 KB gzip (+ 9.8 KB CSS).
- The old app (Angular + FastAPI, private repository `wardrobe-app`) was switched off on
  2026-12-06; the owner uses Sabel on the phone as a PWA. Their 30 garments came over with the
  old repository's `scripts/export-to-sabel.mjs`. Product ideas from the old app are in
  [docs/backlog.md](docs/backlog.md).
- Backup: export/import as one zip, format in [docs/export-format.md](docs/export-format.md);
  rows go through `src/lib/db/merge.ts` (newer `updated_at` wins), shared with sync.
  Export on Android goes through `@capacitor/filesystem` + `@capacitor/share` (share sheet),
  not built on a device yet.
- Cut-out: SegFormer b0 (non-commercial NVIDIA weights) was replaced with two Apache-2.0 models
  built/compressed in the sibling repository `../sabel-cutout`: `u2netp-fp16.onnx` (2.36 MB) for
  `subject` (standalone garments) and `sabel-garments-int8.onnx` (3.84 MB, two-look zoom) for
  worn garments (`upper`, `lower`, `full`). Downloaded lazily per mode from
  `https://laurantoce.github.io/sabel/cutout` (overridable via `VITE_CUTOUT_MODEL_BASE`); ORT
  single-thread WASM (~14.9 MB) comes from jsDelivr. Verified end-to-end in Chromium (~0.86 s
  warm for worn garments, ~2.87 s for `u2netp-fp16`).
- Writes of more than one statement use `transaction(fn)` from `src/lib/db/` (other calls wait;
  use the `tx` it passes, never the module's `select`/`exec` inside). Photo files are released
  with `releasePhoto` when their last row goes and swept (`sweepPhotos`) at start and after an
  import; any new place that drops an `image_path` must call `releasePhoto` after commit.
- Known gaps: none recorded.
- Needs the owner before going public (phase 6):
  1. Hand check with real data in the browser (import, edit, outfits, cut-out on real photos, AI
     with a real provider, sync) and on an Android device (SQLite WASM with OPFS in the WebView,
     sheet drag and Android back, camera input, photo saving, CapacitorHttp for AI, update banner
     and APK download hand-off, dark mode tiles); take screenshots and measure APK size for README.
  2. Create the Android signing keystore and four repository secrets ([docs/releasing.md](docs/releasing.md)).
  3. Publish the `cutout-v1` prerelease with `u2netp-fp16.onnx`, `sabel-garments-int8.onnx` and
     `credits-train.csv`, enable GitHub Pages (Source: GitHub Actions), make the repository public,
     and tag the first app release.

## Design rules (agreed with the owner, carried over)

- Mobile first. Style: editorial minimalism plus a garment-label signature.
- One control per action. Phone: floating bottom bar whose **+** follows the section
  (`?adding=1`); pushed screens use a top bar.
- Tokens are in `src/app.css`. The chosen accent marks what is tappable or selected, plus the
  logo and initials. Text and content stay neutral, destructive is red.
- `edge` outlines controls (3:1 contrast); `line` is a decorative hairline only.
- Dark mode puts garment cut-outs on a light tile so dark clothes stay visible.
- Tight corners; only color swatches are round. `.meta` (mono lowercase) for short data
  labels, never sentences.
- The stitched label (`.tag`) is **only** for a single garment. Outfits and suggestions use a
  flat lay and plain rows.
- Bag details use a hanging tag. With a first bag, the profile shows the passport, the only
  way into the bag collection.
- The bottom bar is wardrobe, outfits, **+**, profile. The app opens on the wardrobe (a today
  screen with a magazine cover existed and was removed on 2026-11-26: not useful with real
  data). The stylist question and past suggestions (a pushed screen) sit at the top of
  outfits. Unused pieces and look-alikes live on profile numbers. The profile is a hub:
  identity card, passport, numbers (usage, charts, and a brands section with pieces kept,
  spend, how many left and how long they lasted) and settings.
- "Used" means "in a saved outfit", never worn, and the screens say so. Underwear and swimwear
  are not counted.
- Forms: type in the row. Choices are plain words, the chosen one underlined (`.words`); no
  boxed chips. Long sets open from a field row; short ones sit in the form. No `<select>`.
- The wardrobe has one fixed order, like a closet: sections by type in category order, light to
  dark inside each (`.ruled-grid-dense`). Category tabs and a row of color dots (only the colors
  owned) are filters that combine; no sort control. Reordering waits until real use asks for it.
  A "less used" view was rejected: not being in an outfit does not mean not worn.
- Every garment has a **place**: wardrobe, trying (tried on, not bought), home (worn only at
  home) or gone (no longer owned; `gone_on`, `gone_how`). The wardrobe shows one place at a time
  (`?place=`): the title names it, and the other places that hold something sit beside it as
  quiet mono words. Only wardrobe and trying pieces reach outfits, the stylist and
  color/category/material stats. Gone pieces are grouped by year left, with count, average time
  kept and this year. A piece leaves through "I don't have it anymore" on its detail screen and
  can be brought back.
- A garment's name is optional. Without one it is described as "T-shirt · white · Uniqlo"
  (dot-separated to avoid Italian gender agreement). Wardrobe cards in typed sections show the
  own name, else the brand, else nothing; the detail label leads with the own name, else the
  brand, else the type, like a sewn-in label. The AI names only distinctive pieces.
- Brand is not a sort or a wardrobe control: a brand row in the numbers opens the wardrobe with
  `?brand=`, shown as "Uniqlo · 14 ✕" in place of the color dots.
- Garments use one type picker with grouped options. The selected type supplies the category
  for filters and statistics. Occasion is selected on outfits and suggestions.
- Type and color return to the form on tap. Color swatches carry their name, and a new
  garment has no color. Material percentages sit below the chosen words.
- The outfit garment picker filters by category and previews the pieces as a flat lay.
- The stylist asks one free-text question; examples only fill it. The AI gets today's date and
  proposes season and occasion per suggestion, used when saving it as an outfit.
- Photos: picking one sends nothing. Cut-out and AI run only when tapped. Several photos picked
  together open a queue: choose AI and cut-out once, Start, then review each garment.
- Sheets and the confirm dialog are native `<dialog>` with `showModal()`. Below `md` they drag
  down from the handle to close; Escape and Android back ask the parent first.
- Toasts show above open sheets (top layer).
- Local first: nothing leaves the device unless the user set up sync or an AI provider, and
  the screens never assume a server.

## Working with the owner

- Reply in Italian, briefly. Code, comments, commits and docs are in English.
- For design questions, give an opinion and a mockup, and build after they agree.
- Commit or push only when asked. Integrate work into `main` with `git merge --ff-only`.
- Prefer the smallest change that works; reuse what exists before adding anything.
- Non-trivial work: Opus plans and reviews, a Sonnet subagent implements from a precise brief.

## Checks

`npm run check`, `npm test`, `npm run build`, `npx playwright test` (starts its own dev
server). Android: `npm run cap:sync`, then build and install from Android Studio.
