import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'review-screenshots');
const GALLERY_PATH = path.join(ROOT, 'ui-review-gallery.html');

const BROWSER_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const IGNORED_NOISE_PATTERNS = [
  /posthog\.com/i,
  /sentry\.io/i,
  /googleapis\.com\/identitytoolkit/i,
  /securetoken\.googleapis\.com/i,
  /firestore\.googleapis\.com/i,
  /firebaseinstallations\.googleapis\.com/i,
  /accounts\.google\.com/i,
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
  /favicon\.ico/i,
  /ERR_INTERNET_DISCONNECTED/i,
  /Failed to load resource.*posthog/i,
  /Failed to load resource.*sentry/i,
  /auth\/network-request-failed/i,
];

function isNoise(text) {
  return IGNORED_NOISE_PATTERNS.some((re) => re.test(text));
}

function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `No supported Chromium browser found. Checked:\n${BROWSER_CANDIDATES.map((p) => `  - ${p}`).join('\n')}`
  );
}

/**
 * Ephemeral Vite plugin (in-memory only; never edits src/ or data/) that lets
 * the headless visual-review session enter the real workspace directly without
 * hitting the Firebase Google Sign-In gate.
 */
function reviewModeAuthPlugin() {
  return {
    name: 'ieafl-review-mode-auth',
    enforce: 'pre',
    transform(code, id) {
      const normalized = id.replace(/\\/g, '/');
      if (!normalized.endsWith('/src/main.ts')) return null;

      let out = code;
      out = out.replace(
        /const cloudState: CloudSnapshot = \{[\s\S]*?\};/,
        `const cloudState: CloudSnapshot = {
  authReady: true,
  user: {
    uid: 'visual-review-local',
    displayName: 'Visual Review',
    email: 'review@ieafl.local',
    emailVerified: true,
    isAnonymous: false,
  } as any,
  isAdmin: false,
  profile: {
    uid: 'visual-review-local',
    displayName: 'Visual Review',
    email: 'review@ieafl.local',
    targetBand: 8.0,
    examDate: '2026-06-01',
    completedRoadmapSteps: [],
  } as any,
  attempts: [],
  testBank: [],
  authError: null,
};`
      );
      out = out.replace(
        /listenAuth\(async \(user\) => \{[\s\S]*?\n\}\);/,
        `// [visual-review] Firebase auth listener bypassed in ephemeral gallery server.`
      );
      return { code: out, map: null };
    },
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function launchBrowser(browserPath, userDataDir) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--disable-gpu',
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
        try {
          proc.kill();
        } catch {}
        reject(new Error(`Timed out waiting for DevTools WebSocket URL.\nStderr:\n${stderr}`));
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
        reject(new Error(`Browser exited early with code ${code}.\nStderr:\n${stderr}`));
      }
    });
  });
}

async function getPageWsUrl(browserWsUrl) {
  const parsed = new URL(browserWsUrl);
  const listUrl = `http://${parsed.host}/json/list`;
  for (let i = 0; i < 25; i++) {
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
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket connect timeout')), 10000);
      this.ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.addEventListener('error', (ev) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${ev?.message || 'unknown'}`));
      });
    });

    this.ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) {
          entry.reject(new Error(`${entry.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
        } else {
          entry.resolve(msg.result);
        }
        return;
      }
      if (msg.method && this.listeners.has(msg.method)) {
        for (const cb of this.listeners.get(msg.method)) {
          try {
            cb(msg.params);
          } catch {}
        }
      }
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(cb);
    return () => this.listeners.get(method)?.delete(cb);
  }

  send(method, params = {}, timeoutMs = 20000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout after ${timeoutMs}ms: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res?.exceptionDetails) {
      const text =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Evaluation error';
      throw new Error(text);
    }
    return res?.result?.value;
  }

  async close() {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('CDP closed'));
    }
    this.pending.clear();
    if (this.ws && this.ws.readyState < 2) {
      this.ws.close();
      await sleep(100);
    }
  }
}

const SHOTS = [
  {
    file: '01-catalog-desktop.png',
    title: 'Exam Catalog (Desktop)',
    category: 'Catalog',
    hash: '#/workspace',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '.ws-shell, .cat-grid, .catalog-grid, #main h1',
    dismissGate: false,
    settleMs: 900,
    note: 'Full exam catalog grid, filter pills, and navigation header.',
  },
  {
    file: '02-sat-rw-split.png',
    title: 'Digital SAT R&W Split View',
    category: 'Reading',
    hash: '#/workspace/reading?exam=sat&test=sat25-rwm1',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#ws-reading-start-btn-gate, .ws-split, .ws-exam-gate',
    dismissGate: '#ws-reading-start-btn-gate',
    settleMs: 900,
    note: 'Digital SAT Reading & Writing module split layout.',
  },
  {
    file: '03-ielts-tfng-summary.png',
    title: 'IELTS Passage 1 · TFNG & Summary',
    category: 'Reading',
    hash: '#/workspace/reading?exam=ielts&test=cam17-t1-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#ws-reading-start-btn-gate, .ws-split, .ws-exam-gate',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="0"]',
    settleMs: 850,
    note: 'True/False/Not Given controls + summary completion inputs.',
  },
  {
    file: '04-ielts-passage3-mcq.png',
    title: 'IELTS Passage 3 · MCQ & TFNG',
    category: 'Reading',
    hash: '#/workspace/reading?exam=ielts&test=cam17-t1-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-reading-sec="2"]',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="2"]',
    settleMs: 800,
    note: 'Passage 3 MCQ options, completion items, and YNNG/TFNG.',
  },
  {
    file: '05-lexico-part1-mcq.png',
    title: 'NEC 2025 Lexico-Grammar Part 1',
    category: 'Lexico',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-lg',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#ws-reading-start-btn-gate, .ws-exam-gate, .ws-sec-tab',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="0"]',
    settleMs: 850,
    note: 'NEC 2025 Use of English Part 1 (Questions 26–35).',
  },
  {
    file: '06-lexico-part2-wordform.png',
    title: 'NEC 2025 Part 2 · Word Formation',
    category: 'Lexico',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-lg',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-reading-sec="1"]',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="1"]',
    settleMs: 850,
    note: 'Word formation table/bank template (Questions 36–40).',
  },
  {
    file: '07-lexico-part3-errcorr.png',
    title: 'NEC 2025 Part 3 · Error Correction',
    category: 'Lexico',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-lg',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-reading-sec="2"]',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="2"]',
    settleMs: 850,
    note: 'Error correction / line-based identification (Questions 41–45).',
  },
  {
    file: '08-reading-inline-cloze.png',
    title: 'NEC 2025 Reading Part 1 · Inline Cloze',
    category: 'Reading',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#ws-reading-start-btn-gate, .ws-exam-gate, .ws-sec-tab',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="0"]',
    settleMs: 850,
    note: 'Open/inline cloze passage template (Questions 46–55).',
  },
  {
    file: '09-reading-tfng-summary.png',
    title: 'NEC 2025 Reading Part 2 · TFNG & Summary',
    category: 'Reading',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-reading-sec="1"]',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="1"]',
    settleMs: 850,
    note: 'TFNG control + summary completion (Questions 56–69).',
  },
  {
    file: '10-reading-gapped-text.png',
    title: 'NEC 2025 Reading Part 3 · Gapped Text',
    category: 'Reading',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-reading-sec="2"]',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="2"]',
    settleMs: 850,
    note: 'Gapped text with paragraph bank (Questions 70–75).',
  },
  {
    file: '11-reading-mcq-insertion.png',
    title: 'NEC 2025 Reading Part 4 · MCQ & Insertion [A][B][C][D]',
    category: 'Reading',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-reading-sec="3"]',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="3"]',
    settleMs: 850,
    note: 'MCQ sheet and sentence insertion prompt markers [A][B][C][D] (Questions 76–85).',
  },
  {
    file: '12-reading-multi-match.png',
    title: 'NEC 2025 Reading Part 5 · Multiple Matching',
    category: 'Reading',
    hash: '#/workspace/reading?exam=nec&test=nec25-official-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-reading-sec="4"]',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="4"]',
    settleMs: 850,
    note: 'Multiple matching statement list (Questions 86–95).',
  },
  {
    file: '13-listening-textnative-p1.png',
    title: 'NEC 2025 Listening Part 1 · textNative Tiles',
    category: 'Listening',
    hash: '#/workspace/listening?exam=nec&test=nec25-official-l',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#ws-listening-start-btn-gate, .ws-exam-gate, [data-listening-sec="0"]',
    dismissGate: '#ws-listening-start-btn-gate',
    sectionSelector: '[data-listening-sec="0"]',
    settleMs: 850,
    note: 'textNative Listening Part 1 (M/F/B tile selector).',
  },
  {
    file: '14-listening-textnative-p2.png',
    title: 'NEC 2025 Listening Part 2 · textNative Matching',
    category: 'Listening',
    hash: '#/workspace/listening?exam=nec&test=nec25-official-l',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '[data-listening-sec="1"]',
    dismissGate: '#ws-listening-start-btn-gate',
    sectionSelector: '[data-listening-sec="1"]',
    settleMs: 850,
    note: 'textNative Listening Part 2 drag/select matching bank (A–J).',
  },
  {
    file: '15-writing-source-split.png',
    title: 'NEC 2025 Writing Part 1 · sourcePassage Split',
    category: 'Writing',
    hash: '#/workspace/writing?exam=nec&test=nec25-official-w',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#ws-writing-start-btn-gate, .ws-exam-gate, [data-writing-sec="0"]',
    dismissGate: '#ws-writing-start-btn-gate',
    sectionSelector: '[data-writing-sec="0"]',
    settleMs: 850,
    note: 'Writing summary task split with read-only sourcePassage pane.',
  },
  {
    file: '16-speaking-nec.png',
    title: 'NEC Speaking Room',
    category: 'Speaking',
    hash: '#/workspace/speaking?exam=nec&test=mock-s2',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#nec-exam, .ws-shell',
    dismissGate: false,
    settleMs: 950,
    note: 'National English Competition speaking exam UI.',
  },
  {
    file: '17-review-mode-explain.png',
    title: 'Submitted Review Mode · Explain Why',
    category: 'Review',
    hash: '#/workspace/reading?exam=ielts&test=cam17-t1-read',
    viewport: { width: 1440, height: 900, mobile: false },
    waitSelector: '#ws-reading-start-btn-gate, #ws-reading-submit-top, [data-explain-why]',
    dismissGate: '#ws-reading-start-btn-gate',
    submitReading: true,
    settleMs: 950,
    note: 'Submitted reading review mode showing key pills and Explain why buttons.',
  },
  {
    file: '18-mobile-reading-390x844.png',
    title: 'Mobile Reading View (390×844)',
    category: 'Mobile',
    hash: '#/workspace/reading?exam=ielts&test=cam17-t1-read',
    viewport: { width: 390, height: 844, mobile: true },
    waitSelector: '#ws-reading-start-btn-gate, .ws-split, .ws-exam-gate',
    dismissGate: '#ws-reading-start-btn-gate',
    sectionSelector: '[data-reading-sec="0"]',
    settleMs: 900,
    note: 'Responsive mobile viewport (390×844) checking overflow and tab panes.',
  },
];

async function waitForSelector(cdp, selector, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const found = await cdp.eval(
        `Boolean(document.querySelector(${JSON.stringify(selector)}))`
      );
      if (found) return true;
    } catch {}
    await sleep(150);
  }
  return false;
}

async function waitForFontsAndRaf(cdp) {
  try {
    await cdp.eval(
      `Promise.race([
        (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve())
          .then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))),
        new Promise(r => setTimeout(r, 1500))
      ])`
    );
  } catch {}
}

async function clickIfPresent(cdp, selector) {
  try {
    return await cdp.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.click();
      return true;
    })()`);
  } catch {
    return false;
  }
}

async function submitReadingForReview(cdp) {
  // Click Submit & Score button, then confirm if a dialog button appears.
  const clicked = await cdp.eval(`(() => {
    const top = document.querySelector('#ws-reading-submit-top') || document.querySelector('#ws-reading-submit-btn');
    if (!top) return false;
    top.click();
    return true;
  })()`);
  if (!clicked) return false;
  await sleep(350);
  // Some flows auto-confirm or show a confirm button inside a modal.
  await cdp.eval(`(() => {
    const confirm = document.querySelector('#ws-confirm-submit-btn, [data-confirm-submit]');
    if (confirm) confirm.click();
  })()`);
  await waitForSelector(cdp, '[data-explain-why], .ws-review-banner, .ws-review-bar, .is-submitted', 4000);
  // Scroll gently so Explain why buttons are visible in the viewport.
  await cdp.eval(`(() => {
    const explain = document.querySelector('[data-explain-why]');
    if (explain) explain.scrollIntoView({ behavior: 'instant', block: 'center' });
  })()`);
  return true;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateGalleryHtml(results, capturedAt) {
  const total = results.length;
  const cleanCount = results.filter((r) => r.errors.length === 0).length;
  const errorCount = total - cleanCount;
  const categories = ['All', 'Catalog', 'Reading', 'Lexico', 'Listening', 'Writing', 'Speaking', 'Review', 'Mobile'];

  const serializedResults = JSON.stringify(results).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IEAFL Visual Review Gallery</title>
<style>
  :root {
    --bg: #080d14;
    --bg-grid: rgba(133, 186, 255, 0.055);
    --surface: #0f1722;
    --surface-2: #152030;
    --border: #2a3c54;
    --border-bright: #4e6f96;
    --text: #e6f0fb;
    --muted: #93acc6;
    --sodium: #c5e2fa;
    --cobalt: #4c9aff;
    --ok: #3cd49b;
    --ok-bg: rgba(60, 212, 155, 0.14);
    --err: #ff6b6b;
    --err-bg: rgba(255, 107, 107, 0.14);
    --flag: #ffbe4f;
    --flag-bg: rgba(255, 190, 79, 0.16);
    --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --sans: "Inter", "Segoe UI", system-ui, sans-serif;
  }
  * { box-sizing: border-box; border-radius: 0; }
  html, body {
    margin: 0;
    padding: 0;
    background-color: var(--bg);
    background-image:
      linear-gradient(to right, var(--bg-grid) 1px, transparent 1px),
      linear-gradient(to bottom, var(--bg-grid) 1px, transparent 1px);
    background-size: 32px 32px;
    color: var(--text);
    font-family: var(--sans);
    line-height: 1.45;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 30;
    background: rgba(8, 13, 20, 0.94);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--border);
    padding: 16px 24px;
  }
  .header-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .title-block h1 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--sodium);
  }
  .title-block p {
    margin: 2px 0 0;
    font-family: var(--mono);
    font-size: 12px;
    color: var(--muted);
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    font-family: var(--mono);
    font-size: 12px;
  }
  .stat {
    padding: 6px 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
  }
  .stat strong { color: var(--sodium); }
  .stat.is-ok strong { color: var(--ok); }
  .stat.is-err strong { color: var(--err); }
  .stat.is-flag strong { color: var(--flag); }

  .toolbar {
    margin-top: 14px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  button {
    font: inherit;
    color: var(--text);
    background: var(--surface);
    border: 1px solid var(--border);
    padding: 6px 11px;
    font-family: var(--mono);
    font-size: 12px;
    cursor: pointer;
    transition: background 120ms ease, border-color 120ms ease;
  }
  button:hover {
    background: var(--surface-2);
    border-color: var(--border-bright);
  }
  button.is-active {
    background: var(--sodium);
    color: #08101a;
    border-color: var(--sodium);
    font-weight: 700;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .copy-btn {
    border-color: var(--flag);
    color: var(--flag);
    background: var(--flag-bg);
    font-weight: 600;
  }
  .copy-btn:hover {
    background: rgba(255, 190, 79, 0.25);
    border-color: var(--flag);
  }

  main {
    padding: 24px;
    max-width: 1720px;
    margin: 0 auto;
  }
  .gallery-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
  }
  .gallery-grid.is-single {
    grid-template-columns: minmax(0, 1fr);
    max-width: 1280px;
    margin: 0 auto;
  }
  @media (max-width: 960px) {
    .gallery-grid { grid-template-columns: minmax(0, 1fr); }
  }

  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .card.status-pass { border-color: var(--ok); }
  .card.status-flag { border-color: var(--flag); box-shadow: inset 0 0 0 1px rgba(255, 190, 79, 0.35); }
  .card-head {
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .card-title-wrap { min-width: 0; }
  .card-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
    margin-bottom: 4px;
  }
  .cat-pill {
    padding: 2px 6px;
    border: 1px solid var(--border-bright);
    color: var(--sodium);
    text-transform: uppercase;
  }
  .card-title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
  }
  .card-route {
    margin: 3px 0 0;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
    word-break: break-all;
  }
  .badge {
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 700;
    padding: 4px 8px;
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .badge.ok { color: var(--ok); border-color: var(--ok); background: var(--ok-bg); }
  .badge.err { color: var(--err); border-color: var(--err); background: var(--err-bg); }

  .shot-wrap {
    position: relative;
    background: #05080d;
    border-bottom: 1px solid var(--border);
    cursor: zoom-in;
    overflow: hidden;
  }
  .shot-wrap img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 560px;
    object-fit: contain;
    background: #05080d;
  }
  .gallery-grid.is-single .shot-wrap img {
    max-height: none;
  }
  .shot-missing {
    padding: 48px 20px;
    text-align: center;
    color: var(--err);
    font-family: var(--mono);
    font-size: 13px;
  }
  .err-list {
    margin: 0;
    padding: 10px 14px;
    list-style: none;
    background: rgba(255, 107, 107, 0.08);
    border-bottom: 1px solid rgba(255, 107, 107, 0.35);
    font-family: var(--mono);
    font-size: 11px;
    color: #ffb8b8;
    max-height: 130px;
    overflow-y: auto;
  }
  .err-list li { margin: 2px 0; word-break: break-word; }

  .card-foot {
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .card-note {
    margin: 0;
    font-size: 12px;
    color: var(--muted);
  }
  .review-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .btn-pass.is-selected {
    background: var(--ok-bg);
    border-color: var(--ok);
    color: var(--ok);
    font-weight: 700;
  }
  .btn-flag.is-selected {
    background: var(--flag-bg);
    border-color: var(--flag);
    color: var(--flag);
    font-weight: 700;
  }
  textarea.notes-input {
    width: 100%;
    min-height: 54px;
    resize: vertical;
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 8px 10px;
    font-family: var(--mono);
    font-size: 12px;
  }
  textarea.notes-input:focus {
    outline: none;
    border-color: var(--cobalt);
  }

  /* Lightbox */
  .lightbox {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: rgba(4, 7, 12, 0.96);
    display: none;
    flex-direction: column;
  }
  .lightbox.is-open { display: flex; }
  .lb-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 20px;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
    font-family: var(--mono);
    font-size: 12px;
  }
  .lb-stage {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
    overflow: auto;
  }
  .lb-stage img {
    max-width: 100%;
    max-height: calc(100vh - 96px);
    object-fit: contain;
    border: 1px solid var(--border);
    background: #000;
  }
  .empty-state {
    grid-column: 1 / -1;
    padding: 40px;
    text-align: center;
    border: 1px dashed var(--border-bright);
    color: var(--muted);
    font-family: var(--mono);
  }
</style>
</head>
<body>
<header>
  <div class="header-top">
    <div class="title-block">
      <h1>IEAFL Visual Review Gallery</h1>
      <p>Captured ${escapeHtml(capturedAt)} · Dark Blueprint Mode · review-screenshots/</p>
    </div>
    <div class="stats">
      <span class="stat">Screens: <strong id="stat-total">${total}</strong></span>
      <span class="stat is-ok">Clean: <strong id="stat-clean">${cleanCount}</strong></span>
      <span class="stat is-err">Errors: <strong id="stat-errors">${errorCount}</strong></span>
      <span class="stat is-flag">Flagged: <strong id="stat-flagged">0</strong></span>
    </div>
  </div>
  <div class="toolbar">
    <div class="filters" id="filter-pills">
      ${categories.map((c, idx) => `<button type="button" data-cat="${escapeHtml(c)}" class="${idx === 0 ? 'is-active' : ''}">${escapeHtml(c)}</button>`).join('')}
    </div>
    <div class="actions">
      <button type="button" id="layout-2col" class="is-active">2-Col Grid</button>
      <button type="button" id="layout-1col">1-Col Full</button>
      <button type="button" id="copy-flagged" class="copy-btn">Copy Flagged Notes (Markdown)</button>
    </div>
  </div>
</header>

<main>
  <div class="gallery-grid" id="gallery-grid"></div>
</main>

<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Screenshot Zoom Viewer">
  <div class="lb-bar">
    <span id="lb-caption">Screenshot</span>
    <div style="display:flex;gap:8px;">
      <button type="button" id="lb-prev">← Prev</button>
      <button type="button" id="lb-next">Next →</button>
      <button type="button" id="lb-close">Esc · Close</button>
    </div>
  </div>
  <div class="lb-stage">
    <img id="lb-img" src="" alt="">
  </div>
</div>

<script>
const SHOTS = ${serializedResults};
const STORAGE_KEY = 'ieafl.visualReview.state.v1';

let state = {};
try {
  state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
} catch {
  state = {};
}

let activeCategory = 'All';
let layoutMode = '2col';
let visibleList = [...SHOTS];
let lbIndex = -1;

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
  updateFlaggedCount();
}

function getCardState(file) {
  return state[file] || { status: '', note: '' };
}

function setCardStatus(file, nextStatus) {
  const cur = getCardState(file);
  const status = cur.status === nextStatus ? '' : nextStatus;
  state[file] = { ...cur, status };
  saveState();
  renderGrid();
}

function setCardNote(file, note) {
  const cur = getCardState(file);
  state[file] = { ...cur, note };
  saveState();
}

function updateFlaggedCount() {
  const count = SHOTS.filter((s) => getCardState(s.file).status === 'flag').length;
  document.getElementById('stat-flagged').textContent = String(count);
}

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderGrid() {
  const grid = document.getElementById('gallery-grid');
  grid.classList.toggle('is-single', layoutMode === '1col');
  visibleList = activeCategory === 'All'
    ? SHOTS
    : SHOTS.filter((s) => s.category === activeCategory);

  if (!visibleList.length) {
    grid.innerHTML = '<div class="empty-state">No screenshots in this category.</div>';
    return;
  }

  grid.innerHTML = visibleList.map((shot, idx) => {
    const st = getCardState(shot.file);
    const hasErr = shot.errors.length > 0;
    const statusCls = st.status === 'pass' ? 'status-pass' : st.status === 'flag' ? 'status-flag' : '';
    const errListHtml = hasErr
      ? '<ul class="err-list">' + shot.errors.map((e) => '<li>• ' + esc(e) + '</li>').join('') + '</ul>'
      : '';
    const imgHtml = shot.saved
      ? '<img src="review-screenshots/' + encodeURIComponent(shot.file) + '" alt="' + esc(shot.title) + '" loading="lazy">'
      : '<div class="shot-missing">Screenshot failed to capture</div>';
    return (
      '<article class="card ' + statusCls + '" data-file="' + esc(shot.file) + '">' +
        '<div class="card-head">' +
          '<div class="card-title-wrap">' +
            '<div class="card-meta">' +
              '<span class="cat-pill">' + esc(shot.category) + '</span>' +
              '<span>' + esc(shot.viewportLabel) + '</span>' +
              '<span>' + esc(shot.file) + '</span>' +
            '</div>' +
            '<h2 class="card-title">' + esc(shot.title) + '</h2>' +
            '<p class="card-route">' + esc(shot.hash) + '</p>' +
          '</div>' +
          '<span class="badge ' + (hasErr ? 'err' : 'ok') + '">' +
            (hasErr ? esc(shot.errors.length + ' error' + (shot.errors.length === 1 ? '' : 's')) : '0 errors') +
          '</span>' +
        '</div>' +
        '<div class="shot-wrap" data-zoom-idx="' + idx + '">' + imgHtml + '</div>' +
        errListHtml +
        '<div class="card-foot">' +
          '<p class="card-note">' + esc(shot.note) + '</p>' +
          '<div class="review-row">' +
            '<button type="button" class="btn-pass ' + (st.status === 'pass' ? 'is-selected' : '') + '" data-action="pass" data-file="' + esc(shot.file) + '">✓ Pass</button>' +
            '<button type="button" class="btn-flag ' + (st.status === 'flag' ? 'is-selected' : '') + '" data-action="flag" data-file="' + esc(shot.file) + '">⚑ Flag</button>' +
          '</div>' +
          '<textarea class="notes-input" placeholder="Notes / visual issues to fix…" data-note-file="' + esc(shot.file) + '">' + esc(st.note) + '</textarea>' +
        '</div>' +
      '</article>'
    );
  }).join('');

  grid.querySelectorAll('[data-action="pass"]').forEach((btn) => {
    btn.addEventListener('click', () => setCardStatus(btn.dataset.file, 'pass'));
  });
  grid.querySelectorAll('[data-action="flag"]').forEach((btn) => {
    btn.addEventListener('click', () => setCardStatus(btn.dataset.file, 'flag'));
  });
  grid.querySelectorAll('[data-note-file]').forEach((ta) => {
    ta.addEventListener('input', () => setCardNote(ta.dataset.noteFile, ta.value));
  });
  grid.querySelectorAll('[data-zoom-idx]').forEach((el) => {
    el.addEventListener('click', () => openLightbox(Number(el.dataset.zoomIdx)));
  });
}

function openLightbox(idx) {
  if (!visibleList.length) return;
  lbIndex = (idx + visibleList.length) % visibleList.length;
  const shot = visibleList[lbIndex];
  const img = document.getElementById('lb-img');
  img.src = 'review-screenshots/' + encodeURIComponent(shot.file);
  img.alt = shot.title;
  document.getElementById('lb-caption').textContent =
    '[' + (lbIndex + 1) + '/' + visibleList.length + '] ' + shot.title + ' · ' + shot.file + ' (' + shot.viewportLabel + ')';
  document.getElementById('lightbox').classList.add('is-open');
}

function closeLightbox() {
  document.getElementById('lightbox').classList.remove('is-open');
  lbIndex = -1;
}

document.getElementById('lb-close').addEventListener('click', closeLightbox);
document.getElementById('lb-prev').addEventListener('click', () => openLightbox(lbIndex - 1));
document.getElementById('lb-next').addEventListener('click', () => openLightbox(lbIndex + 1));
document.getElementById('lightbox').addEventListener('click', (e) => {
  if (e.target.id === 'lightbox' || e.target.classList.contains('lb-stage')) closeLightbox();
});
window.addEventListener('keydown', (e) => {
  if (lbIndex < 0) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowRight') openLightbox(lbIndex + 1);
  if (e.key === 'ArrowLeft') openLightbox(lbIndex - 1);
});

document.querySelectorAll('#filter-pills button').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeCategory = btn.dataset.cat;
    document.querySelectorAll('#filter-pills button').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderGrid();
  });
});

document.getElementById('layout-2col').addEventListener('click', () => {
  layoutMode = '2col';
  document.getElementById('layout-2col').classList.add('is-active');
  document.getElementById('layout-1col').classList.remove('is-active');
  renderGrid();
});
document.getElementById('layout-1col').addEventListener('click', () => {
  layoutMode = '1col';
  document.getElementById('layout-1col').classList.add('is-active');
  document.getElementById('layout-2col').classList.remove('is-active');
  renderGrid();
});

document.getElementById('copy-flagged').addEventListener('click', async () => {
  const flagged = SHOTS.filter((s) => getCardState(s.file).status === 'flag');
  const lines = flagged.length
    ? [
        '## Flagged Visual Review Notes',
        '',
        ...flagged.map((s) => {
          const note = (getCardState(s.file).note || '').trim() || '(no note added)';
          const errSuffix = s.errors.length ? ' — Browser errors: ' + s.errors.length : '';
          return '- **' + s.title + '** (\`' + s.file + '\`, \`' + s.hash + '\`)' + errSuffix + ': ' + note;
        }),
      ]
    : ['No screenshots are currently flagged.'];
  const md = lines.join('\\n');
  const btn = document.getElementById('copy-flagged');
  try {
    await navigator.clipboard.writeText(md);
    btn.textContent = 'Copied ' + flagged.length + ' Flagged!';
    setTimeout(() => { btn.textContent = 'Copy Flagged Notes (Markdown)'; }, 1800);
  } catch {
    prompt('Copy Markdown below:', md);
  }
});

updateFlaggedCount();
renderGrid();
</script>
</body>
</html>
`;
}

async function run() {
  const browserPath = findBrowser();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tempProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ieafl-review-chrome-'));

  let srv = null;
  let chromeProc = null;
  let cdp = null;

  try {
    console.log(`[gallery] Starting ephemeral Vite dev server…`);
    srv = await createServer({
      root: ROOT,
      plugins: [reviewModeAuthPlugin()],
      server: { port: 0, strictPort: false, hmr: false },
      logLevel: 'warn',
    });
    await srv.listen();
    const addr = srv.httpServer?.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Could not determine bound Vite port.');
    }
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    console.log(`[gallery] Vite listening at ${baseUrl}`);

    console.log(`[gallery] Launching headless browser: ${browserPath}`);
    const launched = await launchBrowser(browserPath, tempProfileDir);
    chromeProc = launched.proc;

    const pageWsUrl = await getPageWsUrl(launched.browserWsUrl);
    cdp = new CdpClient(pageWsUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    let currentErrors = [];
    const recordError = (msg) => {
      const clean = String(msg || '').trim();
      if (!clean || isNoise(clean)) return;
      if (!currentErrors.includes(clean)) currentErrors.push(clean);
    };

    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type !== 'error') return;
      const text = (params.args || [])
        .map((a) => a.value ?? a.description ?? '')
        .filter(Boolean)
        .join(' ');
      recordError(`[console.error] ${text}`);
    });

    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc =
        params.exceptionDetails?.exception?.description ||
        params.exceptionDetails?.text ||
        'Unhandled exception';
      recordError(`[exception] ${desc}`);
    });

    cdp.on('Network.responseReceived', (params) => {
      const status = params.response?.status ?? 0;
      const url = params.response?.url ?? '';
      if (status >= 400) {
        recordError(`[HTTP ${status}] ${url}`);
      }
    });

    const results = [];
    let lastLoadedHash = '';

    for (const shot of SHOTS) {
      currentErrors = [];
      const { width, height, mobile } = shot.viewport;
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: mobile ? 2 : 1,
        mobile,
      });

      const targetUrl = `${baseUrl}/${shot.hash}`;
      const isSameHash = lastLoadedHash === shot.hash;

      if (!isSameHash) {
        const isInitialLoad = lastLoadedHash === '';
        if (isInitialLoad) {
          let loadResolve;
          const loadDone = new Promise((r) => { loadResolve = r; });
          const offLoad = cdp.on('Page.loadEventFired', () => loadResolve());
          try {
            await cdp.send('Page.navigate', { url: targetUrl });
            await Promise.race([loadDone, sleep(8000)]);
          } finally {
            offLoad();
          }
        } else {
          await cdp.send('Page.navigate', { url: targetUrl });
          await sleep(250);
        }
        lastLoadedHash = shot.hash;
      }

      if (shot.waitSelector) {
        await waitForSelector(cdp, shot.waitSelector, 8000);
      }
      if (shot.dismissGate) {
        await clickIfPresent(cdp, shot.dismissGate);
        await sleep(300);
      }
      if (shot.sectionSelector) {
        const clicked = await clickIfPresent(cdp, shot.sectionSelector);
        if (clicked) await sleep(350);
      }
      if (shot.submitReading) {
        await submitReadingForReview(cdp);
      }

      await waitForFontsAndRaf(cdp);
      await sleep(shot.settleMs ?? 800);

      let saved = false;
      try {
        const cap = await cdp.send('Page.captureScreenshot', { format: 'png' }, 25000);
        if (cap?.data) {
          fs.writeFileSync(path.join(OUT_DIR, shot.file), Buffer.from(cap.data, 'base64'));
          saved = true;
        }
      } catch (err) {
        recordError(`[capture] ${err.message}`);
      }

      const statusText = currentErrors.length === 0 ? '0 errors' : `${currentErrors.length} error(s)`;
      console.log(`[gallery] ${saved ? 'OK' : 'FAIL'} ${shot.file} (${statusText})`);

      results.push({
        file: shot.file,
        title: shot.title,
        category: shot.category,
        hash: shot.hash,
        viewportLabel: `${width}×${height}${mobile ? ' mobile' : ''}`,
        note: shot.note,
        saved,
        errors: [...currentErrors],
      });
    }

    const html = generateGalleryHtml(results, new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC');
    fs.writeFileSync(GALLERY_PATH, html, 'utf8');

    const cleanCount = results.filter((r) => r.errors.length === 0).length;
    console.log(
      `\n[gallery] Done! Captured ${results.filter((r) => r.saved).length}/${results.length} screenshots (${cleanCount} clean).`
    );
    console.log(`[gallery] Review page: ${GALLERY_PATH}`);
  } finally {
    if (cdp) {
      try { await cdp.close(); } catch {}
    }
    if (chromeProc && !chromeProc.killed) {
      try { chromeProc.kill(); } catch {}
      if (process.platform === 'win32' && chromeProc.pid) {
        try {
          spawn('taskkill', ['/pid', String(chromeProc.pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true,
          });
        } catch {}
      }
    }
    if (srv) {
      try { await srv.close(); } catch {}
    }
    await sleep(300);
    try {
      fs.rmSync(tempProfileDir, { recursive: true, force: true });
    } catch {}
  }
}

run().catch((err) => {
  console.error('[gallery] Fatal error:', err);
  process.exitCode = 1;
});
