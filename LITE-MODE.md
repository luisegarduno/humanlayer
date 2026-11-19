# Lite mode: HumanLayer for one person on one machine

For the day-to-day commands, see [local_run.md](local_run.md).

Lite mode runs only the services the packaged HumanLayer app needs, and binds every one of them to `127.0.0.1`, so nothing is reachable from the network.

```bash
bun --bun run riptide:lite --app       # start, open the app, stop everything when it closes (what the menu entry runs)
bun --bun run riptide:lite             # start the services only
bun --bun run riptide:lite --minimal   # start without live agent output, PR status, task diffs and file storage (not recommended)
bun --bun run riptide:lite --print     # show the ports and the Caddyfile, start nothing
bun --bun run riptide:lite:down        # stop the lite containers
bun --bun run riptide:lite:package:linux  # rebuild the AppImage for lite mode, install it and the menu entry
bun --bun run riptide:lite:install-launcher  # add the HumanLayer menu entry only
```

Day to day, open **HumanLayer** from your app menu. That entry runs `riptide:lite --app`: it starts the services, opens the app once the API answers, and stops the API, sync proxy, Caddy and the containers when you close the app. It logs to `~/.humanlayer/riptide/lite/launcher.log`. Opening it again while the app is open just brings the window forward.

The app's own menu entry is hidden, so the menu shows one HumanLayer. The app still handles the sign-in link.

Without `--app`, `riptide:lite` starts only the services. `Ctrl+C` stops the API, sync proxy and Caddy, and the containers keep running until `riptide:lite:down`.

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

Lite mode serves the app's addresses on port 47448. Port 443 stays free for the other projects you build, 47448 is unlikely to clash with any dev tool's default, and Caddy needs no special permission because it's above 1024. The commands below use `/path/to/humanlayer` for your clone of the repo. Its `.env` holds your WorkOS and other keys.

**In WorkOS, once.** Use the environment that matches the client ID in `.env`.

1. **Redirects tab:** under Redirect URIs, add `humanlayer-electron-local://oauth/callback` and `https://cloud.main.localhost:47448/auth/callback`. Under Sign-out URIs, add `humanlayer-electron-local://app` and `https://cloud.main.localhost:47448`.
2. **Sessions tab → Cross-Origin Resource Sharing:** add `humanlayer-electron-local://app` and `https://cloud.main.localhost:47448`.

**On the Linux machine.**

3. Install the build tools, Docker and the certificate tools, then log out and back in so the `docker` group applies:
   ```bash
   sudo apt install git build-essential python3 nodejs libfuse2t64 libnss3-tools docker.io docker-compose-v2 && sudo usermod -aG docker "$USER"
   ```
   If `bun` isn't installed yet: `curl -fsSL https://bun.sh/install | bash`, then open a new terminal.
4. Install Caddy 2.7 or later from Caddy's own repository (older distro packages lack options lite mode uses), and stop its system service, which would hold port 80:
   ```bash
   sudo apt install debian-keyring debian-archive-keyring apt-transport-https curl && curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg && curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list && sudo apt update && sudo apt install caddy && sudo systemctl disable --now caddy
   ```
5. Create the stack once. `--stack` fixes the name used in the app's addresses. `--compose --seed` starts the containers, applies migrations and creates your local organization:
   ```bash
   cd /path/to/humanlayer && bun install && bun --bun run devstack sync --stack main --compose --seed
   ```
6. Tell lite mode which port to serve on and where you keep the AppImage. Replace the folder with yours:
   ```bash
   echo "RIPTIDE_LITE_HTTPS_PORT=47448" >> .env
   echo "RIPTIDE_LITE_APPIMAGE_DIR=$HOME/path/to/your/appimage/folder" >> .env
   ```
   Without `RIPTIDE_LITE_APPIMAGE_DIR`, the rebuild installs into `~/Applications`.
7. Build the AppImage, install it into that folder, and add the **HumanLayer** menu entry. It takes a few minutes. Use this same command for every rebuild:
   ```bash
   bun --bun run riptide:lite:package:linux
   ```
8. Start lite mode from a terminal this first time, so you can see its output. It recreates the containers so they listen on 127.0.0.1 only, then opens the app:
   ```bash
   bun --bun run riptide:lite --app
   ```
9. The first start creates Caddy's local certificate authority. From a second terminal, trust it for the app, once:
   ```bash
   certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n "HumanLayer lite Caddy" -i ~/.local/share/caddy/pki/authorities/local/root.crt
   ```
   If `certutil` says the database is missing, run `mkdir -p ~/.pki/nssdb && certutil -d sql:$HOME/.pki/nssdb -N --empty-password` first.
10. Restart the app (close it, then open **HumanLayer** from the app menu) and sign in. In Settings → Daemons → Advanced, make sure **Local daemon** is on.
11. Check what's open with `ss -ltnp`. Every HumanLayer entry should show `127.0.0.1` or `[::1]`.

**Coming from the old Mac setup?** Stop the SSH tunnel, turn Local daemon back on (step 10), and remove the Mac's certificate: `certutil -d sql:$HOME/.pki/nssdb -D -n "Mac devstack Caddy" && rm -f ~/mac-caddy-root.crt`

`RIPTIDE_LITE_HTTPS_PORT` moves the API, sync and storage routes to that port, and passes the matching addresses to the API and sync proxy. Without it, lite mode uses the addresses in `.env` as they are, normally on 443. To change the port later, change it in `.env`, update WorkOS, and rebuild with `bun --bun run riptide:lite:package:linux`.

App logs: `~/.humanlayer/electrondata/local/logs/`

## Settings in `.env`

Lite mode reads two settings of its own from `.env`, which step 6 adds. Everything else comes from the devstack block that `devstack sync` writes.

| Setting | What it does | Your value |
| --- | --- | --- |
| `RIPTIDE_LITE_HTTPS_PORT` | The one fixed port lite mode opens. The app is built for it, so rebuild after changing it | `47448` |
| `RIPTIDE_LITE_APPIMAGE_DIR` | The folder where `riptide:lite:package:linux` replaces the AppImage. Defaults to `~/Applications` | the folder you keep the AppImage in |
| `RIPTIDE_LITE_CLOUD` | Set to `1` to also serve the cloud web app (organization settings, GitHub connect) at `https://cloud.main.localhost:47448`. Caddy serves it as files on the same port, so no port is added. Off by default | `1` if you use the GitHub app |

## Turn on the cloud web app

Organization settings and connecting your GitHub app happen in the cloud web app, which lite mode leaves off by default. To turn it on:

1. Add `RIPTIDE_LITE_CLOUD=1` to `.env`.
2. In WorkOS, make sure `https://cloud.main.localhost:47448/auth/callback` is a Redirect URI and `https://cloud.main.localhost:47448` is a CORS origin (step 1 and 2 above).
3. In your GitHub app's settings on github.com, add the `:47448` version of every `cloud.main.localhost` or `api.main.localhost` URL it uses (callback, setup and redirect URLs).
4. Run `bun --bun run riptide:lite:package:linux` so the desktop app's links point at the cloud app, then start lite mode. The first start builds the cloud app, which takes a minute.

Open `https://cloud.main.localhost:47448` in your browser to reach organization settings. GitHub webhooks (such as live PR updates) still only arrive if GitHub can reach your API from the internet, which lite mode doesn't set up.

## If something goes wrong

| What you see | Fix |
| --- | --- |
| `Port 47448 is already in use` | Another process holds it. Find it with `ss -ltnp 'sport = :47448'`, or pick another port in `.env` and rebuild the app |
| WorkOS says a redirect URI or origin is invalid | Add the address it shows in WorkOS (steps 1 and 2 of the Linux setup) |
| Stuck on "Opening browser for sign in" after you signed in | Add `humanlayer-electron-local://app` to CORS in WorkOS |
| Nothing opens from the menu entry | Read `~/.humanlayer/riptide/lite/launcher.log`. If the menu still shows an old entry, press `Alt+F2`, type `r` and press Enter (GNOME on X11) |
| The app loads nothing | Check that lite mode is running (`launcher.log`, or `bun --bun run riptide:lite --app` in a terminal). If the app was built for another port, rebuild it with `bun --bun run riptide:lite:package:linux` |
| The app can't reach the server, or shows a certificate error | Repeat step 9 of the Linux setup, then restart the app |
| `... is missing ... in .env` | Run `bun --bun run devstack sync` once |
| Compose says `!override` is unknown | Update Docker Compose to 2.24.4 or later |
| Agent output, PR status or diffs never update live | You started with `--minimal`. Start without it |

To check what's open: `ss -ltnp` (Linux) or `lsof -iTCP -sTCP:LISTEN -n -P` (macOS). Every HumanLayer entry should show `127.0.0.1` or `[::1]`.
