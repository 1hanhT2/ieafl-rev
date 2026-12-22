import { renderRootWordChip } from '../../ui/questionPrimitives';
import type { RenderStructuredExamArgs, WordFormPassageSection, WordFormSentencesSection } from '../types';
import { esc, matchesObjectiveAnswer } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { emptyReviewItems, filterReviewItems, renderReadingFlag, renderReviewExplanation, renderSectionHeader, renderYourAnswersStrip } from './shared';

export function renderWordFormSentencesSection(
  section: WordFormSentencesSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const items = filterReviewItems(section.items, args);
  const stripEntries = items.map((it) => ({
    id: it.id,
    num: it.num,
    displayVal: (args.answers[it.id] || '').trim(),
    correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined,
  }));

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}
      ${items.length === 0 ? emptyReviewItems : `
      <ol class="ws-wf-list">
        ${items
          .map((it) => {
            const val = args.answers[it.id] || '';
            const flagged = Boolean(args.flags[it.id]);
            const isCurrent = args.activeQ === it.num;
            const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[it.id]);
            const parts = it.sentence.split('{{blank}}');
            const inputHtml = `<input type="text" class="ws-inline-blank ws-wf-blank t-body${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" data-rq-inline="${esc(it.id)}" data-q-num="${it.num}" value="${esc(val)}" placeholder="(${it.num}) type form…" autocomplete="off" spellcheck="false" aria-label="Question ${it.num} word form of ${esc(it.rootWord)}" ${args.submitted || args.paused ? 'disabled' : ''}/>`;
            const renderedSentence =
              parts.length >= 2
                ? `${esc(parts[0])}${inputHtml}${esc(parts.slice(1).join(' '))}`
                : `${esc(it.sentence)} ${inputHtml}`;

            return `
              <li class="ws-wf-row${isCurrent ? ' is-current' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${it.num}" data-q-num="${it.num}">
                <div class="ws-wf-row-main">
                  <span class="ws-mcq-num tnum fw-600">${it.num}.</span>
                  <div class="ws-wf-sentence t-body">
                    ${renderedSentence}
                    <span class="ws-wf-root fw-600">(${esc(it.rootWord)})</span>
                  </div>
                  <button type="button" class="chip-toggle t-micro" data-flag-q="${esc(it.id)}" aria-pressed="${flagged ? 'true' : 'false'}">
                    ${flagged ? 'Flagged' : 'Flag'}
                  </button>
                </div>
                ${
                  args.submitted
                    ? `<div class="ws-solution-box t-micro">
                        <strong>${isCorrect ? 'Correct' : 'Missed'}</strong>${isCorrect ? '' : ` · Key: <span class="fw-600">${esc(it.answer)}</span>${it.acceptedAnswers?.length ? ` (also accepted: ${esc(it.acceptedAnswers.join(', '))})` : ''}`}
                        ${renderReviewExplanation(it.explanation)}
                      </div>`
                    : ''
                }
              </li>
            `;
          })
          .join('')}
      </ol>
      ${renderYourAnswersStrip(stripEntries, args.submitted)}
      `}
    </section>
  `;
}

function renderPassageTextWithExampleRoots(text: string): string {
  const re = /\(\s*0\s*\.\s*([A-Z][A-Za-z'-]*)\s*\)/g;
  let html = '';
  let cursor = 0;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    html += esc(text.slice(cursor, start));
    html += renderRootWordChip(m[1], { isExample: true, exampleLabel: '0' });
    cursor = start + m[0].length;
  }
  html += esc(text.slice(cursor));
  return html;
}

export function renderPassageWithInlineInputs(
  paragraphs: string[],
  itemsById: Map<string, { id: string; num: number; answer: string; rootWord?: string }>,
  args: RenderStructuredExamArgs,
  mode: 'word-form' | 'open-cloze' | 'guided-cloze',
  listeningStyle = false
): string {
  return paragraphs
    .map((para) => {
      const tokens = para.split(/(\{\{[^}]+\}\})/g);
      const html = tokens
        .map((tok) => {
          const m = tok.match(/^\{\{([^}]+)\}\}$/);
          if (!m) return mode === 'word-form' ? renderPassageTextWithExampleRoots(tok) : esc(tok);
          const itemId = m[1];
          const item = itemsById.get(itemId);
          if (!item) return '';
          const val = args.answers[item.id] || '';
          const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[item.id]);
          const isCurrent = args.activeQ === item.num;

          if (listeningStyle) {
            const flagged = Boolean(args.flags[item.id]);
            const badge = `<button type="button" class="tn-q-badge${flagged ? ' is-flagged' : ''}" data-flag-q="${esc(item.id)}" title="Click to flag Q${item.num}" aria-label="Flag question ${item.num}" aria-pressed="${flagged}" ${args.paused ? 'disabled' : ''}>${item.num}</button>`;
            const state = args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : '';
            if (mode === 'guided-cloze') {
              const label = val ? val.replace(/^[A-D]\.\s*/i, '') : '…';
              return `<span class="tn-blank-wrap">${badge}<button type="button" class="tn-blank-input ws-nec-guided-blank${state}" data-guided-focus="${item.num}" data-guided-slot="${esc(item.id)}" aria-label="Choose answer for question ${item.num}">${esc(label)}</button></span>`;
            }
            const rootChip =
              mode === 'word-form' && item.rootWord
                ? renderRootWordChip(item.rootWord)
                : '';
            return `<span class="tn-blank-wrap" id="ws-q-${item.num}" data-q-num="${item.num}">${badge}<input type="text" class="tn-blank-input${state}" data-rq-inline="${esc(item.id)}" data-q-num="${item.num}" data-wf-rail-target="${esc(item.id)}" value="${esc(val)}" placeholder="…" autocomplete="off" spellcheck="false" aria-label="Blank ${item.num}" ${args.submitted || args.paused ? 'disabled' : ''}/>${rootChip}</span>`;
          }

          if (mode === 'guided-cloze') {
            const labelText = val ? val.replace(/^[A-D]\.\s*/i, '') : 'choose…';
            return `<button type="button" class="ws-guided-slot tnum${val ? ' is-filled' : ''}${isCurrent ? ' is-current' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" data-guided-focus="${item.num}" data-guided-slot="${esc(item.id)}" aria-label="Blank ${item.num}"><strong>(${item.num})</strong> <span>${esc(labelText)}</span></button>`;
          }

              return `<span class="ws-inline-blank-wrap" id="ws-q-${item.num}" data-q-num="${item.num}"><strong class="ws-blank-num t-micro tnum">(${item.num})</strong><input type="text" class="ws-inline-blank${mode === 'word-form' ? ' is-wf' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" data-rq-inline="${esc(item.id)}" data-q-num="${item.num}" data-wf-rail-target="${esc(item.id)}" value="${esc(val)}" placeholder="${mode === 'word-form' ? (item.rootWord ? esc(item.rootWord.toLowerCase()) + '…' : 'word…') : 'ONE WORD'}" autocomplete="off" spellcheck="false" aria-label="Blank ${item.num}" ${args.submitted || args.paused ? 'disabled' : ''}/>${mode === 'open-cloze' ? renderReadingFlag(item, args.flags) : ''}</span>`;
        })
        .join('');
      return `<p class="t-body ws-prose-p">${html}</p>`;
    })
    .join('');
}

export function renderWordFormPassageSection(
  section: WordFormPassageSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const hideRail = true;
  const hasWordBank = Boolean(section.wordBank?.length);
  const hideRoots = hasWordBank;
  const itemsById = new Map(section.items.map((it) => [it.id, hideRoots ? { ...it, rootWord: '' } : it]));
  const stripEntries = section.items.map((it) => ({
    id: it.id,
    num: it.num,
    displayVal: (args.answers[it.id] || '').trim(),
  }));

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      ${section.wordBank?.length ? `<div class="ws-word-bank" role="group" aria-label="Word bank">
        <div class="ws-word-bank-label t-micro fw-600">Word bank</div>
        <ul class="ws-word-bank-list">${section.wordBank.map((word) => `<li>${esc(word)}</li>`).join('')}</ul>
      </div>` : ''}
      <div class="ws-wf-passage-box${hideRail ? ' is-full-width' : ''}">
        <div class="ws-wf-passage-prose" id="ws-passage-body">
          <h4 class="t-lead ws-passage-title">${esc(section.passageTitle)}</h4>
          <div class="ws-prose-flow">
            ${renderPassageWithInlineInputs(section.passageParagraphs, itemsById, args, 'word-form', true)}
          </div>
        </div>
        ${hideRail ? '' : `<aside class="ws-wf-rail" aria-label="Root words column">
          <div class="ws-wf-rail-head t-micro fw-600">ROOT WORDS</div>
          <ol class="ws-wf-rail-list">
            ${section.items
              .map((it) => {
                const filled = (args.answers[it.id] || '').trim().length > 0;
                const isCurrent = args.activeQ === it.num;
                const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[it.id]);
                return `
                  <li>
                    <button type="button" class="ws-wf-rail-item tnum${isCurrent ? ' is-current' : ''}${filled ? ' is-filled' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" data-wf-rail-btn="${esc(it.id)}" data-q-num="${it.num}">
                      <span class="t-micro fw-600">${it.num}.</span>
                      <span class="t-small fw-600">${esc(it.rootWord)}</span>
                    </button>
                    ${renderReadingFlag(it, args.flags)}
                  </li>
                `;
              })
              .join('')}
          </ol>
        </aside>`}
      </div>

      ${args.submitted ? '' : renderYourAnswersStrip(stripEntries, false)}

      ${
        args.submitted
          ? `<div class="ws-key-grid">
              <div class="ws-key-grid-head t-micro fw-600">OFFICIAL KEY &amp; EXPLANATIONS</div>
              ${section.items
                .map((it) => {
                  const ok = Boolean(args.evalResult.itemCorrectMap[it.id]);
                  const userVal = (args.answers[it.id] || '').trim() || '—';
                  return `
                    <div class="ws-key-row${ok ? ' is-correct' : ' is-wrong'} t-micro">
                      <span class="tnum fw-600">${it.num}. (${esc(it.rootWord)})</span>
                      <span><strong>${ok ? 'CORRECT' : 'INCORRECT'}</strong> · Yours: <em>${esc(userVal)}</em> · Key: <strong>${esc(it.answer)}</strong> — ${esc(it.explanation)}</span>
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

