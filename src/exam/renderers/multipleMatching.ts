import { renderLetterTileGroup, renderQuestionBadge, renderQuestionCard } from '../../ui/questionPrimitives';
import type { MultipleMatchingSection, RenderStructuredExamArgs } from '../types';
import { esc } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { emptyReviewItems, filterReviewItems, renderLocateEvidence, renderReviewExplanation, renderSectionHeader, renderYourAnswersStrip } from './shared';

export function renderMultipleMatchingSection(
  section: MultipleMatchingSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const letters = section.sections.map((s) => s.letter);
  const statements = filterReviewItems(section.statements, args);
  const stripEntries = statements.map((st) => ({
    id: st.id,
    num: st.num,
    displayVal: (args.answers[st.id] || '').trim().toUpperCase(),
    correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[st.id]) : undefined,
  }));

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" data-reading-split aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.statements.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}
      ${statements.length === 0 ? emptyReviewItems : `
      <div class="ws-reading-split ws-tpl-sheet-flush" style="margin-top:16px;">
        <article class="ws-passage-pane ws-nec-reading-passage" id="ws-passage-body" aria-label="Matching sections">
          <h4 class="t-lead">${esc(section.passageTitle)}</h4>
          <p class="t-micro" style="margin-top:4px;opacity:0.75;">Select any phrase and right-click to highlight (or press Alt+H) to mark evidence.</p>
          <div class="ws-passage-body">
            ${section.sections
              .map((sec) => {
                const isEvidence =
                  args.submitted &&
                  statements.some((st) => st.num === args.activeQ && st.answer === sec.letter);
                return `
                  <div class="ws-para${isEvidence ? ' is-evidence' : ''}" data-para="${esc(sec.letter)}" data-para-letter="${esc(sec.letter)}" tabindex="-1">
                    <span class="ws-para-tag t-micro fw-600">${esc(sec.letter)}</span>
                    <div>
                      ${sec.title ? `<p class="t-small fw-600" style="margin-bottom:4px;">${esc(sec.title)}</p>` : ''}
                      <p class="t-body">${esc(sec.text)}</p>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </article>

        <div class="ws-questions-pane ws-nec-reading-passage" aria-label="Matching statements matrix">
          <div class="ws-questions-list">${statements.map((st) => {
            const val = (args.answers[st.id] || '').trim().toUpperCase();
            const correct = args.submitted && Boolean(args.evalResult.itemCorrectMap[st.id]);
            const flagged = Boolean(args.flags[st.id]);
            const bodyHtml = `<div class="ws-nec-matching-row">
              ${renderLetterTileGroup({
                variant: 'mm',
                locked: args.submitted || args.paused,
                ariaLabel: `Choose a section for question ${st.num}`,
                options: letters.map((letter) => ({
                  letter,
                  selected: val === letter,
                  isKey: args.submitted && st.answer === letter,
                  btnAttrs: `data-mm-pick="${esc(st.id)}:${esc(letter)}" data-q-num="${st.num}"`,
                })),
              })}
            </div>`;
            const feedbackHtml = args.submitted
              ? `<div class="ws-solution-box t-micro"><strong>${correct ? 'Correct' : 'Missed'}</strong>${correct ? '' : ` · Key: <strong>Section ${esc(st.answer)}</strong>`}${renderLocateEvidence(st.answer)}${renderReviewExplanation(st.explanation)}</div>`
              : '';
            return renderQuestionCard({
              id: `ws-q-${st.num}`,
              num: st.num,
              submitted: args.submitted,
              correct,
              badge: renderQuestionBadge({ qid: st.id, num: st.num, channel: 'reading', flagged, disabled: args.paused }),
              promptHtml: esc(st.statement),
              bodyHtml,
              feedbackHtml,
            });
          }).join('')}</div>
        </div>
      </div>
      ${renderYourAnswersStrip(stripEntries, args.submitted)}
      `}
    </section>
  `;
}
