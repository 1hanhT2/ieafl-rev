import { renderExplainWhyTrigger, renderLetterTileGroup, renderOptionList, renderQuestionBadge, renderQuestionCard } from '../../ui/questionPrimitives';
import type { McqSheetSection, RenderStructuredExamArgs } from '../types';
import { formatQuestionStem, isBareLetterOptionSet } from '../blockRenderer';
import { esc, normWord, optionLetter } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { emptyReviewItems, filterReviewItems, renderReviewExplanation, renderSectionHeader, renderYourAnswersStrip } from './shared';

export function renderMcqSheetSection(section: McqSheetSection, args: RenderStructuredExamArgs, isFirstVisible: boolean): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const items = filterReviewItems(section.items, args);
  const locked = args.submitted || args.paused;
  const stripEntries = items.map((it) => {
    const val = args.answers[it.id] || '';
    return {
      id: it.id,
      num: it.num,
      displayVal: val ? optionLetter(val) : '',
      correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined,
    };
  });

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}
      ${items.length === 0 ? emptyReviewItems : `
      <div class="ws-mcq-list">
        ${items
          .map((it) => {
            const val = args.answers[it.id] || '';
            const flagged = Boolean(args.flags[it.id]);
            const isCurrent = args.activeQ === it.num;
            const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[it.id]);
            const feedbackHtml = args.submitted
              ? `<div class="ws-solution-box t-micro"><strong>${isCorrect ? 'Correct' : 'Missed'}</strong>${isCorrect ? '' : ` · Key: <span class="fw-600">${esc(it.answer)}</span>`}${renderReviewExplanation(it.explanation)}${renderExplainWhyTrigger({
                  qid: it.id,
                  num: it.num,
                  prompt: it.stem,
                  userAnswer: val,
                  correctAnswer: it.answer,
                  options: it.options,
                })}</div>`
              : '';
            const bareLetters = isBareLetterOptionSet(it.options);
            return renderQuestionCard({
              id: `ws-q-${it.num}`,
              num: it.num,
              isCurrent,
              submitted: args.submitted,
              correct: isCorrect,
              badge: renderQuestionBadge({ qid: it.id, num: it.num, channel: 'reading', flagged, disabled: args.paused }),
              promptHtml: `${formatQuestionStem(it.stem)}${it.tag ? ` <span class="ws-mcq-tag t-micro">${esc(it.tag)}</span>` : ''}`,
              bodyHtml: bareLetters
                ? renderLetterTileGroup({
                    variant: 'mm',
                    locked,
                    ariaLabel: `Question ${it.num} options`,
                    options: it.options.map((opt) => ({
                      letter: opt.trim(),
                      selected: val === opt,
                      isKey: args.submitted && normWord(opt) === normWord(it.answer),
                      btnAttrs: `data-tn-rq="${esc(it.id)}" data-tn-val="${esc(opt)}"`,
                    })),
                  })
                : renderOptionList({
                    locked,
                    crossAttr: 'data-cross',
                    items: it.options.map((opt, oi) => {
                      const letterMatch = /^([A-Z])[.)]\s+(.*)$/.exec(opt.trim());
                      return {
                        value: opt,
                        letter: letterMatch ? letterMatch[1] : String.fromCharCode(65 + oi),
                        label: letterMatch ? letterMatch[2] : opt,
                        selected: val === opt,
                        isKey: args.submitted && normWord(opt) === normWord(it.answer),
                        crossed: Boolean(args.crossed[`${it.id}:${oi}`]),
                        crossKey: `${it.id}:${oi}`,
                        btnAttrs: `data-tn-rq="${esc(it.id)}" data-tn-val="${esc(opt)}"`,
                      };
                    }),
                  }),
              feedbackHtml,
            });
          })
          .join('')}
      </div>
      ${renderYourAnswersStrip(stripEntries, args.submitted)}
      `}
    </section>
  `;
}
