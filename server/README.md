# Sabel sync server

Optional server that keeps several Sabel devices in step. Protocol: [docs/sync.md](../docs/sync.md).
Hono on Node 24, SQLite through `node:sqlite`, no native modules. Data lives in one directory
(`sabel.db` and `photos/`).

## Run with Docker

```
cd server
docker compose up -d --build
docker compose logs sabel-sync     # shows the first pairing code
```

The port is bound to `127.0.0.1:8787` only. Settings: `SABEL_DATA` (default `/data`), `PORT`
(default 8787), `SABEL_PAIR_CODE` (use this code instead of a random one).

## First pairing

While no device is paired, the server logs a pairing code at start (8 characters, valid
15 minutes, new one on each restart). In Sabel: Settings, Sync, Connect, enter the server
address, the code and a device name. A code works once. Later devices get a code from
"Add a device" on an already paired device. Lost every device: restart the server with
no devices left, or set `SABEL_PAIR_CODE`.

## Behind Tailscale

```
tailscale serve --https=8443 http://127.0.0.1:8787
```

Then use `https://<machine>.<tailnet>.ts.net:8443` as the server address on the phone.

## Backup

Stop the container (or just copy while idle) and copy the volume:

```
docker compose stop
docker run --rm -v server_sabel-data:/data -v "$PWD":/backup alpine tar czf /backup/sabel-data.tgz -C /data .
docker compose start
```

The volume name is prefixed with the compose project (check `docker volume ls`).

## Develop

```
npm install
npm run check    # tsc --noEmit
npm test         # compiles, then node --test
npm run build && SABEL_DATA=./data npm start
```

TypeScript is compiled with `tsc` to `dist/` because not every Node 24 build has type
stripping (some distro builds lack it). The Docker image only holds the compiled files and
the production dependencies.
