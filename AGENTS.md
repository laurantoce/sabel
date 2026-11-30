# Sabel — handoff

Read [CONTEXT.md](CONTEXT.md) for the product, stack and architecture, and
[docs/decisions](docs/decisions/) for why. This file covers where work stopped and how the owner
likes to work. Keep it current.

## State (2026-11-30)

- Phase 2 of [decision 0001](docs/decisions/0001-local-first-rewrite.md) has started: the shell
  (routes, bottom bar, tokens, i18n), the local SQLite database and Capacitor Android are in
  place. No screen has been ported yet.
- The old app (Angular + FastAPI) lives in the private repository `wardrobe-app` next to this
  one and is still the app in use. Its screens, `AGENTS.md` design rules and e2e specs are the
  spec for the port. Port one screen at a time, keeping the look and behavior.
- Next: port the wardrobe (garment list + garment sheet), then outfits, today, profile.
  Phase 1 (export from the old app in an open format) is still to do, in the old repository.
- Not verified on a device: SQLite WASM with OPFS in the Android WebView.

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
- The bottom bar is today, wardrobe, **+**, outfits, profile. The app opens on today: a printed
  magazine cover made from one saved outfit of the season (same outfit all day, "flip" for the
  next; paper fixed in both themes like the passport, masthead in the accent), then the stylist
  question and past suggestions. Unused pieces and look-alikes live on profile numbers, never
  on today. The profile is a hub: identity card, passport, numbers, settings.
- "Used" means "in a saved outfit", never worn, and the screens say so. Underwear and swimwear
  are not counted.
- Forms: type in the row. Choices are plain words, the chosen one underlined (`.words`); no
  boxed chips. Long sets open from a field row; short ones sit in the form. No `<select>`.
- Garments use one type picker with grouped options. The selected type supplies the category
  for filters and statistics. Occasion is selected on outfits and suggestions.
- Type and color return to the form on tap. Color swatches carry their name, and a new
  garment has no color. Material percentages sit below the chosen words.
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
