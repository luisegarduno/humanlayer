# Lite mode: HumanLayer for one person on one machine

For the day-to-day commands, see [local_run.md](local_run.md).

Lite mode runs only the services the packaged HumanLayer app needs, and binds every one of them to `127.0.0.1`, so nothing is reachable from the network.

```bash
bun --bun run riptide:lite             # start
bun --bun run riptide:lite --minimal   # start without live agent output, PR status, task diffs and file storage (not recommended)
bun --bun run riptide:lite --print     # show the ports and the Caddyfile, start nothing
bun --bun run riptide:lite:down        # stop the lite containers
bun --bun run riptide:lite:package:linux  # rebuild the AppImage for lite mode and install it
```

Then open the packaged app (for example `HumanLayerElectronLocal`). Press `Ctrl+C` to stop the API, sync proxy and Caddy. The containers keep running so the next start is fast.

## What runs, and what doesn't

| Service | Lite | Lite `--minimal` | Full `riptide:electron` |
| --- | --- | --- | --- |
| Postgres (database) | 127.0.0.1 | 127.0.0.1 | all interfaces |
| Electric (reads the database for the app) | 127.0.0.1 | 127.0.0.1 | all interfaces |
| Redis (the API needs it to start) | 127.0.0.1 | 127.0.0.1 | all interfaces |
| API | 127.0.0.1 | 127.0.0.1 | all interfaces |
| Sync proxy (checks access to Electric) | 127.0.0.1 | 127.0.0.1 | all interfaces |
| Caddy https (443, or the port in your origins) | 127.0.0.1 | 127.0.0.1 | all interfaces |
| Durable Streams (live agent output, PR status, task diffs) | 127.0.0.1 | off | all interfaces |
| MinIO storage (uploads and artifacts) | 127.0.0.1 | off | all interfaces |
| Caddy HTTP redirect (80) | off | off | on |
| Caddy admin API (2019) | off | off | on |
| MinIO web console | off | off | on |
| App and cloud Vite dev servers, TanStack devtools | off | off | on |
| Electron debugging (9222) | off | off | on (dev builds only) |
| Daemon dev process | off (the packaged app runs its own) | off | on |

That's 8 ports in lite mode and 6 with `--minimal`, all on loopback. Port numbers other than 443 come from the devstack block in `.env`.

### Why Postgres, Electric and the sync proxy stay

Even for one person, the app reads all its data through Electric: Postgres changes stream through the sync proxy into the app's local store. That path never leaves this machine in lite mode. Removing it would mean rewriting how the app loads data. Sign-in still goes through WorkOS over the internet, which opens no local port.

## Set it up on Linux, with everything on this machine

Lite mode serves the app's addresses on port 47448, so there's no SSH tunnel and no Mac. Port 443 stays free for the other projects you build, 47448 is unlikely to clash with any dev tool's default, and Caddy needs no special permission because it's above 1024.

1. Install Docker (with Compose 2.24.4 or later) and Caddy 2.7 or later (from Caddy's own apt repository, see caddyserver.com/docs/install, since older distro packages lack options lite mode uses):
   ```bash
   sudo apt install docker.io docker-compose-v2 libnss3-tools && sudo usermod -aG docker "$USER"
   ```
   Log out and back in so the `docker` group applies. If the Caddy package started a system service, stop it with `sudo systemctl disable --now caddy`, since it holds port 80.
2. Stop the SSH tunnel if it's running. You won't need it again.
3. In the repo, create the stack once. `--stack` keeps the name the AppImage was built for, so the addresses match. `--compose --seed` starts the containers, applies migrations and creates your local organization:
   ```bash
   cd ~/Desktop/Tools/humanlayer && bun --bun run devstack sync --stack luis-quick-fixes --compose --seed
   ```
4. Tell lite mode to serve on 47448, and where you keep the AppImage, once. Replace the folder with yours:
   ```bash
   echo "RIPTIDE_LITE_HTTPS_PORT=47448" >> .env
   echo "RIPTIDE_LITE_APPIMAGE_DIR=$HOME/path/to/your/appimage/folder" >> .env
   ```
   Without `RIPTIDE_LITE_APPIMAGE_DIR`, the rebuild installs into `~/Applications`.
   Then rebuild the AppImage once, because the port is built into the app. This also replaces the copy in that folder:
   ```bash
   bun --bun run riptide:lite:package:linux
   ```
   Use this command for every rebuild from now on, in place of the one in `LINUX-APPIMAGE.md`. It reads the port from `.env`.
5. Start it. The first start recreates the containers so they listen on 127.0.0.1 only:
   ```bash
   bun --bun run riptide:lite
   ```
6. The first start creates Caddy's local certificate authority. Trust it for the app, once:
   ```bash
   certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n "HumanLayer lite Caddy" -i ~/.local/share/caddy/pki/authorities/local/root.crt
   ```
7. Open **HumanLayerElectronLocal**. In Settings → Daemons → Advanced, turn **on** Local daemon. The Linux guide had you turn it off because the Mac ran the daemon; now this machine does.
8. Check what's open with `ss -ltnp`. Every HumanLayer entry should show `127.0.0.1` or `[::1]`.

The Mac's certificate (`Mac devstack Caddy`) is no longer needed. Remove it with step 4 of **Remove it from Linux** in `LINUX-APPIMAGE.md`.

`RIPTIDE_LITE_HTTPS_PORT` moves the API, sync and storage routes to that port, and passes the matching addresses to the API and sync proxy. Without it, lite mode uses the addresses in `.env` as they are, normally on 443. To change the port later, change it in `.env` and rebuild the app with the same port in its three addresses.

## If something goes wrong

| What you see | Fix |
| --- | --- |
| `Port 47448 is already in use` | Another process holds it. Find it with `ss -ltnp 'sport = :47448'`, or pick another port in `.env` and rebuild the app |
| WorkOS says a redirect URI or origin is invalid | In WorkOS, add the `:47448` versions of the `cloud.luis-quick-fixes.localhost` entries from `LINUX-APPIMAGE.md` |
| The app loads nothing after the switch | It was built for `:8443`. Rebuild it with `bun --bun run riptide:lite:package:linux` |
| The app can't reach the server, or shows a certificate error | Repeat step 6 of the Linux setup, then restart the app |
| `... is missing ... in .env` | Run `bun --bun run devstack sync` once |
| Compose says `!override` is unknown | Update Docker Compose to 2.24.4 or later |
| Agent output, PR status or diffs never update live | You started with `--minimal`. Start without it |

To check what's open: `ss -ltnp` (Linux) or `lsof -iTCP -sTCP:LISTEN -n -P` (macOS). Every HumanLayer entry should show `127.0.0.1` or `[::1]`.
