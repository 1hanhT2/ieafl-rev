import type { ErrorCorrectionSection, RenderStructuredExamArgs } from '../types';
import { esc } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { renderReadingFlag, renderReviewExplanation, renderSectionHeader, renderYourAnswersStrip } from './shared';

export function renderErrorSelection(text: string, rowId: string, number: number, locked: boolean): string {
  const marker = locked
    ? `<span class="ws-err-marker" aria-label="Selection ${number}">${number}</span>`
    : `<button type="button" class="ws-err-marker" data-err-marker aria-label="Selection ${number} options" aria-expanded="false">${number}</button><button type="button" class="ws-err-remove" data-err-remove="${esc(rowId)}" aria-label="Remove selection ${number} and its answer" title="Remove selection and answer" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v6m4-6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  return `<mark class="ws-err-selection">${esc(text)}${marker}</mark>`;
}

export function renderErrorCorrectionSection(
  section: ErrorCorrectionSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const ecEval = args.submitted ? args.evalResult.errorCorrectionEvals[section.id] : undefined;
  const selectMistakes = section.id === 'nec25-correct';

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.keys.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="ws-err-passage">
        ${section.passageTitle ? `<div class="ws-err-passage-head t-small fw-600">${esc(section.passageTitle)}</div>` : ''}
        <p class="t-micro ws-err-hint">${selectMistakes ? 'Select a word or phrase to add it to the next answer row. Markers 1–5 correspond to questions 41–45; select a marker to remove its answer.' : 'Tip: Click any numbered line below to drop its line number into your next empty row.'}</p>
        <div class="ws-err-lines" id="ws-passage-body">
          ${section.lines
            .map((ln) => {
              const hasOfficialError = args.submitted && section.keys.some((k) => k.lineNum === ln.lineNum);
              if (selectMistakes) {
                const ranges = section.keys.map((row, index) => {
                  const mistake = (args.answers[`${row.id}:mistake`] || '').trim();
                  const start = Number(args.answers[`${row.id}:line`]) === ln.lineNum && mistake ? ln.text.indexOf(mistake) : -1;
                  return { start, end: start + mistake.length, rowId: row.id, number: index + 1 };
                }).filter((range) => range.start >= 0).sort((a, b) => a.start - b.start);
                let cursor = 0;
                let text = '';
                for (const range of ranges) {
                  if (range.start < cursor) continue;
                  text += esc(ln.text.slice(cursor, range.start)) + renderErrorSelection(ln.text.slice(range.start, range.end), range.rowId, range.number, args.submitted || args.paused);
                  cursor = range.end;
                }
                text += esc(ln.text.slice(cursor));
                return `<div class="ws-err-line${hasOfficialError ? ' is-error-line' : ''}"><span class="ws-err-lnum t-micro tnum fw-600">Line ${ln.lineNum}</span><span class="ws-err-ltext t-body" data-err-select-line="${ln.lineNum}" data-err-original="${esc(ln.text)}"${args.submitted || args.paused ? ' data-err-locked' : ''}>${text}</span></div>`;
              }
              return `
                <button type="button" class="ws-err-line${hasOfficialError ? ' is-error-line' : ''}" data-err-line-pick="${ln.lineNum}" ${args.submitted || args.paused ? 'disabled' : ''}>
                  <span class="ws-err-lnum t-micro tnum fw-600">Line ${ln.lineNum}</span>
                  <span class="ws-err-ltext t-body">${esc(ln.text)}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="ws-err-table-wrap">
        <div class="ws-ans-strip-head t-micro fw-600">Your answers: (Any order accepted — list Line, Mistake, and Correction)</div>
        <table class="ws-err-table">
          <thead>
            <tr class="t-micro">
              <th style="width:54px;">#</th>
              <th style="width:92px;">Line</th>
              <th>Mistake</th>
              <th>Correction</th>
              ${args.submitted ? '<th style="width:110px;">Status</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${section.keys
              .map((rowSlot) => {
                const lineVal = args.answers[`${rowSlot.id}:line`] || '';
                const mistakeVal = args.answers[`${rowSlot.id}:mistake`] || '';
                const correctionVal = args.answers[`${rowSlot.id}:correction`] || '';
                const rowEval = ecEval?.rows[rowSlot.id];
                const rowCls =
                  args.submitted && rowEval
                    ? rowEval.status === 'correct'
                      ? ' is-correct'
                      : rowEval.status === 'partial'
                        ? ' is-partial'
                        : ' is-wrong'
                    : '';
                return `
                  <tr class="ws-err-tr${rowCls}" id="ws-q-${rowSlot.num}" data-q-num="${rowSlot.num}">
                    <td class="t-micro fw-600 tnum">${selectMistakes
                      ? `<button type="button" class="tn-q-badge${args.flags[rowSlot.id] ? ' is-flagged' : ''}" data-flag-q="${esc(rowSlot.id)}" aria-label="Flag question ${rowSlot.num}" aria-pressed="${Boolean(args.flags[rowSlot.id])}" title="Click to flag Q${rowSlot.num}" ${args.paused ? 'disabled' : ''}>${rowSlot.num}</button>`
                      : `${rowSlot.num}. ${renderReadingFlag(rowSlot, args.flags)}`}</td>
                    <td>
                      <input type="text" inputmode="numeric" class="ws-err-input t-small tnum" data-err-field="line" data-err-row="${esc(rowSlot.id)}" data-q-num="${rowSlot.num}" value="${esc(lineVal)}" placeholder="1–${section.lines.length}" autocomplete="off" ${args.submitted || args.paused ? 'disabled' : ''}/>
                    </td>
                    <td>
                      <input type="text" class="ws-err-input t-small" data-err-field="mistake" data-err-row="${esc(rowSlot.id)}" data-q-num="${rowSlot.num}" value="${esc(mistakeVal)}" placeholder="Incorrect word / phrase…" autocomplete="off" spellcheck="false" ${args.submitted || args.paused ? 'disabled' : ''}/>
                    </td>
                    <td>
                      <input type="text" class="ws-err-input t-small" data-err-field="correction" data-err-row="${esc(rowSlot.id)}" data-q-num="${rowSlot.num}" value="${esc(correctionVal)}" placeholder="Corrected word / phrase…" autocomplete="off" spellcheck="false" ${args.submitted || args.paused ? 'disabled' : ''}/>
                    </td>
                    ${
                      args.submitted && rowEval
                        ? `<td class="t-micro fw-600">${rowEval.status === 'correct' ? 'CORRECT' : rowEval.status === 'partial' ? 'PARTIAL' : 'INCORRECT'}</td>`
                        : ''
                    }
                  </tr>
                  ${
                    args.submitted && rowEval
                      ? `<tr class="ws-err-feedback-row${rowCls}"><td colspan="5" class="t-micro">${esc(rowEval.note)}</td></tr>`
                      : ''
                  }
                `;
              })
              .join('')}
          </tbody>
        </table>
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
                      <span class="tnum fw-600">Line ${k.lineNum} · ${found ? 'FOUND' : 'MISSED'}</span>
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

