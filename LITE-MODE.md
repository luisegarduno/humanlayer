# Lite mode: HumanLayer for one person on one machine

Lite mode runs only the services the packaged HumanLayer app needs, and binds every one of them to `127.0.0.1`, so nothing is reachable from the network.

```bash
bun --bun run riptide:lite             # start
bun --bun run riptide:lite --minimal   # start without live agent output, PR status, task diffs and file storage (not recommended)
bun --bun run riptide:lite --print     # show the ports and the Caddyfile, start nothing
bun --bun run riptide:lite:down        # stop the lite containers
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

## Set it up once

1. Run `bun --bun run devstack sync` once so `.env` has the devstack ports and addresses. Lite mode reads them from there.
2. Install Caddy and trust its local certificate authority, as for the normal devstack (`caddy trust`).
3. On Linux, Caddy needs permission to listen on 443:
   ```bash
   sudo setcap cap_net_bind_service=+ep "$(command -v caddy)"
   ```
4. Build the packaged app against the same addresses (see `LINUX-APPIMAGE.md`, **Update after a code change**, step 4, without the `:8443` when the backend runs on the same machine).

## If something goes wrong

| What you see | Fix |
| --- | --- |
| `Port 443 is already in use` | The shared devstack Caddy from `bun run riptide` is running. Stop it with `pkill -f "caddy run"`, then start lite mode again |
| `... is missing ... in .env` | Run `bun --bun run devstack sync` once |
| Compose says `!override` is unknown | Update Docker Compose to 2.24.4 or later |
| Agent output, PR status or diffs never update live | You started with `--minimal`. Start without it |

To check what's open: `ss -ltnp` (Linux) or `lsof -iTCP -sTCP:LISTEN -n -P` (macOS). Every HumanLayer entry should show `127.0.0.1` or `[::1]`.
