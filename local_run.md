# Run HumanLayer locally

Run every command from the root of your clone of the repo, for example `cd /path/to/humanlayer`. This assumes the one-time setup in [LITE-MODE.md](LITE-MODE.md) is done, including these lines in `.env`:

```bash
RIPTIDE_LITE_HTTPS_PORT=47448
RIPTIDE_LITE_APPIMAGE_DIR=/full/path/to/your/appimage/folder
RIPTIDE_LITE_CLOUD=1   # optional: serves the cloud app (org settings, GitHub) at https://cloud.main.localhost:47448
```

## 1. Start and use the app

Open **HumanLayer** from your app menu. It starts the services, then opens the app once the API answers, usually within 10 seconds. Its log is `~/.humanlayer/riptide/lite/launcher.log`.

To see the service output in a terminal instead, run `bun --bun run riptide:lite --app`.

## 2. After you change code

1. Close the app. This also stops the services and containers.
2. If you changed database tables in `packages/db`, generate the migration: `bun run db:migrations:generate`
3. Rebuild the AppImage and replace the old copy in your AppImage folder (`RIPTIDE_LITE_APPIMAGE_DIR` in `.env`): `bun --bun run riptide:lite:package:linux`
4. Open **HumanLayer** again. Lite mode applies new migrations when it starts.

If you only changed the API, sync proxy or database, skip step 3.

## 3. Stop everything

Close the app window. This stops the app, its daemon, the API, sync proxy, Caddy and the containers.

If the app doesn't close: `pkill -f '/tmp/\.mount_HumanL.*/HumanLayerElectronLocal'`. The services stop with it. Your data stays in Docker volumes between runs.

If you started lite mode with `bun --bun run riptide:lite` (without `--app`), press `Ctrl+C` in its terminal, then stop the containers with `bun --bun run riptide:lite:down`.
