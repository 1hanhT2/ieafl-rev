import { renderPaperPages } from '../../paperPages';
import { renderExamSheetShell, renderSplitExamLayout } from '../../ui/examLayouts';
import { renderInlineBlank as renderSharedInlineBlank, renderSolutionFeedback } from '../../ui/questionPrimitives';
import type { ReadingQuestion } from '../../workspaceData';
import type { ReadingSplitSection, RenderStructuredExamArgs } from '../types';
import {
  renderCanonicalOcrGroup,
  renderUnifiedReadingBank,
  renderUnifiedReadingQuestion,
} from '../blockRenderer';
import {
  detectMultiSelectGroups,
  esc,
  groupSharedReadingQuestions,
  isInlineReadingCompletion,
} from '../grading';
import { getSectionAnsweredCount, getSectionItemCount } from '../palette';
import { emptyReviewItems, filterReviewItems, renderSectionHeader } from './shared';

/**
 * Unified split-pane Reading renderer for ALL passage-based exams:
 * Cambridge IELTS, NEC/HSGQG, and transcribed Reading papers.
 *
 * Uses a single `renderExamSheetShell` + `renderSplitExamLayout` frame:
 *   - Left pane: passage title, optional diagram scans, paragraphs & optional glossary
 *   - Right pane: question blocks (OCR groups, headings/option banks, inline {{blank}} cards, and unified cards)
 */
export function renderReadingSplitSection(
  section: ReadingSplitSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const sectionAnswered = getSectionAnsweredCount(section, args.answers);
  const sectionTotal = getSectionItemCount(section);
  const headerHtml = renderSectionHeader(
    section,
    sectionAnswered,
    sectionTotal,
    isFirstVisible,
    args.submitted,
    args.paused,
    args.savingAttempt
  );
  const questions = filterReviewItems(section.questions, args);

  if (questions.length === 0) {
    return renderExamSheetShell({
      ariaLabel: section.title,
      readingSplit: true,
      headerHtml,
      bodyHtml: emptyReviewItems,
    });
  }

  const visible = new Set(questions.map((q) => q.id));
  const inlineCompletions = questions.filter((q) => isInlineReadingCompletion(section, q));
  const inlineCompletionIds = new Set(inlineCompletions.map((q) => q.id));
  const headings = section.headingsList?.map(({ numeral, text }) => `${numeral}. ${text}`);
  const groups = groupSharedReadingQuestions(section.questions, headings);
  const mobilePane = args.mobilePane || 'passage';
  const passageTitle = section.passageTitle.trim();
  const showPassageTitle =
    Boolean(passageTitle) && passageTitle.toLowerCase() !== section.title.trim().toLowerCase();
  const interactiveQuestions = section.questions.filter((q) => !inlineCompletionIds.has(q.id));
  const multiById = new Map<string, { questions: ReadingQuestion[]; duplicateIds: Set<string> }>();
  for (const group of detectMultiSelectGroups(interactiveQuestions)) {
    const { duplicateIds } = group.grade(args.answers);
    const info = { questions: group.questions, duplicateIds };
    for (const q of group.questions) multiById.set(q.id, info);
  }

  const passageHtml = `
    ${showPassageTitle ? `<h4 class="t-lead">${esc(passageTitle)}</h4>` : ''}
    ${renderPaperPages(section.paperPages, section.title)}
    <div class="ws-passage-body">
      ${section.paragraphs
        .map((p) => {
          const highlight =
            args.submitted &&
            questions.some((q) => q.num === args.activeQ && q.evidenceParagraph === p.label);
          return `<div class="ws-para${highlight ? ' is-evidence' : ''}" data-para="${esc(p.label)}" data-para-letter="${esc(p.label)}" tabindex="-1">
            <span class="ws-para-tag t-micro fw-600">${esc(p.label)}</span>
            <p class="t-body">${esc(p.text)}</p>
          </div>`;
        })
        .join('')}
    </div>
    ${section.footnotes?.length ? `<aside class="t-small" aria-label="Glossary">${section.footnotes.map((note) => `<p>${esc(note)}</p>`).join('')}</aside>` : ''}
  `;

  let questionsHtml = '';
  if (section.ocrQuestionGroups?.length) {
    const qByNum = new Map<number, ReadingQuestion>();
    for (const q of section.questions) qByNum.set(q.num, q);
    const renderedNums = new Set<number>();
    const groupsHtml = section.ocrQuestionGroups
      .map((grp) => {
        const grpQs = grp.qNums
          .map((n) => qByNum.get(n))
          .filter((q): q is ReadingQuestion => Boolean(q && visible.has(q.id)));
        return renderCanonicalOcrGroup({
          group: grp,
          questions: grpQs,
          args,
          renderedNums,
          multiById,
          groupQuestions: (qs) => groupSharedReadingQuestions(qs),
        });
      })
      .join('');

    const leftover = questions.filter((q) => !renderedNums.has(q.num));
    const leftoverHtml = leftover.length
      ? `<div class="ws-bk-section"><div class="ws-bk-divider"><h4>Additional Questions</h4></div><div class="ws-questions-list">
          ${leftover
            .map((q) =>
              renderUnifiedReadingQuestion({
                question: q,
                group: groupSharedReadingQuestions([q])[0],
                answers: args.answers,
                flags: args.flags,
                crossed: args.crossed,
                activeQ: args.activeQ,
                submitted: args.submitted,
                paused: args.paused,
                correct: Boolean(args.evalResult.itemCorrectMap[q.id]),
                instructions: section.instructions,
                multi: multiById.get(q.id),
                inlineInputMode: true,
              })
            )
            .join('')}
        </div></div>`
      : '';
    questionsHtml = `${groupsHtml}${leftoverHtml}`;
  } else {
    const inlineHtml = inlineCompletions.length
      ? `<div class="ws-bk-section" aria-label="Summary completion">
          <div class="ws-bk-divider"><h4>Summary · Questions ${inlineCompletions[0]?.num}–${inlineCompletions[inlineCompletions.length - 1]?.num}</h4></div>
          <div class="tn-notes-box ws-bk-notes-box">
            <ul class="ws-bk-notes-list">
              ${inlineCompletions
                .map((q) => {
                  const value = args.answers[`${q.id}:inline`] || '';
                  const correct = Boolean(args.evalResult.itemCorrectMap[q.id]);
                  const blankHtml = renderSharedInlineBlank({
                    qid: q.id,
                    num: q.num,
                    value,
                    channel: 'reading',
                    flagged: Boolean(args.flags[q.id]),
                    submitted: args.submitted,
                    paused: args.paused,
                    correct,
                    keyText: q.answer,
                    placeholder: '…',
                    wrapId: `ws-q-${q.num}`,
                    inputAttr: `data-rq-inline="${esc(q.id)}:inline" data-q-num="${q.num}"`,
                  });
                  return `<li class="ws-bk-notes-li">${esc(q.prompt).replace(/\{\{blank\}\}/g, blankHtml)}</li>`;
                })
                .join('')}
            </ul>
            ${
              args.submitted
                ? `<div class="ws-questions-list" style="margin-top:12px;">${inlineCompletions
                    .map((q) => {
                      const correct = Boolean(args.evalResult.itemCorrectMap[q.id]);
                      return renderSolutionFeedback({
                        correct,
                        keyText: correct ? undefined : q.answer,
                        evidenceParagraph: q.evidenceParagraph,
                        explanation: q.explanation,
                        labelCorrect: `Q${q.num} · Correct`,
                        labelWrong: `Q${q.num} · Missed`,
                      });
                    })
                    .join('')}</div>`
                : ''
            }
          </div>
        </div>`
      : '';

    const headingsBoxHtml =
      headings?.length && !groups.some((group) => group.kind === 'heading-bank')
        ? `<div class="ws-headings-box">
            <div class="ws-headings-box-head t-micro fw-600">List of Headings</div>
            <ul class="ws-headings-list t-small">${headings.map((heading) => `<li>${esc(heading)}</li>`).join('')}</ul>
          </div>`
        : '';

    const listHtml = groups
      .map((group) => {
        const shown = group.questions.filter((q) => visible.has(q.id) && !inlineCompletionIds.has(q.id));
        if (!shown.length) return '';
        const isBank = group.kind === 'heading-bank' || group.kind === 'shared-bank';
        return `${isBank ? renderUnifiedReadingBank({ group, answers: args.answers, crossed: args.crossed, locked: args.submitted || args.paused }) : ''}
          ${shown
            .map((q) =>
              renderUnifiedReadingQuestion({
                question: q,
                group,
                answers: args.answers,
                flags: args.flags,
                crossed: args.crossed,
                activeQ: args.activeQ,
                submitted: args.submitted,
                paused: args.paused,
                correct: Boolean(args.evalResult.itemCorrectMap[q.id]),
                instructions: section.instructions,
                multi: multiById.get(q.id),
                inlineInputMode: true,
              })
            )
            .join('')}`;
      })
      .join('');

    questionsHtml = `${headingsBoxHtml}${inlineHtml}<div class="ws-questions-list">${listHtml}</div>`;
  }

  const mobileTabsHtml = `<div class="ws-mobile-pane-tabs" role="tablist" aria-label="Switch reading view">
    <button type="button" class="ws-mobile-pane-btn${mobilePane === 'passage' ? ' is-active' : ''}" data-mobile-pane="passage" role="tab" aria-selected="${mobilePane === 'passage'}">Passage</button>
    <button type="button" class="ws-mobile-pane-btn${mobilePane === 'questions' ? ' is-active' : ''}" data-mobile-pane="questions" role="tab" aria-selected="${mobilePane === 'questions'}">Questions <span class="tnum" data-mobile-sec-count="${esc(section.id)}">(${sectionAnswered}/${sectionTotal})</span></button>
  </div>`;

  return renderExamSheetShell({
    ariaLabel: section.title,
    readingSplit: true,
    headerHtml,
    bodyHtml: renderSplitExamLayout({
      passageHtml,
      questionsHtml,
      mobilePane,
      mobileTabsHtml,
    }),
  });
}
