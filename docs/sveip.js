// sveip.js – the shell for "Cut" v2.
// Vertical scrolling: the browser scrolls by itself. The shell works out p per section in one rAF loop,
// sets --p on each <section>, sends panel:inn / panel:ut / panel:fremdrift and
// animates [data-inn] (text layers) and [data-dybde] (depth). No library, no network calls.

const LASTES = ['coldcut'];
const KICKER = { coldcut: '01 · The conversation' };
const INN_LENGDE = 0.12; // data-inn="0.08": starts at p = 0.08, done 0.12 later
const INN_Y = 16;        // px, text layers rise from 16 px below

const rot = document.documentElement;
const params = new URLSearchParams(location.search);
const mq = matchMedia('(prefers-reduced-motion: reduce)');
let redusert = mq.matches || params.has('redusert');
const settRedusert = () => { if (redusert) rot.dataset.redusert = ''; else delete rot.dataset.redusert; };
settRedusert();

const flate = document.getElementById('flate');
const seksjoner = [...flate.querySelectorAll('.cut-panel')];
const ider = seksjoner.map((s) => s.id);
const N = seksjoner.length;
const prikker = [...document.querySelectorAll('.cut-prikk')];
const fyll = prikker.map((b) => b.querySelector('.cut-prikk__fyll'));
const tellerN = document.getElementById('cut-teller-n');
const melding = document.getElementById('cut-melding');
const linjeTopp = document.querySelector('.cut-fremdrift > span');
const hint = document.querySelector('.cut-hint');

const klem = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const utEase = (t) => 1 - (1 - t) ** 3; // ease-out (cubic), monotonic both ways
const rund = (x) => Math.round(x * 10000) / 10000;

// ---------- state ----------
let klar = false;
let indeks = 0;
let vh = innerHeight;
let dokH = 1;
let maal = seksjoner.map(() => ({ topp: 0, h: 1 }));
const p = seksjoner.map(() => -1);          // last sent p (four decimals)
const synlig = seksjoner.map(() => false);
let lag = seksjoner.map(() => []);          // [{ el, inn, dybde, sist }]
const innhold = seksjoner.map((s) => s.querySelector('.cut-panel__innhold'));
let overflyt = seksjoner.map(() => 0);      // px the scene is taller than the screen (sticky only)
const glidSist = seksjoner.map(() => '');
let forrigeY = scrollY;
let retning = 1;
let lopende = false;

const send = (i, navn, ekstra = {}) => {
  seksjoner[i].dispatchEvent(new CustomEvent(navn, {
    detail: { indeks: i, retning, redusert, ...ekstra }, bubbles: false,
  }));
};

// ---------- measuring: only on resize and when loading is done ----------
function maalAlt() {
  vh = innerHeight;
  const y = scrollY;
  maal = seksjoner.map((s) => {
    const r = s.getBoundingClientRect();
    return { topp: r.top + y, h: r.height };
  });
  dokH = Math.max(1, document.documentElement.scrollHeight - vh);
  lag = seksjoner.map((s) => [...s.querySelectorAll('[data-inn], [data-dybde]')].map((el) => ({
    el,
    inn: el.hasAttribute('data-inn') ? parseFloat(el.dataset.inn) || 0 : null,
    dybde: el.hasAttribute('data-dybde') ? parseFloat(el.dataset.dybde) || 0 : 0,
    sist: '',
  })));
  // scenes taller than the screen: the content slides from 0 to −overflyt
  overflyt = innhold.map((el) => (el && !redusert && getComputedStyle(el).position === 'sticky'
    ? Math.max(0, Math.round(el.offsetHeight - vh)) : 0));
  innhold.forEach((el, i) => { if (el && !overflyt[i] && glidSist[i]) { el.style.transform = ''; glidSist[i] = ''; } });
  maalSnitt();
}

function pFor(i, y) {
  if (redusert) return 1;
  const { topp, h } = maal[i];
  const spenn = h - vh;
  if (spenn > 1) return klem((y - topp) / spenn);
  return klem((y + vh - topp) / Math.max(1, h)); // section with normal height (install)
}

// ---------- drawing per frame (only transform and opacity, plus --p) ----------
function tegnLag(i, pi) {
  if (redusert) return;
  for (const l of lag[i]) {
    let o = 1;
    let ty = 0;
    if (l.inn !== null) {
      const t = utEase(klem((pi - l.inn) / INN_LENGDE));
      o = t;
      ty = (1 - t) * INN_Y;
    }
    if (l.dybde) ty += ((i === 0 ? 0 : 0.5) - pi) * vh * l.dybde * 0.6; // hero starts at rest
    const verdi = `${o.toFixed(3)}|${ty.toFixed(2)}`;
    if (verdi === l.sist) continue;
    l.sist = verdi;
    l.el.style.transform = ty ? `translate3d(0,${ty.toFixed(2)}px,0)` : '';
    l.el.style.opacity = l.inn !== null ? o.toFixed(3) : '';
  }
}

// hero: "Cut." is split along the cut line by p (at most 24 px, less on a narrow screen)
const hero = document.getElementById('hero');
const snitt = hero.querySelector('.cut-snitt');
const snittOver = hero.querySelector('.cut-snitt__del--over');
const snittUnder = hero.querySelector('.cut-snitt__del--under');
const snittLinje = hero.querySelector('.cut-snitt__linje');
let snittVinkel = '-8deg';
let snittDx = 24;
let snittDy = 10;

function maalSnitt() {
  const w = snitt.offsetWidth;
  const h = snitt.offsetHeight;
  const fall = 0.24 * h; // diagonal from (0, 62) to (100, 38) in percent of the box
  snitt.style.setProperty('--snitt-lengde', `${Math.hypot(w, fall)}px`);
  snittVinkel = `${(-Math.atan2(fall, w) * 180) / Math.PI}deg`;
  snitt.style.setProperty('--snitt-vinkel', snittVinkel);
  // offset: min(24 px, 4vw, the room to the left − 8 px), so the C never goes past the edge
  const rom = snitt.getBoundingClientRect().left - 8;
  snittDx = Math.max(0, Math.min(24, innerWidth * 0.04, rom));
  snittDy = (snittDx * 10) / 24;
  snitt.style.setProperty('--snitt-dx', `${snittDx.toFixed(2)}px`);
  snitt.style.setProperty('--snitt-dy', `${snittDy.toFixed(2)}px`);
}

function tegnHero(pi) {
  if (hint) hint.classList.toggle('borte', !redusert && pi > 0.1);
  if (redusert) return;
  const linje = utEase(klem(pi / 0.22));
  const del = utEase(klem((pi - 0.12) / 0.4));
  snittLinje.style.transform = `rotate(${snittVinkel}) scaleX(${linje.toFixed(4)})`;
  snittLinje.style.opacity = (1 - klem((pi - 0.5) / 0.2)).toFixed(3);
  snittOver.style.transform = `translate3d(${(-snittDx * del).toFixed(2)}px,${(-snittDy * del).toFixed(2)}px,0)`;
  snittUnder.style.transform = `translate3d(${(snittDx * del).toFixed(2)}px,${(snittDy * del).toFixed(2)}px,0)`;
}

// Tall scene: the top stays still until p = 0.7, and at p = 0.9 the bottom (the last point, the version line)
// is at the edge of the screen and stays there until the section lets go. Continuous both ways.
// Only transform: T = wanted top − the top that sticky gives by itself. Sticky stays at 0 until the scene
// lets go and then follows the scroll down to −overflyt at p = 1, where T is 0 again.
function tegnOverflyt(i, pi) {
  if (redusert || !overflyt[i]) return;
  const t = klem((pi - 0.7) / 0.2);
  const onsket = -overflyt[i] * t * t * (3 - 2 * t);
  const spenn = maal[i].h - vh;
  const sticky = Math.min(0, spenn - overflyt[i] - pi * spenn);
  const ty = onsket - sticky;
  const verdi = Math.abs(ty) < 0.05 ? '' : `translate3d(0,${ty.toFixed(1)}px,0)`;
  if (verdi === glidSist[i]) return;
  glidSist[i] = verdi;
  innhold[i].style.transform = verdi;
}

function ramme() {
  const y = scrollY;
  const endret = y !== forrigeY;
  if (endret) retning = y > forrigeY ? 1 : -1;
  forrigeY = y;

  let best = indeks;
  let bestDekk = -Infinity;
  for (let i = 0; i < N; i++) {
    const { topp, h } = maal[i];
    const dekk = Math.min(topp + h, y + vh) - Math.max(topp, y);
    if (dekk > bestDekk) { bestDekk = dekk; best = i; }
    const naa = dekk >= 0.15 * Math.min(vh, h);
    const pi = rund(pFor(i, y));
    const pEndret = pi !== p[i];
    const varSynlig = synlig[i];

    if (naa && !varSynlig) { synlig[i] = true; if (klar) send(i, 'panel:inn', { p: pi }); }
    if (pEndret || (naa && !varSynlig)) {
      p[i] = pi;
      seksjoner[i].style.setProperty('--p', String(pi));
      fyll[i].style.transform = `scaleY(${pi})`;
      tegnLag(i, pi);
      tegnOverflyt(i, pi);
      if (i === 0) tegnHero(pi);
      if (klar && (naa || varSynlig)) send(i, 'panel:fremdrift', { p: pi });
    }
    if (!naa && varSynlig) { synlig[i] = false; if (klar) send(i, 'panel:ut', { p: pi }); }
  }
  linjeTopp.style.transform = `scaleX(${klem(y / dokH).toFixed(4)})`;
  if (best !== indeks) { indeks = best; oppdaterUI(); }
  return endret;
}

function loop() {
  if (ramme()) requestAnimationFrame(loop);
  else { lopende = false; flate.classList.remove('er-i-bevegelse'); }
}

function vekk() {
  if (lopende) return;
  lopende = true;
  flate.classList.add('er-i-bevegelse');
  requestAnimationFrame(loop);
}

function nyMaaling() {
  maalAlt();
  p.fill(-1);
  for (const ls of lag) for (const l of ls) l.sist = '';
  ramme();
}

addEventListener('scroll', vekk, { passive: true });
addEventListener('resize', () => { if (klar) nyMaaling(); });

// ---------- navigation ----------
function oppdaterUI() {
  const id = ider[indeks];
  tellerN.textContent = String(indeks + 1);
  prikker.forEach((b, i) => (i === indeks ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  rot.dataset.aktiv = id;
  if (klar) history.replaceState(null, '', location.pathname + location.search + (indeks ? `#${id}` : ''));
}

function tilIndeks(m) {
  const i = typeof m === 'string' ? ider.indexOf(m.replace(/^#/, '')) : Number(m);
  return Number.isInteger(i) && i >= 0 && i < N ? i : -1;
}

function gaaTil(m, { fokus = false } = {}) {
  const i = tilIndeks(m);
  if (i < 0) return;
  seksjoner[i].scrollIntoView({ behavior: redusert ? 'auto' : 'smooth', block: 'start' });
  melding.textContent = `${seksjoner[i].dataset.navn}, ${i + 1} of ${N}`;
  if (fokus) seksjoner[i].focus({ preventScroll: true });
}

document.addEventListener('click', (e) => {
  const el = e.target instanceof Element ? e.target.closest('[data-gaa]') : null;
  if (!el) return;
  e.preventDefault();
  gaaTil(el.dataset.gaa, { fokus: Boolean(el.closest('.cut-panel')) });
});

addEventListener('hashchange', () => { const i = tilIndeks(location.hash); if (i >= 0) gaaTil(i); });

document.addEventListener('visibilitychange', () => {
  if (!klar) return;
  for (let i = 0; i < N; i++) {
    if (!synlig[i]) continue;
    if (document.hidden) send(i, 'panel:ut', { p: p[i] });
    else { send(i, 'panel:inn', { p: p[i] }); send(i, 'panel:fremdrift', { p: p[i] }); }
  }
});

function nullstillInline() {
  for (const ls of lag) for (const l of ls) { l.el.style.transform = ''; l.el.style.opacity = ''; l.sist = ''; }
  for (const el of [snittOver, snittUnder, snittLinje]) { el.style.transform = ''; el.style.opacity = ''; }
  innhold.forEach((el, i) => { if (el) el.style.transform = ''; glidSist[i] = ''; });
}

mq.addEventListener('change', (e) => {
  redusert = e.matches || params.has('redusert');
  settRedusert();
  nullstillInline();
  nyMaaling();
});

// ---------- hero: the tagline word by word on load ----------
function ordForOrd() {
  const tag = hero.querySelector('.cut-hero__tagline');
  if (!tag || tag.dataset.delt !== undefined) return;
  tag.dataset.delt = '';
  const hel = tag.textContent.trim();
  const ord = hel.split(/\s+/);
  tag.textContent = '';
  const skjult = document.createElement('span');
  skjult.className = 'visually-hidden';
  skjult.textContent = hel;
  tag.append(skjult);
  ord.forEach((w, i) => {
    const s = document.createElement('span');
    s.className = 'cut-ord';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = w;
    tag.append(s);
    if (i < ord.length - 1) tag.append(' ');
    if (!redusert) {
      s.animate(
        [{ opacity: 0, transform: 'translate3d(0,12px,0)' }, { opacity: 1, transform: 'none' }],
        { duration: 520, delay: 150 + i * 70, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' },
      );
    }
  });
}

// ---------- install: copy buttons ----------
for (const knapp of document.querySelectorAll('.cut-kode__kopier')) {
  let tid = 0;
  knapp.addEventListener('click', async () => {
    const pre = knapp.closest('.cut-kode').querySelector('pre');
    const tekst = [...pre.querySelectorAll('.cut-kode__linje')].map((l) => l.textContent).join('\n');
    try {
      await navigator.clipboard.writeText(tekst);
      knapp.textContent = 'Copied';
      knapp.dataset.kopiert = '';
      melding.textContent = 'Copied to clipboard';
      clearTimeout(tid);
      tid = setTimeout(() => { knapp.textContent = 'Copy'; delete knapp.dataset.kopiert; }, 1600);
    } catch {
      const r = document.createRange();
      r.selectNodeContents(pre);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    }
  });
}

// ---------- loading ----------
function plassholder(mal, navn) {
  const seksjon = document.getElementById(navn);
  mal.innerHTML = '';
  const boks = document.createElement('div');
  boks.className = 'cut-plassholder';
  boks.innerHTML = '<p class="cut-kicker"></p><h2 class="t-h1"></h2><p class="t-meta">Coming soon</p>';
  boks.querySelector('.cut-kicker').textContent = KICKER[navn] || '';
  boks.querySelector('.t-h1').textContent = seksjon.dataset.navn;
  mal.append(boks);
}

async function lastPaneler() {
  const mangler = [];
  const lastet = [];
  for (const navn of LASTES) {
    const mal = document.querySelector(`#${navn} .cut-panel__innhold`);
    try {
      const svar = await fetch(`paneler/${navn}.html`, { cache: 'no-cache' });
      if (!svar.ok) throw new Error(String(svar.status));
      mal.innerHTML = await svar.text();
      lastet.push(navn);
    } catch {
      plassholder(mal, navn);
      mangler.push(navn);
    }
  }
  for (const navn of lastet) {
    try {
      await import(`./paneler/${navn}.js`);
    } catch {
      mangler.push(`${navn}.js`);
    }
  }
  if (mangler.length) console.warn(`Cut: not loaded yet, showing placeholder or static panel: ${mangler.join(', ')}`);
}

async function start() {
  ordForOrd();
  maalAlt();
  ramme();
  await lastPaneler();
  const startI = tilIndeks(location.hash);
  if (startI > 0) seksjoner[startI].scrollIntoView({ behavior: 'auto', block: 'start' });
  maalAlt();
  forrigeY = scrollY;
  p.fill(-1);
  synlig.fill(false);
  klar = true;
  rot.dataset.klar = '';
  ramme();
  oppdaterUI();
  let forsteGang = true;
  new ResizeObserver(() => { if (forsteGang) { forsteGang = false; return; } nyMaaling(); }).observe(flate);
}

window.Cut = {
  gaaTil,
  get indeks() { return indeks; },
  antall: N,
};

start();
