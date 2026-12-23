import type { ReadingTest } from '../../workspaceData';
import type { ExamSectionBlock, RenderStructuredExamArgs } from '../types';
import { esc, isErrorRowAnswered, isInlineReadingCompletion, isSatPerQuestionExam, isStructuredExam, normWord, readingAnswerValue } from '../grading';
import { getSectionAnsweredCount, getSectionItemCount, getSectionQuestionRefs, getTestPaletteItems } from '../palette';
import { renderReviewFilterBar } from './shared';
import { renderMcqSheetSection } from './mcqSheet';
import { renderWordFormPassageSection, renderWordFormSentencesSection } from './wordForm';
import { renderErrorCorrectionSection } from './errorCorrection';
import { renderInlineClozeSection } from './inlineCloze';
import { renderGappedTextSection } from './gappedText';
import { renderMultipleMatchingSection } from './multipleMatching';
import { renderReadingSplitSection } from './readingSplit';
import { renderSatModuleRunner } from './satModule';

export function renderStructuredExamBody(args: RenderStructuredExamArgs): string {
  if (isSatPerQuestionExam(args.test)) {
    return renderSatModuleRunner(args);
  }
  const sections = args.test.sections || [];
  const safeSectionIdx = Math.max(0, Math.min(args.activeSectionIdx < 0 ? 0 : args.activeSectionIdx, sections.length - 1));
  const visibleEntries = [{ sec: sections[safeSectionIdx] || sections[0], idx: safeSectionIdx }];

  const totalQ = args.evalResult.total;
  const totalAnswered = args.evalResult.answered;

  const sectionTabsHtml =
    sections.length > 0
      ? `
        <div class="ws-sec-bar" role="tablist" aria-label="Paper sections">
          <div class="ws-sec-tabs">
            ${sections
              .map((sec, idx) => {
                const secAns = getSectionAnsweredCount(sec, args.answers);
                const secTotal = getSectionItemCount(sec);
                const isActive = idx === safeSectionIdx;
                const refs = getSectionQuestionRefs(sec, args.answers, args.flags, args.evalResult, args.submitted);
                const firstNum = refs[0]?.num ?? 1;
                const lastNum = refs[refs.length - 1]?.num ?? firstNum;
                const popGrid = refs
                  .map(
                    (r) =>
                      `<button type="button" class="ws-pal-btn t-micro tnum${r.answered ? ' is-answered' : ''}${r.flagged ? ' is-flagged' : ''}${args.activeQ === r.num ? ' is-current' : ''}${args.submitted ? (r.correct ? ' is-correct' : ' is-wrong') : ''}" data-jump-q="${r.num}" data-jump-sec="${idx}" data-pal-id="${esc(r.id)}">${r.num}</button>`
                  )
                  .join('');
                return `
                  <div class="ws-sec-tab-wrap">
                    <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="ws-sec-tab t-micro${isActive ? ' is-active' : ''}${secAns === secTotal ? ' is-complete' : ''}" data-reading-sec="${idx}">
                      <span class="fw-600">${esc(sec.shortLabel)}</span>
                      <span class="tnum ws-sec-tab-count" data-sec-tab-count="${idx}">${secAns}/${secTotal}</span>
                    </button>
                    ${
                      refs.length > 0
                        ? `<div class="ws-sec-popover" role="region" aria-label="${esc(sec.shortLabel)} questions">
                            <div class="ws-sec-pop-head">
                              <span>${esc(sec.shortLabel)} · Q${firstNum}–${lastNum}</span>
                              <span>${secAns}/${secTotal}</span>
                            </div>
                            <div class="ws-sec-pop-grid">${popGrid}</div>
                          </div>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="ws-sec-bar-right">
            <span class="t-micro tnum" data-exam-progress-short>${totalAnswered}/${totalQ}</span>
            ${
              args.submitted
                ? `<button type="button" class="chip-toggle t-micro" data-review-next-wrong ${args.evalResult.correct === totalQ ? 'disabled' : ''}>Next Mistake →</button>`
                : `<button type="button" class="btn-primary btn-sm t-micro" id="ws-reading-submit-top" ${args.savingAttempt || args.paused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
            }
          </div>
        </div>
      `
      : '';

  const renderedSections = visibleEntries
    .map(({ sec }, localIdx) => {
      const showSubmitHere = sections.length === 1 && localIdx === 0;
      switch (sec.template) {
        case 'mcq-sheet':
          return renderMcqSheetSection(sec, args, showSubmitHere);
        case 'word-form-sentences':
          return renderWordFormSentencesSection(sec, args, showSubmitHere);
        case 'word-form-passage':
          return renderWordFormPassageSection(sec, args, showSubmitHere);
        case 'error-correction':
          return renderErrorCorrectionSection(sec, args, showSubmitHere);
        case 'inline-cloze':
          return renderInlineClozeSection(sec, args, showSubmitHere);
        case 'gapped-text':
          return renderGappedTextSection(sec, args, showSubmitHere);
        case 'multiple-matching':
          return renderMultipleMatchingSection(sec, args, showSubmitHere);
        case 'reading-split':
          return renderReadingSplitSection(sec, args, showSubmitHere);
        case 'sat-module':
          return '';
      }
    })
    .join('');

  const partPagerHtml = '';

  const title = args.test.title.trim();
  const paperInfo = [args.test.source, args.test.subtitle]
    .map((text) => text.trim())
    .filter((text) => text && !title.toLowerCase().includes(text.toLowerCase()));
  const uniquePaperInfo = paperInfo.filter((text, index) =>
    paperInfo.findIndex((entry) => entry.toLowerCase() === text.toLowerCase()) === index
  );

  return `
    <div class="ws-structured-paper">
      <div class="ws-paper-banner is-compact" style="padding:8px var(--s4);display:flex;align-items:baseline;gap:8px 16px;flex-wrap:wrap;">
        <h2 class="t-lead" title="${esc(title)}" style="margin:0;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(title)}</h2>
      </div>

      ${sectionTabsHtml}
      <div class="ws-structured-sections">
        ${renderedSections}
      </div>
      ${partPagerHtml}
    </div>
  `;
}

// Forward compact controls through the workspace's existing answer and navigation handlers.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const tile = target.closest<HTMLButtonElement>('[data-rq-tile]');
    if (tile && !tile.disabled) {
      const input = tile.closest('[data-q-num]')?.querySelector<HTMLInputElement>('input[data-rq]');
      if (input) {
        input.value = tile.dataset.val ?? '';
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    const jump = target.closest<HTMLButtonElement>('[data-jump-para], [data-locate-evidence]');
    if (jump) {
      const label = jump.dataset.jumpPara ?? jump.dataset.locateEvidence;
      const paragraphs = jump.closest('[data-reading-split]')?.querySelectorAll<HTMLElement>('[data-para-letter]');
      const paragraph = Array.from(paragraphs ?? []).find((p) => normWord(p.dataset.paraLetter ?? '') === normWord(label ?? ''));
      paragraph?.focus({ preventScroll: true });
      paragraph?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const next = target.closest<HTMLButtonElement>('[data-review-sat-num]');
    const paper = next?.closest<HTMLElement>('[data-current-sat-module]');
    if (next && paper) {
      const moduleIndex = Number(next.dataset.reviewSatMod);
      const number = Number(next.dataset.reviewSatNum);
      const flaggedFilter = paper.querySelector('[data-review-filter="flagged"][aria-pressed="true"]');
      if (flaggedFilter) paper.querySelector<HTMLButtonElement>('[data-review-filter="wrong"]')?.click();
      if (moduleIndex !== Number(paper.dataset.currentSatModule)) {
        document.querySelector<HTMLButtonElement>(`.ws-sat-paper [data-sat-mod="${moduleIndex}"]`)?.click();
      }
      // Navigation replaces the workspace markup synchronously.
      document.querySelector<HTMLButtonElement>(`[data-current-sat-module="${moduleIndex}"] [data-sat-review-slot="${number}"]`)?.click();
    }
  });

  const bankDragType = 'application/x-ws-reading-bank';
  document.addEventListener('dragstart', (event) => {
    if (!(event.target instanceof Element)) return;
    const item = event.target.closest<HTMLElement>('[data-reading-split] .ws-bank-item[draggable="true"]');
    if (!item || !event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(bankDragType, JSON.stringify([item.dataset.bankGroup, item.dataset.bankValue]));
  });

  function getBankDropSelect(event: DragEvent): HTMLSelectElement | undefined {
    if (!(event.target instanceof Element) || !event.dataTransfer?.types.includes(bankDragType)) return;
    const select = event.target.closest('[data-reading-split] [data-drop-qid]')?.querySelector<HTMLSelectElement>('[data-rq-select]');
    return select?.disabled ? undefined : select ?? undefined;
  }

  document.addEventListener('dragover', (event) => {
    if (!getBankDropSelect(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });

  document.addEventListener('drop', (event) => {
    const select = getBankDropSelect(event);
    if (!select || !event.dataTransfer) return;
    event.preventDefault();
    let data: unknown;
    try {
      data = JSON.parse(event.dataTransfer.getData(bankDragType));
    } catch {
      return;
    }
    if (!Array.isArray(data) || data[0] !== select.closest<HTMLElement>('[data-drop-qid]')?.dataset.bankGroup) return;
    const option = Array.from(select.options).find((opt) => opt.dataset.bankValue === data[1]);
    if (!option) return;
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

/**
 * Live DOM update for inline text inputs so typing never causes a full re-render or cursor loss.
 */
export function syncInlineExamDom(
  rootEl: HTMLElement,
  test: ReadingTest,
  answers: Record<string, string>,
  flags: Record<string, boolean>
): void {
  if (!isStructuredExam(test)) return;
  const sections = test.sections!;
  let totalAnswered = 0;
  let totalQ = 0;

  sections.forEach((sec, idx) => {
    const secAns = getSectionAnsweredCount(sec, answers);
    const secTot = getSectionItemCount(sec);
    totalAnswered += secAns;
    totalQ += secTot;

    const tabCount = rootEl.querySelector<HTMLElement>(`[data-sec-tab-count="${idx}"]`);
    if (tabCount) tabCount.textContent = `${secAns}/${secTot}`;

    const headCount = rootEl.querySelector<HTMLElement>(`[data-sec-header-count="${sec.id}"]`);
    if (headCount) headCount.textContent = `${secAns}/${secTot} answered`;

    const mobileCount = rootEl.querySelector<HTMLElement>(`[data-mobile-sec-count="${CSS.escape(sec.id)}"]`);
    if (mobileCount) mobileCount.textContent = `(${secAns}/${secTot})`;
  });

  const progText = rootEl.querySelector<HTMLElement>('[data-exam-progress-text]');
  if (progText) progText.textContent = `${totalAnswered}/${totalQ} answered`;
  const progShort = rootEl.querySelector<HTMLElement>('[data-exam-progress-short]');
  if (progShort) progShort.textContent = `${totalAnswered}/${totalQ}`;

  // Update answer strip cells & word-form rail filled states
  const palette = getTestPaletteItems(test, answers, flags);
  palette.forEach((p) => {
    const palBtn = rootEl.querySelector<HTMLElement>(`[data-pal-id="${p.id}"]`);
    if (palBtn) {
      palBtn.classList.toggle('is-answered', p.answered);
    }
    const inlinePalBtn = rootEl.querySelector<HTMLElement>(`[data-pal-id="${p.id}:inline"]`);
    if (inlinePalBtn) inlinePalBtn.classList.toggle('is-answered', p.answered);
    const stripVal = rootEl.querySelector<HTMLElement>(`[data-ans-strip-val="${p.id}"]`);
    const stripCell = rootEl.querySelector<HTMLElement>(`[data-ans-strip-cell="${p.id}"]`);
    if (stripVal && stripCell) {
      const raw = (answers[p.id] || '').trim();
      stripVal.textContent = raw || '—';
      stripCell.classList.toggle('is-filled', raw.length > 0);
    }
    const railBtn = rootEl.querySelector<HTMLElement>(`[data-wf-rail-btn="${p.id}"]`);
    if (railBtn) {
      railBtn.classList.toggle('is-filled', p.answered);
    }
  });
}
