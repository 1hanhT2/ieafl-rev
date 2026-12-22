import { renderOptionList, renderQuestionBadge, renderQuestionCard } from '../../ui/questionPrimitives';
import type { InlineClozeSection, RenderStructuredExamArgs } from '../types';
import { esc, matchesObjectiveAnswer, normWord, optionLetter } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { emptyReviewItems, filterReviewItems, renderReadingFlag, renderReviewExplanation, renderSectionHeader, renderYourAnswersStrip } from './shared';
import { renderPassageWithInlineInputs } from './wordForm';

export function renderInlineClozeSection(
  section: InlineClozeSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const itemsById = new Map(section.items.map((it) => [it.id, it]));
  const stripEntries = section.items.map((it) => {
    const val = (args.answers[it.id] || '').trim();
    return {
      id: it.id,
      num: it.num,
      displayVal: section.clozeMode === 'guided' && val ? optionLetter(val) : val,
    };
  });

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="${section.clozeMode === 'guided' ? 'ws-nec-guided-layout' : ''}">
      <article class="ws-cloze-passage-frame${section.clozeMode === 'open' ? ' ws-nec-open-cloze' : ''}" id="ws-passage-body">
        <h4 class="t-lead ws-passage-title">${esc(section.passageTitle)}</h4>
        <div class="ws-prose-flow">
          ${renderPassageWithInlineInputs(
            section.passageParagraphs,
            itemsById,
            args,
            section.clozeMode === 'guided' ? 'guided-cloze' : 'open-cloze',
            true
          )}
        </div>
      </article>

      ${
        section.clozeMode === 'guided'
          ? `<div class="ws-guided-grid" role="region" aria-label="Questions" tabindex="0">
              ${section.items
                .map((it) => {
                  const val = args.answers[it.id] || '';
                  const flagged = Boolean(args.flags[it.id]);
                  const isCurrent = args.activeQ === it.num;
                  const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[it.id]);
                  return renderQuestionCard({
                    id: `ws-q-${it.num}`,
                    num: it.num,
                    qid: it.id,
                    isCurrent,
                    submitted: args.submitted,
                    correct: isCorrect,
                    badge: renderQuestionBadge({ qid: it.id, num: it.num, flagged, disabled: args.paused }),
                    promptHtml: 'Choose the best answer',
                    bodyHtml: renderOptionList({
                      locked: args.submitted || args.paused,
                      crossAttr: 'data-cross',
                      items: (it.options || []).map((opt, oi) => {
                        const letterMatch = /^([A-Z])[.)]\s+(.*)$/.exec(opt.trim());
                        return {
                          value: opt,
                          letter: letterMatch ? letterMatch[1] : String.fromCharCode(65 + oi),
                          label: letterMatch ? letterMatch[2] : opt,
                          selected: val === opt,
                          isKey: args.submitted && normWord(opt) === normWord(it.answer),
                          crossed: Boolean(args.crossed[`${it.id}:${oi}`]),
                          crossKey: `${it.id}:${oi}`,
                          btnAttrs: `data-tn-rq="${esc(it.id)}" data-tn-val="${esc(opt)}" aria-pressed="${val === opt}"`,
                        };
                      }),
                    }),
                    feedbackHtml: args.submitted
                      ? `<div class="ws-solution-box t-micro"><strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Key: <span class="fw-600">${esc(it.answer)}</span><br/>${esc(it.explanation)}</div>`
                      : '',
                  });
                })
                .join('')}
            </div>`
          : ''
      }
      </div>

      ${args.submitted ? '' : renderYourAnswersStrip(stripEntries, false)}

      ${
        args.submitted && section.clozeMode === 'open'
          ? `<div class="ws-key-grid">
              <div class="ws-key-grid-head t-micro fw-600">OFFICIAL OPEN CLOZE KEY</div>
              ${section.items
                .map((it) => {
                  const ok = Boolean(args.evalResult.itemCorrectMap[it.id]);
                  const userVal = (args.answers[it.id] || '').trim() || '—';
                  return `
                    <div class="ws-key-row${ok ? ' is-correct' : ' is-wrong'} t-micro">
                      <span class="tnum fw-600">(${it.num})</span>
                      <span><strong>${ok ? 'CORRECT' : 'INCORRECT'}</strong> · Yours: <em>${esc(userVal)}</em> · Key: <strong>${esc(it.answer)}</strong>${it.acceptedAnswers?.length ? ` / ${esc(it.acceptedAnswers.join(' / '))}` : ''} — ${esc(it.explanation)}</span>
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

