# HumanLayer on Linux, with the backend on the Mac

- **Mac:** runs the whole stack (API, sync, database) and the daemon that runs your agents.
- **Linux:** runs only the HumanLayer app (an AppImage). It reaches the Mac through an SSH tunnel on port 8443.

Replace `you@your-mac` with your Mac's SSH login. The Linux repo is `~/Desktop/Tools/humanlayer`.

## Use it

1. **Mac:** in the repo, start the stack and the app, and stay signed in:
   ```bash
   bun run riptide:electron
   ```
2. **Linux:** start the tunnel in its own terminal, and leave it open:
   ```bash
   ssh -N -L 8443:127.0.0.1:443 you@your-mac
   ```
3. **Linux:** open **HumanLayerElectronLocal** from the app menu, or run:
   ```bash
   ~/Applications/HumanLayerElectronLocal-*-x86_64.AppImage
   ```

## Stop it

1. **Linux:** close the app window.
2. **Linux:** press `Ctrl+C` in the tunnel terminal.
3. **Mac (optional):** press `Ctrl+C` in the terminal running `bun run riptide:electron`.

If the app doesn't close: `pkill -f HumanLayerElectronLocal`

## Update after a code change

1. Push the change to GitHub.
2. **Mac:** stop the stack (`Ctrl+C`). Then, in the repo, pull, apply database changes, and start it again:
   ```bash
   git pull && bun install && bun --bun run devstack sync --compose && bun run riptide:electron
   ```
3. **Linux:** close the app, then pull. `bun install` rewrites `bun.lock` on this machine, so this resets it first:
   ```bash
   cd ~/Desktop/Tools/humanlayer && git restore bun.lock && git pull && bun install
   ```
4. **Linux:** rebuild the AppImage. It takes a few minutes.
   ```bash
   cd ~/Desktop/Tools/humanlayer && rm -rf apps/riptide-electron/release && VITE_PUBLIC_RIPTIDE_API_ORIGIN=https://api.luis-quick-fixes.localhost:8443 VITE_PUBLIC_SYNC_ORIGIN=https://sync.luis-quick-fixes.localhost:8443 VITE_PUBLIC_CLOUD_ORIGIN=https://cloud.luis-quick-fixes.localhost:8443 bun --bun --env-file=.env run riptide:electron:package:linux
   ```
5. **Linux:** replace the old copy, then open the app again:
   ```bash
   mkdir -p ~/Applications && rm -f ~/Applications/HumanLayerElectronLocal-*.AppImage && cp ~/Desktop/Tools/humanlayer/apps/riptide-electron/release/HumanLayerElectronLocal-*-x86_64.AppImage ~/Applications/ && chmod +x ~/Applications/HumanLayerElectronLocal-*.AppImage
   ```

If the change only touches the Mac side (API, daemon, database), you can skip steps 3–5. When in doubt, rebuild.

The addresses in step 4 come from your `.env`, where `luis-quick-fixes` is the devstack name. If that name changes, change it in step 4 too.

## Set it up on a new Linux machine

**In WorkOS, once.** Use the environment that matches the client ID in `.env`.

1. **Redirects tab:** under Redirect URIs, add `humanlayer-electron-local://oauth/callback` and `https://cloud.luis-quick-fixes.localhost:8443/auth/callback`. Under Sign-out URIs, add `humanlayer-electron-local://app` and `https://cloud.luis-quick-fixes.localhost:8443`.
2. **Sessions tab → Cross-Origin Resource Sharing:** add `humanlayer-electron-local://app` and `https://cloud.luis-quick-fixes.localhost:8443`.

**On the Mac, once.**

3. Turn on **Remote Login** in System Settings → General → Sharing.
4. The first time you run the stack, set it up with `bun --bun run devstack sync --compose --seed`. Then start it with `bun run riptide:electron`, sign in, and leave **Local daemon** on.

**On the Linux machine.**

5. Install the tools, then open a new terminal so `bun` is on your PATH:
   ```bash
   sudo apt install git build-essential python3 nodejs libfuse2t64 libnss3-tools && curl -fsSL https://bun.sh/install | bash
   ```
6. Clone the repo and install:
   ```bash
   git clone -b luis/quick-fixes https://github.com/luisegarduno/humanlayer.git ~/Desktop/Tools/humanlayer && cd ~/Desktop/Tools/humanlayer && bun install
   ```
7. Copy `.env` from the Mac repo to `~/Desktop/Tools/humanlayer/.env`. Both machines use the same file.
8. Trust the Mac's HTTPS certificate:
   ```bash
   ssh you@your-mac 'cat "$HOME/Library/Application Support/Caddy/pki/authorities/local/root.crt"' > ~/mac-caddy-root.crt && certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n "Mac devstack Caddy" -i ~/mac-caddy-root.crt
   ```
   If `certutil` says the database is missing, run `mkdir -p ~/.pki/nssdb && certutil -d sql:$HOME/.pki/nssdb -N --empty-password` first.
9. Build the app and copy it into place: steps 4–5 of **Update after a code change**.
10. Start the tunnel and open the app (steps 2–3 of **Use it**), then sign in.
11. In the app, go to Settings → Daemons → Advanced and turn **off** Local daemon. Do this on Linux only.
12. Check that Settings → Daemons shows the Mac as online.

## Remove it from Linux

1. Stop it (see **Stop it**).
2. Delete the app, its menu entry and icons, and its sign-in link handler:
   ```bash
   rm -f ~/Applications/HumanLayerElectronLocal-*.AppImage ~/Downloads/DebFiles/HumanLayerElectronLocal-*.AppImage ~/.local/share/applications/HumanLayerElectronLocal.desktop* ~/.local/share/icons/hicolor/*/apps/HumanLayerElectronLocal.png && sed -i '/humanlayer-electron-local/d' ~/.config/mimeapps.list && update-desktop-database ~/.local/share/applications
   ```
3. Delete the app's data (its sign-in session and logs). Leave the rest of `~/.humanlayer` alone, because your other HumanLayer work uses it.
   ```bash
   rm -rf ~/.humanlayer/electrondata/local*
   ```
4. Remove the Mac's certificate:
   ```bash
   certutil -d sql:$HOME/.pki/nssdb -D -n "Mac devstack Caddy" && rm -f ~/mac-caddy-root.crt
   ```
5. Delete the build output and download caches (about 1 GB). Other Electron projects you build may use the caches too.
   ```bash
   rm -rf ~/Desktop/Tools/humanlayer/apps/riptide-electron/release ~/Desktop/Tools/humanlayer/apps/riptide-electron/resources/bin/riptided ~/.cache/electron ~/.cache/electron-builder ~/.electron-gyp
   ```
6. Optional:
   - Delete the repo: `rm -rf ~/Desktop/Tools/humanlayer`
   - Remove the AppImage library, if no other AppImage needs it: `sudo apt remove libfuse2t64`
   - In Passwords and Keys, delete `HumanLayerElectronLocal Safe Storage` if it's listed.
   - In WorkOS, remove the redirect and CORS entries.

## If something goes wrong

| What you see | Fix |
| --- | --- |
| WorkOS says the redirect URI is invalid | Add the address it shows under Redirects in WorkOS (see steps 1–2 of **Set it up**) |
| Stuck on "Opening browser for sign in" after you signed in | Add `humanlayer-electron-local://app` to CORS in WorkOS |
| The app opens but loads nothing | Start the tunnel, and check that the Mac stack is running |
| The build stops after downloading `icons-bundle` | Pull the latest branch. The build needs the Linux icon set commit |

Logs: `~/.humanlayer/electrondata/local/logs/`
