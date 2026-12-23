/**
 * Progress & Results dashboard view, goal carousel, exam calendar, trajectory SVG,
 * theme switch & login screen extracted from `src/workspace.ts`.
 */
import { dateLabel, monthLayout, weekdays } from '../examCalendar';
import { EXAM_CONFIGS, EXAM_ORDER, classifyAttempt, type ExamForecast, type ExamId } from '../examScoring';
import { renderAttemptHeatmap, renderBaselineChart } from '../progressCharts';
import { progressTrack } from '../progressTrack';
import { esc, fmtDateShort, googleMarkSvg } from './helpers';
import type { CloudSnapshot } from './types';

export function formatGoalCarouselValue(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function renderGoalCarousel(fc: ExamForecast): string {
  const opts = fc.config.targetOptions;
  if (!opts.length) return '';
  let idx = opts.findIndex((opt) => Math.abs(opt - fc.target) < 0.01);
  if (idx === -1) {
    idx = opts.reduce((best, opt, i) =>
      Math.abs(opt - fc.target) < Math.abs(opts[best] - fc.target) ? i : best, 0);
  }
  const prev = idx > 0 ? opts[idx - 1] : null;
  const curr = opts[idx];
  const next = idx < opts.length - 1 ? opts[idx + 1] : null;
  const minVal = opts[0];
  const maxVal = opts[opts.length - 1];
  return `<div
    class="ws-goal-carousel tnum"
    data-goal-carousel
    role="spinbutton"
    tabindex="0"
    aria-label="Goal score"
    aria-valuemin="${minVal}"
    aria-valuemax="${maxVal}"
    aria-valuenow="${curr}"
    aria-valuetext="${esc(fc.config.formatScore(curr))}"
  >
    <button type="button" class="ws-goal-step is-prev" data-goal-step="-1" aria-label="Lower goal score" ${prev === null ? 'disabled' : ''}>${prev !== null ? esc(formatGoalCarouselValue(prev)) : ''}</button>
    <span class="ws-goal-current" data-goal-current aria-live="polite">${esc(formatGoalCarouselValue(curr))}</span>
    <button type="button" class="ws-goal-step is-next" data-goal-step="1" aria-label="Raise goal score" ${next === null ? 'disabled' : ''}>${next !== null ? esc(formatGoalCarouselValue(next)) : ''}</button>
  </div>`;
}

export function renderExamCalendar(fc: ExamForecast): string {
  const exam = new Date(`${fc.examDate}T00:00:00`);
  const goalCarousel = renderGoalCarousel(fc);
  if (Number.isNaN(exam.getTime())) {
    return `<div class="ws-exam-date">
      <div>
        <span class="t-small">No exam date set</span>
        <button type="button" class="btn-text t-micro u-anim" data-change-exam-date>Set date</button>
      </div>
      ${goalCarousel}
    </div>`;
  }
  const { offset, count } = monthLayout(exam);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sameMonth = today.getMonth() === exam.getMonth() && today.getFullYear() === exam.getFullYear();
  const countdown = exam < today ? 'Exam date passed' : fc.daysLeft === 0 ? 'Today'
    : fc.daysLeft === 1 ? 'Tomorrow' : `${fc.daysLeft} days remaining`;
  const days = Array.from({ length: count }, (_, i) => {
    const day = i + 1;
    const classes = [day === exam.getDate() ? 'is-exam' : '', sameMonth && day === today.getDate() ? 'is-today' : ''];
    return `<span class="${classes.join(' ')}" ${i === 0 ? `style="grid-column:${offset + 1}"` : ''}>${day}</span>`;
  });
  return `<div class="ws-exam-date">
    <div>
      <span class="t-micro">Exam Date</span>
      <time class="t-lead tnum" datetime="${esc(fc.examDate)}">${dateLabel(fc.examDate)}</time>
      <span class="t-micro tnum">${countdown}</span>
      <button type="button" class="btn-text t-micro u-anim" data-change-exam-date>Change date</button>
    </div>
    ${goalCarousel}
    <div class="ws-exam-month tnum" aria-hidden="true">
      ${weekdays.map(d => `<b>${d[0]}</b>`).join('')}
      ${days.join('')}
    </div>
  </div>`;
}

export function renderTrajectorySvg(fc: ExamForecast) {
  const cfg = fc.config;
  const W = 520;
  const H = 190;
  const padL = 48;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const belowRange = fc.target < cfg.chartMin || fc.weeks.some(w => w.val < cfg.chartMin);
  const minV = belowRange ? (cfg.id === 'sat' ? 400 : 0) : cfg.chartMin;
  const maxV = cfg.chartMax;
  const ticks = belowRange ? Array.from({ length: 5 }, (_, i) => minV + i * (maxV - minV) / 4) : cfg.chartTicks;
  const yFor = (v: number) => padT + ((maxV - Math.max(minV, Math.min(maxV, v))) / Math.max(1, maxV - minV)) * (H - padT - padB);
  const xFor = (i: number) => padL + (i / Math.max(1, fc.weeks.length - 1)) * (W - padL - padR);

  const targetY = Math.round(yFor(fc.target));
  let gridLines = "";
  ticks.forEach(tick => {
    const y = Math.round(yFor(tick));
    gridLines += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(197,226,250,0.18)" stroke-width="1"/>`;
    gridLines += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#C5E2FA" font-weight="600">${esc(cfg.formatShort(tick))}</text>`;
  });

  if (!fc.hasData || fc.currentScore === null || fc.projectedScore === null) {
    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" shape-rendering="crispEdges" role="img" aria-label="Target trajectory awaiting baseline attempt">
        ${gridLines}
        <line x1="${padL}" y1="${targetY}" x2="${W - padR}" y2="${targetY}" stroke="#C5E2FA" stroke-width="2" stroke-dasharray="6 4"/>
        <text x="${W - padR}" y="${Math.max(14, targetY - 6)}" text-anchor="end" font-size="10" fill="#C5E2FA" font-weight="700">GOAL ${esc(cfg.formatShort(fc.target))}</text>
        <rect x="${padL + 24}" y="${Math.round(H / 2 - 18)}" width="${W - padL - padR - 48}" height="36" fill="#0b1118" stroke="rgba(197,226,250,0.45)" stroke-width="1"/>
        <text x="${Math.round((padL + W - padR) / 2)}" y="${Math.round(H / 2 + 4)}" text-anchor="middle" font-size="11" font-weight="600" fill="#FFFFFF">Complete your first mock to plot a ${esc(cfg.scaleRangeLabel)} curve</text>
      </svg>
    `;
  }

  const pts = fc.weeks.map((w, i) => ({ x: Math.round(xFor(i)), y: Math.round(yFor(w.val)), ...w }));
  const polyPoints = pts.map(p => `${p.x},${p.y}`).join(" ");
  const areaPoints = `${pts[0].x},${H - padB} ${polyPoints} ${pts[pts.length - 1].x},${H - padB}`;

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" shape-rendering="crispEdges" role="img" aria-label="Monthly trajectory from ${esc(cfg.formatScore(fc.currentScore))} to projected ${esc(cfg.formatScore(fc.projectedScore))}">
      ${gridLines}
      <polygon points="${areaPoints}" fill="rgba(43, 166, 118, 0.22)"/>
      <line x1="${padL}" y1="${targetY}" x2="${W - padR}" y2="${targetY}" stroke="#C5E2FA" stroke-width="2" stroke-dasharray="6 4"/>
      <text x="${W / 2}" y="${Math.max(14, targetY - 6)}" text-anchor="middle" font-size="10" fill="#C5E2FA" font-weight="700">GOAL ${esc(cfg.formatShort(fc.target))}</text>
      <polyline points="${polyPoints}" fill="none" stroke="#22C98A" stroke-width="3"/>
      ${pts.map((p, idx) => `
        <rect x="${p.x - 5}" y="${p.y - 5}" width="10" height="10" fill="${idx === pts.length - 1 ? "#C5E2FA" : "#22C98A"}" stroke="#0A0A0A" stroke-width="1.5"/>
        <text x="${p.x}" y="${Math.max(14, p.y - 10)}" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">${esc(cfg.formatShort(p.val))}</text>
        <text x="${p.x}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#C5E2FA">${esc(p.label)}</text>
      `).join("")}
    </svg>
  `;
}

export function themeSwitch(): string {
  return `<button type="button" class="profile-theme t-small" id="profile-dark-mode"
                  role="switch" aria-checked="${document.documentElement.dataset.theme === 'dark'}">
            Dark mode <span class="profile-theme-track" aria-hidden="true"></span>
          </button>`;
}

export function renderProgressTabView(opts: {
  snap: CloudSnapshot;
  progressFocusExam: ExamId;
  progressVariant: string;
  progressShowAllExams: boolean;
  progressHistoryLimit?: number;
}): string {
  const { snap, progressFocusExam, progressVariant, progressShowAllExams } = opts;
  if (!snap.user) return '';

  const profile = snap.profile;
  const roadmapCount = profile?.completedRoadmapSteps.length ?? 0;
  const { fc, hsgSelect, noPapers } =
    progressTrack(progressFocusExam, progressVariant, snap, roadmapCount);
  const cfg = fc.config;
  const allClassified = snap.attempts.map(classifyAttempt);
  const displayedAttempts = progressShowAllExams ? allClassified : fc.examAttempts;
  const historyPageSize = 25;
  const historyLimit = Math.max(historyPageSize, opts.progressHistoryLimit ?? historyPageSize);
  const visibleAttempts = displayedAttempts.slice(0, historyLimit);
  const remainingAttempts = displayedAttempts.length - visibleAttempts.length;

  return `
    <div class="ws-overview-controls ws-progress-controls">
      <span class="t-micro tnum">Native Scale: <strong>${esc(cfg.scaleRangeLabel)}</strong></span>
      <div class="ws-cat-pills" role="group" aria-label="Exam track">
        ${EXAM_ORDER.map((eid) => {
          const ex = EXAM_CONFIGS[eid];
          if (eid === 'hsg') return hsgSelect;
          const active = progressFocusExam === eid;
          return `<button type="button" class="ws-cat-pill${active ? ' is-active' : ''}" data-progress-exam="${eid}" aria-pressed="${active}">${esc(ex.short)}</button>`;
        }).join('')}
      </div>
    </div>

    <section class="ws-pane ws-progress-activity" aria-label="Charts and study goal">
      <h2 class="t-lead">Charts and study goal</h2>
      <section class="ws-forecast profile-card-dark" aria-label="Monthly score forecast" style="margin-top:14px;">
        <div>
          <p class="t-small">${esc(fc.monthName)} forecast</p>
          <h3 class="t-h2 tnum">${fc.projectedScore === null ? 'No baseline yet' : `Projected ${esc(cfg.formatScore(fc.projectedScore))}`}</h3>
        </div>
        <figure>
          <figcaption class="t-micro">Four-week projection · ${fc.attemptsThisMonth} attempt${fc.attemptsThisMonth === 1 ? '' : 's'} this month</figcaption>
          ${renderTrajectorySvg(fc)}
        </figure>
      </section>
      <div class="ws-progress-top">
        <div class="ws-kpi-card ws-progress-metric-card">
          ${renderBaselineChart(fc)}
          <div class="ws-progress-metric">
            <span class="t-micro">Current Baseline</span>
            <strong class="t-h1 tnum">${fc.currentScore !== null ? esc(cfg.formatShort(fc.currentScore)) : '—'}</strong>
          </div>
        </div>
        <div class="ws-kpi-card ws-progress-metric-card">
          ${renderAttemptHeatmap(fc.examAttempts)}
          <div class="ws-progress-metric">
            <span class="t-micro">Attempts</span>
            <strong class="t-h1 tnum">${fc.totalExamAttempts}</strong>
          </div>
        </div>
        <div class="ws-kpi-card ws-date-card">
          ${renderExamCalendar(fc)}
        </div>
      </div>
    </section>

    <div class="ws-pane" style="margin-top:20px;">
      <h2 class="t-lead">What to practice</h2>
      ${cfg.noSpeakingNote ? `<p class="t-micro" style="margin-top:6px;opacity:0.78;">${esc(cfg.noSpeakingNote)}</p>` : ''}
      <div class="ws-skill-bars">
        ${fc.sectionRows
          .map((row) => {
            const href = row.practiceHref;
            const score = row.attemptsCount > 1 ? `Average ${row.displayValue}` : row.displayValue;
            return `
              <div class="ws-skill-bar-row">
                <div class="ws-skill-bar-head t-small">
                  <span class="fw-600">${esc(row.section.label)}</span>
                  <span class="tnum">${row.attemptsCount === 0 ? 'No attempts' : esc(score)}${href ? ` · <a class="u-anim" href="${esc(href)}">Practice</a>` : ''}</span>
                </div>
                <div class="ws-bar-track"><div class="ws-bar-fill" style="width:${row.fillPct}%;background:${row.section.color}"></div></div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <dialog id="ws-date-dialog" class="raster-dialog" aria-labelledby="ws-date-title">
      <h2 class="t-small" id="ws-date-title">Exam date</h2>
      <p class="t-lead tnum" data-selected aria-live="polite"></p>
      <div class="ws-month-nav">
        ${[-12, -1, 1, 12].map(step => `
          ${step === 1 ? '<strong class="t-small" data-month aria-live="polite"></strong>' : ''}
          <button type="button" data-step="${step}" aria-label="${step < 0 ? 'Previous' : 'Next'} ${Math.abs(step) === 12 ? 'year' : 'month'}">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
              <path transform="rotate(${step < 0 ? 0 : 180} 10 10)" d="${Math.abs(step) === 12 ? 'M10 4L4 10l6 6 M16 4l-6 6 6 6' : 'M13 4l-6 6 6 6'}"/>
            </svg>
          </button>`).join('')}
      </div>
      <div class="ws-date-grid t-micro" aria-hidden="true">${weekdays.map(day => `<b>${day}</b>`).join('')}</div>
      <div class="ws-date-grid t-small tnum" data-days role="group" aria-label="Choose a day"></div>
      <div class="ws-date-actions t-small">
        <button type="button" class="btn-text u-anim" data-today>Today</button>
        <button type="button" class="chip-toggle" data-cancel>Cancel</button>
        <button type="button" class="btn-primary btn-sm" data-apply><span>Use date</span></button>
      </div>
    </dialog>
    <div class="ws-pane" style="margin-top:20px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <p class="t-micro fw-600">${progressShowAllExams ? `All Standardized Exam Attempts (${allClassified.length})` : `Attempt History (${fc.examAttempts.length})`}</p>
        <button type="button" class="chip-toggle t-micro" id="ws-progress-toggle-all" aria-pressed="${progressShowAllExams ? 'true' : 'false'}">
          (${progressShowAllExams ? 'Filter to Selected Only' : `Show All Exams (${allClassified.length})`})
        </button>
      </div>
      ${
        displayedAttempts.length === 0
          ? `<p class="t-small" style="margin-top:12px;">No attempts logged yet.${noPapers && !progressShowAllExams ? ' No practice papers are available for this variant yet.' : ''}</p>`
          : `
        <table class="data-table responsive-table" style="margin-top:12px;">
          <thead>
            <tr>
              <th class="t-micro">Date</th>
              <th class="t-micro">Exam &amp; Section</th>
              <th class="t-micro">Practice Set</th>
              <th class="t-micro">Section Score</th>
              <th class="t-micro">Exam Scale</th>
              <th class="t-micro">Summary</th>
              <th class="t-micro">Action</th>
            </tr>
          </thead>
          <tbody>
            ${visibleAttempts
              .map((c) => {
                const a = c.attempt;
                const exCfg = EXAM_CONFIGS[c.examId];
                return `
              <tr>
                <td data-label="Date" class="t-micro tnum">${esc(fmtDateShort(a.createdAtMs))}</td>
                <td data-label="Exam & Section" class="t-small"><span class="track-chip track-chip-${esc(a.skill)}">${esc(exCfg.short)} · ${esc(c.sectionLabel)}</span></td>
                <td data-label="Practice Set" class="t-small fw-600">${esc(a.testTitle)}</td>
                <td data-label="Section Score" class="t-small fw-600 tnum">${esc(c.nativeSectionLabel)}</td>
                <td data-label="Exam Scale" class="t-micro tnum">${esc(c.nativeScoreLabel)}</td>
                <td data-label="Summary" class="t-micro">${esc(a.summary)}</td>
                <td data-label="Action" class="t-micro">
                  <button type="button" class="btn-text t-micro u-anim" data-del-attempt="${esc(a.id)}">(Delete)</button>
                </td>
              </tr>
            `;
              })
              .join('')}
          </tbody>
        </table>
        ${
          displayedAttempts.length > historyPageSize
            ? `<div class="ws-progress-pager" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px;">
                <span class="t-micro tnum">Showing ${visibleAttempts.length} of ${displayedAttempts.length} attempts</span>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${remainingAttempts > 0 ? `<button type="button" class="chip-toggle t-micro" id="ws-progress-load-more">Show ${Math.min(historyPageSize, remainingAttempts)} more</button>` : ''}
                  ${historyLimit > historyPageSize ? `<button type="button" class="chip-toggle t-micro" id="ws-progress-show-less">Show latest ${historyPageSize}</button>` : ''}
                </div>
              </div>`
            : ''
        }
      `
      }
    </div>
  `;
}

export function renderLoginScreenView(opts: {
  container: HTMLElement;
  onUpdateLoginButton: () => void;
  onGoogleLogin: () => void;
}): void {
  const { container, onUpdateLoginButton, onGoogleLogin } = opts;
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  const params = qIdx >= 0 ? new URLSearchParams(hash.slice(qIdx + 1)) : null;
  const examParam = (params?.get('exam') || '').toLowerCase();
  const examLabels: Record<string, string> = {
    ielts: 'IELTS',
    hsg: 'Gifted English',
    chuyen_anh: 'Honors Entrance',
    'chuyen-anh': 'Honors Entrance',
    sat: 'Digital SAT',
    olympic304: 'Olympic 30/4',
    'olympic-30-4': 'Olympic 30/4',
  };
  const selectedExamLabel = examLabels[examParam] || '';

  container.innerHTML = `
    <section class="sub-sec ws-shell" data-surface="paper" data-pager="Sign in">
    <div class="grid">
    <div class="col-full ws-gate-lean">
      ${selectedExamLabel ? `<p class="t-micro" style="margin-bottom:8px;">SELECTED EXAM · ${esc(selectedExamLabel.toUpperCase())}</p>` : ''}
      <h1 class="t-h1" tabindex="-1">${selectedExamLabel ? `Sign in to start ${esc(selectedExamLabel)}` : 'Sign in to IEAFL'}</h1>
      <p class="t-body">${selectedExamLabel
        ? `Sign in with Google to open ${esc(selectedExamLabel)} past papers, save every timed attempt, and watch your predicted score grow.`
        : 'Sign in with Google to practice real past papers, review instant explanations, and track your predicted score across all five exams.'}</p>
      <div class="ws-gate-actions">
        <button type="button" class="ws-google-btn t-small" id="ws-gate-google-btn">
          ${googleMarkSvg()}
          <span></span>
        </button>
      </div>
      <p id="login-error" class="t-small" role="alert" hidden></p>
    </div>
    </div>
    </section>
  `;
  onUpdateLoginButton();
  container.querySelector('#ws-gate-google-btn')?.addEventListener('click', onGoogleLogin);
}
