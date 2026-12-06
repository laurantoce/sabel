# Sync protocol, version 1

Sync is optional. Without it Sabel works on one device, with backup zips to move data. With it,
a small server the owner runs keeps several devices in step. Screens never talk to the server:
they read and write the local database, and sync copies changes in the background.

## Model

- **Entities** are the units that sync, in the shape of [the export format](export-format.md):
  `garment`, `outfit` (with its `garmentIds`), `suggestion`, and `profile` (one entity, id
  `profile`, holding name, gender, skinTone and age). Language, AI settings (including the API
  key), update settings and sync settings are per device and never sync.
- Every entity has an `id` and an `updatedAt` set by the device that changed it.
- **Last write wins per entity**: a change is applied only if its `updatedAt` is strictly newer
  than the stored one. Ties keep what is stored. This is `src/lib/db/merge.ts`, the same rule as
  import.
- **Deletes are tombstones**: `{ kind, id, updatedAt, deleted: true, data: null }`. A tombstone
  wins over older changes like any other change. Tombstones are kept forever (they are tiny).
- **Photos** are content-addressed files (`<sha256>.webp`, same names as on the device). They
  are immutable, so they never conflict: a device uploads the ones the server lacks and
  downloads the ones it lacks.

## Change record

```json
{ "kind": "garment|outfit|suggestion|profile", "id": "string", "updatedAt": "ISO 8601",
  "deleted": false, "data": { "...": "the entity as in the export format, or null if deleted" } }
```

## Server

- Hono on Node 24 with the built-in `node:sqlite`, one Docker image, data in one volume
  (`/data/sabel.db`, `/data/photos/`). Listens on port 8787. Lives in `server/` with its own
  `package.json`.
- Table `changes(kind, id, updated_at, deleted, data, seq)`, primary key `(kind, id)`; `seq` is
  a server counter set on every accepted write. Pull reads by `seq`, so device clocks never
  decide what a device has seen.
- Table `devices(id, name, token_hash, created_at, last_seen_at, revoked_at)`; table
  `pair_codes(code_hash, expires_at)`.
- CORS: allow any origin with the `Authorization` header (the token is the protection); no
  cookies.

### Pairing and auth

- First start with an empty `devices` table: the server prints a pairing code to its log
  (8 characters, unambiguous alphabet, valid 15 minutes, regenerated on restart while no device
  exists). `SABEL_PAIR_CODE` in the environment overrides it.
- `POST /v1/pair` `{ code, deviceName }` → `{ deviceId, token }`. The code is single-use.
- `POST /v1/pair-codes` (auth) → `{ code, expiresAt }`: an already paired device creates a code
  for the next device (valid 15 minutes).
- Every other call sends `Authorization: Bearer <token>`. Tokens are random 32 bytes, stored
  hashed (SHA-256). A revoked or unknown token gets 401.
- `GET /v1/devices` (auth) → list; `DELETE /v1/devices/:id` (auth) revokes.

### Sync

- `POST /v1/push` (auth) `{ changes: Change[] }` → `{ accepted: number, ignored: number }`.
  Validate each change (kind, id, ISO `updatedAt`, data present unless deleted; reject a body
  over 5 MB). Apply last-write-wins in one transaction.
- `GET /v1/pull?since=<seq>&limit=500` (auth) → `{ changes: Change[], cursor: number, more: boolean }`,
  ordered by `seq`. The device stores `cursor` and repeats while `more`.
- `POST /v1/photos/missing` (auth) `{ names: string[] }` → `{ missing: string[] }`: which of
  these the server does not have.
- `PUT /v1/photos/:name` (auth), body = bytes. The server checks the name pattern
  `^[0-9a-f]{64}\.(webp|png|jpg)$` and that SHA-256 of the body matches; max 15 MB.
- `GET /v1/photos/:name` (auth) → bytes, `Cache-Control: private, max-age=31536000, immutable`.
- `GET /v1/health` (no auth) → `{ ok: true, version }`.

## Device

- Local tables (appended migration): `sync_outbox(kind, id, PRIMARY KEY(kind, id))` and
  `tombstones(kind, id, updated_at, PRIMARY KEY(kind, id))`.
- SQLite **triggers** fill the outbox on insert, update and delete of garments, outfits,
  outfit_garments (marks the outfit), suggestions and the synced settings keys, and write a
  tombstone on delete. Screens and stores do not change. While sync applies pulled changes it
  sets a flag the triggers check (`sync_flags.applying = 1`), so pulled changes are not pushed
  back.
- One sync run: push the outbox (built from current rows and tombstones), clear the pushed
  entries in the same transaction as recording them as pushed; upload photos the server lacks
  (for pushed entities); pull since the stored cursor and apply with merge.ts in one
  transaction (deletes remove the row, keep a tombstone); download photos referenced by pulled
  entities that are not on the device; then sweep orphan photos.
- A run starts when the app starts, when it becomes visible again, 2 seconds after a local
  write (debounced), and every 5 minutes while visible and online. Only one run at a time.
- Connecting a device that already has data puts every row in the outbox, so nothing is lost.
- Settings → Sync: off by default. Connect (server address, pairing code, device name), status
  ("synced 2 min ago", or the error), "Add a device" (shows a code), the device list with
  revoke, and disconnect (forgets token and cursor, keeps the data).

## Running it for the owner

The owner runs the server on the PC with Docker and publishes it on the tailnet with
`tailscale serve --https=8443 http://127.0.0.1:8787`. The phone (PWA or APK) connects to that
address.
