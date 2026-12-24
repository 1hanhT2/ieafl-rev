import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'landing');

const OUT_CATALOG_LIGHT = path.join(OUT_DIR, 'exam-catalog.png');
const OUT_CATALOG_DARK = path.join(OUT_DIR, 'exam-catalog-dark.png');
const OUT_MODAL = path.join(OUT_DIR, 'exam-detail-modal.png');
const OUT_MP4 = path.join(OUT_DIR, 'exam-catalog-loop.mp4');
const OUT_WEBM = path.join(OUT_DIR, 'exam-catalog-loop.webm');

const FPS = 20;
const DURATION_SEC = 4.5;
const TOTAL_FRAMES = Math.round(FPS * DURATION_SEC);

const BROWSER_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  for (const p of BROWSER_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Chrome or Edge binary.');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function launchBrowser(browserPath, userDataDir) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-sync',
      '--disable-extensions',
      '--disable-dev-shm-usage',
      '--mute-audio',
      '--remote-debugging-port=0',
      '--window-size=1440,900',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ];

    const proc = spawn(browserPath, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });

    let stderr = '';
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { proc.kill(); } catch {}
        reject(new Error(`Timed out waiting for DevTools URL.\n${stderr}`));
      }
    }, 15000);

    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
      stderr += chunk;
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match && !settled) {
        settled = true;
        clearTimeout(timeout);
        resolve({ proc, browserWsUrl: match[1] });
      }
    });

    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(err);
      }
    });

    proc.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error(`Browser exited early (${code}).\n${stderr}`));
      }
    });
  });
}

async function getPageWsUrl(browserWsUrl) {
  const parsed = new URL(browserWsUrl);
  const listUrl = `http://${parsed.host}/json/list`;
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(listUrl);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(150);
  }
  throw new Error(`Could not find page target via ${listUrl}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP connect timeout')), 10000);
      this.ws.addEventListener('open', () => { clearTimeout(timer); resolve(); });
      this.ws.addEventListener('error', (ev) => {
        clearTimeout(timer);
        reject(new Error(`CDP error: ${ev?.message || 'unknown'}`));
      });
    });

    this.ws.addEventListener('message', (event) => {
      let msg;
      try { msg = JSON.parse(String(event.data)); } catch { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) {
          entry.reject(new Error(`${entry.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
        } else {
          entry.resolve(msg.result);
        }
      }
    });
  }

  send(method, params = {}, timeoutMs = 30000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { method, resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.ws?.close(); } catch {}
  }
}

function buildHarnessHtml() {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const headMatch = indexHtml.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  const headInner = headMatch ? headMatch[1] : '';
  const fontLinks = [...headInner.matchAll(/<link[^>]+fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi)].map((m) => m[0]).join('\n');
  const styleBlocks = [...headInner.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map((m) => m[0]).join('\n');

  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Capture Catalog Media</title>
  ${fontLinks}
  ${styleBlocks}
  <style>
    html, body {
      margin: 0;
      padding: 0;
    }
    body {
      padding-top: var(--header-h);
      background-color: var(--bg);
      color: var(--fg);
      overflow-x: hidden;
    }
    .cap-logo-word {
      font-family: "Inter Tight", "Helvetica Neue", Helvetica, Arial, sans-serif;
      font-size: 1.55rem;
      font-weight: 600;
      letter-spacing: 0.14em;
      line-height: 1;
      color: var(--ink);
    }
    #cap-badge {
      position: fixed;
      top: 10px;
      left: 16px;
      z-index: 9999;
      display: none;
      align-items: center;
      gap: 7px;
      padding: 8px 14px;
      background: #1D5CD6;
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      border: 2px solid #0A0A0A;
      box-shadow: 3px 3px 0 #0A0A0A;
      pointer-events: none;
    }
    #cap-badge.is-visible {
      display: inline-flex;
    }
    #cap-cursor {
      position: fixed;
      left: 0;
      top: 0;
      width: 24px;
      height: 24px;
      z-index: 10000;
      display: none;
      pointer-events: none;
      transform: translate(-3px, -2px);
      filter: drop-shadow(1px 2px 2px rgba(0, 0, 0, 0.35));
    }
    #cap-cursor.is-visible {
      display: block;
    }
    #cap-cursor.is-clicking {
      transform: translate(-3px, -2px) scale(0.86);
    }
    .cap-hover-ring {
      outline: 3px solid #1D5CD6 !important;
      outline-offset: -3px !important;
      box-shadow: 0 0 0 2px rgba(29, 92, 214, 0.25) !important;
    }
  </style>
</head>
<body data-surface="paper">
  <header class="site-header" role="banner" data-surface="paper" id="site-header">
    <div class="grid header-grid">
      <a class="logo-link" href="#/" aria-label="ieafl">
        <span class="cap-logo-word">IEAFL</span>
      </a>
      <nav class="main-nav" aria-label="Main" id="header-nav"></nav>
      <div class="header-actions-desktop">
        <button type="button" class="btn-text t-micro u-anim" id="auth-btn-desktop">
          <span class="auth-pixel-g" aria-hidden="true"><svg viewBox="0 0 10 10" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="0" width="6" height="1" fill="#EA4335"/><rect x="1" y="1" width="8" height="1" fill="#EA4335"/><rect x="2" y="2" width="1" height="1" fill="#EA4335"/><rect x="7" y="2" width="2" height="1" fill="#EA4335"/><rect x="0" y="2" width="2" height="5" fill="#FBBC05"/><rect x="0" y="7" width="3" height="1" fill="#34A853"/><rect x="1" y="8" width="6" height="1" fill="#34A853"/><rect x="2" y="9" width="5" height="1" fill="#34A853"/><rect x="5" y="4" width="5" height="2" fill="#4285F4"/><rect x="8" y="6" width="2" height="1" fill="#4285F4"/><rect x="7" y="7" width="3" height="1" fill="#4285F4"/><rect x="7" y="8" width="2" height="1" fill="#4285F4"/><rect x="7" y="9" width="1" height="1" fill="#4285F4"/></svg></span>
          <span class="auth-user-label">Google Sign-In</span>
        </button>
      </div>
    </div>
  </header>

  <main id="main" tabindex="-1"></main>

  <div id="cap-badge" aria-hidden="true">78 REAL PAST PAPERS</div>
  <svg id="cap-cursor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 2l16 11-7 1.5L15 21l-3 1.2-3-6.4L4 19V2z" fill="#0A0A0A" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>

  <script type="module">
    import { createWorkspaceController } from '/src/workspace.ts';

    const mockSnap = {
      authReady: true,
      user: {
        uid: 'capture-demo',
        displayName: 'Alex',
        email: 'alex@example.com',
      },
      isAdmin: false,
      profile: {
        uid: 'capture-demo',
        displayName: 'Alex',
        targetBand: 8.0,
        examDate: '2027-02-09',
        completedRoadmapSteps: [],
      },
      attempts: [],
      testBank: [],
      authError: null,
    };

    const main = document.getElementById('main');
    const badgeEl = document.getElementById('cap-badge');
    const cursorEl = document.getElementById('cap-cursor');
    const controller = createWorkspaceController(() => mockSnap, () => {});

    const ready = (async () => {
      await controller.mount(main, 'catalog');
      const deadline = Date.now() + 15000;
      while (!document.querySelector('[data-cat-open-exam="exam-cam17-t1"]')) {
        if (Date.now() > deadline) throw new Error('Catalog cards did not render');
        await new Promise((r) => setTimeout(r, 50));
      }
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return {
        allCount: document.querySelector('.ws-cat-pill.is-active .tnum')?.textContent || '',
        firstCardTitle: document.querySelector('[data-cat-open-exam="exam-cam17-t1"]')?.textContent?.trim() || '',
      };
    })();

    window.__CAT_CAPTURE = {
      ready,
      setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        document.body.setAttribute('data-surface', 'paper');
        const hdr = document.getElementById('site-header');
        if (hdr) hdr.setAttribute('data-surface', 'paper');
      },
      scrollToControls() {
        const hdr = document.getElementById('site-header');
        if (hdr) hdr.style.display = 'none';
        document.body.style.paddingTop = '0px';
        const el = document.querySelector('.ws-cat-controls');
        if (el) {
          const y = el.getBoundingClientRect().top + window.scrollY - 14;
          window.scrollTo(0, Math.max(0, y));
        }
      },
      scrollTop() {
        const hdr = document.getElementById('site-header');
        if (hdr) hdr.style.display = '';
        document.body.style.paddingTop = '';
        window.scrollTo(0, 0);
      },
      openModal(examId = 'exam-cam17-t1') {
        const card = document.querySelector(\`[data-cat-open-exam="\${examId}"]\`);
        if (card) card.click();
      },
      closeModal() {
        const closeBtn = document.querySelector('#ws-exam-modal-close');
        if (closeBtn) closeBtn.click();
      },
      getModalRect() {
        const panel = document.querySelector('#ws-exam-modal-backdrop > .ws-modal-dialog, #ws-exam-modal-backdrop .ws-modal-dialog');
        if (!panel) return null;
        const r = panel.getBoundingClientRect();
        return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: r.width, height: r.height };
      },
      getCardCenter(examId = 'exam-cam17-t1') {
        const card = document.querySelector(\`[data-cat-open-exam="\${examId}"]\`);
        if (!card) return { x: 200, y: 300 };
        const r = card.getBoundingClientRect();
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.48 };
      },
      getSearchCenter() {
        const el = document.querySelector('.ws-cat-controls input');
        if (!el) return { x: 180, y: 170 };
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width * 0.35, y: r.top + r.height * 0.55 };
      },
      setCardHover(examId, on) {
        const card = document.querySelector(\`[data-cat-open-exam="\${examId}"]\`);
        if (card) card.classList.toggle('cap-hover-ring', Boolean(on));
      },
      showBadge(visible) {
        badgeEl.classList.toggle('is-visible', Boolean(visible));
      },
      moveCursor(x, y, visible = true, clicking = false) {
        cursorEl.classList.toggle('is-visible', Boolean(visible));
        cursorEl.classList.toggle('is-clicking', Boolean(clicking));
        cursorEl.style.left = x + 'px';
        cursorEl.style.top = y + 'px';
      },
    };
  </script>
</body>
</html>`;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

async function waitRaf(cdp) {
  await cdp.send('Runtime.evaluate', {
    expression: 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))',
    awaitPromise: true,
  });
}

async function main() {
  const browserPath = findBrowser();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ieafl-cat-profile-'));
  const framesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ieafl-cat-frames-'));
  const harnessHtml = buildHarnessHtml();

  let server;
  let browserProc;
  let cdp;

  try {
    console.log('[capture] Starting ephemeral Vite server…');
    server = await createServer({
      root: ROOT,
      logLevel: 'error',
      server: { port: 0, host: '127.0.0.1', hmr: false },
      plugins: [
        {
          name: 'capture-catalog-harness',
          configureServer(srv) {
            srv.middlewares.use((req, res, next) => {
              const urlPath = (req.url || '').split('?')[0];
              if (urlPath === '/__capture_catalog.html') {
                srv
                  .transformIndexHtml(urlPath, harnessHtml)
                  .then((html) => {
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'text/html; charset=utf-8');
                    res.end(html);
                  })
                  .catch(next);
                return;
              }
              next();
            });
          },
        },
      ],
    });
    await server.listen();
    const addr = server.httpServer.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    console.log(`[capture] Vite ready at ${baseUrl}`);

    const launched = await launchBrowser(browserPath, userDataDir);
    browserProc = launched.proc;
    const pageWsUrl = await getPageWsUrl(launched.browserWsUrl);
    cdp = new CdpClient(pageWsUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 824,
      deviceScaleFactor: 2,
      mobile: false,
    });

    await cdp.send('Page.navigate', { url: `${baseUrl}/__capture_catalog.html` });
    const readyRes = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(async () => {
          const deadline = Date.now() + 20000;
          while (!window.__CAT_CAPTURE) {
            if (Date.now() > deadline) throw new Error('Timed out waiting for __CAT_CAPTURE');
            await new Promise((r) => setTimeout(r, 50));
          }
          return await window.__CAT_CAPTURE.ready;
        })()`,
        awaitPromise: true,
        returnByValue: true,
      },
      60000
    );
    if (readyRes.exceptionDetails) {
      throw new Error(`Harness failed: ${JSON.stringify(readyRes.exceptionDetails)}`);
    }
    console.log('[capture] Catalog ready:', JSON.stringify(readyRes.result?.value));

    // 1. Desktop Light Screenshot (exam-catalog.png)
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__CAT_CAPTURE.setTheme("light"); window.__CAT_CAPTURE.scrollTop(); window.__CAT_CAPTURE.showBadge(false); window.__CAT_CAPTURE.moveCursor(0,0,false,false);',
    });
    await waitRaf(cdp);
    const lightShot = await cdp.send('Page.captureScreenshot', { format: 'png' }, 30000);
    fs.writeFileSync(OUT_CATALOG_LIGHT, Buffer.from(lightShot.data, 'base64'));
    console.log(`[capture] Saved ${OUT_CATALOG_LIGHT}`);

    // 2. Dark Mobile/Narrow Portrait Screenshot (exam-catalog-dark.png)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 463,
      height: 500,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__CAT_CAPTURE.setTheme("dark"); window.__CAT_CAPTURE.scrollToControls();',
    });
    await sleep(120);
    await waitRaf(cdp);
    const darkShot = await cdp.send('Page.captureScreenshot', { format: 'png' }, 30000);
    fs.writeFileSync(OUT_CATALOG_DARK, Buffer.from(darkShot.data, 'base64'));
    console.log(`[capture] Saved ${OUT_CATALOG_DARK}`);

    // 3. Exam Detail Modal Screenshot (exam-detail-modal.png)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1120,
      height: 820,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__CAT_CAPTURE.setTheme("light"); window.__CAT_CAPTURE.scrollTop(); window.__CAT_CAPTURE.openModal("exam-cam17-t1");',
    });
    await sleep(180);
    await waitRaf(cdp);
    const modalRectRes = await cdp.send('Runtime.evaluate', {
      expression: 'window.__CAT_CAPTURE.getModalRect()',
      returnByValue: true,
    });
    const rect = modalRectRes.result?.value;
    if (!rect) throw new Error('Modal did not open for exam-cam17-t1');
    const modalShot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      clip: {
        x: Math.max(0, Math.floor(rect.x)),
        y: Math.max(0, Math.floor(rect.y)),
        width: Math.ceil(rect.width),
        height: Math.ceil(rect.height),
        scale: 1,
      },
    }, 30000);
    fs.writeFileSync(OUT_MODAL, Buffer.from(modalShot.data, 'base64'));
    console.log(`[capture] Saved ${OUT_MODAL} (${Math.ceil(rect.width)}x${Math.ceil(rect.height)} @2x)`);

    if (process.argv.includes('--only-pngs')) {
      for (const f of [OUT_CATALOG_LIGHT, OUT_CATALOG_DARK, OUT_MODAL]) {
        console.log(`[capture]   ${path.basename(f)}: ${(fs.statSync(f).size / 1024).toFixed(1)} KB`);
      }
      return;
    }

    // 4. Video loop (1280x800 rendered, scaled to 960x600 in ffmpeg for crisp text)
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__CAT_CAPTURE.closeModal();',
    });
    await sleep(180);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__CAT_CAPTURE.setTheme("light"); window.__CAT_CAPTURE.scrollTop(); window.__CAT_CAPTURE.showBadge(true);',
    });
    await waitRaf(cdp);

    const coordsRes = await cdp.send('Runtime.evaluate', {
      expression: '({ start: window.__CAT_CAPTURE.getSearchCenter(), card: window.__CAT_CAPTURE.getCardCenter("exam-cam17-t1") })',
      returnByValue: true,
    });
    const { start, card } = coordsRes.result.value;
    let modalOpened = false;

    console.log(`[capture] Capturing ${TOTAL_FRAMES} video frames (${DURATION_SEC}s @ ${FPS} fps)…`);
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const sec = i / FPS;
      let cx = start.x;
      let cy = start.y;
      let hovering = false;
      let clicking = false;

      if (sec < 0.8) {
        cx = start.x;
        cy = start.y;
      } else if (sec < 1.9) {
        const t = easeInOutCubic((sec - 0.8) / 1.1);
        cx = start.x + (card.x - start.x) * t;
        cy = start.y + (card.y - start.y) * t;
      } else if (sec < 2.25) {
        cx = card.x;
        cy = card.y;
        hovering = true;
      } else if (sec < 2.4) {
        cx = card.x;
        cy = card.y;
        hovering = true;
        clicking = true;
        if (!modalOpened) {
          modalOpened = true;
          await cdp.send('Runtime.evaluate', {
            expression: 'window.__CAT_CAPTURE.openModal("exam-cam17-t1");',
          });
          await waitRaf(cdp);
        }
      } else {
        cx = card.x;
        cy = card.y;
        hovering = true;
      }

      await cdp.send('Runtime.evaluate', {
        expression: `window.__CAT_CAPTURE.setCardHover("exam-cam17-t1", ${hovering}); window.__CAT_CAPTURE.moveCursor(${cx.toFixed(1)}, ${cy.toFixed(1)}, true, ${clicking});`,
      });
      await waitRaf(cdp);

      const frame = await cdp.send('Page.captureScreenshot', { format: 'png' }, 30000);
      fs.writeFileSync(path.join(framesDir, `frame_${String(i).padStart(4, '0')}.png`), Buffer.from(frame.data, 'base64'));
    }

    const inputPattern = path.join(framesDir, 'frame_%04d.png');

    console.log('[capture] Encoding MP4…');
    const mp4Res = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-framerate', String(FPS),
        '-i', inputPattern,
        '-vf', 'scale=960:600:flags=lanczos',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '21',
        '-preset', 'medium',
        '-movflags', '+faststart',
        '-an',
        OUT_MP4,
      ],
      { stdio: 'inherit' }
    );
    if (mp4Res.status !== 0) throw new Error(`ffmpeg MP4 failed with code ${mp4Res.status}`);

    console.log('[capture] Encoding WebM…');
    const webmRes = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-framerate', String(FPS),
        '-i', inputPattern,
        '-vf', 'scale=960:600:flags=lanczos',
        '-c:v', 'libvpx-vp9',
        '-crf', '30',
        '-b:v', '0',
        '-pix_fmt', 'yuv420p',
        '-an',
        OUT_WEBM,
      ],
      { stdio: 'inherit' }
    );
    if (webmRes.status !== 0) throw new Error(`ffmpeg WebM failed with code ${webmRes.status}`);

    for (const f of [OUT_CATALOG_LIGHT, OUT_CATALOG_DARK, OUT_MODAL, OUT_MP4, OUT_WEBM]) {
      console.log(`[capture]   ${path.basename(f)}: ${(fs.statSync(f).size / 1024).toFixed(1)} KB`);
    }
  } finally {
    cdp?.close();
    if (browserProc) {
      try { browserProc.kill(); } catch {}
    }
    if (server) {
      try { await server.close(); } catch {}
    }
    await sleep(300);
    try { fs.rmSync(framesDir, { recursive: true, force: true }); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('[capture] Failed:', err);
  process.exit(1);
});
