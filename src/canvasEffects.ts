/**
 * Restrained CanvasUI-inspired effects for IEAFL:
 *  - Universal Canvas paper texture (--ieafl-paper-grain)
 *  - Particle Select pixel-snap active indicator (#header-nav & .ws-cat-pills)
 *  - Subtle Grid 3D tilt on hero & catalog exam cards
 *  - Crisp square geometric Ripple on click
 *  - Spring-damped inertia Peel cover for submitted Listening transcripts
 *  - Subtle Bend scroll-edge fold for Practice catalog cards
 *
 * Works in all modern browsers (no experimental HTML-in-Canvas flag needed)
 * and automatically respects both `prefers-reduced-motion` and IEAFL's
 * `.motion-on` toggle.
 */

const peeledTranscriptKeys = new Set<string>();

function isMotionAllowed(): boolean {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return false;
  return document.documentElement.classList.contains('motion-on');
}

function isFinePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: fine)').matches)
  );
}

function cssVar(name: string, fallback: string): string {
  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    fallback
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Universal Canvas Paper Surface                                          */
/* -------------------------------------------------------------------------- */
let cachedGrainKey: string | null = null;

function applyPaperGrainTexture(force = false): void {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const key = isDark ? 'dark' : 'light';
  if (!force && cachedGrainKey === key) return;
  cachedGrainKey = key;

  try {
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(size, size);
    const ink = isDark ? [228, 238, 248] : [10, 10, 10];
    const alphaScale = isDark ? 22 : 18;
    let seed = isDark ? 9137 : 4219;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = ink[0];
      img.data[i + 1] = ink[1];
      img.data[i + 2] = ink[2];
      img.data[i + 3] = Math.round(rnd() * alphaScale);
    }
    ctx.putImageData(img, 0, 0);

    const url = canvas.toDataURL('image/png');
    document.documentElement.style.setProperty('--ieafl-paper-grain', `url("${url}")`);
  } catch {
    // Non-fatal: keep flat paper surface
  }
}

/* -------------------------------------------------------------------------- */
/* 2. Particle Select Pixel-Snap Indicator (#header-nav & .ws-cat-pills)      */
/* -------------------------------------------------------------------------- */
interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function mountHeaderNavParticleSelect(): void {
  const nav = document.getElementById('header-nav');
  if (!nav || nav.dataset.pselectMounted === '1') return;
  if (nav.querySelectorAll('.nav-link').length === 0) return;
  nav.dataset.pselectMounted = '1';
  nav.classList.add('has-pselect');

  const canvas = document.createElement('canvas');
  canvas.className = 'ieafl-pselect-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  nav.prepend(canvas);

  let fromBox: RectBox = { x: 0, y: 0, w: 0, h: 0 };
  let toBox: RectBox = { x: 0, y: 0, w: 0, h: 0 };
  let lastActive: HTMLElement | null = null;
  let raf = 0;

  const measure = (el: HTMLElement | null): RectBox => {
    if (!el) return { x: 0, y: 0, w: 0, h: 0 };
    const nr = nav.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return { x: er.left - nr.left + 4, y: er.top - nr.top + 2, w: er.width, h: er.height };
  };

  const draw = (p: number, now = 0): void => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (toBox.w <= 0 || toBox.h <= 0) return;

    const rx = fromBox.x + (toBox.x - fromBox.x) * p;
    const ry = fromBox.y + (toBox.y - fromBox.y) * p;
    const rw = fromBox.w + (toBox.w - fromBox.w) * p;
    const rh = fromBox.h + (toBox.h - fromBox.h) * p;

    const surfEl = nav.closest('[data-surface]');
    const isInkSurf = surfEl?.getAttribute('data-surface') === 'ink';
    ctx.fillStyle = isInkSurf
      ? cssVar('--sodium', '#C5E2FA')
      : cssVar('--ink', '#0A0A0A');

    if (p >= 0.99 || !isMotionAllowed()) {
      ctx.fillRect(rx, ry, rw, rh);
      return;
    }

    const scatter = Math.sin(p * Math.PI) * 9;
    const px = 4;
    const cols = Math.ceil(rw / px);
    const rows = Math.ceil(rh / px);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = Math.sin(c * 29.3 + r * 17.7 + now * 0.012) * 43758.5;
        const j = (hash - Math.floor(hash) - 0.5) * 2;
        ctx.fillRect(rx + c * px + j * scatter * 0.55, ry + r * px + j * scatter * 0.35, px, px);
      }
    }
  };

  const sync = (animate = true): void => {
    const cur = nav.querySelector<HTMLElement>('.nav-link[aria-current="page"]');
    if (!cur) {
      lastActive = null;
      toBox = { x: 0, y: 0, w: 0, h: 0 };
      draw(1);
      return;
    }
    const nextBox = measure(cur);
    if (cur === lastActive) {
      fromBox = toBox = nextBox;
      draw(1);
      return;
    }
    fromBox = lastActive ? toBox : nextBox;
    toBox = nextBox;
    const shouldAnim = animate && Boolean(lastActive) && isMotionAllowed();
    lastActive = cur;

    if (raf) window.cancelAnimationFrame(raf);
    if (!shouldAnim) {
      draw(1);
      return;
    }
    const t0 = performance.now();
    const dur = 240;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      draw(e, now);
      if (k < 1) raf = window.requestAnimationFrame(tick);
      else {
        raf = 0;
        draw(1);
      }
    };
    raf = window.requestAnimationFrame(tick);
  };

  const attrObs = new MutationObserver(() => sync(true));
  attrObs.observe(nav, { attributes: true, attributeFilter: ['aria-current'], subtree: true, childList: true });
  window.addEventListener('resize', () => sync(false), { passive: true });
  window.addEventListener('ieafl:themechange', () => draw(1));
  sync(false);
}

let lastCatalogPillBox: RectBox | null = null;

function mountCatalogPillParticleSelect(strip: HTMLElement): void {
  if (strip.dataset.pselectMounted === '1') return;
  strip.dataset.pselectMounted = '1';
  strip.classList.add('has-pselect');

  const activePill = strip.querySelector<HTMLElement>('.ws-cat-pill.is-active');
  if (!activePill) return;

  const sr = strip.getBoundingClientRect();
  const pr = activePill.getBoundingClientRect();
  const toBox: RectBox = {
    x: pr.left - sr.left,
    y: pr.top - sr.top,
    w: pr.width,
    h: pr.height,
  };

  const fromBox = lastCatalogPillBox;
  lastCatalogPillBox = toBox;

  if (!fromBox || !isMotionAllowed() || (Math.abs(fromBox.x - toBox.x) < 2 && Math.abs(fromBox.y - toBox.y) < 2)) {
    activePill.style.setProperty('--pselect-solid', '1');
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'ieafl-pselect-canvas';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.setAttribute('aria-hidden', 'true');
  strip.prepend(canvas);
  activePill.style.setProperty('--pselect-solid', '0');

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(sr.width));
  const h = Math.max(1, Math.round(sr.height));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    activePill.style.setProperty('--pselect-solid', '1');
    canvas.remove();
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const t0 = performance.now();
  const dur = 240;
  const tick = (now: number) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    const rx = fromBox.x + (toBox.x - fromBox.x) * e;
    const ry = fromBox.y + (toBox.y - fromBox.y) * e;
    const rw = fromBox.w + (toBox.w - fromBox.w) * e;
    const rh = fromBox.h + (toBox.h - fromBox.h) * e;
    const scatter = Math.sin(e * Math.PI) * 10;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = cssVar('--ink', '#0A0A0A');
    const px = 5;
    const cols = Math.ceil(rw / px);
    const rows = Math.ceil(rh / px);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = Math.sin(c * 29.3 + r * 17.7 + now * 0.014) * 43758.5;
        const j = (hash - Math.floor(hash) - 0.5) * 2;
        ctx.fillRect(rx + c * px + j * scatter * 0.5, ry + r * px + j * scatter * 0.3, px, px);
      }
    }

    if (k < 1 && strip.isConnected) {
      window.requestAnimationFrame(tick);
    } else {
      activePill.style.setProperty('--pselect-solid', '1');
      canvas.remove();
    }
  };
  window.requestAnimationFrame(tick);
}

/* -------------------------------------------------------------------------- */
/* 3. Subtle Grid 3D Tilt on Exam Cards                                       */
/* -------------------------------------------------------------------------- */
const TILT_SELECTOR = '.hero-exam-card, .ws-cat-card';

function initCardGridTilt(): void {
  if (!isFinePointer()) return;
  let activeCard: HTMLElement | null = null;

  document.addEventListener(
    'pointermove',
    (event) => {
      if (!isMotionAllowed()) {
        if (activeCard) {
          activeCard.style.removeProperty('--fx-tilt-tx');
          activeCard = null;
        }
        return;
      }
      const target = event.target as HTMLElement | null;
      const card = target?.closest<HTMLElement>(TILT_SELECTOR) ?? null;

      if (activeCard && activeCard !== card) {
        activeCard.classList.remove('is-grid-tilting');
        activeCard.style.removeProperty('--fx-tilt-tx');
        activeCard = null;
      }
      if (!card) return;

      const r = card.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = (event.clientX - r.left) / r.width - 0.5;
      const ny = (event.clientY - r.top) / r.height - 0.5;
      const maxDeg = card.classList.contains('hero-exam-card') ? 5.5 : 4.2;
      const rx = (-ny * maxDeg).toFixed(2);
      const ry = (nx * maxDeg).toFixed(2);
      card.classList.add('is-grid-tilting');
      card.style.setProperty(
        '--fx-tilt-tx',
        `perspective(760px) translate3d(-2px, -2px, 6px) rotateX(${rx}deg) rotateY(${ry}deg)`
      );
      activeCard = card;
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerleave',
    () => {
      if (!activeCard) return;
      activeCard.classList.remove('is-grid-tilting');
      activeCard.style.removeProperty('--fx-tilt-tx');
      activeCard = null;
    },
    { passive: true }
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Crisp Geometric Square Ripple on Click                                  */
/* -------------------------------------------------------------------------- */
const RIPPLE_SELECTOR =
  '.hero-exam-card, .ws-cat-card, .ws-mcq-opt, .ws-tfng-btn, .tn-mcq-opt, .ws-mobile-pane-btn';

function spawnSquareRipple(host: HTMLElement, clientX: number, clientY: number): void {
  if (!isMotionAllowed()) return;
  const rect = host.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const maxSize = Math.max(rect.width, rect.height) * 1.45;

  const ring = document.createElement('span');
  ring.className = 'ieafl-sq-ripple';
  ring.setAttribute('aria-hidden', 'true');
  ring.style.left = `${x.toFixed(1)}px`;
  ring.style.top = `${y.toFixed(1)}px`;
  ring.style.setProperty('--rp-size', `${Math.round(maxSize)}px`);

  if (getComputedStyle(host).position === 'static') {
    host.classList.add('ieafl-ripple-host');
  }
  host.appendChild(ring);
  ring.addEventListener('animationend', () => ring.remove(), { once: true });
  window.setTimeout(() => ring.remove(), 520);
}

function initSquareRipple(): void {
  document.addEventListener('click', (event) => {
    if (event.detail === 0) return;
    const target = event.target as HTMLElement | null;
    const host = target?.closest<HTMLElement>(RIPPLE_SELECTOR);
    if (!host) return;
    spawnSquareRipple(host, event.clientX, event.clientY);
  });
}

/* -------------------------------------------------------------------------- */
/* 5. Subtle Bend Scroll-Edge Fold on Practice Catalog Cards                  */
/* -------------------------------------------------------------------------- */
let bendRaf = 0;

function updateCatalogBend(): void {
  bendRaf = 0;
  const grid = document.querySelector<HTMLElement>('.ws-cat-grid');
  if (!grid) return;
  const cards = grid.querySelectorAll<HTMLElement>('.ws-cat-card');
  if (!isMotionAllowed()) {
    cards.forEach((c) => {
      c.style.removeProperty('--fx-bend-tx');
      c.style.removeProperty('--fx-bend-shade');
      c.style.removeProperty('--fx-bend-origin');
    });
    return;
  }

  const vh = window.innerHeight;
  const seamTop = 74;
  const seamBot = vh - 32;
  const maxAng = 18;

  cards.forEach((card) => {
    if (card.classList.contains('is-grid-tilting')) return;
    const cr = card.getBoundingClientRect();
    if (cr.bottom < 0 || cr.top > vh) return;

    if (cr.top < seamTop && cr.bottom > seamTop - cr.height) {
      const t = Math.min(1, Math.max(0, (seamTop - cr.top) / Math.max(1, cr.height)));
      card.style.setProperty('--fx-bend-origin', '50% 100%');
      card.style.setProperty('--fx-bend-tx', `perspective(1000px) rotateX(${(t * maxAng).toFixed(2)}deg)`);
      card.style.setProperty('--fx-bend-shade', (t * 0.14).toFixed(3));
    } else if (cr.bottom > seamBot && cr.top < seamBot + cr.height) {
      const t = Math.min(1, Math.max(0, (cr.bottom - seamBot) / Math.max(1, cr.height)));
      card.style.setProperty('--fx-bend-origin', '50% 0%');
      card.style.setProperty('--fx-bend-tx', `perspective(1000px) rotateX(${(-t * maxAng).toFixed(2)}deg)`);
      card.style.setProperty('--fx-bend-shade', (t * 0.14).toFixed(3));
    } else {
      card.style.removeProperty('--fx-bend-tx');
      card.style.removeProperty('--fx-bend-shade');
      card.style.removeProperty('--fx-bend-origin');
    }
  });
}

function scheduleCatalogBend(): void {
  if (bendRaf) return;
  bendRaf = window.requestAnimationFrame(updateCatalogBend);
}

/* -------------------------------------------------------------------------- */
/* 6. Spring-Damped Inertia Peel Cover for Listening Transcripts              */
/* -------------------------------------------------------------------------- */
function mountPeelOnTranscriptPane(pane: HTMLElement): void {
  if (pane.dataset.peelMounted === '1') return;
  pane.dataset.peelMounted = '1';

  const bodyWrap = pane.querySelector<HTMLElement>('.ws-transcript-peel-body');
  const cover = pane.querySelector<HTMLElement>('.ws-peel-cover');
  const canvas = pane.querySelector<HTMLCanvasElement>('.ws-peel-fx-canvas');
  const toggleBtn = pane.querySelector<HTMLButtonElement>('[data-peel-toggle]');
  if (!bodyWrap || !cover || !canvas) return;

  const key = pane.dataset.peelKey || 'default';
  let peelVal = peeledTranscriptKeys.has(key) ? 100 : 0;
  let peelTarget = peelVal;
  let peelVel = 0;
  let peelCurlVel = 0;
  let peelDrag = false;
  let raf = 0;
  let lastTs = 0;
  let samples: Array<{ t: number; v: number }> = [];

  const syncUi = (): void => {
    const open = peelVal >= 65;
    cover.style.display = peelVal >= 99.6 ? 'none' : 'flex';
    cover.style.pointerEvents = peelVal >= 99.6 ? 'none' : 'auto';
    cover.style.clipPath = peelVal <= 0.1 ? 'none' : `inset(0 ${peelVal.toFixed(2)}% 0 0)`;
    if (toggleBtn) {
      toggleBtn.textContent = open ? 'Re-seal' : 'Reveal';
      toggleBtn.setAttribute('aria-pressed', String(open));
    }
  };

  const drawFlap = (): void => {
    const rect = bodyWrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (peelVal <= 0.35 || peelVal >= 99.6) return;

    const cx = w * (1 - peelVal / 100);
    const velBoost = Math.min(34, Math.abs(peelCurlVel) * 0.085);
    const flapW = Math.min(w - cx, Math.max(20, Math.sin((peelVal / 100) * Math.PI) * 72 + 18 + velBoost));
    const shAlpha = 0.24 + Math.min(0.14, velBoost * 0.003);

    const sh = ctx.createLinearGradient(cx, 0, cx + flapW + 26, 0);
    sh.addColorStop(0, `rgba(10,10,10,${shAlpha.toFixed(3)})`);
    sh.addColorStop(1, 'rgba(10,10,10,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(cx, 0, flapW + 26, h);

    const isDark = document.documentElement.dataset.theme === 'dark';
    const fg = ctx.createLinearGradient(cx - flapW, 0, cx, 0);
    fg.addColorStop(0, isDark ? '#1a2531' : '#e6edf4');
    fg.addColorStop(0.65, isDark ? '#2a3d52' : '#ffffff');
    fg.addColorStop(1, isDark ? '#0e1620' : '#b7c7d6');
    ctx.fillStyle = fg;
    ctx.fillRect(cx - flapW, 0, flapW, h);

    ctx.strokeStyle = cssVar('--ink', '#0A0A0A');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.moveTo(cx - flapW, 0);
    ctx.lineTo(cx - flapW, h);
    ctx.stroke();
  };

  const render = (): void => {
    syncUi();
    drawFlap();
    if (peelVal >= 99.6) peeledTranscriptKeys.add(key);
    else if (peelVal <= 0.4) peeledTranscriptKeys.delete(key);
  };

  const ensureLoop = (): void => {
    if (raf) return;
    lastTs = performance.now();
    const tick = (now: number) => {
      if (!pane.isConnected) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.032, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const stiffness = peelDrag ? 540 : 195;
      const damping = peelDrag ? 38 : 19;
      const force = (peelTarget - peelVal) * stiffness;
      peelVel += (force - peelVel * damping) * dt;
      let next = peelVal + peelVel * dt;

      if (next < 0) {
        next = 0;
        peelVel = !peelDrag && peelVel < -40 ? -peelVel * 0.24 : 0;
      } else if (next > 100) {
        next = 100;
        peelVel = !peelDrag && peelVel > 40 ? -peelVel * 0.2 : 0;
      }

      peelVal = next;
      peelCurlVel += (peelVel - peelCurlVel) * 0.22;
      render();

      if (!peelDrag && Math.abs(peelTarget - peelVal) < 0.08 && Math.abs(peelVel) < 0.45 && Math.abs(peelCurlVel) < 0.8) {
        peelVal = peelTarget;
        peelVel = 0;
        peelCurlVel = 0;
        raf = 0;
        render();
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
  };

  const animateTo = (target: number, kickVel = 0): void => {
    peelDrag = false;
    peelTarget = Math.max(0, Math.min(100, target));
    if (!isMotionAllowed()) {
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
      peelVal = peelTarget;
      peelVel = 0;
      peelCurlVel = 0;
      render();
      return;
    }
    if (kickVel !== 0) peelVel = kickVel;
    ensureLoop();
  };

  const samplePointer = (clientX: number, now: number): number => {
    const r = bodyWrap.getBoundingClientRect();
    const v = Math.max(0, Math.min(100, ((r.right - clientX) / Math.max(1, r.width)) * 100));
    samples.push({ t: now, v });
    const cutoff = now - 110;
    while (samples.length > 2 && samples[0].t < cutoff) samples.shift();
    return v;
  };

  const getFlickVelocity = (): number => {
    if (samples.length < 2) return 0;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = (last.t - first.t) / 1000;
    if (dt < 0.008) return 0;
    return Math.max(-560, Math.min(560, (last.v - first.v) / dt));
  };

  const onRelease = (): void => {
    if (!peelDrag) return;
    peelDrag = false;
    const flick = getFlickVelocity();
    samples = [];
    peelVel = flick;
    const projected = peelVal + flick * 0.26;
    if (flick > 180) peelTarget = 100;
    else if (flick < -180) peelTarget = 0;
    else peelTarget = projected >= 46 ? 100 : 0;
    ensureLoop();
  };

  cover.addEventListener('pointerdown', (e) => {
    if (!isMotionAllowed()) return;
    peelDrag = true;
    samples = [];
    try {
      cover.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    peelTarget = samplePointer(e.clientX, performance.now());
    ensureLoop();
  });

  cover.addEventListener('pointermove', (e) => {
    if (!peelDrag) return;
    peelTarget = samplePointer(e.clientX, performance.now());
    ensureLoop();
  });

  cover.addEventListener('pointerup', onRelease);
  cover.addEventListener('pointercancel', onRelease);

  toggleBtn?.addEventListener('click', () => {
    if (peelVal >= 65) animateTo(0, -180);
    else animateTo(100, 180);
  });

  render();
}

function scanAndEnhance(): void {
  mountHeaderNavParticleSelect();
  document
    .querySelectorAll<HTMLElement>('.ws-cat-pills')
    .forEach(mountCatalogPillParticleSelect);
  document
    .querySelectorAll<HTMLElement>('.ws-transcript-pane[data-peel-key]')
    .forEach(mountPeelOnTranscriptPane);
  scheduleCatalogBend();
}

/* -------------------------------------------------------------------------- */
/* Public init                                                                */
/* -------------------------------------------------------------------------- */
export function initCanvasEffects(): void {
  applyPaperGrainTexture(true);
  initCardGridTilt();
  initSquareRipple();
  scanAndEnhance();

  window.addEventListener('ieafl:themechange', () => applyPaperGrainTexture(true));
  window.addEventListener('scroll', scheduleCatalogBend, { passive: true });
  window.addEventListener('resize', scheduleCatalogBend, { passive: true });
  window.addEventListener('ieafl:motionchange', () => {
    scheduleCatalogBend();
    scanAndEnhance();
  });

  let pendingScan = false;
  const observer = new MutationObserver(() => {
    if (pendingScan) return;
    pendingScan = true;
    queueMicrotask(() => {
      pendingScan = false;
      scanAndEnhance();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
