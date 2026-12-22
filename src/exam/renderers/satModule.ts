import katex from 'katex';
import type { RenderStructuredExamArgs, SatModuleItem, SatModuleSection } from '../types';
import { esc, matchesSatSprAnswer, normWord, optionLetter } from '../grading';
import { getSectionAnsweredCount } from '../palette';
import { emptyReviewItems, filterReviewItems, renderReviewExplanation, renderReviewFilterBar } from './shared';

export function renderSatReferenceModal(): string {
  return `
    <div class="ws-modal-backdrop" id="ws-sat-ref-backdrop" role="dialog" aria-modal="true" aria-label="Digital SAT Math Reference Sheet">
      <div class="ws-modal-dialog ws-sat-ref-card">
        <div class="ws-modal-head">
          <div>
            <p class="t-micro fw-600" style="color:var(--cobalt);">DIGITAL SAT · MATH SECTION REFERENCE</p>
            <h2 class="t-lead" style="margin-top:4px;">Geometry &amp; Trigonometry Reference Sheet</h2>
          </div>
          <button type="button" class="chip-toggle t-micro" id="ws-sat-ref-close">(Close ×)</button>
        </div>

        <div class="ws-sat-ref-grid tnum">
          <div class="ws-sat-ref-tile">
            <svg viewBox="0 0 110 72" width="110" height="72" aria-hidden="true">
              <circle cx="55" cy="36" r="26" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/>
              <line x1="55" y1="36" x2="81" y2="36" stroke="#2370E8" stroke-width="2"/>
              <text x="64" y="31" font-size="11" font-weight="700" fill="#0A0A0A">r</text>
            </svg>
            <div class="t-micro fw-600">Circle</div>
            <div class="t-small">A = πr² · C = 2πr</div>
          </div>

          <div class="ws-sat-ref-tile">
            <svg viewBox="0 0 110 72" width="110" height="72" aria-hidden="true">
              <rect x="18" y="16" width="74" height="42" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/>
              <text x="51" y="69" font-size="11" font-weight="700" fill="#0A0A0A">l</text>
              <text x="97" y="40" font-size="11" font-weight="700" fill="#0A0A0A">w</text>
            </svg>
            <div class="t-micro fw-600">Rectangle</div>
            <div class="t-small">A = lw</div>
          </div>

          <div class="ws-sat-ref-tile">
            <svg viewBox="0 0 110 72" width="110" height="72" aria-hidden="true">
              <polygon points="16,58 92,58 64,14" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/>
              <line x1="64" y1="14" x2="64" y2="58" stroke="#2370E8" stroke-width="1.6" stroke-dasharray="3 2"/>
              <text x="50" y="69" font-size="11" font-weight="700" fill="#0A0A0A">b</text>
              <text x="68" y="40" font-size="11" font-weight="700" fill="#0A0A0A">h</text>
            </svg>
            <div class="t-micro fw-600">Triangle</div>
            <div class="t-small">A = ½bh</div>
          </div>

          <div class="ws-sat-ref-tile">
            <svg viewBox="0 0 110 72" width="110" height="72" aria-hidden="true">
              <polygon points="22,58 88,58 22,16" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/>
              <rect x="22" y="48" width="10" height="10" fill="none" stroke="#0A0A0A" stroke-width="1.5"/>
              <text x="52" y="69" font-size="11" font-weight="700" fill="#0A0A0A">b</text>
              <text x="11" y="40" font-size="11" font-weight="700" fill="#0A0A0A">a</text>
              <text x="58" y="34" font-size="11" font-weight="700" fill="#2370E8">c</text>
            </svg>
            <div class="t-micro fw-600">Right Triangle</div>
            <div class="t-small">a² + b² = c²</div>
          </div>

          <div class="ws-sat-ref-tile">
            <svg viewBox="0 0 110 72" width="110" height="72" aria-hidden="true">
              <polygon points="20,58 90,58 20,16" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/>
              <text x="24" y="32" font-size="9" font-weight="700" fill="#2370E8">60°</text>
              <text x="64" y="54" font-size="9" font-weight="700" fill="#2370E8">30°</text>
              <text x="52" y="69" font-size="10" font-weight="700" fill="#0A0A0A">x√3</text>
              <text x="8" y="40" font-size="10" font-weight="700" fill="#0A0A0A">x</text>
              <text x="56" y="32" font-size="10" font-weight="700" fill="#0A0A0A">2x</text>
            </svg>
            <div class="t-micro fw-600">30°–60°–90°</div>
            <div class="t-small">x : x√3 : 2x</div>
          </div>

          <div class="ws-sat-ref-tile">
            <svg viewBox="0 0 110 72" width="110" height="72" aria-hidden="true">
              <polygon points="26,58 76,58 26,14" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/>
              <text x="29" y="30" font-size="9" font-weight="700" fill="#2370E8">45°</text>
              <text x="54" y="54" font-size="9" font-weight="700" fill="#2370E8">45°</text>
              <text x="48" y="69" font-size="10" font-weight="700" fill="#0A0A0A">s</text>
              <text x="15" y="40" font-size="10" font-weight="700" fill="#0A0A0A">s</text>
              <text x="55" y="34" font-size="10" font-weight="700" fill="#0A0A0A">s√2</text>
            </svg>
            <div class="t-micro fw-600">45°–45°–90°</div>
            <div class="t-small">s : s : s√2</div>
          </div>
        </div>

        <div class="ws-sat-ref-volumes t-small tnum">
          <div><strong>Rectangular Prism:</strong> V = lwh</div>
          <div><strong>Right Cylinder:</strong> V = πr²h</div>
          <div><strong>Sphere:</strong> V = (4/3)πr³</div>
          <div><strong>Right Cone:</strong> V = (1/3)πr²h</div>
          <div><strong>Rectangular Pyramid:</strong> V = (1/3)lwh</div>
          <div><strong>Angles &amp; Arcs:</strong> 360° in a circle · 2π radians · 180° in a triangle</div>
        </div>
      </div>
    </div>
  `;
}

function looksLikeLatexExpression(expr: string): boolean {
  const trimmed = expr.trim();
  if (!trimmed) return false;
  // Reject currency spans like "$420 for microcontrollers ($24 each)"
  if (/^\d[\d,.]*\s+[a-z]{2,}/i.test(trimmed)) return false;
  if (/\b(?:for|and|the|each|per|cost|dollars?|cents?|more|less|total|with|from|into|that|this)\b/i.test(trimmed)) {
    return false;
  }
  return /[\\^_=+\-*/<>]|\b[a-z]\b/i.test(trimmed);
}

function renderSatMath(text: string): string {
  const math = /\$([^$\n]+)\$|(?<![\w/])([+-]?\d+)\s*\/\s*(\d+)(?![\w/])|(\([a-z\d+\-*/.\s]+\)|\b[a-z\d]+)(?:\^(-?\d+|\([^()]+\)|\{[^{}]+\}|[a-z])|([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+))/gi;
  let result = '';
  let offset = 0;
  for (const match of text.matchAll(math)) {
    const [source, latex, numerator, denominator, base, exponent, superscript] = match;
    if (latex !== undefined && !looksLikeLatexExpression(latex)) {
      continue;
    }
    const power = exponent?.replace(/^\{|\}$|^\(|\)$/g, '') ?? Array.from(superscript ?? '', (digit) =>
      '0123456789-'['⁰¹²³⁴⁵⁶⁷⁸⁹⁻'.indexOf(digit)]).join('');
    const expression = latex ?? (denominator ? `\\frac{${numerator}}{${denominator}}` : `${base}^{${power}}`);
    result += esc(text.slice(offset, match.index));
    try {
      result += katex.renderToString(expression, { throwOnError: true, trust: false });
    } catch {
      result += esc(source);
    }
    offset = match.index! + source.length;
  }
  return result + esc(text.slice(offset));
}

export function renderSatModuleRunner(args: RenderStructuredExamArgs): string {
  const sections = (args.test.sections || []).filter(
    (s): s is SatModuleSection => s.template === 'sat-module'
  );
  const module2Locked = !args.submitted && !args.satModule2Unlocked && sections.length > 1;
  const module1Locked = !args.submitted && Boolean(args.satModule2Unlocked) && sections.length > 1;
  let modIdx = Math.max(0, Math.min(sections.length - 1, args.activeSectionIdx));
  if (module2Locked && modIdx > 0) modIdx = 0;
  if (module1Locked && modIdx === 0) modIdx = 1;
  const activeMod = sections[modIdx] || sections[0];
  const items = activeMod.items;
  const requestedIdx = Math.max(0, Math.min(items.length - 1, args.satQuestionIdx ?? 0));
  const visible = filterReviewItems(items, args);
  const item = visible.includes(items[requestedIdx]) ? items[requestedIdx] : visible[0];
  const qIdx = items.indexOf(item);

  const totalQ = args.evalResult.total;
  const totalAnswered = args.evalResult.answered;
  const val = item ? args.answers[item.id] || '' : '';
  const flagged = Boolean(item && args.flags[item.id]);
  const isCorrect = Boolean(item && args.submitted && args.evalResult.itemCorrectMap[item.id]);
  const isMath = activeMod.subject === 'math';
  const renderContent = isMath ? renderSatMath : esc;
  const eliminatorKey = `sat-eliminator:${args.test.id}`;
  const eliminatorActive = args.satEliminatorActive ?? Boolean(args.crossed[eliminatorKey]);
  const canCompleteModule1 = modIdx === 0 && module2Locked;
  const hasPrevMod = modIdx > (module1Locked ? 1 : 0);
  const hasNextMod = modIdx < sections.length - 1 && !canCompleteModule1;
  const visibleIdx = visible.indexOf(item);
  const previous = visible[visibleIdx - 1];
  const next = visible[visibleIdx + 1];

  const moduleTabsHtml = `
    <div class="ws-sec-bar" role="tablist" aria-label="Digital SAT Modules">
      <div class="ws-sec-tabs">
        ${sections
          .map((sec, idx) => {
            const secAns = getSectionAnsweredCount(sec, args.answers);
            const secTot = sec.items.length;
            const isActive = idx === modIdx;
            const lockedModule1 = idx === 0 && module1Locked;
            const lockedModule2 = idx === 1 && module2Locked;
            const isLocked = lockedModule1 || lockedModule2;
            const label = lockedModule1 ? '✓ Module 1 · Locked' : lockedModule2 ? '🔒 Module 2 · Locked' : sec.shortLabel;
            const lockTitle = lockedModule1 ? 'Module 1 submitted' : 'Complete Module 1 to unlock Module 2';
            return `
              <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="ws-sec-tab t-micro${isActive ? ' is-active' : ''}${secAns === secTot ? ' is-complete' : ''}${isLocked ? ' ws-sat-mod-locked' : ''}" data-sat-mod="${idx}"${isLocked ? ` disabled title="${lockTitle}"` : ''}>
                <span class="fw-600">${esc(label)}</span>
                <span class="tnum ws-sec-tab-count" data-sec-tab-count="${idx}">${secAns}/${secTot}</span>
              </button>
            `;
          })
          .join('')}
      </div>
      <div class="ws-sec-bar-right">
        ${
          isMath
            ? `<button type="button" class="chip-toggle t-micro" id="ws-sat-ref-btn">Reference Sheet</button>`
            : ''
        }
        <span class="t-micro tnum" data-exam-progress-text>${totalAnswered}/${totalQ} answered</span>
        ${
          !args.submitted
            ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-reading-submit-top" ${args.savingAttempt || args.paused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
            : ''
        }
      </div>
    </div>
  `;

  return `
    <div class="ws-structured-paper ws-sat-paper" data-current-sat-module="${modIdx}">
      <div class="ws-paper-banner">
        <div>
          <p class="t-micro fw-600" style="color:var(--cobalt);">${esc(args.test.source)} · ${esc(activeMod.title)}</p>
          <h2 class="t-h2" style="margin-top:4px;">${esc(args.test.title)}</h2>
          <p class="t-micro" style="margin-top:4px;opacity:0.78;">${esc(activeMod.instructions)}</p>
        </div>
      </div>
      ${moduleTabsHtml}

      ${args.submitted ? items.map((question, index) => `<button type="button" hidden data-sat-review-slot="${question.num}" data-sat-jump-q="${index}"></button>`).join('') : ''}

      ${item ? `<div class="ws-sat-split">
        <article class="ws-pane ws-sat-stimulus-pane" id="ws-passage-body" aria-label="Question stimulus">
          <div class="ws-sat-stim-head">
            <span class="t-micro fw-600" style="color:var(--cobalt);">${esc(item.stimulusLabel || (isMath ? 'PROBLEM SETUP' : 'PASSAGE EXCERPT'))} · ${esc(item.domain)}</span>
            <span class="t-micro tnum">Module ${activeMod.moduleNumber} · Question ${qIdx + 1} of ${items.length}</span>
          </div>
          <div class="ws-sat-stim-body">
            <p class="t-body ws-prose-p">${renderContent(item.stimulusText)}</p>
            ${item.diagramSvg ? `<div class="ws-sat-diagram">${item.diagramSvg}</div>` : ''}
          </div>
          <p class="t-micro" style="margin-top:12px;opacity:0.65;">Select text and right-click to highlight (or press Alt+H) and ask AIEFL.</p>
        </article>

        <section class="ws-pane ws-sat-question-pane${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${item.num}" data-q-num="${item.num}" aria-label="Question ${item.num}">
          <div class="ws-sat-q-header">
            <div class="ws-sat-q-num-cluster">
              <span class="ws-sat-q-box tnum fw-700">${item.num}</span>
              <span class="t-micro fw-600">${esc(item.domain)}</span>
            </div>
            <button type="button" class="chip-toggle t-micro" data-flag-q="${esc(item.id)}" aria-pressed="${flagged ? 'true' : 'false'}">
              ${flagged ? 'Marked' : 'Mark for Review'}
            </button>
            ${!args.submitted && item.questionType === 'mc' ? `<button type="button" class="chip-toggle t-micro" data-sat-eliminator-toggle data-cross="${esc(eliminatorKey)}" aria-pressed="${eliminatorActive}" ${args.paused ? 'disabled' : ''}>Eliminator (ABC)</button>` : ''}
          </div>

          <p class="t-body fw-600 ws-sat-stem">${renderContent(item.prompt)}</p>

          ${
            item.questionType === 'mc' && item.options
              ? `<div class="ws-options ws-sat-options">
                  ${item.options
                    .map((opt, oi) => {
                      const crossKey = `${item.id}:${oi}`;
                      const crossed = Boolean(args.crossed[crossKey]);
                      const checked = val === opt;
                      const isKeyOpt = args.submitted && normWord(opt) === normWord(item.answer);
                      return `
                        <div class="ws-mcq-opt ws-sat-opt${checked ? ' is-selected' : ''}${crossed ? ' is-crossed' : ''}${isKeyOpt ? ' is-key-opt' : ''}">
                          <label class="ws-opt-label t-small" style="flex:1;min-width:0;">
                            <input type="radio" name="rq-${esc(item.id)}" value="${esc(opt)}" ${checked ? 'checked' : ''} ${args.submitted || args.paused ? 'disabled' : ''} data-rq="${esc(item.id)}"/>
                            <span>${renderContent(opt)}</span>
                          </label>
                          ${eliminatorActive && !args.submitted ? `<button type="button" class="btn-text t-micro" data-cross="${esc(crossKey)}" aria-pressed="${crossed}" ${args.paused ? 'disabled' : ''}>${crossed ? 'Undo' : 'Cross out'}</button>` : ''}
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
              : `<div class="ws-sat-spr-box">
                  <label class="t-micro fw-600" for="ws-sat-spr-${esc(item.id)}">STUDENT-PRODUCED RESPONSE (GRID-IN)</label>
                  <input
                    id="ws-sat-spr-${esc(item.id)}"
                    type="text"
                    inputmode="decimal"
                    class="text-input ws-sat-spr-input t-lead tnum${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}"
                    data-rq-inline="${esc(item.id)}"
                    data-q-num="${item.num}"
                    value="${esc(val)}"
                    placeholder="Enter number or fraction (e.g. 15 or 3/4)…"
                    autocomplete="off"
                    spellcheck="false"
                    ${args.submitted || args.paused ? 'disabled' : ''}
                  />
                  <span class="t-micro" style="opacity:0.75;">Equivalent integers, decimals, and simplified fractions are accepted.</span>
                </div>`
          }

          ${
            args.submitted
              ? `<div class="ws-solution-box t-micro" style="margin-top:16px;">
                  <strong>${isCorrect ? 'Correct' : 'Missed'}</strong>${isCorrect ? '' : ` · Key: <span class="fw-600">${renderContent(item.answer)}</span>${item.acceptedAnswers?.length ? ` (also accepted: ${item.acceptedAnswers.map(renderContent).join(', ')})` : ''}`}
                  ${renderReviewExplanation(item.explanation, renderContent)}
                </div>`
              : ''
          }
        </section>
      </div>` : emptyReviewItems}

      <div class="ws-sat-footer">
        <div class="ws-sat-footer-left t-micro tnum">
          <span>Module ${activeMod.moduleNumber} · ${getSectionAnsweredCount(activeMod, args.answers)}/${items.length} answered</span>
        </div>

        <div class="ws-sat-nav-anchor">
          ${
            args.satNavOpen
              ? `<div class="ws-sat-nav-popover" role="dialog" aria-label="Module ${activeMod.moduleNumber} Question Navigator">
                  <div class="ws-sat-nav-pop-head">
                    <span class="t-micro fw-600">Module ${activeMod.moduleNumber} Questions</span>
                    <button type="button" class="btn-text t-micro" id="ws-sat-nav-close">(Close)</button>
                  </div>
                  <div class="ws-sat-nav-legend t-micro">
                    <span>■ Answered</span>
                    <span>□ Unanswered</span>
                    <span>* Review</span>
                  </div>
                  <div class="ws-sat-nav-grid">
                    ${visible
                      .map((it) => {
                        const idx = items.indexOf(it);
                        const ans = (args.answers[it.id] || '').trim().length > 0;
                        const flg = Boolean(args.flags[it.id]);
                        const cur = idx === qIdx;
                        const ok = args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined;
                        return `<button type="button" class="ws-pal-btn t-micro tnum${ans ? ' is-answered' : ''}${flg ? ' is-flagged' : ''}${cur ? ' is-current' : ''}${args.submitted ? (ok ? ' is-correct' : ' is-wrong') : ''}" data-sat-jump-q="${idx}">${it.num}</button>`;
                      })
                      .join('')}
                  </div>
                  ${canCompleteModule1 ? `
                    <button type="button" class="btn-primary btn-sm t-micro ws-sat-nav-finish" data-sat-complete-mod1
                      aria-label="Finish Module 1 and unlock Module 2" ${args.savingAttempt || args.paused ? 'disabled' : ''}>
                      <span>Finish Module 1 →</span>
                    </button>` : ''}
                </div>`
              : ''
          }
          <button type="button" class="ws-sat-nav-btn t-micro fw-600" id="ws-sat-nav-toggle" aria-expanded="${args.satNavOpen ? 'true' : 'false'}">
            <span class="tnum">${item ? `Question ${qIdx + 1} of ${items.length}` : 'Questions'}</span>
            <span aria-hidden="true">${args.satNavOpen ? '▲' : '▼'}</span>
          </button>
        </div>

        <div class="ws-sat-footer-right">
          ${
            previous
              ? `<button type="button" class="chip-toggle t-micro" data-sat-jump-q="${items.indexOf(previous)}">← Back</button>`
              : hasPrevMod
                ? `<button type="button" class="chip-toggle t-micro" data-sat-mod="${modIdx - 1}">← Module ${sections[modIdx - 1].moduleNumber}</button>`
                : ''
          }
          ${
            next
              ? `<button type="button" class="btn-primary btn-sm t-micro" data-sat-jump-q="${items.indexOf(next)}"><span>Next →</span></button>`
              : canCompleteModule1 && qIdx === items.length - 1
                ? `<button type="button" class="btn-primary btn-sm t-small" data-sat-complete-mod1 ${args.savingAttempt || args.paused ? 'disabled' : ''}><span>Submit Module 1 &amp; Unlock Module 2 →</span></button>`
                : hasNextMod
                  ? `<button type="button" class="btn-primary btn-sm t-micro" data-sat-mod="${modIdx + 1}"><span>Next: Module ${sections[modIdx + 1].moduleNumber} →</span></button>`
                  : !args.submitted
                    ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-reading-submit-btn" ${args.savingAttempt || args.paused ? 'disabled' : ''}><span>Submit &amp; Score Full SAT</span></button>`
                    : ''
          }
        </div>
      </div>
    </div>
  `;
}

