import * as THREE from 'three';

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uRes;
  uniform sampler2D uMaskTex;
  uniform float uDark;

  vec3 sampleAuroraPalette(float t, float darkMode) {
    if (darkMode > 0.5) {
      // Luminous high-contrast stops tuned against #131B26 dark navy surface
      vec3 cSky     = vec3(0.576, 0.773, 0.992); // #93C5FD
      vec3 cCobalt  = vec3(0.376, 0.647, 0.980); // #60A5FA
      vec3 cEmerald = vec3(0.204, 0.827, 0.600); // #34D399
      vec3 cRose    = vec3(0.957, 0.447, 0.714); // #F472B6

      float x = fract(t) * 4.0;
      if (x < 1.0) return mix(cSky, cCobalt, smoothstep(0.0, 1.0, x));
      if (x < 2.0) return mix(cCobalt, cEmerald, smoothstep(0.0, 1.0, x - 1.0));
      if (x < 3.0) return mix(cEmerald, cRose, smoothstep(0.0, 1.0, x - 2.0));
      return mix(cRose, cSky, smoothstep(0.0, 1.0, x - 3.0));
    }

    // Cyclic 4-stop high-contrast palette tuned against #C5E2FA light sky surface
    vec3 cIndigo  = vec3(0.055, 0.067, 0.196); // #0E1132 deep ink-indigo
    vec3 cCobalt  = vec3(0.137, 0.439, 0.910); // #2370E8 electric cobalt (--blue)
    vec3 cEmerald = vec3(0.039, 0.569, 0.478); // #0A917A rich emerald-teal
    vec3 cBerry   = vec3(0.761, 0.125, 0.384); // #C22062 deep berry-coral

    float x = fract(t) * 4.0;
    if (x < 1.0) return mix(cIndigo, cCobalt, smoothstep(0.0, 1.0, x));
    if (x < 2.0) return mix(cCobalt, cEmerald, smoothstep(0.0, 1.0, x - 1.0));
    if (x < 3.0) return mix(cEmerald, cBerry, smoothstep(0.0, 1.0, x - 2.0));
    return mix(cBerry, cIndigo, smoothstep(0.0, 1.0, x - 3.0));
  }

  void main() {
    float maskAlpha = texture2D(uMaskTex, vUv).a;
    if (maskAlpha < 0.20) {
      discard;
    }
    float edgeAlpha = smoothstep(0.20, 0.56, maskAlpha);

    float aspect = uRes.x / max(uRes.y, 1.0);
    vec2 p = vec2(vUv.x * aspect, vUv.y);

    // Smooth domain-warped liquid flow across "LEARN"
    float t = uTime * 0.55;
    vec2 q = p;
    q.x += 0.36 * sin(p.y * 2.8 + t * 1.2) + 0.18 * cos(p.x * 1.9 - t * 0.85);
    q.y += 0.28 * cos(p.x * 2.2 - t * 1.0) + 0.16 * sin(p.y * 3.1 + t * 1.35);

    // Continuous multi-band flowing gradient
    float bandPhase = q.x * 0.24 - q.y * 0.22 - t * 0.22;
    vec3 baseGrad = sampleAuroraPalette(bandPhase, uDark);

    // Traveling diagonal iridescent sheen ribbon
    float ribbonWave = 0.5 + 0.5 * sin(q.x * 2.2 - q.y * 1.7 - t * 2.1);
    float sheen = pow(ribbonWave, 3.2);
    vec3 sheenColor = mix(
      vec3(0.110, 0.720, 0.880), // crisp cyan-sky highlight
      vec3(0.950, 0.420, 0.280), // warm coral-amber glint
      0.5 + 0.5 * sin(q.x * 1.3 + t * 0.9)
    );

    vec3 finalCol = mix(baseGrad, sheenColor, sheen * 0.36);

    // Subtle vertical depth modulation so pixel glyphs stay crisp on #F3ACF0
    finalCol *= mix(0.88, 1.06, vUv.y);

    gl_FragColor = vec4(finalCol, edgeAlpha);
  }
`;

function rasterizeLearnMask(
  el: HTMLElement,
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  dpr: number
): void {
  const texW = Math.max(1, Math.round(cssWidth * dpr));
  const texH = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== texW) canvas.width = texW;
  if (canvas.height !== texH) canvas.height = texH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, texW, texH);
  ctx.scale(dpr, dpr);

  const cs = window.getComputedStyle(el);
  const fontSize = cs.fontSize || '33px';
  const fontFamily = cs.fontFamily || "'Silkscreen', monospace";
  const fontWeight = cs.fontWeight || 'normal';
  const fontStyle = cs.fontStyle || 'normal';
  const text = (el.textContent || 'LEARN').toUpperCase();

  ctx.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const parsedTracking = parseFloat(cs.letterSpacing);
  const letterSpacingPx = Number.isFinite(parsedTracking) ? parsedTracking : 0;

  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, cw) => sum + cw, 0) +
    Math.max(0, chars.length - 1) * letterSpacingPx;

  const fullMetrics = ctx.measureText(text);
  const pxSize = parseFloat(fontSize) || 33;
  const fontAscent = fullMetrics.fontBoundingBoxAscent ?? pxSize * 0.76;
  const fontDescent = fullMetrics.fontBoundingBoxDescent ?? pxSize * 0.24;

  // Match the exact browser CSS baseline using the text node's Range bounding rect
  let baselineY = (cssHeight + fontAscent - fontDescent) * 0.5;
  const elRect = el.getBoundingClientRect();
  const textNode = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE);
  if (textNode && elRect.height > 0) {
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const textRect = range.getBoundingClientRect();
    if (textRect.height > 0 && fontAscent + fontDescent > 0) {
      const scale = textRect.height / (fontAscent + fontDescent);
      baselineY = textRect.top - elRect.top + fontAscent * scale;
    }
  }

  let cursorX = Math.max(0, (cssWidth - totalWidth) * 0.5);
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, baselineY);
    cursorX += widths[i] + letterSpacingPx;
  }
  ctx.restore();
}

function attachShaderToLearnSpan(el: HTMLElement): () => void {
  if (el.querySelector('.hero-learn-shader-canvas')) {
    return () => {};
  }

  const isSoftwareGl = detectSoftwareWebGL();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      premultipliedAlpha: true,
    });
  } catch {
    return () => {};
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);

  const glCanvas = renderer.domElement;
  glCanvas.className = 'hero-learn-shader-canvas';
  glCanvas.setAttribute('aria-hidden', 'true');

  el.classList.add('hero-learn-stage');
  el.appendChild(glCanvas);

  const maskCanvas = document.createElement('canvas');
  const maskTex = new THREE.CanvasTexture(maskCanvas);
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.wrapS = THREE.ClampToEdgeWrapping;
  maskTex.wrapT = THREE.ClampToEdgeWrapping;
  maskTex.generateMipmaps = false;

  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(140, 36) },
    uMaskTex: { value: maskTex },
    uDark: { value: document.documentElement.dataset.theme === 'dark' ? 1 : 0 },
  };

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new THREE.Mesh(geometry, material);
  scene.add(quad);

  let disposed = false;
  let running = false;
  let inView = true;
  let frameId = 0;
  let lastTs = 0;
  let elapsed = 0;

  function syncMaskAndSize(): boolean {
    if (disposed) return false;
    const rect = el.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w <= 1 || h <= 1) return false;

    rasterizeLearnMask(el, maskCanvas, w, h, dpr);
    maskTex.needsUpdate = true;

    uniforms.uRes.value.set(w, h);
    renderer.setSize(w, h, false);
    return true;
  }

  function renderFrame(): void {
    if (disposed) return;
    uniforms.uTime.value = elapsed;
    renderer.render(scene, camera);
    el.classList.add('is-shader-active');
  }

  function scheduleNextFrame(cb: () => void): void {
    if (disposed) return;
    if (isSoftwareGl) {
      const gl = renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 64);
          }
        };
        frameId = window.setTimeout(poll, 5);
        return;
      }
      frameId = window.setTimeout(cb, 64);
      return;
    }
    frameId = window.requestAnimationFrame(cb);
  }

  function stopLoop(): void {
    running = false;
    if (frameId) {
      if (isSoftwareGl) window.clearTimeout(frameId);
      else window.cancelAnimationFrame(frameId);
      frameId = 0;
    }
  }

  function tick(): void {
    if (disposed || !running) return;
    const now = performance.now();
    const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000)) : 1 / 60;
    lastTs = now;
    elapsed += dt;

    renderFrame();
    if (inView && !document.hidden) {
      scheduleNextFrame(tick);
    } else {
      running = false;
      frameId = 0;
    }
  }

  function ensureRunning(): void {
    if (disposed || !inView || document.hidden || running) return;
    running = true;
    lastTs = performance.now();
    scheduleNextFrame(tick);
  }

  const onVisibilityChange = () => {
    if (document.hidden) {
      stopLoop();
    } else if (inView) {
      ensureRunning();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onThemeChange = () => {
    if (disposed) return;
    uniforms.uDark.value = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
    renderFrame();
  };
  window.addEventListener('ieafl:themechange', onThemeChange);

  let resizeRaf = 0;
  const resizeObserver = new ResizeObserver(() => {
    if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      if (disposed) return;
      if (syncMaskAndSize()) {
        renderFrame();
      }
    });
  });
  resizeObserver.observe(el);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.some((entry) => entry.isIntersecting);
      inView = visible;
      if (!visible) {
        stopLoop();
      } else {
        if (syncMaskAndSize()) renderFrame();
        ensureRunning();
      }
    },
    { threshold: 0.02 }
  );
  intersectionObserver.observe(el);

  // Wait for Silkscreen webfont so the rasterized mask matches DOM letterforms
  void (document.fonts
    ? Promise.allSettled([document.fonts.load('33px Silkscreen'), document.fonts.ready])
    : Promise.resolve()
  ).then(() => {
    if (disposed) return;
    syncMaskAndSize();
    renderFrame();
    ensureRunning();
  });

  if (syncMaskAndSize()) {
    renderFrame();
    ensureRunning();
  }

  return () => {
    disposed = true;
    stopLoop();
    if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('ieafl:themechange', onThemeChange);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    el.classList.remove('is-shader-active', 'hero-learn-stage');
    glCanvas.remove();
    geometry.dispose();
    material.dispose();
    maskTex.dispose();
    renderer.dispose();
  };
}

export function initHeroLearnShader(): () => void {
  let mountedEl: HTMLElement | null = null;
  let activeCleanup: (() => void) | null = null;

  const syncMount = (): void => {
    const el = document.querySelector<HTMLElement>('.hero-tagline-learn');
    if (el === mountedEl) return;
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
    mountedEl = el;
    if (el) {
      activeCleanup = attachShaderToLearnSpan(el);
    }
  };

  syncMount();

  const mainEl = document.getElementById('main') || document.body;
  const observer = new MutationObserver(() => {
    syncMount();
  });
  observer.observe(mainEl, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
    mountedEl = null;
  };
}
