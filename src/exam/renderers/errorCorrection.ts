import {
  renderErrorPickableLine,
  renderExplainWhyTrigger,
  renderQuestionBadge,
  renderQuestionCard,
  renderSolutionFeedback,
  resolveWholeWordSpan,
  tokenizeErrorLine,
} from '../../ui/questionPrimitives';
import type { ErrorCorrectionSection, RenderStructuredExamArgs } from '../types';
import { esc } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { renderSectionHeader } from './shared';

/** @deprecated Kept for legacy compatibility until workspace.ts removes its import. */
export function renderErrorSelection(text: string, rowId: string, number: number, locked: boolean): string {
  const marker = locked
    ? `<span class="ws-err-marker" aria-label="Selection ${number}">${number}</span>`
    : `<button type="button" class="ws-err-marker" data-err-marker aria-label="Selection ${number} options" aria-expanded="false">${number}</button><button type="button" class="ws-err-remove" data-err-remove="${esc(rowId)}" aria-label="Remove selection ${number} and its answer" title="Remove selection and answer" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v6m4-6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  return `<mark class="ws-err-selection">${esc(text)}${marker}</mark>`;
}

interface ParsedSpan {
  lineNum: number;
  startIdx: number;
  endIdx: number;
}

function parseSavedSpan(raw: string | undefined): ParsedSpan | null {
  if (!raw) return null;
  const parts = raw.trim().split(':');
  if (parts.length !== 3) return null;
  const lineNum = Number(parts[0]);
  const startIdx = Number(parts[1]);
  const endIdx = Number(parts[2]);
  if (
    !Number.isInteger(lineNum) ||
    !Number.isInteger(startIdx) ||
    !Number.isInteger(endIdx) ||
    lineNum < 1 ||
    startIdx < 0 ||
    endIdx < startIdx
  ) {
    return null;
  }
  return { lineNum, startIdx, endIdx };
}

export function renderErrorCorrectionSection(
  section: ErrorCorrectionSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const ecEval = args.submitted ? args.evalResult.errorCorrectionEvals[section.id] : undefined;
  const requireLine = section.lineNumbered !== false;
  const locked = args.submitted || args.paused;

  const lineTokens = new Map(section.lines.map((ln) => [ln.lineNum, tokenizeErrorLine(ln.text)]));
  const lineWordCount = new Map(
    section.lines.map((ln) => [ln.lineNum, (lineTokens.get(ln.lineNum) || []).filter((t) => t.isWord).length])
  );

  // Resolve each slot's picked span: prefer explicit `:span`, fall back to whole-word phrase match.
  const slotSpanById = new Map<string, ParsedSpan>();
  const picksByLine = new Map<
    number,
    Array<{ rowId: string; num: number; startIdx: number; endIdx: number; status?: 'correct' | 'partial' | 'wrong' }>
  >();

  for (const rowSlot of section.keys) {
    const rowEval = ecEval?.rows[rowSlot.id];
    const saved = parseSavedSpan(args.answers[`${rowSlot.id}:span`]);
    let resolved: ParsedSpan | null = null;

    if (saved) {
      const wc = lineWordCount.get(saved.lineNum) ?? 0;
      if (saved.endIdx < wc) {
        resolved = saved;
      }
    }

    if (!resolved) {
      const mistakeVal = (args.answers[`${rowSlot.id}:mistake`] || '').trim();
      if (mistakeVal) {
        const lineHint = Number(args.answers[`${rowSlot.id}:line`]);
        const candidateLines =
          requireLine && Number.isInteger(lineHint) && lineHint >= 1
            ? section.lines.filter((ln) => ln.lineNum === lineHint)
            : Number.isInteger(lineHint) && lineHint >= 1
              ? [...section.lines.filter((ln) => ln.lineNum === lineHint), ...section.lines.filter((ln) => ln.lineNum !== lineHint)]
              : section.lines;
        for (const ln of candidateLines) {
          const span = resolveWholeWordSpan(lineTokens.get(ln.lineNum) || [], mistakeVal);
          if (span) {
            resolved = { lineNum: ln.lineNum, startIdx: span.startIdx, endIdx: span.endIdx };
            break;
          }
        }
      }
    }

    if (resolved) {
      slotSpanById.set(rowSlot.id, resolved);
      const list = picksByLine.get(resolved.lineNum) || [];
      list.push({
        rowId: rowSlot.id,
        num: rowSlot.num,
        startIdx: resolved.startIdx,
        endIdx: resolved.endIdx,
        status: args.submitted && rowEval ? rowEval.status : undefined,
      });
      picksByLine.set(resolved.lineNum, list);
    }
  }

  // After submit, collect missed target ranges per line for visual underline cues.
  const missedByLine = new Map<number, Array<{ startIdx: number; endIdx: number; correction: string }>>();
  if (args.submitted && ecEval) {
    for (const k of section.keys) {
      if (ecEval.matchedKeyIds.has(k.id)) continue;
      const span = resolveWholeWordSpan(lineTokens.get(k.lineNum) || [], k.mistake);
      if (!span) continue;
      const list = missedByLine.get(k.lineNum) || [];
      list.push({ startIdx: span.startIdx, endIdx: span.endIdx, correction: k.correction });
      missedByLine.set(k.lineNum, list);
    }
  }

  const passageLinesHtml = section.lines
    .map((ln) => {
      const hasOfficialError = args.submitted && section.keys.some((k) => k.lineNum === ln.lineNum);
      const lineHtml = renderErrorPickableLine({
        lineNum: ln.lineNum,
        text: ln.text,
        picks: picksByLine.get(ln.lineNum) || [],
        missedRanges: missedByLine.get(ln.lineNum) || [],
        locked,
      });
      return `<div class="ws-err-line${hasOfficialError ? ' is-error-line' : ''}${requireLine ? '' : ' is-unnumbered'}" data-err-line-num="${ln.lineNum}">${
        requireLine
          ? `<span class="ws-err-lnum t-micro tnum fw-600">Line ${ln.lineNum}</span>`
          : ''
      }<span class="ws-err-ltext t-body">${lineHtml}</span></div>`;
    })
    .join('');

  const slotCardsHtml = section.keys
    .map((rowSlot) => {
      const lineVal = (args.answers[`${rowSlot.id}:line`] || '').trim();
      const mistakeVal = (args.answers[`${rowSlot.id}:mistake`] || '').trim();
      const correctionVal = args.answers[`${rowSlot.id}:correction`] || '';
      const flagged = Boolean(args.flags[rowSlot.id]);
      const isCurrent = args.activeQ === rowSlot.num;
      const rowEval = ecEval?.rows[rowSlot.id];
      const isCorrect = args.submitted && rowEval?.status === 'correct';
      const isPartial = args.submitted && rowEval?.status === 'partial';
      const stateCls = args.submitted && rowEval
        ? isCorrect
          ? ' is-correct'
          : isPartial
            ? ' is-partial'
            : ' is-wrong'
        : '';

      const span = slotSpanById.get(rowSlot.id);
      const displayLine = span ? span.lineNum : (lineVal || '');
      const hasPick = Boolean(mistakeVal);
      const pickBadgeHtml = hasPick
        ? `<span class="ws-err-slot-pick${isPartial ? ' is-partial' : ''}">${
            requireLine && displayLine ? `<span class="ws-err-slot-line t-micro tnum">Line ${esc(String(displayLine))} · </span>` : ''
          }<span class="ws-err-slot-word">"${esc(mistakeVal)}"</span>${
            locked
              ? ''
              : `<button type="button" class="ws-err-pick-clear" data-err-clear-row="${esc(rowSlot.id)}" aria-label="Remove Q${rowSlot.num} selection" title="Remove selection">×</button>`
          }</span>`
        : `<span class="ws-err-slot-empty t-micro">Click a word in the passage to mark…</span>`;

      const inputHtml = `<input type="text" class="tn-blank-input ws-err-corr-input${stateCls}" data-err-field="correction" data-err-row="${esc(rowSlot.id)}" data-q-num="${rowSlot.num}" value="${esc(correctionVal)}" placeholder="Write correction…" autocomplete="off" spellcheck="false" ${locked ? 'disabled' : ''}/>`;

      const feedbackHtml = args.submitted && rowEval
        ? renderSolutionFeedback({
            correct: isCorrect,
            explanation: rowEval.note,
            labelCorrect: 'Correct',
            labelWrong: isPartial ? 'Partial' : 'Missed',
            explainTriggerHtml: renderExplainWhyTrigger({
              qid: rowSlot.id,
              num: rowSlot.num,
              prompt: requireLine
                ? `Find and correct the error on Line ${rowSlot.lineNum}: "${rowSlot.mistake}"`
                : `Find and correct the error: "${rowSlot.mistake}"`,
              userAnswer: mistakeVal ? `${mistakeVal} → ${correctionVal || '—'}` : '',
              correctAnswer: `${rowSlot.mistake} → ${rowSlot.correction}`,
            }),
          })
        : '';

      return renderQuestionCard({
        id: `ws-q-${rowSlot.num}`,
        num: rowSlot.num,
        qid: rowSlot.id,
        isCurrent,
        submitted: args.submitted,
        correct: isCorrect,
        extraClass: `ws-err-slot-card${isPartial ? ' is-partial' : ''}`,
        badge: renderQuestionBadge({
          qid: rowSlot.id,
          num: rowSlot.num,
          channel: 'reading',
          flagged,
          disabled: args.paused,
        }),
        promptHtml: pickBadgeHtml,
        bodyHtml: `<div class="ws-err-slot-input-row">${inputHtml}</div>`,
        feedbackHtml,
      });
    })
    .join('');

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.keys.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="ws-err-split">
        <div class="ws-err-passage">
          ${section.passageTitle ? `<div class="ws-err-passage-head t-small fw-600">${esc(section.passageTitle)}</div>` : ''}
          <p class="t-micro ws-err-hint">Click any word in the passage to mark a mistake (click an adjacent word to extend to a phrase). Normal highlighting is disabled here.</p>
          <div class="ws-err-lines" data-err-passage="true">
            ${passageLinesHtml}
          </div>
        </div>

        <div class="ws-err-slots">
          <div class="ws-ans-strip-head t-micro fw-600">Your answers (${answeredInSec}/${section.keys.length} marked)</div>
          <div class="ws-err-slot-list">
            ${slotCardsHtml}
          </div>
        </div>
      </div>

      ${
        args.submitted && ecEval
          ? `<div class="ws-key-grid">
              <div class="ws-key-grid-head t-micro fw-600">OFFICIAL ERROR CORRECTION KEY (${ecEval.correctCount}/${ecEval.totalCount} FOUND)</div>
              ${section.keys
                .map((k) => {
                  const found = ecEval.matchedKeyIds.has(k.id);
                  return `
                    <div class="ws-key-row${found ? ' is-correct' : ' is-wrong'} t-micro">
                      <span class="tnum fw-600">${requireLine ? `Line ${k.lineNum} · ` : ''}${found ? 'FOUND' : 'MISSED'}</span>
                      <span><strong>${esc(k.mistake)}</strong> → <strong>${esc(k.correction)}</strong> — ${esc(k.explanation)}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : ''
      }
    </section>
  `;
}
