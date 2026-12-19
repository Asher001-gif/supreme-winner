# Desktop Pet

A little blue virtual pet that lives at the bottom of your screen (just above the taskbar).

- Idles, walks left and right (left = mirrored sprite) and turns around at screen edges.
- Always on top of every app, including full-screen ones, so she keeps walking over whatever you are using.
- Click-through: only the pet itself (and her speech bubble) catches the mouse.
- Every few minutes she asks **"Can I come to you?"** Yes = she runs along the bottom to the spot under your cursor, stays a few seconds, then wanders again. No / ignored for 10 s = she waits a few minutes before asking again.
- Tray icon / right-click menu: Call her over, Ask me now, Pause, Start with Windows, Quit.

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
