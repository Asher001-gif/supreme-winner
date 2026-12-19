# Desktop Pet

A little blue virtual pet.

**How it works**
1. When you run `DesktopPet.exe`, her **home window** opens. She walks left and right inside it (mirrored sprite for left) and can never leave it.
2. If you **minimize** the window or **switch to another app**, she pops up where she was standing and asks: *"Can I come out and walk on your screen?"*
   - **Yes** - she hops down to the bottom of your screen (just above the taskbar) and walks along it, on top of every app, full-screen apps and the desktop included.
   - **No** (or ignoring it for 10 s) - she stays home and does **not** ask again until you come back to her window and leave it again.
3. Coming back to her window (click it, Alt-Tab, or tray icon) brings her home again.
4. While she is out, she is click-through: only she and her bubble catch the mouse.
5. Closing the window with X tucks her into the tray; **Quit** is in the tray menu (right-click). Tray menu also has: bring her home, call her to your cursor, pause, start with Windows.

## Run from source
    npm install
    npm start

## Build the .exe
    npm run dist        # -> dist/DesktopPet.exe (portable, no installer)

## Automatic builds
`.github/workflows/build.yml` runs on every push to `main`:
- the exe is attached to the workflow run (Actions tab -> Artifacts)
- the **Latest build** release is updated, so there is always one stable download link
- pushing a tag like `v0.2.0` creates a normal versioned release

## Replacing the sprites
Put the new sheet in `raw/sprites_raw.png` (6x4 grid, transparent background) and run `npm run slice`.
Frame layout is read from `assets/sprites.json`; animations are defined in `src/renderer.js` (`ANIMS`).
