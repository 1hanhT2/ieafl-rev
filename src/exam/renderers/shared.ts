import { renderLocateEvidenceButton, renderQuestionBadge } from '../../ui/questionPrimitives';
import type { ExamSectionBlock, RenderStructuredExamArgs } from '../types';
import { esc } from '../grading';
import { getTestPaletteItems } from '../palette';

export function filterReviewItems<T extends { id: string }>(items: T[], args: RenderStructuredExamArgs): T[] {
  if (!args.submitted) return items;
  if (args.reviewFilter === 'wrong') return items.filter(({ id }) => !args.evalResult.itemCorrectMap[id]);
  if (args.reviewFilter === 'flagged') return items.filter(({ id }) => args.flags[id]);
  return items;
}

export const emptyReviewItems = '<p class="t-small" role="status">No questions match this filter.</p>';

export function renderReviewFilterBar(args: RenderStructuredExamArgs, satCurrent?: number): string {
  const items = getTestPaletteItems(args.test, args.answers, args.flags, args.evalResult);
  const missed = items.filter((item) => !item.correct);
  const filters = [
    { key: 'all', label: 'All', count: items.length },
    { key: 'wrong', label: 'Missed', count: missed.length },
    { key: 'flagged', label: 'Flagged', count: items.filter((item) => item.flagged).length },
  ];
  const active = args.reviewFilter ?? 'all';
  const current = items.findIndex((item) => item.num === (satCurrent ?? args.activeQ));
  const next = items.slice(current + 1).find((item) => !item.correct) ?? missed[0];
  return `
    <div class="ws-review-filter-bar" role="group" aria-label="Review questions">
      ${filters.map(({ key, label, count }) => `
        <button type="button" class="ws-review-filter-btn${key === active ? ' is-active' : ''}" data-review-filter="${key}" aria-pressed="${key === active}">
          ${label} (${count})
        </button>`).join('')}
      ${next ? `<button type="button" class="ws-review-filter-btn" data-review-next-wrong ${satCurrent === undefined
        ? `data-jump-q="${next.num}" data-jump-sec="${next.sectionIdx}"`
        : `data-review-sat-num="${next.num}" data-review-sat-mod="${next.sectionIdx}"`}>Next Mistake →</button>` : ''}
    </div>
  `;
}

export function renderReadingFlag(q: { id: string; num: number }, flags: Record<string, boolean>, disabled = false): string {
  return renderQuestionBadge({
    qid: q.id,
    num: q.num,
    channel: 'reading',
    flagged: Boolean(flags[q.id]),
    disabled,
  });
}

export function renderYourAnswersStrip(
  entries: Array<{ id: string; num: number; displayVal: string; correct?: boolean }>,
  submitted: boolean
): string {
  return `
    <div class="ws-ans-strip" aria-label="Your answers summary grid">
      <div class="ws-ans-strip-head t-micro fw-600">Your answers:</div>
      <div class="ws-ans-strip-grid">
        ${entries
          .map((e) => {
            const filled = e.displayVal.trim().length > 0;
            const cls = submitted
              ? e.correct
                ? ' is-correct'
                : ' is-wrong'
              : filled
                ? ' is-filled'
                : '';
            return `
              <button type="button" class="ws-ans-cell tnum${cls}" data-jump-q="${e.num}" data-ans-strip-cell="${esc(e.id)}" title="Jump to question ${e.num}">
                <span class="ws-ans-cell-num t-micro">${e.num}.</span>
                <span class="ws-ans-cell-val t-micro" data-ans-strip-val="${esc(e.id)}">${filled ? esc(e.displayVal) : '—'}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderReviewExplanation(explanation: string, renderContent = esc): string {
  if (!explanation?.trim()) return '';
  return `<details class="ws-explain-details"><summary>Explanation</summary><div class="ws-explain-body">${renderContent(explanation)}</div></details>`;
}

export function renderSectionHeader(
  section: ExamSectionBlock,
  _answeredInSec: number,
  _totalInSec: number,
  showSubmitBtn: boolean,
  submitted: boolean,
  paused: boolean,
  savingAttempt: boolean
): string {
  const shortTrim = section.shortLabel.trim();
  let cleanTitle = section.title.trim();
  if (shortTrim) {
    const escapedShort = shortTrim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleanTitle = cleanTitle.replace(new RegExp(`^${escapedShort}\\s*[·:\\-–—]\\s*`, 'i'), '');
  }
  cleanTitle = cleanTitle.replace(/\s*\(Questions?\s+\d+\s*[–\-—]\s*\d+\)\s*$/i, '').trim() || section.title.trim();
  const pointsEyebrow = section.pointsLabel?.trim()
    ? `<div class="ws-tpl-eyebrow t-micro fw-600"><span>${esc(section.pointsLabel.trim())}</span></div>`
    : '';
  return `
    <div class="ws-tpl-head">
      <div class="ws-tpl-head-copy">
        ${pointsEyebrow}
        <h3 class="t-lead"${pointsEyebrow ? ' style="margin-top:4px;"' : ''}>${esc(cleanTitle)}</h3>
        ${section.instructions.trim() ? `<p class="t-micro ws-tpl-inst">${esc(section.instructions)}</p>` : ''}
      </div>
      ${
        showSubmitBtn && !submitted
          ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-reading-submit-btn" ${savingAttempt || paused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
          : ''
      }
    </div>
  `;
}


export function renderLocateEvidence(evidence: string): string {
  return renderLocateEvidenceButton(evidence);
}
