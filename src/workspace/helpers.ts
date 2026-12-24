/**
 * Pure formatting, audio cues, SVG icons, and reusable UI helper functions
 * extracted from `src/workspace.ts`.
 */
import type { WorkspaceTab } from './types';

export function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function fmtDateShort(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function googleMarkSvg(): string {
  return `<svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" style="flex-shrink:0;">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33A9 9 0 0 0 9 18z"/>
    <path fill="#FBBC05" d="M3.97 10.71A5.41 5.41 0 0 1 3.69 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3.01-2.33z"/>
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/>
  </svg>`;
}

export function pixelIcon(kind: WorkspaceTab): string {
  const colorMap: Record<WorkspaceTab, string> = {
    catalog: '#2370E8',
    reading: '#D873B3',
    listening: '#2BA676',
    writing: '#A98BF7',
    speaking: '#2370E8',
    progress: '#22C98A',
  };
  const maps: Record<WorkspaceTab, string[]> = {
    catalog: ['11111011111','12221012221','12221012221','12221012221','11111011111','00000000000','11111011111','12221012221','12221012221','12221012221','11111011111'],
    reading: ['11111011111','12221012221','12121012121','12221012221','12121012121','12221012221','12121012121','12221012221','11111111111','00001210000','00001110000'],
    listening: ['00011111000','00122222100','01210001210','12100000121','12100000121','11100000111','12100000121','12100000121','12100000121','01100000110','00000000000'],
    writing: ['00000001110','00000012211','00000122121','00001221210','00012212100','00122121000','01221210000','01212100000','01121000000','01110000000','11111111111'],
    speaking: ['00011111000','00122222100','00121212100','00122222100','00122222100','00011111000','01000100010','00111111100','00000100000','00011111000','00000000000'],
    progress: ['00000000111','00000000121','00000111121','00000121121','00111121121','00121121121','00121121121','11121121121','12121121121','12121121121','11111111111'],
  };
  let rects = '';
  const rows = maps[kind];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '0') continue;
      const fill = ch === '1' ? '#0A0A0A' : colorMap[kind];
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
    }
  }
  return `<svg width="16" height="16" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true" style="display:block;flex-shrink:0;">${rects}</svg>`;
}

export function iconRewind5Svg(): string {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M7.5 4L3.5 8l4 4"/><path d="M12.5 4L8.5 8l4 4"/></svg>`;
}

export function iconForward5Svg(): string {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M3.5 4l4 4-4 4"/><path d="M8.5 4l4 4-4 4"/></svg>`;
}

export function iconPlaySvg(): string {
  return `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.5 3.2v9.6L12.5 8z"/></svg>`;
}

export function iconPauseSvg(): string {
  return `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="4" y="3.2" width="2.8" height="9.6"/><rect x="9.2" y="3.2" width="2.8" height="9.6"/></svg>`;
}

export function iconRetrySvg(): string {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.5L13 6"/><path d="M13 2.5V6H9.5"/></svg>`;
}

export function playBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 660;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {
    // Ignore audio context block
  }
}

export function playCheckInBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.12);
    });
  } catch {
    // Ignore audio context block
  }
}

export function playAutoPauseBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [659.25, 440];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.065, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.15);
    });
  } catch {
    // Ignore audio context block
  }
}

export function playStageClearChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.055, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.17);
    });
  } catch {
    // ignore blocked audio context
  }
}

export function simplifyGateSource(source: string, title: string): string {
  const s = source.trim();
  if (/^SAT\b/i.test(s)) return s;
  if (/^(?:CB\s+IELTS|Cambridge)/i.test(s)) return s;
  return title || s;
}

export function renderGradePending(skill: 'writing' | 'speaking'): string {
  return `<span class="ws-grade-pending t-micro" role="status"><span class="ws-grade-dot" aria-hidden="true"></span>Scoring ${skill} with AI…</span>`;
}

export function renderGradeBadge(source: 'ai' | 'local' | undefined, error?: string, btnAttr?: string): string {
  if (source === 'ai') return `<span class="ws-grade-badge is-ai t-micro">AI graded</span>`;
  return `<span class="ws-grade-badge is-local t-micro" title="${esc(error || 'Estimated locally')}">Local estimate</span>${btnAttr ? `<button type="button" class="btn-outline btn-sm t-micro" ${btnAttr}>Retry AI</button>` : ''}`;
}

export function paragraphLabel(value: string): string {
  return value.trim().replace(/^paragraph\s+/i, '').toUpperCase();
}

export function renderReviewExplanation(explanation: string): string {
  if (!explanation?.trim()) return '';
  return `<details class="ws-explain-details"><summary>Explanation</summary><div class="ws-explain-body">${esc(explanation)}</div></details>`;
}

export function renderQuestionDockActions(
  skill: 'reading' | 'listening',
  answered: number,
  total: number,
  submitted: boolean,
  paused: boolean,
  correct: number,
  savingAttempt: boolean
): string {
  return `<div class="ws-bottom-dock-actions">
    <button type="button" class="chip-toggle t-micro" data-dock-step="-1">← Prev</button>
    <button type="button" class="chip-toggle t-micro" data-dock-step="1">Next →</button>
    <span class="t-micro tnum" ${skill === 'listening' ? 'data-listen-total-count' : 'data-reading-dock-count'}>${answered}/${total} answered</span>
    ${submitted
      ? `<button type="button" class="chip-toggle t-micro" ${skill === 'reading' ? 'data-review-next-wrong' : 'data-listen-next-wrong'} ${correct === total ? 'disabled' : ''}>Next Mistake →</button>`
      : `<button type="button" class="btn-primary btn-sm t-small" data-dock-submit ${savingAttempt || paused ? 'disabled' : ''}><span>Submit</span></button>`}
  </div>`;
}
