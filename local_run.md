# Run HumanLayer locally

Run every command from `~/Desktop/Tools/humanlayer`. This assumes the one-time setup in [LITE-MODE.md](LITE-MODE.md) is done, including these two lines in `.env`:

```bash
RIPTIDE_LITE_HTTPS_PORT=47448
RIPTIDE_LITE_APPIMAGE_DIR=/full/path/to/your/appimage/folder
RIPTIDE_LITE_CLOUD=1   # optional: serves the cloud app (org settings, GitHub) at https://cloud.main.localhost:47448
```

## 1. Start and use the app

1. Start lite mode, and leave this terminal open: `bun --bun run riptide:lite`
2. Wait until the `api` lines say it's listening.
3. Open **HumanLayer** from your app menu.

## 2. After you change code

1. Close the app, and press `Ctrl+C` in the lite mode terminal.
2. If you changed database tables in `packages/db`, generate the migration: `bun run db:migrations:generate`
3. Rebuild the AppImage and replace the old copy in your AppImage folder (`RIPTIDE_LITE_APPIMAGE_DIR` in `.env`): `bun --bun run riptide:lite:package:linux`
4. Start again with list 1. Lite mode applies new migrations when it starts.

If you only changed the API, sync proxy or database, skip step 3.

## 3. Stop everything

1. Close the app window. This also stops its daemon.
2. Press `Ctrl+C` in the lite mode terminal. This stops the API, sync proxy and Caddy.
3. Stop the database and other containers: `bun --bun run riptide:lite:down`

If the app doesn't close: `pkill -f '/tmp/\.mount_HumanL.*/HumanLayerElectronLocal'`. Your data stays in Docker volumes between runs.
