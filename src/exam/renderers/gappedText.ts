import { renderDragDropBank, renderQuestionBadge } from '../../ui/questionPrimitives';
import type { GappedTextSection, RenderStructuredExamArgs } from '../types';
import { esc, normWord } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { emptyReviewItems, filterReviewItems, renderReadingFlag, renderReviewExplanation, renderSectionHeader, renderYourAnswersStrip } from './shared';

export function renderGappedTextSection(
  section: GappedTextSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const slotsById = new Map(section.slots.map((s) => [s.id, s]));
  const bankByLetter = new Map(section.bank.map((b) => [b.letter, b]));

  // Map letter -> slot num where it's currently placed
  const usedByLetter = new Map<string, number>();
  section.slots.forEach((sl) => {
    const chosen = (args.answers[sl.id] || '').trim().toUpperCase();
    if (chosen) usedByLetter.set(chosen, sl.num);
  });

  // Determine active slot for quick assignment from bank
  const activeSlot =
    section.slots.find((sl) => sl.num === args.activeQ) ||
    section.slots.find((sl) => !(args.answers[sl.id] || '').trim()) ||
    section.slots[0];

  const stripEntries = section.slots.map((sl) => ({
    id: sl.id,
    num: sl.num,
    displayVal: (args.answers[sl.id] || '').trim().toUpperCase(),
    correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[sl.id]) : undefined,
  }));

  return `
    <section class="ws-pane ws-tpl-sheet ws-unified-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.slots.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="ws-gapped-split">
        <article class="ws-gapped-article" id="ws-passage-body">
          <h4 class="t-lead ws-passage-title">${esc(section.articleTitle)}</h4>
          ${section.articleSubtitle ? `<p class="t-small" style="opacity:0.78;margin-bottom:12px;">${esc(section.articleSubtitle)}</p>` : ''}
          <div class="ws-gapped-flow">
            ${section.segments
              .map((seg) => {
                if (seg.kind === 'paragraph') {
                  return `<p class="t-body ws-prose-p">${esc(seg.text)}</p>`;
                }
                const slot = slotsById.get(seg.slotId);
                if (!slot) return '';
                const val = (args.answers[slot.id] || '').trim().toUpperCase();
                const placed = val ? bankByLetter.get(val) : undefined;
                const isTarget = activeSlot?.id === slot.id;
                const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[slot.id]);
                const flagged = Boolean(args.flags[slot.id]);

                return `
                  <div class="ws-gap-slot${isTarget ? ' is-target' : ''}${val ? ' is-filled' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${slot.num}" data-q-num="${slot.num}" data-gap-select-slot="${slot.num}">
                    <div class="ws-gap-slot-head">
                      <span class="tn-mcq-prompt">${renderQuestionBadge({ qid: slot.id, num: slot.num, flagged, disabled: args.paused })}<span>${isTarget && !args.submitted ? 'Choose a paragraph · active' : 'Choose a paragraph'}</span></span>
                      <div class="ws-gap-slot-controls">
                        <div class="ws-gap-letter-row" role="group" aria-label="Choose paragraph for gap ${slot.num}">
                          ${section.bank
                            .map((b) => {
                              const selected = val === b.letter;
                              const usedElsewhere = !selected && usedByLetter.has(b.letter);
                              return `<button type="button" class="ws-gap-letter-btn t-micro tnum${selected ? ' is-selected' : ''}${usedElsewhere ? ' is-used' : ''}" data-gap-assign="${esc(slot.id)}:${esc(b.letter)}" data-q-num="${slot.num}" ${args.submitted || args.paused ? 'disabled' : ''}>${esc(b.letter)}</button>`;
                            })
                            .join('')}
                        </div>
                        ${
                          val && !args.submitted
                            ? `<button type="button" class="chip-toggle t-micro" data-gap-clear="${esc(slot.id)}" ${args.paused ? 'disabled' : ''}>(Clear)</button>`
                            : ''
                        }

                      </div>
                    </div>
                    ${
                      placed
                        ? `<p class="t-small ws-gap-preview"><strong>[${esc(placed.letter)}]</strong> ${esc(placed.text)}</p>`
                        : `<p class="t-micro ws-gap-empty">Click a letter above or pick a paragraph from the Missing Paragraphs Bank on the right.</p>`
                    }
                    ${
                      args.submitted
                        ? `<div class="ws-solution-box t-micro">
                            <strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Key: <strong>Paragraph ${esc(slot.answer)}</strong> — ${esc(slot.explanation)}
                          </div>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </article>

        <aside class="ws-gap-bank" aria-label="Missing paragraphs bank">
          <div class="ws-gap-bank-head">
            <span class="t-micro fw-600">MISSING PARAGRAPHS</span>
            ${
              activeSlot && !args.submitted
                ? `<span class="t-micro tnum" style="color:var(--cobalt);">Target: Gap ${activeSlot.num}</span>`
                : ''
            }
          </div>
          <div class="ws-gap-bank-list">
            ${section.bank
              .map((b) => {
                const usedIn = usedByLetter.get(b.letter);
                const isDistractorAfterSubmit =
                  args.submitted && !section.slots.some((sl) => sl.answer === b.letter);
                return `
                  <div class="ws-gap-bank-card${usedIn !== undefined ? ' is-used' : ''}${isDistractorAfterSubmit ? ' is-extra' : ''}">
                    <div class="ws-gap-bank-card-top">
                      <span class="ws-para-tag t-micro fw-600">${esc(b.letter)}</span>
                      <span class="t-micro tnum">
                        ${
                          isDistractorAfterSubmit
                            ? 'EXTRA PARAGRAPH (NOT USED)'
                            : usedIn !== undefined
                              ? `Placed in Gap ${usedIn}`
                              : 'Available'
                        }
                      </span>
                      ${
                        activeSlot && !args.submitted
                          ? `<button type="button" class="chip-toggle t-micro" data-gap-assign="${esc(activeSlot.id)}:${esc(b.letter)}" data-q-num="${activeSlot.num}" ${args.paused ? 'disabled' : ''}>(${usedIn === activeSlot.num ? 'Assigned' : `Place in ${activeSlot.num}`})</button>`
                          : ''
                      }
                    </div>
                    <p class="t-small" style="margin-top:6px;line-height:1.55;">${esc(b.text)}</p>
                  </div>
                `;
              })
              .join('')}
          </div>
        </aside>
      </div>

      ${renderYourAnswersStrip(stripEntries, args.submitted)}
    </section>
  `;
}

