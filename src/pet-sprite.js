// Shared sprite player used by both the home window and the overlay window.
window.createPetSprite = async function (canvas, cfg) {
  const { cols, frameWidth: fw, frameHeight: fh, frames } = cfg.sprite;
  const ctx = canvas.getContext('2d');
  canvas.width = fw;
  canvas.height = fh;
  canvas.style.width = cfg.petW + 'px';
  canvas.style.height = cfg.petH + 'px';

  const sheet = new Image();
  sheet.src = '../assets/sprites.png';
  await sheet.decode();

  const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
  const ANIMS = {
    idle: { frames: range(18, 23), fps: 5 },
    walk: { frames: range(0, frames - 1), fps: 14 },
    run:  { frames: range(0, frames - 1), fps: 22 },
  };

  let anim = 'idle', dir = 1, idx = 0, last = performance.now(), acc = 0;

  function draw(frame) {
    const sx = (frame % cols) * fw, sy = Math.floor(frame / cols) * fh;
    ctx.clearRect(0, 0, fw, fh);
    ctx.drawImage(sheet, sx, sy, fw, fh, 0, 0, fw, fh);
  }
  function loop(t) {
    const a = ANIMS[anim];
    acc += t - last; last = t;
    const step = 1000 / a.fps;
    while (acc >= step) { acc -= step; idx = (idx + 1) % a.frames.length; }
    draw(a.frames[idx]);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return {
    setState(newAnim, newDir) {
      if (newAnim !== anim) { anim = newAnim; idx = 0; acc = 0; }
      if (newDir !== dir) {
        dir = newDir;
        // sprite faces right by default; mirror it for walking left
        canvas.style.transform = dir < 0 ? 'scaleX(-1)' : '';
      }
    },
  };
};
