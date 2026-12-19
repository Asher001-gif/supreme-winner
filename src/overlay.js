(async () => {
  const cfg = await window.pet.getConfig();
  const canvas = document.getElementById('pet');
  const sprite = await window.createPetSprite(canvas, cfg);

  window.pet.onState((s) => sprite.setState(s.anim, s.dir));

  // click-through: only the pet and the bubble catch the mouse
  const bubble = document.getElementById('bubble');
  [canvas, bubble].forEach((el) => {
    el.addEventListener('mouseenter', () => window.pet.setInteractive(true));
    el.addEventListener('mouseleave', () => window.pet.setInteractive(false));
  });
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); window.pet.contextMenu(); });

  const hide = () => { bubble.classList.add('hidden'); window.pet.setInteractive(false); };
  window.pet.onAsk(() => bubble.classList.remove('hidden'));
  window.pet.onHideAsk(hide);
  document.getElementById('yes').onclick = () => { hide(); window.pet.answer(true); };
  document.getElementById('no').onclick  = () => { hide(); window.pet.answer(false); };
})();
