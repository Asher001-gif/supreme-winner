(async () => {
  const cfg = await window.pet.getConfig();
  const { cols, frameWidth: fw, frameHeight: fh, frames } = cfg.sprite;

  const canvas = document.getElementById('pet');
  const ctx = canvas.getContext('2d');
  canvas.width = fw;
  canvas.height = fh;
  canvas.style.width = cfg.petW + 'px';
  canvas.style.height = cfg.petH + 'px';

  const sheet = new Image();
  sheet.src = '../assets/sprites.png';
  await sheet.decode();

  // animation definitions: which frames, how fast
  const ANIMS = {
    idle: { frames: range(18, 23), fps: 5 },
    walk: { frames: range(0, frames - 1), fps: 14 },
    run:  { frames: range(0, frames - 1), fps: 22 },
  };
  function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }

  let anim = 'idle', dir = 1, idx = 0, last = 0, acc = 0;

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

  window.pet.onState((s) => {
    if (s.anim !== anim) { anim = s.anim; idx = 0; acc = 0; }
    if (s.dir !== dir) {
      dir = s.dir;
      // sprite faces right by default; mirror it for walking left
      canvas.style.transform = dir < 0 ? 'scaleX(-1)' : '';
    }
  });

  // ---- click-through handling: only the pet and the bubble catch the mouse ----
  const bubble = document.getElementById('bubble');
  [canvas, bubble].forEach((el) => {
    el.addEventListener('mouseenter', () => window.pet.setInteractive(true));
    el.addEventListener('mouseleave', () => window.pet.setInteractive(false));
  });
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); window.pet.contextMenu(); });

  // ---- permission bubble ----
  const hide = () => { bubble.classList.add('hidden'); window.pet.setInteractive(false); };
  window.pet.onAsk(() => bubble.classList.remove('hidden'));
  window.pet.onHideAsk(hide);
  document.getElementById('yes').onclick = () => { hide(); window.pet.answer(true); };
  document.getElementById('no').onclick  = () => { hide(); window.pet.answer(false); };
})();
