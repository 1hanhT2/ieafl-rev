/**
 * Pure UI chrome renderers (clock forms, pause/start buttons, start gates,
 * pause overlays, highlight swatches & exam tools menu) extracted from `src/workspace.ts`.
 */
import { esc, fmtClock, simplifyGateSource } from './helpers';
import type { HighlightColor, TimedSectionKey } from './types';

export const CLOCK_STYLES = ['digital', 'analog', 'hourglass'] as const;
export type ClockStyle = (typeof CLOCK_STYLES)[number];
export const CLOCK_STYLE_STORAGE_KEY = 'ieafl.clockStyle';

export function renderClockMarkup(seconds: number, totalSeconds: number, clockStyle: ClockStyle): string {
  const safeSec = Math.max(0, seconds);
  const safeTotal = Math.max(1, totalSeconds);
  if (clockStyle === 'analog') {
    const secDeg = ((60 - (safeSec % 60)) % 60) * 6;
    const minDeg = Math.min(360, ((safeTotal - safeSec) / Math.max(60, safeTotal)) * 360);
    return `<svg class="ws-clock-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" stroke="currentColor" stroke-width="2"/>
      <rect x="11.2" y="3.5" width="1.6" height="2" fill="currentColor"/>
      <rect x="18.5" y="11.2" width="2" height="1.6" fill="currentColor"/>
      <rect x="11.2" y="18.5" width="1.6" height="2" fill="currentColor"/>
      <rect x="3.5" y="11.2" width="2" height="1.6" fill="currentColor"/>
      <line class="ws-clock-hand-min" x1="12" y1="12" x2="12" y2="7" stroke="currentColor" stroke-width="2" stroke-linecap="square" style="transform:rotate(${minDeg.toFixed(1)}deg)"/>
      <line class="ws-clock-hand-sec" x1="12" y1="12" x2="12" y2="5" stroke="var(--blue)" stroke-width="1.5" stroke-linecap="square" style="transform:rotate(${secDeg}deg)"/>
      <rect x="11" y="11" width="2" height="2" fill="currentColor"/>
    </svg>`;
  }
  if (clockStyle === 'hourglass') {
    const ratio = Math.max(0, Math.min(1, safeSec / safeTotal));
    const topY = 11 - ratio * 6.5;
    const topHalfW = 0.8 + ratio * 4.7;
    const botRatio = 1 - ratio;
    const botY = 20 - botRatio * 6.2;
    const botHalfW = 5.5 - botRatio * 1.2;
    return `<svg class="ws-clock-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 3h14M5 21h14" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>
      <path d="M6.5 4v3.2L12 12l5.5-4.8V4M6.5 20v-3.2L12 12l5.5 4.8V20" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter"/>
      ${ratio > 0.01 ? `<polygon points="${(12 - topHalfW).toFixed(1)},${topY.toFixed(1)} ${(12 + topHalfW).toFixed(1)},${topY.toFixed(1)} 12,11.2" fill="var(--blue)"/>` : ''}
      ${botRatio > 0.01 ? `<polygon points="12,${botY.toFixed(1)} ${(12 + botHalfW).toFixed(1)},19.6 ${(12 - botHalfW).toFixed(1)},19.6" fill="var(--blue)"/>` : ''}
      <line class="ws-sand-stream" x1="12" y1="12.2" x2="12" y2="19" stroke="var(--blue)" stroke-width="1.4"/>
    </svg>`;
  }
  return fmtClock(safeSec);
}

export function renderClockButton(
  id: string,
  seconds: number,
  totalSeconds: number,
  paused: boolean,
  clockStyle: ClockStyle
): string {
  const emptyCls = seconds <= 0 ? ' is-empty' : '';
  const pausedCls = paused ? ' is-paused' : '';
  return `<button type="button" class="ws-clock-btn t-lead tnum${pausedCls}${emptyCls}" id="${id}" data-cycle-clock data-clock-total="${totalSeconds}" data-clock-style="${clockStyle}" title="${fmtClock(seconds)} · Click to switch clock form (${clockStyle})" aria-label="Timer ${fmtClock(seconds)} — click to switch clock form">${renderClockMarkup(seconds, totalSeconds, clockStyle)}</button>`;
}

export function renderHighlightSwatches(
  selectionPopover: boolean,
  activeColor: HighlightColor,
  colors: readonly HighlightColor[] = ['yellow', 'mint', 'blue']
): string {
  return colors
    .map((color) => {
      const label = color[0].toUpperCase() + color.slice(1);
      const active = color === activeColor;
      return `<button type="button" class="ws-hl-swatch-btn ws-hl-swatch hl-${color}${active && !selectionPopover ? ' is-active' : ''}" data-hl-swatch="${color}" aria-label="${label}" title="${label}" ${selectionPopover ? '' : `aria-pressed="${active}"`} ${color === 'blue' ? 'style="background-color:#b9ddff"' : ''}>${label[0]}</button>`;
    })
    .join('');
}

export function renderExamToolsMenu(opts: {
  includeReadingTools: boolean;
  examToolsOpen: boolean;
  readingTextSize: string;
  readingHighlightColor: HighlightColor;
  inactivityAutoPauseEnabled: boolean;
  sizes?: readonly string[];
}): string {
  const sizes = opts.sizes ?? ['sm', 'md', 'lg'];
  return `<div class="ws-tools-anchor">
    <button type="button" class="ws-tools-btn${opts.examToolsOpen ? ' is-open' : ''}" data-exam-tools-toggle aria-expanded="${opts.examToolsOpen}" aria-controls="ws-exam-tools">Tools ▾</button>
    <div class="ws-tools-popover${opts.examToolsOpen ? ' is-open' : ''}" id="ws-exam-tools"${opts.examToolsOpen ? '' : ' inert'}>
      ${opts.includeReadingTools ? `
        <div class="ws-tools-row">
          <span class="ws-tools-label">Text Size</span>
          <div class="ws-size-group" role="group" aria-label="Text size">
            ${sizes.map((size, index) => `<button type="button" class="ws-size-btn${size === opts.readingTextSize ? ' is-active' : ''}" data-reading-text-size="${size}" aria-pressed="${size === opts.readingTextSize}">${'SML'[index]}</button>`).join('')}
          </div>
        </div>
        <div class="ws-tools-row">
          <span class="ws-tools-label">Highlight</span>
          <div class="ws-hl-swatch-group" role="group" aria-label="Highlight color">${renderHighlightSwatches(false, opts.readingHighlightColor)}</div>
          <button type="button" class="ws-hl-clear-btn" data-hl-clear>Clear Highlights</button>
        </div>` : ''}
      <div class="ws-tools-row">
        <span class="ws-tools-label">Idle Auto-Pause</span>
        <button type="button" class="ws-idle-toggle${opts.inactivityAutoPauseEnabled ? ' is-on' : ''}" data-toggle-idle-autopause aria-label="Idle Auto-Pause" aria-pressed="${opts.inactivityAutoPauseEnabled}" title="Optional 45s check-in &amp; 75s auto-pause when idle">${opts.inactivityAutoPauseEnabled ? 'On' : 'Off'}</button>
      </div>
    </div>
  </div>`;
}

export function renderGlobalPauseBtn(id: string, paused: boolean, label: string): string {
  const actionLabel = paused ? `Resume ${label}` : `Pause ${label}`;
  const iconSvg = paused
    ? `<svg class="ws-pixel-pause-icon" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="0" width="1" height="9" fill="currentColor"/><rect x="2" y="1" width="1" height="7" fill="currentColor"/><rect x="3" y="1" width="1" height="7" fill="currentColor"/><rect x="4" y="2" width="1" height="5" fill="currentColor"/><rect x="5" y="2" width="1" height="5" fill="currentColor"/><rect x="6" y="3" width="1" height="3" fill="currentColor"/><rect x="7" y="4" width="1" height="1" fill="currentColor"/></svg>`
    : `<svg class="ws-pixel-pause-icon" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="1" width="2" height="7" fill="currentColor"/><rect x="5" y="1" width="2" height="7" fill="currentColor"/></svg>`;
  return `<button type="button" class="ws-pixel-pause-btn ws-pause-btn${paused ? ' is-paused' : ''}" id="${id}" aria-pressed="${paused ? 'true' : 'false'}" aria-label="${esc(actionLabel)}" title="${esc(actionLabel)}">${iconSvg}</button>`;
}

export function renderGlobalStartBtn(id: string, label: string, showText = false): string {
  const actionLabel = `Start ${label}`;
  const playSvg = `<svg class="ws-pixel-pause-icon" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="0" width="1" height="9" fill="currentColor"/><rect x="2" y="1" width="1" height="7" fill="currentColor"/><rect x="3" y="1" width="1" height="7" fill="currentColor"/><rect x="4" y="2" width="1" height="5" fill="currentColor"/><rect x="5" y="2" width="1" height="5" fill="currentColor"/><rect x="6" y="3" width="1" height="3" fill="currentColor"/><rect x="7" y="4" width="1" height="1" fill="currentColor"/></svg>`;
  return `<button type="button" class="ws-pixel-pause-btn${showText ? ' ws-pixel-start-btn t-micro' : ''}" id="${id}" aria-label="${esc(actionLabel)}" title="${esc(actionLabel)}">${playSvg}${showText ? '<span>Start</span>' : ''}</button>`;
}

export function renderSectionStartGate(opts: {
  section: TimedSectionKey;
  source: string;
  title: string;
  summary?: string;
  meta: string[];
}): string {
  const eyebrow = simplifyGateSource(opts.source, opts.title);
  return `
    <div class="ws-exam-gate">
      <div class="ws-exam-gate-card">
        ${eyebrow ? `<p class="t-micro fw-600" style="color:var(--cobalt);">${esc(eyebrow)}</p>` : ''}
        <h2 class="t-h2"${eyebrow ? ' style="margin-top:6px;"' : ''}>${esc(opts.title)}</h2>
        ${opts.summary ? `<p class="t-small" style="margin-top:8px;opacity:0.86;">${esc(opts.summary)}</p>` : ''}
        <div class="ws-exam-gate-meta t-micro tnum">
          ${opts.meta.map((m) => `<span>${esc(m)}</span>`).join('<span aria-hidden="true">·</span>')}
        </div>
        <div class="ws-exam-gate-footer">
          ${renderGlobalStartBtn(`ws-${opts.section}-start-btn-gate`, opts.section, true)}
        </div>
      </div>
    </div>
  `;
}

export function renderSectionPauseOverlay(
  section: TimedSectionKey,
  label: string,
  _timeLeft: number,
  _reason: string
): string {
  return `
    <div class="ws-pause-overlay" role="dialog" aria-label="${esc(label)} paused">
      <div class="ws-pause-card">
        <p class="t-micro fw-600" style="color:var(--sodium);">TIME FROZEN</p>
        <h3 class="t-h2" style="color:#FFFFFF;margin-top:4px;">${esc(label)} Paused</h3>
        <div style="margin-top:14px;display:flex;gap:8px;justify-content:center;">
          <button type="button" class="btn-primary btn-sm t-small" id="ws-${section}-resume-btn"><span>Resume</span></button>
        </div>
      </div>
    </div>
  `;
}
