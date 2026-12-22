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
const OUT_MP4 = path.join(OUT_DIR, 'speaking-examiner-loop.mp4');
const OUT_WEBM = path.join(OUT_DIR, 'speaking-examiner-loop.webm');
const OUT_POSTER = path.join(OUT_DIR, 'speaking-vrm-model.png');

const WIDTH = 960;
const HEIGHT = 600;
const FPS = 24;
const DURATION_SEC = 11.5;
const TOTAL_FRAMES = Math.round(FPS * DURATION_SEC);
const POSTER_FRAME = Math.round(0.9 * FPS);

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
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-unsafe-swiftshader',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-sync',
      '--disable-extensions',
      '--disable-dev-shm-usage',
      '--mute-audio',
      '--remote-debugging-port=0',
      `--window-size=${WIDTH},${HEIGHT}`,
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

const HARNESS_HTML = `<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${WIDTH}, height=${HEIGHT}, initial-scale=1" />
  <title>Record Speaking Examiner</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: ${WIDTH}px;
      height: ${HEIGHT}px;
      overflow: hidden;
      background: #F5EBF5;
      font-family: "Inter Tight", system-ui, -apple-system, "Segoe UI", sans-serif;
    }
    #stage {
      width: ${WIDTH}px;
      height: ${HEIGHT}px;
      position: fixed;
      inset: 0;
    }
    #caption {
      position: fixed;
      left: 32px;
      right: 32px;
      bottom: 18px;
      text-align: center;
      pointer-events: none;
      font-family: "Inter Tight", system-ui, -apple-system, "Segoe UI", sans-serif;
      font-size: 18px;
      font-weight: 600;
      line-height: 1.35;
      letter-spacing: -0.01em;
      color: #FFFFFF;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85), 0 0 14px rgba(0, 0, 0, 0.55);
      opacity: 0;
      transition: opacity 160ms ease;
    }
    #caption.is-visible {
      opacity: 1;
    }
    #caption .spk {
      font-weight: 700;
      opacity: 0.92;
      margin-right: 4px;
    }
  </style>
</head>
<body>
  <div id="stage"></div>
  <div id="caption" aria-live="off"></div>
  <script type="module">
    import { createExaminer3DController } from '/src/examiner3d.ts';

    const stage = document.getElementById('stage');
    const captionEl = document.getElementById('caption');
    const controller = createExaminer3DController();
    controller.mount(stage);
    controller.setDemeanor('expressive');
    controller.setCameraPreset('front');

    const ready = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Avatar load timeout')), 30000);
      const unsub = controller.onStatusChange((st) => {
        if (st.state === 'ready') {
          clearTimeout(timeout);
          unsub();
          controller.setDemeanor('expressive');
          setTimeout(() => resolve({ label: st.label, format: st.format }), 700);
        } else if (st.state === 'error') {
          clearTimeout(timeout);
          unsub();
          reject(new Error(st.error || 'Avatar failed to load'));
        }
      });
    });

    function setCaption(speaker, text) {
      if (!text) {
        captionEl.classList.remove('is-visible');
        captionEl.textContent = '';
        return;
      }
      captionEl.innerHTML = '';
      const spk = document.createElement('span');
      spk.className = 'spk';
      spk.textContent = speaker + ':';
      captionEl.appendChild(spk);
      captionEl.appendChild(document.createTextNode(' ' + text));
      captionEl.classList.add('is-visible');
    }

    let lastBeat = -1;
    let confusedFired = false;
    let impressedFired = false;
    let checkinFired = false;
    let greetingFired = false;

    function applyTimeline(sec) {
      // Beat 1: 0.0–2.5s — Warm greeting & question
      if (sec < 2.5) {
        if (lastBeat !== 1) {
          lastBeat = 1;
          controller.clearConfusion();
          controller.setMood('speaking');
          controller.setSpeechToneFromText('Tell me about a hobby you enjoy in your free time.');
          if (!greetingFired) {
            greetingFired = true;
            controller.triggerReaction('greeting', { durationSec: 2.4 });
          }
          setCaption('Examiner', 'Tell me about a hobby you enjoy in your free time.');
        }
        const env = sec < 0.15 ? sec / 0.15 : sec > 2.25 ? Math.max(0, (2.5 - sec) / 0.25) : 1;
        const rms = env * (0.28 + 0.18 * Math.abs(Math.sin(sec * 9.5)) + 0.08 * Math.sin(sec * 17.0));
        controller.setAudioLevels(Math.max(0, Math.min(0.65, rms)), 0);
        return;
      }

      // Beat 2: 2.5–5.2s — Attentive listening -> Impressed lightbulb
      if (sec < 5.2) {
        if (lastBeat !== 2) {
          lastBeat = 2;
          controller.clearConfusion();
          controller.setMood('listening');
          setCaption('You', 'I love restoring vintage film cameras on weekends.');
        }
        if (sec >= 3.9 && !impressedFired) {
          impressedFired = true;
          controller.triggerReaction('impressed', { intensity: 1.0, durationSec: 2.5 });
        }
        // Brief pause around 3.6–3.9s to trigger a natural phrase-end acknowledgment nod
        const pauseDip = sec >= 3.55 && sec <= 3.95 ? 0 : 1;
        const sRms = pauseDip * (0.18 + 0.16 * Math.abs(Math.sin(sec * 8.2)));
        controller.setAudioLevels(0, sRms);
        return;
      }

      // Beat 3: 5.2–7.8s — Off-topic confusion
      if (sec < 7.8) {
        if (lastBeat !== 3) {
          lastBeat = 3;
          controller.setMood('listening');
          setCaption('You', 'Uh... purple refrigerator Tuesday?');
        }
        if (sec >= 5.35 && !confusedFired) {
          confusedFired = true;
          controller.setConfusion(0.95, { source: 'speech', holdSec: 3.0 });
        }
        const sRms = 0.16 + 0.14 * Math.abs(Math.sin(sec * 6.8));
        controller.setAudioLevels(0, sRms);
        return;
      }

      // Beat 4: 7.8–9.4s — Silent pause -> Thoughtful waiting (no caption)
      if (sec < 9.4) {
        if (lastBeat !== 4) {
          lastBeat = 4;
          controller.clearConfusion();
          controller.setMood('thinking');
          setCaption('', '');
        }
        controller.setAudioLevels(0, 0);
        return;
      }

      // Beat 5: 9.4–11.5s — Warm check-in
      if (lastBeat !== 5) {
        lastBeat = 5;
        controller.clearConfusion();
        controller.setMood('speaking');
        controller.setSpeechToneFromText('Hey, are you there? Take your time.');
        if (!checkinFired) {
          checkinFired = true;
          controller.triggerReaction('encouraging', { durationSec: 2.2 });
        }
        setCaption('Examiner', 'Hey, are you there? Take your time.');
      }
      const tail = sec > 11.1 ? Math.max(0, (11.5 - sec) / 0.4) : 1;
      const rms = tail * (0.26 + 0.16 * Math.abs(Math.sin(sec * 8.8)));
      controller.setAudioLevels(Math.max(0, Math.min(0.6, rms)), 0);
    }

    window.__REC = { ready, applyTimeline };
  </script>
</body>
</html>`;

async function main() {
  const browserPath = findBrowser();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ieafl-rec-profile-'));
  const framesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ieafl-rec-frames-'));

  let server;
  let browserProc;
  let cdp;

  try {
    console.log('[record] Starting ephemeral Vite server…');
    server = await createServer({
      root: ROOT,
      logLevel: 'error',
      server: {
        port: 0,
        host: '127.0.0.1',
        hmr: false,
      },
      plugins: [
        {
          name: 'record-examiner-harness',
          configureServer(srv) {
            srv.middlewares.use((req, res, next) => {
              const urlPath = (req.url || '').split('?')[0];
              if (urlPath === '/__record_examiner.html') {
                srv
                  .transformIndexHtml(urlPath, HARNESS_HTML)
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
    console.log(`[record] Vite ready at ${baseUrl}`);

    console.log(`[record] Launching headless browser: ${browserPath}`);
    const launched = await launchBrowser(browserPath, userDataDir);
    browserProc = launched.proc;
    const pageWsUrl = await getPageWsUrl(launched.browserWsUrl);
    cdp = new CdpClient(pageWsUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });

    console.log('[record] Loading harness & VRM avatar…');
    await cdp.send('Page.navigate', { url: `${baseUrl}/__record_examiner.html` });

    const loadRes = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(async () => {
          const deadline = Date.now() + 20000;
          while (!window.__REC) {
            if (Date.now() > deadline) throw new Error('Timed out waiting for window.__REC');
            await new Promise((r) => setTimeout(r, 100));
          }
          return await window.__REC.ready;
        })()`,
        awaitPromise: true,
        returnByValue: true,
      },
      60000
    );
    if (loadRes.exceptionDetails) {
      throw new Error(`Harness failed: ${JSON.stringify(loadRes.exceptionDetails)}`);
    }
    console.log('[record] Avatar ready:', JSON.stringify(loadRes.result?.value));

    console.log(`[record] Capturing ${TOTAL_FRAMES} frames (${DURATION_SEC}s @ ${FPS} fps)…`);
    const frameIntervalMs = 1000 / FPS;
    const startWall = performance.now();

    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const targetSec = i / FPS;
      const evalRes = await cdp.send('Runtime.evaluate', {
        expression: `window.__REC.applyTimeline(${targetSec.toFixed(4)})`,
        returnByValue: false,
      });
      if (evalRes.exceptionDetails) {
        throw new Error(`Timeline error at ${targetSec}s: ${JSON.stringify(evalRes.exceptionDetails)}`);
      }

      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, 30000);
      const buf = Buffer.from(shot.data, 'base64');
      const framePath = path.join(framesDir, `frame_${String(i).padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, buf);

      if (i === POSTER_FRAME) {
        fs.writeFileSync(OUT_POSTER, buf);
        console.log(`[record] Saved poster frame #${i} (${targetSec.toFixed(2)}s) -> ${OUT_POSTER}`);
      }

      if ((i + 1) % 48 === 0 || i === TOTAL_FRAMES - 1) {
        const elapsed = ((performance.now() - startWall) / 1000).toFixed(1);
        console.log(`[record]   ${i + 1}/${TOTAL_FRAMES} frames (${elapsed}s wall)`);
      }

      // Pace gently when faster than real time
      const idealElapsed = (i + 1) * frameIntervalMs;
      const actualElapsed = performance.now() - startWall;
      if (idealElapsed > actualElapsed + 2) {
        await sleep(Math.min(idealElapsed - actualElapsed, frameIntervalMs));
      }
    }

    const inputPattern = path.join(framesDir, 'frame_%04d.png');

    console.log('[record] Encoding MP4…');
    const mp4Res = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-framerate', String(FPS),
        '-i', inputPattern,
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

    console.log('[record] Encoding WebM…');
    const webmRes = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-framerate', String(FPS),
        '-i', inputPattern,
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

    const mp4Size = (fs.statSync(OUT_MP4).size / 1024).toFixed(1);
    const webmSize = (fs.statSync(OUT_WEBM).size / 1024).toFixed(1);
    const posterSize = (fs.statSync(OUT_POSTER).size / 1024).toFixed(1);
    console.log(`[record] Done! MP4=${mp4Size} KB · WebM=${webmSize} KB · Poster=${posterSize} KB`);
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
  console.error('[record] Failed:', err);
  process.exit(1);
});
