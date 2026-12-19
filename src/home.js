(async () => {
  const cfg = await window.pet.getConfig();
  const canvas = document.getElementById('pet');
  const wrap = document.getElementById('petwrap');
  const msg = document.getElementById('msg');
  const sprite = await window.createPetSprite(canvas, cfg);

  const HOME_MSG = msg.textContent;
  const SPEED = 60;                       // px / second
  let x = Math.max(0, (window.innerWidth - cfg.petW) / 2);
  let dir = 1, mode = 'idle', until = performance.now() + 1500, away = false, last = performance.now();
  const rand = (a, b) => a + Math.random() * (b - a);

  function wander(now) {
    if (Math.random() < 0.3) { mode = 'idle'; until = now + rand(2000, 5000); }
    else { mode = 'walk'; dir = Math.random() < 0.5 ? -1 : 1; until = now + rand(3000, 8000); }
    sprite.setState(mode === 'walk' ? 'walk' : 'idle', dir);
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!away) {
      const maxX = Math.max(0, window.innerWidth - cfg.petW);   // she can never leave the window
      if (mode === 'walk') {
        x += dir * SPEED * dt;
        if (x <= 0) { x = 0; dir = 1; sprite.setState('walk', dir); }
        if (x >= maxX) { x = maxX; dir = -1; sprite.setState('walk', dir); }
      }
      if (x > maxX) x = maxX;
      if (now >= until) wander(now);
      wrap.style.transform = `translateX(${x}px)`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // tell the main process where she is, so the overlay can pick up from the same spot
  setInterval(() => window.pet.reportPos({ x, dir }), 150);

  window.pet.onAway((v) => {
    away = v;
    wrap.classList.toggle('gone', v);
    msg.textContent = v ? "She's out walking on your screen. Come back to this window and she'll come home." : HOME_MSG;
    if (!v) { last = performance.now(); wander(last); }
  });
})();
