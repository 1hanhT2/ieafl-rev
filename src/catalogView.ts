import { EXAM_CONFIGS, EXAM_ORDER, type ExamId } from './examScoring';
import {
  ALL_PART_CODES,
  PART_CODE_META,
  fmtMinutesShort,
  type CatalogExam,
  type CatalogExamPart,
  type CatalogFilterState,
  type CompletionStatusFilter,
  type CompositeScoreSummary,
  type ExamCompletionInfo,
  type FullExamSitting,
  type PartCode,
} from './examCatalog';

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtExamNum(num: number): string {
  return String(num).padStart(2, '0');
}

function fmtStatusText(status: 'not_started' | 'partial' | 'done'): string {
  if (status === 'done') return 'Done';
  if (status === 'partial') return 'In progress';
  return 'Not started';
}

export function renderCatalogView(params: {
  allItems: ExamCompletionInfo[];
  filteredItems: ExamCompletionInfo[];
  filter: CatalogFilterState;
  activeSittings: Record<string, FullExamSitting | null>;
}): string {
  const { allItems, filteredItems, filter, activeSittings } = params;
  const hasActiveFilters =
    filter.examId !== 'all' ||
    filter.sectionCodes.length > 0 ||
    filter.status !== 'all';

  const statusOptions: Array<{ value: CompletionStatusFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'not_started', label: 'Not started' },
    { value: 'partial', label: 'Partial' },
    { value: 'done', label: 'Done' },
  ];

  const examOptions: Array<{ value: 'all' | ExamId; label: string }> = [
    { value: 'all', label: 'All exams' },
    ...EXAM_ORDER.map((id) => ({ value: id, label: EXAM_CONFIGS[id].short })),
  ];

  return `
    <div class="ws-cat-wrap">
      <div class="ws-cat-filterbar" role="region" aria-label="Exam catalog filters">
        <div class="ws-cat-filter-lead">
          <span class="ws-cat-filter-title t-small fw-600">Filter</span>
          <span class="ws-cat-filter-count t-micro tnum">${filteredItems.length} of ${allItems.length} exams</span>
        </div>

        <div class="ws-cat-filter-controls">
          <div class="ws-cat-filter-group">
            <label class="ws-cat-filter-label t-micro" for="ws-cat-exam-select">Exam</label>
            <select id="ws-cat-exam-select" class="ieafl-select ws-cat-select t-small" aria-label="Filter by exam family">
              ${examOptions
                .map(
                  (opt) =>
                    `<option value="${esc(opt.value)}" ${filter.examId === opt.value ? 'selected' : ''}>${esc(opt.label)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="ws-cat-filter-group" role="group" aria-label="Filter by included sections">
            <span class="ws-cat-filter-label t-micro">Sections</span>
            <div class="ws-cat-seg">
              ${ALL_PART_CODES.map((code) => {
                const active = filter.sectionCodes.includes(code);
                const meta = PART_CODE_META[code];
                return `
                  <button
                    type="button"
                    class="ws-cat-seg-btn t-micro fw-600 ${active ? 'is-active' : ''}"
                    data-cat-section="${code}"
                    aria-pressed="${active ? 'true' : 'false'}"
                    title="${esc(meta.label)}"
                  >${esc(code)}</button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="ws-cat-filter-group" role="group" aria-label="Filter by completion status">
            <span class="ws-cat-filter-label t-micro">Status</span>
            <div class="ws-cat-seg">
              ${statusOptions
                .map((st) => {
                  const active = filter.status === st.value;
                  return `
                    <button
                      type="button"
                      class="ws-cat-seg-btn t-micro fw-600 ${active ? 'is-active' : ''}"
                      data-cat-status="${st.value}"
                      aria-pressed="${active ? 'true' : 'false'}"
                    >${esc(st.label)}</button>
                  `;
                })
                .join('')}
            </div>
          </div>

          ${
            hasActiveFilters
              ? `<button type="button" class="ws-cat-reset-btn t-micro fw-600" id="ws-cat-reset-btn">Reset</button>`
              : ''
          }
        </div>
      </div>

      ${
        filteredItems.length === 0
          ? `
            <div class="ws-cat-empty">
              <p class="t-lead fw-600">No exams match these filters.</p>
              <p class="t-small" style="margin-top:6px;opacity:0.78;">Try clearing a section toggle or switching the completion status back to All.</p>
              <button type="button" class="btn-primary btn-sm t-small" id="ws-cat-empty-reset" style="margin-top:16px;">
                <span>Clear all filters</span>
              </button>
            </div>
          `
          : `
            <div class="ws-cat-grid" role="list" aria-label="Practice exam catalog">
              ${filteredItems
                .map((item) => {
                  const sitting = activeSittings[item.exam.id] || null;
                  const hasSitting = Boolean(sitting && Object.keys(sitting.results).length > 0);
                  return renderExamCard(item, hasSitting);
                })
                .join('')}
            </div>
          `
      }
    </div>
  `;
}

function renderExamCard(item: ExamCompletionInfo, hasSitting: boolean): string {
  const { exam, completedCount, totalParts, pct, status, parts, uniqueCodes, totalDurationSec } = item;

  // Determine per-code completion so each bottom letter tile shows check state cleanly
  const codeStatus = new Map<PartCode, { done: number; total: number }>();
  for (const pInfo of parts) {
    const prev = codeStatus.get(pInfo.part.code) || { done: 0, total: 0 };
    prev.total += 1;
    if (pInfo.completed) prev.done += 1;
    codeStatus.set(pInfo.part.code, prev);
  }

  const statusText = hasSitting && status !== 'done'
    ? `Resume · ${completedCount}/${totalParts}`
    : `${completedCount}/${totalParts} · ${fmtStatusText(status)}`;

  return `
    <button
      type="button"
      class="ws-cat-card ${status === 'done' ? 'is-done' : ''}"
      role="listitem"
      data-cat-open-exam="${esc(exam.id)}"
      aria-label="Exam ${exam.number}: ${esc(exam.title)}, ${completedCount} of ${totalParts} parts completed"
    >
      <div class="ws-cat-card-top">
        <span class="ws-cat-num tnum">${fmtExamNum(exam.number)}</span>
        <span class="ws-cat-progress-label t-micro tnum">${status === 'done' ? '✓ ' : ''}${esc(statusText)}</span>
      </div>

      <div class="ws-cat-card-body">
        <div class="ws-cat-meta t-micro">
          <span>${esc(exam.sourceLabel)}</span>
          <span aria-hidden="true">·</span>
          <span>${exam.isFullLength ? 'Full length' : 'Partial set'}</span>
          <span aria-hidden="true">·</span>
          <span class="tnum">${esc(fmtMinutesShort(totalDurationSec))}</span>
        </div>
        <h2 class="ws-cat-title t-lead fw-600">${esc(exam.title)}</h2>
        <p class="ws-cat-desc t-micro">${esc(exam.subtitle)}</p>
      </div>

      <div class="ws-cat-card-foot">
        <div class="ws-cat-bar-track" aria-hidden="true">
          <div class="ws-cat-bar-fill" style="width:${pct}%;"></div>
        </div>
        <div class="ws-cat-codes" aria-label="Included sections">
          ${uniqueCodes
            .map((code) => {
              const meta = PART_CODE_META[code];
              const cs = codeStatus.get(code) || { done: 0, total: 1 };
              const allDone = cs.done >= cs.total && cs.total > 0;
              const partDone = cs.done > 0 && !allDone;
              return `
                <span
                  class="ws-cat-code ${allDone ? 'is-complete' : partDone ? 'is-partial' : ''}"
                  style="--code-accent:${meta.color};--code-fg:${meta.textColor};"
                  title="${esc(meta.label)} (${cs.done}/${cs.total} done)"
                >
                  <span class="ws-cat-code-letter">${esc(code)}</span>
                  ${allDone ? '<span class="ws-cat-code-check" aria-hidden="true">✓</span>' : ''}
                </span>
              `;
            })
            .join('')}
        </div>
      </div>
    </button>
  `;
}

export function renderExamDetailModal(params: {
  item: ExamCompletionInfo;
  activeSitting: FullExamSitting | null;
}): string {
  const { item, activeSitting } = params;
  const { exam, completedCount, totalParts, totalDurationSec, parts, status } = item;
  const sittingDoneCount = activeSitting ? Object.keys(activeSitting.results).length : 0;
  const canResumeSitting = Boolean(activeSitting && sittingDoneCount > 0 && sittingDoneCount < totalParts);
  const resumeStepNum = activeSitting ? Math.min(totalParts, activeSitting.partIndex + 1) : 1;

  return `
    <div class="ws-modal-backdrop" id="ws-exam-modal-backdrop" role="presentation">
      <div
        class="ws-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ws-exam-modal-title"
      >
        <div class="ws-modal-head">
          <div>
            <div class="ws-modal-kicker t-micro tnum">
              <span>Exam ${fmtExamNum(exam.number)}</span>
              <span aria-hidden="true">·</span>
              <span>${esc(exam.sourceLabel)}</span>
              <span aria-hidden="true">·</span>
              <span>${exam.isFullLength ? 'Full length' : 'Partial set'}</span>
              <span aria-hidden="true">·</span>
              <span>${totalParts} part${totalParts === 1 ? '' : 's'}</span>
              <span aria-hidden="true">·</span>
              <span>${esc(fmtMinutesShort(totalDurationSec))}</span>
            </div>
            <h2 class="ws-modal-title t-h2" id="ws-exam-modal-title">${esc(exam.title)}</h2>
            <p class="t-small" style="margin-top:6px;opacity:0.84;">${esc(exam.subtitle)}</p>
          </div>
          <button
            type="button"
            class="ws-modal-close t-small fw-600"
            id="ws-exam-modal-close"
            aria-label="Close exam details"
          >×</button>
        </div>

        <div class="ws-modal-cta">
          <div class="ws-modal-cta-info">
            <div class="t-small fw-600 tnum">
              ${
                status === 'done'
                  ? `All ${totalParts} parts completed`
                  : `${completedCount} of ${totalParts} parts completed`
              }
            </div>
            <div class="t-micro" style="opacity:0.78;margin-top:2px;">
              ${
                canResumeSitting
                  ? `Active full-length sitting saved (${sittingDoneCount}/${totalParts} parts recorded).`
                  : totalParts > 1
                  ? 'Run every part sequentially with a guided stepper and final composite score.'
                  : 'Launch this section directly under timed exam conditions.'
              }
            </div>
          </div>
          <div class="ws-modal-cta-actions">
            ${
              canResumeSitting
                ? `
                  <button type="button" class="btn-primary btn-sm t-small" data-modal-resume-full="${esc(exam.id)}">
                    <span>Resume Full Exam (Part ${resumeStepNum}/${totalParts})</span>
                  </button>
                  <button type="button" class="chip-toggle t-micro fw-600" data-modal-start-full="${esc(exam.id)}">
                    Start Fresh
                  </button>
                `
                : `
                  <button type="button" class="btn-primary btn-sm t-small" data-modal-start-full="${esc(exam.id)}">
                    <span>${totalParts > 1 ? 'Start Full-Length Exam' : 'Start Exam'}</span>
                  </button>
                `
            }
          </div>
        </div>

        <div class="ws-modal-parts-head">
          <span class="t-micro fw-600">Or practice an individual part</span>
          <span class="t-micro" style="opacity:0.72;">Scores sync to your profile automatically</span>
        </div>

        <div class="ws-modal-parts" role="list">
          ${parts
            .map((pInfo, idx) => {
              const p = pInfo.part;
              const meta = PART_CODE_META[p.code];
              return `
                <div class="ws-modal-part-row" role="listitem">
                  <div class="ws-modal-part-left">
                    <span
                      class="ws-cat-code ${pInfo.completed ? 'is-complete' : ''}"
                      style="--code-accent:${meta.color};--code-fg:${meta.textColor};"
                      aria-hidden="true"
                    >
                      <span class="ws-cat-code-letter">${esc(p.code)}</span>
                      ${pInfo.completed ? '<span class="ws-cat-code-check">✓</span>' : ''}
                    </span>
                    <div class="ws-modal-part-text">
                      <div class="t-small fw-600">
                        <span class="tnum" style="opacity:0.6;margin-right:6px;">${String(idx + 1).padStart(2, '0')}</span>
                        ${esc(p.label)}
                      </div>
                      <div class="ws-modal-part-meta t-micro">
                        <span>${esc(p.topicTitle)}</span>
                        <span aria-hidden="true">·</span>
                        <span class="tnum">${esc(fmtMinutesShort(p.durationSec))}</span>
                        <span aria-hidden="true">·</span>
                        <span class="tnum ${pInfo.completed ? 'fw-600' : ''}">
                          ${pInfo.completed ? `Done · Best: ${esc(pInfo.nativeBestLabel)}` : 'Not attempted'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div class="ws-modal-part-right">
                    <button
                      type="button"
                      class="ws-modal-part-btn t-micro fw-600"
                      data-modal-start-part="${esc(p.id)}"
                      data-modal-exam-id="${esc(exam.id)}"
                    >${pInfo.completed ? 'Retake Part' : 'Start Part'}</button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}

export function renderRunnerContextBar(params: {
  mode: 'single' | 'full' | 'standalone';
  exam: CatalogExam | null;
  activePart: CatalogExamPart | null;
  partIndex: number;
  sitting: FullExamSitting | null;
  showFullSummary: boolean;
  currentPartSubmitted: boolean;
  currentTabLabel: string;
}): string {
  const {
    mode,
    exam,
    activePart,
    partIndex,
    sitting,
    showFullSummary,
    currentPartSubmitted,
    currentTabLabel,
  } = params;

  const totalParts = exam ? exam.parts.length : 0;
  const sittingCount = sitting ? Object.keys(sitting.results).length : 0;
  const nextPart = exam && partIndex + 1 < exam.parts.length ? exam.parts[partIndex + 1] : null;
  const currentResult = activePart && sitting ? sitting.results[activePart.id] || null : null;

  return `
    <div class="ws-runner-chrome">
      <div class="ws-runner-bar">
        <div class="ws-runner-bar-left">
          <button type="button" class="ws-back-catalog-btn t-micro fw-600" id="ws-back-to-catalog">
            ← Back to Catalog
          </button>
          <div class="ws-runner-crumb t-small">
            ${
              exam
                ? `
                  <span class="fw-600 tnum">Exam ${fmtExamNum(exam.number)}</span>
                  <span aria-hidden="true">·</span>
                  <span class="fw-600">${esc(exam.title)}</span>
                  ${
                    mode === 'full'
                      ? `<span aria-hidden="true">·</span><span>Full-Length Exam</span>`
                      : activePart
                      ? `<span aria-hidden="true">·</span><span>${esc(activePart.label)}</span>`
                      : ''
                  }
                `
                : `<span class="fw-600">${esc(currentTabLabel)}</span><span aria-hidden="true">·</span><span>Direct Practice</span>`
            }
          </div>
        </div>

        <div class="ws-runner-bar-right">
          ${
            exam && mode === 'single'
              ? `<button type="button" class="chip-toggle t-micro fw-600" data-runner-open-modal="${esc(exam.id)}">All Parts (${totalParts})</button>`
              : ''
          }
          ${
            exam && mode === 'full' && !showFullSummary && sittingCount > 0
              ? `<button type="button" class="chip-toggle t-micro fw-600" id="ws-open-full-summary">View Summary (${sittingCount}/${totalParts})</button>`
              : ''
          }
        </div>
      </div>

      ${
        mode === 'full' && exam
          ? `
            <nav class="ws-stepper" aria-label="Full-length exam sections">
              ${exam.parts
                .map((p, idx) => {
                  const done = Boolean(sitting?.results[p.id]);
                  const isCurrent = !showFullSummary && idx === partIndex;
                  const statusLabel = done ? 'Done' : isCurrent ? 'Active' : 'Up next';
                  return `
                    <button
                      type="button"
                      class="ws-stepper-step ${isCurrent ? 'is-current' : ''} ${done ? 'is-done' : ''}"
                      data-stepper-idx="${idx}"
                      aria-current="${isCurrent ? 'step' : 'false'}"
                    >
                      <span class="ws-stepper-num t-micro tnum">${done ? '✓' : String(idx + 1).padStart(2, '0')}</span>
                      <span class="ws-stepper-body">
                        <span class="ws-stepper-title t-micro fw-600">${esc(p.code)} · ${esc(p.shortLabel)}</span>
                        <span class="ws-stepper-sub t-micro">${esc(statusLabel)}</span>
                      </span>
                    </button>
                  `;
                })
                .join('')}
            </nav>
          `
          : ''
      }

      ${
        mode === 'full' && exam && !showFullSummary && currentPartSubmitted
          ? `
            <div class="ws-next-part-bar" role="status" aria-live="polite">
              <div>
                <div class="t-small fw-600">
                  Part ${partIndex + 1} of ${totalParts} completed${currentResult ? ` · ${esc(currentResult.headline || currentResult.scoreText)}` : ''}
                </div>
                <div class="t-micro" style="opacity:0.8;margin-top:2px;">
                  ${
                    nextPart
                      ? `Review your answers below, or continue to Part ${partIndex + 2}: ${esc(nextPart.label)}.`
                      : 'You have reached the final part of this exam. Open your composite score report.'
                  }
                </div>
              </div>
              <div class="ws-next-part-actions">
                ${
                  nextPart
                    ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-full-next-part"><span>Continue to Part ${partIndex + 2}: ${esc(nextPart.shortLabel)} →</span></button>`
                    : `<button type="button" class="btn-primary btn-sm t-small" id="ws-full-finish-summary"><span>View Full Exam Summary →</span></button>`
                }
              </div>
            </div>
          `
          : ''
      }

      ${
        mode === 'single' && exam && currentPartSubmitted
          ? `
            <div class="ws-next-part-bar is-single" role="status" aria-live="polite">
              <div>
                <div class="t-small fw-600">Section completed and synced to your progress.</div>
                <div class="t-micro" style="opacity:0.8;margin-top:2px;">Review solutions below, return to the Exam Catalog, or pick another part of ${esc(exam.title)}.</div>
              </div>
              <div class="ws-next-part-actions">
                <button type="button" class="chip-toggle t-micro fw-600" data-runner-open-modal="${esc(exam.id)}">Other Parts in This Exam</button>
                <button type="button" class="btn-primary btn-sm t-small" id="ws-single-done-catalog"><span>Back to Exam Catalog</span></button>
              </div>
            </div>
          `
          : ''
      }
    </div>
  `;
}

export function renderFullExamSummaryView(params: {
  exam: CatalogExam;
  summary: CompositeScoreSummary;
}): string {
  const { exam, summary } = params;

  return `
    <div class="ws-full-summary">
      <div class="ws-full-summary-hero">
        <div>
          <div class="t-micro tnum" style="opacity:0.78;">
            Exam ${fmtExamNum(exam.number)} · ${esc(exam.sourceLabel)} · Full-Length Composite Report
          </div>
          <h2 class="t-h2" style="margin-top:6px;">${esc(exam.title)}</h2>
          <p class="t-small" style="margin-top:6px;opacity:0.82;">${esc(summary.subline)}</p>
        </div>
        <div class="ws-full-summary-score">
          <div class="t-micro" style="opacity:0.78;">${esc(summary.scaleLabel)}</div>
          <div class="ws-full-summary-big tnum">${esc(summary.headline)}</div>
          <div class="t-micro tnum" style="margin-top:4px;opacity:0.8;">
            ${summary.completedCount}/${summary.totalParts} parts · ${esc(fmtMinutesShort(summary.totalDurationSec))} logged
          </div>
        </div>
      </div>

      <div class="ws-full-summary-table" role="list" aria-label="Section score breakdown">
        ${summary.partRows
          .map((row, idx) => {
            const meta = PART_CODE_META[row.part.code];
            const done = row.result !== null;
            return `
              <div class="ws-full-summary-row" role="listitem">
                <div class="ws-modal-part-left">
                  <span
                    class="ws-cat-code ${done ? 'is-complete' : ''}"
                    style="--code-accent:${meta.color};--code-fg:${meta.textColor};"
                    aria-hidden="true"
                  >
                    <span class="ws-cat-code-letter">${esc(row.part.code)}</span>
                    ${done ? '<span class="ws-cat-code-check">✓</span>' : ''}
                  </span>
                  <div>
                    <div class="t-small fw-600">
                      <span class="tnum" style="opacity:0.6;margin-right:6px;">${String(idx + 1).padStart(2, '0')}</span>
                      ${esc(row.part.label)}
                    </div>
                    <div class="t-micro" style="opacity:0.76;">${esc(row.part.topicTitle)}</div>
                  </div>
                </div>
                <div class="ws-full-summary-row-right">
                  <span class="t-small fw-600 tnum">${esc(row.nativeLabel)}</span>
                  <button
                    type="button"
                    class="ws-modal-part-btn t-micro fw-600"
                    data-summary-open-idx="${idx}"
                  >${done ? 'Retake' : 'Complete Part'}</button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="ws-full-summary-actions">
        <button type="button" class="btn-primary btn-sm t-small" id="ws-summary-back-catalog">
          <span>Back to Exam Catalog</span>
        </button>
        <button type="button" class="chip-toggle t-small fw-600" id="ws-summary-open-progress">
          View Progress &amp; Forecast
        </button>
        <button type="button" class="chip-toggle t-small fw-600" id="ws-summary-retake-full">
          Retake Full Exam
        </button>
      </div>
    </div>
  `;
}
