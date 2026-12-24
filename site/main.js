// Rajarata game site: top bar, era strip, trailer, pictures
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // the top bar gets a background once the film is behind you
  const nav = $('#nav');
  const bar = () => nav.classList.toggle('solid', scrollY > 60);
  addEventListener('scroll', bar, { passive: true });
  bar();

  // the film behind the name does not play for people who asked for less motion
  const loop = $('.hero-film');
  if (still && loop) {
    loop.removeAttribute('autoplay');
    loop.pause();
  }

  // eras: one era further back or forward
  const strip = $('#era-strip');
  const step = (d) => {
    const w = strip.querySelector('.era').getBoundingClientRect().width + 22;
    strip.scrollBy({ left: d * w, behavior: still ? 'auto' : 'smooth' });
  };
  document.querySelectorAll('[data-era]').forEach((b) => b.addEventListener('click', () => step(+b.dataset.era)));
  strip.addEventListener('keydown', (e) => {
    if (e.key == 'ArrowRight') { step(1); e.preventDefault(); }
    if (e.key == 'ArrowLeft') { step(-1); e.preventDefault(); }
  });

  // dialogs: trailer with sound, pictures large
  const open = (d) => (d.showModal ? d.showModal() : d.setAttribute('open', ''));
  const trailer = $('#trailer'),
    tv = $('video', trailer);
  document.querySelectorAll('[data-trailer]').forEach((b) =>
    b.addEventListener('click', () => {
      open(trailer);
      tv.currentTime = 0;
      tv.play().catch(() => {});
    }),
  );
  const box = $('#lightbox'),
    big = $('img', box);
  document.querySelectorAll('[data-full]').forEach((b) =>
    b.addEventListener('click', () => {
      big.src = b.dataset.full;
      big.alt = $('img', b).alt;
      open(box);
    }),
  );
  for (const d of [trailer, box]) {
    d.addEventListener('close', () => tv.pause());
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.hasAttribute('data-close')) d.close();
    });
  }
})();
