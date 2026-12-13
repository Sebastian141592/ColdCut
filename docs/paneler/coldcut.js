// The Coldcut panel. No exports.
// v2: one paused Web Animations timeline (T ms). Each element has ONE animation over all of T with keyframes
// at fixed times, so the values never fight. panel:fremdrift sets currentTime = mapp(p) · T (p 0.10–0.90),
// both ways. Replay plays by itself; the next panel:fremdrift takes over. No layout reads; only transform and opacity.
const rot = document.getElementById('coldcut');
const scene = rot && rot.querySelector('.cc-scene');

if (scene && typeof scene.animate === 'function') {
  const T = 4400;
  const EO = 'cubic-bezier(0.23, 1, 0.32, 1)';      // --ease-out
  const EIO = 'cubic-bezier(0.77, 0, 0.175, 1)';    // --ease-in-out
  const anim = [];
  const q = (s) => scene.querySelector(s);
  const qa = (s) => Array.from(scene.querySelectorAll(s));
  const tall = (el, navn) => Number(el.style.getPropertyValue(navn)) || 0;

  // points: [ms, values, easing to the next point]
  const spor = (el, punkter) => {
    if (!el) return;
    const rammer = punkter.map(([t, v, e]) => ({ ...v, offset: t / T, easing: e || 'linear' }));
    const forst = punkter[0];
    const sist = punkter[punkter.length - 1];
    if (forst[0] > 0) rammer.unshift({ ...forst[1], offset: 0 });
    if (sist[0] < T) rammer.push({ ...sist[1], offset: 1 });
    const a = el.animate(rammer, { duration: T, fill: 'both' });
    a.pause();
    anim.push(a);
  };

  // 1. 60–1270 ms: the messages stream in one by one
  qa('.cc-rad').forEach((rad) => {
    const t = 60 + tall(rad, '--i') * 70;
    spor(rad, [[t, { opacity: 0, transform: 'translateY(8px) scaleX(.55)' }, EO], [t + 300, { opacity: 1, transform: 'none' }]]);
  });

  // 2. 1100–2250 ms: the pause. Chip with a clock, the hand goes round, the time line fills, the text switches
  spor(q('.cc-chip'), [[1100, { opacity: 0, transform: 'translateY(4px)' }, EO], [1350, { opacity: 1, transform: 'none' }]]);
  spor(q('.cc-tid'), [[1150, { opacity: 0 }], [1350, { opacity: 1 }]]);
  spor(q('.cc-klokke__viser'), [[1300, { transform: 'rotate(0deg)' }], [2100, { transform: 'rotate(360deg)' }]]);
  spor(q('.cc-tid__fyll'), [[1300, { transform: 'scaleX(0)' }], [2100, { transform: 'scaleX(1)' }]]);
  spor(q('.cc-chip__tekst--a'), [[2050, { opacity: 1 }], [2250, { opacity: 0 }]]);
  spor(q('.cc-chip__tekst--b'), [[2050, { opacity: 0 }], [2250, { opacity: 1 }]]);

  // 3. 2300–2900 ms: the scissors pass through and draw the two cut lines
  qa('.cc-kutt-ytre').forEach((k, j) => {
    const t = 2300 + j * 150;
    spor(k.querySelector('.cc-kutt'), [[t, { transform: 'scaleX(0)' }, EIO], [t + 450, { transform: 'scaleX(1)' }]]);
    spor(k.querySelector('.cc-saks-bane'), [[t, { transform: 'translateX(0%)' }, EIO], [t + 450, { transform: 'translateX(100%)' }]]);
    spor(k.querySelector('.cc-saks'), [[t - 80, { opacity: 0 }], [t + 40, { opacity: 1 }], [t + 450, { opacity: 1 }], [t + 600, { opacity: 0 }]]);
  });

  // 4. 2950–3600 ms: the middle shrinks into a transcript icon
  qa('.cc-midt').forEach((rad) => {
    const t = 2950 + tall(rad, '--k') * 35;
    spor(rad.querySelector('.cc-strek'), [
      [t, { opacity: 1, transform: 'none' }, EIO],
      [t + 420, { opacity: 0, transform: 'translate(var(--cc-dx), var(--cc-dy)) scale(.15)' }],
    ]);
  });
  spor(q('.cc-transkript__ikon'), [
    [3150, { opacity: 0, transform: 'scale(.6)' }, EO],
    [3450, { opacity: 1, transform: 'none' }],
    [3600, { opacity: 1, transform: 'none' }, EIO],
    [4000, { opacity: 0, transform: 'translateY(calc(var(--cc-r) * -3)) scale(.6)' }],
  ]);

  // 5. 3550–4400 ms: the tail slides up, the icon becomes the cursor, the search blinks once, the labels come
  spor(q('.cc-hale'), [[3550, { transform: 'none' }, EIO], [4050, { transform: 'translateY(calc(var(--cc-r) * -6))' }]]);
  spor(q('.cc-markor'), [[3850, { opacity: 0, transform: 'scale(.92)' }, EO], [4100, { opacity: 1, transform: 'none' }]]);
  spor(q('.cc-sok'), [[4080, { opacity: 1, transform: 'none' }], [4200, { opacity: .25, transform: 'scale(1.35)' }], [4360, { opacity: 1, transform: 'none' }]]);
  spor(q('.cc-etikett--hode'), [[4000, { opacity: 0 }], [4250, { opacity: 1 }]]);
  spor(q('.cc-etikett--hale'), [[4100, { opacity: 0 }], [4350, { opacity: 1 }]]);

  // ---- Control ----
  const mapp = (p) => Math.min(1, Math.max(0, (p - 0.1) / 0.8));
  const sett = (t) => { for (const a of anim) { a.pause(); a.currentTime = t; } };
  const fraP = (p) => sett(mapp(p) * T);
  const spill = () => { for (const a of anim) { a.currentTime = 0; a.play(); } };
  const redusert = () => 'redusert' in document.documentElement.dataset;
  let vakt = 0;
  let fikkFremdrift = false;

  sett(0);

  rot.addEventListener('panel:fremdrift', (e) => {
    const d = e.detail || {};
    fikkFremdrift = true;
    fraP(d.redusert ? 1 : Number(d.p) || 0);
  });

  rot.addEventListener('panel:inn', (e) => {
    const d = e.detail || {};
    clearTimeout(vakt);
    vakt = 0;
    if (d.redusert) { fraP(1); return; }
    fikkFremdrift = false;
    // Jump by hash (or the shell from v1): without panel:fremdrift within 300 ms --p is used; if it is missing, play by itself.
    vakt = setTimeout(() => {
      vakt = 0;
      if (fikkFremdrift) return;
      const p = parseFloat(rot.style.getPropertyValue('--p'));
      if (Number.isFinite(p)) fraP(p); else spill();
    }, 300);
  });

  rot.addEventListener('panel:ut', () => {
    clearTimeout(vakt);
    vakt = 0;
    for (const a of anim) if (a.playState === 'running') a.pause();
  });

  const igjen = rot.querySelector('.cut-igjen');
  if (igjen) igjen.addEventListener('click', () => { clearTimeout(vakt); vakt = 0; if (redusert()) fraP(1); else spill(); });
}
