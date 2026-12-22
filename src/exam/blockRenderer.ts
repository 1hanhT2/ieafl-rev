/**
 * Unified Question Block Renderer (3 -> 1 Unification Hub).
 *
 * Single rendering layer built strictly on `src/ui/questionPrimitives.ts` for:
 *   1. Structured & OCR booklet Reading sections (`reading-split`, `ocrQuestionGroups`)
 *   2. Legacy flat Reading tests (previously hand-rolled inside `src/workspace.ts`)
 *   3. Listening question cards (previously hand-rolled inside `src/workspace.ts`)
 *
 * Preserves every existing `data-*` attribute and CSS hook so event bindings,
 * drag-and-drop banks, highlighter jumps, and review filters remain intact.
 */

import {
  PROMPT_BLANK_TOKEN_RE,
  renderDragDropBank,
  renderExplainWhyTrigger,
  renderInlineBlank as renderSharedInlineBlank,
  renderLetterTileGroup,
  renderLocateEvidenceButton,
  renderOptionList,
  renderPromptWithInlineBlank,
  renderQuestionBadge,
  renderQuestionCard,
  renderSolutionFeedback,
  renderTfngControl,
} from '../ui/questionPrimitives';
import type { ListeningQuestion, ReadingQuestion } from '../workspaceData';
import type {
  ExamEvaluationResult,
  OcrQuestionGroup,
  RenderStructuredExamArgs,
  SharedReadingQuestionGroup,
  UnifiedListeningQuestionSpec,
  UnifiedReadingBankSpec,
  UnifiedReadingQuestionSpec,
} from './types';
import {
  isTfngOptionSet,
  matchesHeadingOption,
  matchesObjectiveAnswer,
  matchesReadingAnswer,
  normalizeTfngValue,
  normWord,
  romanHeading,
} from './grading';

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatQuestionStem(stem: string): string {
  const raw = String(stem ?? '');
  if (raw.length > 220 && !raw.includes('\n\n')) {
    const markerRe = /[\[(]([A-D])[\])]/g;
    const markers = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = markerRe.exec(raw)) !== null) {
      markers.add(m[1]);
    }
    if (markers.size >= 3) {
      const highlightMarkers = (text: string) =>
        esc(text).replace(/[\[(]([A-D])[\])]/g, '<span class="ws-ins-mark">[$1]</span>');
      // Handle single newline (or literal \n) after "passage." before the insertion excerpt (e.g. nec-road-07-read Q84).
      const nlSplit = raw.match(/^([\s\S]{30,}?\bpassage[.!?]?)\s*(?:\r?\n|\\n)+\s*([\s\S]{20,})$/i);
      if (nlSplit) {
        return `<span class="ws-ins-stem">${highlightMarkers(nlSplit[1].trim())}</span><div class="ws-insertion-excerpt">${highlightMarkers(nlSplit[2].trim())}</div>`;
      }
      // Prefer splitting after the opening question mark (or period/quote boundary) when the rest is substantial.
      let splitAt = -1;
      const qIdx = raw.indexOf('? ');
      if (qIdx > 0 && raw.length - (qIdx + 2) >= 20) {
        splitAt = qIdx + 2;
      } else {
        const boundaryRe = /(?:[.”"]\s+|\.\s+)/g;
        let bm: RegExpExecArray | null;
        while ((bm = boundaryRe.exec(raw)) !== null) {
          const pos = bm.index + bm[0].length;
          const tail = raw.slice(pos);
          if (pos >= 30 && tail.length >= 20 && /[\[(][A-D][\])]/.test(tail)) {
            splitAt = pos;
            break;
          }
        }
      }
      if (splitAt > 0) {
        const head = raw.slice(0, splitAt).trim();
        const excerpt = raw.slice(splitAt).trim();
        return `<span class="ws-ins-stem">${highlightMarkers(head)}</span><div class="ws-insertion-excerpt">${highlightMarkers(excerpt)}</div>`;
      }
      // Fallback: separate a quoted target sentence inside the insertion question into its own box (even without colon/period before opening quote, e.g. dtqg26-02-read Q83).
      const quoted = /^([\s\S]{30,}?\bpassage[:.]?)\s+([“"]([^”"]{25,})[”"][\s\S]*)$/i.exec(raw)
        || /^([\s\S]{30,}?)([“"]([^”"]{25,})[”"][\s\S]*)$/.exec(raw);
      if (quoted) {
        return `<span class="ws-ins-stem">${highlightMarkers(quoted[1].trim())}</span><div class="ws-insertion-excerpt">${highlightMarkers(quoted[2].trim())}</div>`;
      }
    }
  }
  return esc(raw).replace(/_{3,}/g, '<span class="ws-mcq-blank" aria-hidden="true"></span>');
}

export function isBareLetterOptionSet(options: string[]): boolean {
  if (!options || options.length < 2) return false;
  return options.every((opt, i) => {
    const expected = String.fromCharCode(65 + i);
    const trimmed = opt.trim().replace(/^[A-J][.)]\s+/i, (prefix) =>
      prefix[0].toUpperCase() === expected ? '' : prefix
    );
    const m = /^[\[(]?([A-J])[\]).]?$/i.exec(trimmed);
    return Boolean(m && m[1].toUpperCase() === expected);
  });
}

function parseRunOnWordBank(line: string): Array<{ letter: string; text: string }> | null {
  if (!/\bA\s+\S.{1,55}?\s+B\s+\S.{1,55}?\s+C\s+\S.{1,55}?\s+D\s+\S/.test(line)) {
    return null;
  }
  const tokenRe = /(?:^|\s)([A-J])\s+/g;
  const positions: Array<{ letter: string; start: number; textStart: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(line)) !== null) {
    const letter = m[1];
    const expected = String.fromCharCode(65 + positions.length);
    if (letter === expected) {
      positions.push({ letter, start: m.index, textStart: m.index + m[0].length });
    }
  }
  if (positions.length < 4) return null;
  return positions
    .map((pos, i) => {
      const end = i + 1 < positions.length ? positions[i + 1].start : line.length;
      return { letter: pos.letter, text: line.slice(pos.textStart, end).trim() };
    })
    .filter((entry) => entry.text.length > 0);
}

function renderRunOnWordBankHtml(entries: Array<{ letter: string; text: string }>): string {
  return `<div class="ws-word-bank ws-ocr-word-bank" role="group" aria-label="Word bank"><ul class="ws-word-bank-list">${entries
    .map((e) => `<li><strong>${esc(e.letter)}</strong> ${esc(e.text)}</li>`)
    .join('')}</ul></div>`;
}

export function renderExplanationDetails(explanation: string, renderContent: (s: string) => string = esc): string {
  if (!explanation?.trim()) return '';
  return `<details class="ws-explain-details"><summary>Explanation</summary><div class="ws-explain-body">${renderContent(explanation)}</div></details>`;
}

export function bankOptionMatches(
  group: Pick<SharedReadingQuestionGroup, 'kind'>,
  answer: string,
  option: string
): boolean {
  return Boolean(answer) && (group.kind === 'heading-bank' ? matchesHeadingOption(answer, option) : answer === option);
}

/**
 * Unified collapsible drag-and-drop option/heading bank used by BOTH structured
 * `reading-split` sections and legacy flat reading tests.
 */
export function renderUnifiedReadingBank(spec: UnifiedReadingBankSpec): string {
  const { group, answers, crossed, locked } = spec;
  const heading = group.kind === 'heading-bank';
  return renderDragDropBank({
    title: heading ? 'List of Headings' : 'Options Bank',
    hint: 'Drag or select · used dim',
    locked,
    open: true,
    options: group.options.map((option, index) => {
      const parts = option.trim().match(heading ? romanHeading : /^([A-Z])[.)]\s*(.*)$/);
      const code = parts?.[1] ?? String.fromCharCode(65 + index);
      const used = group.questions.filter((q) => bankOptionMatches(group, answers[q.id], option));
      const key = `bank:${group.id}:${index}`;
      const crossKey = `bank::${group.id}:${index}`;
      return {
        code,
        text: parts ? (parts[2] ?? '') : option,
        value: option,
        usedInNums: used.map((q) => q.num),
        crossed: Boolean(crossed[crossKey]),
        crossKey,
        crossAttr: `data-cross-opt="${esc(key)}" data-cross="${esc(crossKey)}"`,
        itemAttrs: `data-bank-group="${esc(group.id)}" data-bank-value="${esc(option)}" data-bank-code="${esc(code)}"`,
      };
    }),
  });
}

function paragraphLabel(value: string): string {
  return value.trim().replace(/^paragraph\s+/i, '').toUpperCase();
}

/**
 * Unified Reading question card renderer built strictly on `questionPrimitives.ts`.
 * Serves both `reading-split` / OCR booklet items and legacy flat Reading tests.
 */
export function renderUnifiedReadingQuestion(spec: UnifiedReadingQuestionSpec): string {
  const {
    question: q,
    group,
    answers,
    flags,
    crossed,
    activeQ,
    submitted,
    paused,
    correct,
    instructions = '',
    multi,
    promptOverride,
    bannerHtml = '',
    inlineInputMode = false,
    useHeadingJumpEvidence = false,
    explanationStyle = 'details',
  } = spec;

  const heading = group.kind === 'heading-bank';
  const isBank = heading || group.kind === 'shared-bank';
  const letters = group.kind === 'letter-strip';
  const locked = submitted || paused;
  const flagged = Boolean(flags[q.id]);
  const isCurrent = activeQ === q.num;
  const promptText = promptOverride ?? q.prompt;
  const isInlineSummary =
    inlineInputMode &&
    q.type === 'completion' &&
    q.prompt.includes('{{blank}}');
  const value = isInlineSummary ? (answers[`${q.id}:inline`] || '') : (answers[q.id] || '');

  const keys = multi?.questions ?? [q];
  const isKey = (opt: string) =>
    submitted &&
    keys.some(
      (key) =>
        matchesReadingAnswer(opt, key) ||
        matchesObjectiveAnswer(opt, key.answer, key.acceptedAnswers) ||
        (heading && matchesHeadingOption(opt, key.answer))
    );

  const yesNo = ['yes', 'no', 'not given'].every((opt) =>
    q.options?.some((choice) => normWord(choice) === opt)
  );
  const label = multi
    ? `${multi.questions.length} answers · any order`
    : heading
      ? 'HEADING'
      : yesNo
        ? 'YNNG'
        : letters
          ? 'MATCH'
          : q.type.toUpperCase();

  const isTfng = (q.type === 'tfng' || isTfngOptionSet(q.options)) && !isBank && !multi;
  const completion = !group.options.length;
  const hasPromptBlank = completion && new RegExp(PROMPT_BLANK_TOKEN_RE.source, 'i').test(promptText);
  const limit = promptText.match(/\b(?:one|two|three) words?\b/i) ?? instructions.match(/\b(?:one|two|three) words?\b/i);
  const placeholder = limit
    ? limit[0].toUpperCase().replace(/^ONE WORDS$/, 'ONE WORD').replace(/^(TWO|THREE) WORD$/, '$1 WORDS')
    : 'Type your answer…';
  const inputAttr = isInlineSummary ? `${q.id}:inline` : q.id;
  const inputHtml = `<input type="text" class="${hasPromptBlank || isInlineSummary ? 'ws-inline-blank ws-inline-blank-input' : 'text-input t-small'}" data-rq-inline="${esc(inputAttr)}" data-q-num="${q.num}" aria-label="Question ${q.num}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"${locked ? ' disabled' : ''}/>`;
  const inlinePrompt = completion ? renderPromptWithInlineBlank(promptText, inputHtml) : null;

  const displayedAnswer = heading
    ? group.options.find((option) => bankOptionMatches(group, value, option)) ?? value
    : value;
  const displayedKey = heading
    ? group.options.find((option) => bankOptionMatches(group, q.answer, option)) ?? q.answer
    : multi
      ? keys.map((k) => k.answer).join(' / ')
      : q.answer;
  const explanationObj = multi ? keys.find((key) => matchesReadingAnswer(value, key)) ?? q : q;
  const rawEvidence = explanationObj.evidenceParagraph || q.evidenceParagraph;
  const evidence = useHeadingJumpEvidence && rawEvidence ? paragraphLabel(rawEvidence) : rawEvidence;

  const explainTriggerHtml = submitted
    ? renderExplainWhyTrigger({
        qid: q.id,
        num: q.num,
        prompt: promptText,
        userAnswer: displayedAnswer,
        correctAnswer: displayedKey,
        options: group.options.length ? group.options : q.options,
      })
    : '';

  const feedbackHtml = submitted
    ? `${multi?.duplicateIds.has(q.id) ? '<p class="ws-dup-warn t-micro" role="status">This answer is also selected in another slot. Choose distinct answers.</p>' : ''}${renderSolutionFeedback({
        correct,
        keyText: correct ? undefined : displayedKey,
        evidenceParagraph: evidence,
        explanationHtml:
          explanationStyle === 'details'
            ? renderExplanationDetails(explanationObj.explanation)
            : esc(explanationObj.explanation),
        explainTriggerHtml,
        labelCorrect: 'Correct',
        labelWrong: useHeadingJumpEvidence ? 'Check evidence' : 'Missed',
      })}`
    : multi?.duplicateIds.has(q.id)
      ? '<p class="ws-dup-warn t-micro" role="status">This answer is also selected in another slot. Choose distinct answers.</p>'
      : '';

  // 0) TFNG / YNNG control — always rendered as TRUE/FALSE/NOT GIVEN or YES/NO/NOT GIVEN buttons
  if (isTfng) {
    const optNorms = (q.options ?? []).map((o) => normalizeTfngValue(o));
    const ansNorm = normalizeTfngValue(q.answer);
    const ynByOpts = optNorms.includes('YES') || optNorms.includes('NO');
    const ynByAns = ansNorm === 'YES' || ansNorm === 'NO';
    const ynByInst = /\byes\s*[,/]\s*no\b/i.test(instructions) && !/\btrue\s*[,/]\s*false\b/i.test(instructions);
    const scale: 'ynng' | 'tfng' = ynByOpts || ynByAns || ynByInst ? 'ynng' : 'tfng';
    return `${bannerHtml}${renderTfngControl({
      qid: q.id,
      num: q.num,
      prompt: promptText,
      scale,
      value,
      answerKey: q.answer,
      flagged,
      submitted,
      paused,
      correct,
      feedbackHtml,
    })}`;
  }

  // 1) Standard single-choice MCQ card
  if (!isBank && !letters && !completion && group.options.length > 0 && q.type === 'mc' && !multi) {
    const bareLetters = isBareLetterOptionSet(group.options);
    return `${bannerHtml}${renderQuestionCard({
      id: `ws-q-${q.num}`,
      num: q.num,
      qid: q.id,
      isCurrent,
      submitted,
      correct,
      badge: renderQuestionBadge({ qid: q.id, num: q.num, channel: 'reading', flagged, disabled: paused }),
      promptHtml: formatQuestionStem(promptText),
      bodyHtml: bareLetters
        ? renderLetterTileGroup({
            variant: 'mm',
            locked,
            ariaLabel: `Question ${q.num} options`,
            options: group.options.map((opt) => ({
              letter: opt.trim(),
              selected: value === opt,
              isKey: isKey(opt),
              btnAttrs: `data-tn-rq="${esc(q.id)}" data-tn-val="${esc(opt)}"`,
            })),
          })
        : renderOptionList({
            locked,
            crossAttr: 'data-cross',
            items: group.options.map((opt, index) => {
              const letterMatch = /^([A-Z])[.)]\s+(.*)$/.exec(opt.trim());
              return {
                value: opt,
                letter: letterMatch ? letterMatch[1] : String.fromCharCode(65 + index),
                label: letterMatch ? letterMatch[2] : opt,
                selected: value === opt,
                isKey: isKey(opt),
                crossed: Boolean(crossed[`${q.id}:${index}`]),
                crossKey: `${q.id}:${index}`,
                btnAttrs: `data-tn-rq="${esc(q.id)}" data-tn-val="${esc(opt)}"`,
              };
            }),
          }),
      feedbackHtml,
    })}`;
  }

  // 2) Heading bank / shared bank / letter strip / completion — all via primitives
  const paragraph = heading ? promptText.match(/\b(Paragraph|Section)\s+([A-Z])\b/i) : null;
  const headingParaTarget = useHeadingJumpEvidence
    ? paragraphLabel(q.evidenceParagraph)
    : paragraph?.[2].toUpperCase() || '';
  const completionPromptHtml = inlinePrompt?.hasInlineBlank ? inlinePrompt.html : esc(promptText);
  const promptHtml = heading && headingParaTarget
    ? `<button type="button" class="btn-text ws-evidence-btn t-small" data-jump-para="${esc(headingParaTarget)}">${esc(paragraph?.[0] || `Paragraph ${headingParaTarget}`)}</button>`
    : `${completionPromptHtml} <span class="t-micro" style="opacity:0.62;">· ${esc(label)}</span>`;

  let bodyHtml = '';
  if (isBank) {
    bodyHtml = `<div class="ws-match-row-control ws-drop-zone" data-drop-qid="${esc(q.id)}" data-bank-group="${esc(group.id)}">
      <select class="ws-match-select${value ? ' has-value' : ''}" data-rq-select="${esc(q.id)}" data-rq="${esc(q.id)}" aria-label="Question ${q.num}"${locked ? ' disabled' : ''}>
        <option value="">${heading ? '— Choose heading —' : '— Choose option —'}</option>
        ${group.options
          .map((option) => {
            const used = group.questions.filter((other) => other.id !== q.id && answers[other.id] === option);
            const selected = bankOptionMatches(group, value, option) || value === option;
            return `<option value="${esc(option)}"${selected ? ' selected' : ''}>${used.length ? `✓ [${used.map((other) => `Q${other.num}`).join(', ')}] ` : ''}${esc(option)}</option>`;
          })
          .join('')}
      </select>
    </div>`;
  } else if (letters) {
    bodyHtml = renderLetterTileGroup({
      variant: 'mm',
      locked,
      options: group.options.map((opt) => ({
        letter: opt,
        selected: displayedAnswer === opt || value === opt,
        isKey: isKey(opt),
        btnAttrs: `data-rq-tile="${esc(q.id)}" data-val="${esc(opt)}"`,
      })),
    });
  } else if (group.options.length > 0) {
    const bareLetters = isBareLetterOptionSet(group.options);
    bodyHtml = bareLetters
      ? renderLetterTileGroup({
          variant: 'mm',
          locked,
          ariaLabel: `Question ${q.num} options`,
          options: group.options.map((opt) => ({
            letter: opt.trim(),
            selected: value === opt,
            isKey: isKey(opt),
            btnAttrs: `data-tn-rq="${esc(q.id)}" data-tn-val="${esc(opt)}"`,
          })),
        })
      : renderOptionList({
          locked,
          crossAttr: 'data-cross',
          items: group.options.map((opt, index) => {
            const letterMatch = /^([A-Z])[.)]\s+(.*)$/.exec(opt.trim());
            return {
              value: opt,
              letter: letterMatch ? letterMatch[1] : String.fromCharCode(65 + index),
              label: letterMatch ? letterMatch[2] : opt,
              selected: value === opt,
              isKey: isKey(opt),
              crossed: Boolean(crossed[`${q.id}:${index}`]),
              crossKey: `${q.id}:${index}`,
              btnAttrs: `data-tn-rq="${esc(q.id)}" data-tn-val="${esc(opt)}" aria-pressed="${value === opt}"`,
            };
          }),
        });
  } else if (!inlinePrompt?.hasInlineBlank) {
    bodyHtml = `<div style="margin-top:4px;">${inputHtml}</div>`;
  }

  return `${bannerHtml}${renderQuestionCard({
    id: `ws-q-${q.num}`,
    num: q.num,
    qid: q.id,
    isCurrent,
    submitted,
    correct,
    extraClass: isBank || letters ? 'ws-match-row' : '',
    badge: renderQuestionBadge({ qid: q.id, num: q.num, channel: 'reading', flagged, disabled: paused }),
    promptHtml,
    bodyHtml,
    feedbackHtml,
  })}`;
}

/**
 * Unified Listening question card renderer built strictly on `questionPrimitives.ts`.
 */
export function renderUnifiedListeningQuestion(spec: UnifiedListeningQuestionSpec): string {
  const {
    question: q,
    value,
    keys,
    flagged,
    crossed,
    submitted,
    paused,
    correct,
    duplicate,
    isIelts,
    evidenceCueIndex,
    limitLabel = '',
  } = spec;

  const isPlaceholderPrompt =
    !q.options && /^Answer as instructed on the paper\.?$/i.test((q.prompt || '').trim());

  const explainTriggerHtml = submitted
    ? renderExplainWhyTrigger({
        qid: q.id,
        num: q.num,
        prompt: q.prompt,
        userAnswer: value,
        correctAnswer: keys.join(' / '),
        options: q.options,
      })
    : '';

  const feedbackHtml = submitted
    ? `<div class="ws-solution-box t-micro">
        <strong>${correct ? 'Correct' : isIelts ? 'Check evidence' : 'Check spelling / distractor'}</strong> · Accepted key: <span class="fw-600">${esc(keys.join(' / '))}</span>
        ${isIelts ? '' : `<br/>${esc(q.explanation)}`}
        ${evidenceCueIndex >= 0 ? `<button type="button" class="ws-evidence-btn" data-listen-locate="${evidenceCueIndex}">Locate in Transcript →</button>` : ''}
        ${isIelts ? renderExplanationDetails(q.explanation) : ''}
        ${explainTriggerHtml}
      </div>`
    : '';
  const dupHtml = duplicate ? '<p class="ws-dup-warn t-micro">Choose distinct answers for these slots.</p>' : '';

  if (isPlaceholderPrompt) {
    return renderQuestionCard({
      id: `ws-lq-${q.num}`,
      submitted,
      correct,
      extraClass: 'is-compact-blank',
      bodyHtml: `<div class="ws-compact-blank-row">
        ${renderQuestionBadge({ qid: q.id, num: q.num, channel: 'listening', flagged, disabled: paused })}
        <input type="text" class="tn-blank-input${submitted ? (correct ? ' is-correct' : ' is-wrong') : ''}" data-lq-text="${esc(q.id)}" aria-label="Question ${q.num}" autocomplete="off" spellcheck="false" value="${esc(value)}" placeholder="${esc(limitLabel || 'Your answer')}"${submitted || paused ? ' disabled' : ''}/>
        ${submitted && !correct ? `<span class="tn-blank-key">${esc(keys.join(' / '))}</span>` : ''}
      </div>${dupHtml}`,
      feedbackHtml,
    });
  }

  const inlineInputHtml = !q.options
    ? `<input type="text" class="tn-blank-input${submitted ? (correct ? ' is-correct' : ' is-wrong') : ''}" data-lq-text="${esc(q.id)}" aria-label="Question ${q.num}" autocomplete="off" spellcheck="false" value="${esc(value)}" placeholder="${esc(limitLabel || 'Your answer')}"${submitted || paused ? ' disabled' : ''}/>${submitted && !correct ? `<span class="tn-blank-key">${esc(keys.join(' / '))}</span>` : ''}`
    : '';
  const inlinePrompt = !q.options ? renderPromptWithInlineBlank(q.prompt || '', inlineInputHtml) : null;

  const bodyHtml = q.options
    ? renderOptionList({
        locked: submitted || paused,
        crossAttr: 'data-listen-cross',
        items: q.options.map((opt, index) => {
          const letterMatch = /^([A-Z])[.)]\s+(.*)$/.exec(opt.trim());
          const badgeLetter = letterMatch
            ? letterMatch[1]
            : opt.trim().toUpperCase() === 'TRUE'
              ? 'T'
              : opt.trim().toUpperCase() === 'FALSE'
                ? 'F'
                : opt.trim().toUpperCase() === 'NOT GIVEN'
                  ? 'NG'
                  : String.fromCharCode(65 + index);
          return {
            value: opt,
            letter: badgeLetter,
            label: letterMatch ? letterMatch[2] : opt,
            selected: value === opt,
            isKey: submitted && keys.some((k) => k.trim().toLowerCase() === opt.trim().toLowerCase()),
            crossed: Boolean(crossed[`${q.id}:${index}`]),
            crossKey: `${q.id}:${index}`,
            btnAttrs: `data-tn-mcq="${esc(q.id)}" data-tn-val="${esc(opt)}"`,
          };
        }),
      })
    : inlinePrompt?.hasInlineBlank
      ? ''
      : `<div style="margin-top:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <input type="text" class="tn-blank-input${submitted ? (correct ? ' is-correct' : ' is-wrong') : ''}" data-lq-text="${esc(q.id)}" aria-label="Question ${q.num}" autocomplete="off" spellcheck="false" value="${esc(value)}" placeholder="Your answer"${submitted || paused ? ' disabled' : ''}/>
        ${submitted && !correct ? `<span class="tn-blank-key">${esc(keys.join(' / '))}</span>` : ''}
      </div>`;

  return renderQuestionCard({
    id: `ws-lq-${q.num}`,
    submitted,
    correct,
    badge: renderQuestionBadge({ qid: q.id, num: q.num, channel: 'listening', flagged, disabled: paused }),
    promptHtml: `${inlinePrompt?.hasInlineBlank ? inlinePrompt.html : esc(q.prompt)}${limitLabel ? ` <span class="t-micro" style="opacity:0.72;">(${esc(limitLabel)})</span>` : ''}`,
    bodyHtml: bodyHtml + dupHtml,
    feedbackHtml,
  });
}

/**
 * Unified OCR booklet question-group renderer built strictly on `questionPrimitives.ts`.
 * Removes dead `ws-bk-tfng-row` and replaces legacy `ws-bk-compact-row` markup.
 */
export function renderCanonicalOcrGroup(params: {
  group: OcrQuestionGroup;
  questions: ReadingQuestion[];
  args: RenderStructuredExamArgs;
  renderedNums: Set<number>;
  multiById: Map<string, { questions: ReadingQuestion[]; duplicateIds: Set<string> }>;
  groupQuestions: (qs: ReadingQuestion[]) => SharedReadingQuestionGroup[];
}): string {
  const { group: grp, questions: grpQs, args, renderedNums, multiById, groupQuestions } = params;
  if (!grpQs.length) return '';

  const renderInlineBlank = (q: ReadingQuestion): string => {
    const val = args.answers[q.id] || '';
    const ok = args.submitted && Boolean(args.evalResult.itemCorrectMap[q.id]);
    return renderSharedInlineBlank({
      qid: q.id,
      num: q.num,
      value: val,
      channel: 'reading',
      flagged: Boolean(args.flags[q.id]),
      submitted: args.submitted,
      paused: args.paused,
      correct: ok,
      keyText: q.answer,
      wrapId: `ws-q-${q.num}`,
    });
  };

  const reviewFor = (q: ReadingQuestion) =>
    args.submitted
      ? `<div class="ws-solution-box t-micro">${renderLocateEvidenceButton(q.evidenceParagraph)}${renderExplanationDetails(q.explanation)}${renderExplainWhyTrigger({
          qid: q.id,
          num: q.num,
          prompt: q.prompt,
          userAnswer: args.answers[q.id] || '',
          correctAnswer: q.answer,
          options: q.options,
        })}</div>`
      : '';

  const renderCompactInlineCard = (q: ReadingQuestion) => {
    const ok = args.submitted && Boolean(args.evalResult.itemCorrectMap[q.id]);
    return renderQuestionCard({
      id: `ws-q-${q.num}`,
      num: q.num,
      qid: q.id,
      submitted: args.submitted,
      correct: ok,
      extraClass: 'is-compact-blank',
      badge: renderQuestionBadge({
        qid: q.id,
        num: `Q${String(q.num).padStart(2, '0')}`,
        channel: 'reading',
        flagged: Boolean(args.flags[q.id]),
        disabled: args.paused,
      }),
      promptHtml: esc(q.prompt),
      bodyHtml: renderInlineBlank(q),
      feedbackHtml: reviewFor(q),
    });
  };

  if (grp.kind === 'notes') {
    const bankBlocks: string[] = [];
    const linesHtml = grp.lines
      .map((line, idx) => {
        const wordBankEntries = parseRunOnWordBank(line);
        if (wordBankEntries) {
          bankBlocks.push(renderRunOnWordBankHtml(wordBankEntries));
          return '';
        }
        let replaced = esc(line);
        let hasBlank = false;
        for (const q of grpQs) {
          if (renderedNums.has(q.num)) continue;
          const re = new RegExp(`(^|\\s)${q.num}(?=\\s|[.,;:)]|$)`);
          if (re.test(replaced)) {
            renderedNums.add(q.num);
            hasBlank = true;
            replaced = replaced.replace(re, `$1${renderInlineBlank(q)}`);
          }
        }
        const isSubhead =
          !hasBlank &&
          ((idx === 0 && line.length <= 80) || line.length <= 42) &&
          !/[.?!]$/.test(line) &&
          !/^\d/.test(line);
        return isSubhead
          ? `<h5 class="ws-bk-notes-h">${replaced}</h5>`
          : `<li class="ws-bk-notes-li">${replaced}</li>`;
      })
      .join('');
    const missing = grpQs.filter((q) => !renderedNums.has(q.num));
    missing.forEach((q) => renderedNums.add(q.num));
    return `<div class="ws-bk-section">
      <div class="ws-bk-divider"><h4>${esc(grp.title)}</h4>${grp.instructions ? `<span>${esc(grp.instructions)}</span>` : ''}</div>
      ${bankBlocks.join('')}
      <div class="tn-notes-box ws-bk-notes-box"><ul class="ws-bk-notes-list">${linesHtml}</ul>
        ${missing.length ? `<div class="ws-questions-list" style="margin-top:12px;">${missing.map(renderCompactInlineCard).join('')}</div>` : ''}
        ${grpQs.map(reviewFor).join('')}
      </div>
    </div>`;
  }

  if (grp.kind === 'tfng' || grp.kind === 'ynng') {
    return `<div class="ws-bk-section">
      <div class="ws-bk-divider"><h4>${esc(grp.title)}</h4>${grp.instructions ? `<span>${esc(grp.instructions)}</span>` : ''}</div>
      <div class="ws-bk-tfng-list">
        ${grpQs
          .map((q) => {
            renderedNums.add(q.num);
            const val = args.answers[q.id] || '';
            const ok = args.submitted && Boolean(args.evalResult.itemCorrectMap[q.id]);
            return renderTfngControl({
              qid: q.id,
              num: q.num,
              prompt: q.prompt,
              scale: grp.kind === 'ynng' ? 'ynng' : 'tfng',
              value: val,
              answerKey: q.answer,
              flagged: Boolean(args.flags[q.id]),
              submitted: args.submitted,
              paused: args.paused,
              correct: ok,
              feedbackHtml: reviewFor(q),
            });
          })
          .join('')}
      </div>
    </div>`;
  }

  const formatOcrGroupLines = (lines: string[]): string => {
    const bankBlocks: string[] = [];
    const proseBlocks: string[] = [];
    lines.forEach((line, idx) => {
      const wordBankEntries = parseRunOnWordBank(line);
      if (wordBankEntries) {
        bankBlocks.push(renderRunOnWordBankHtml(wordBankEntries));
        return;
      }
      const hasQNum = grp.qNums.some((n) => new RegExp(`(^|\\s)${n}(?=\\s|[.,;:)]|$)`).test(line));
      if (idx === 0 && line.length <= 80 && !/[.?!]$/.test(line) && !hasQNum) {
        proseBlocks.push(`<h5 class="ws-bk-notes-h">${esc(line)}</h5>`);
        return;
      }
      let formatted = esc(line);
      for (const n of grp.qNums) {
        const re = new RegExp(`(^|\\s)${n}(?=\\s|[.,;:)]|$)`, 'g');
        formatted = formatted.replace(re, `$1<span class="ws-ocr-blank-pill tnum" data-jump-q="${n}">${n}</span>`);
      }
      proseBlocks.push(`<p>${formatted}</p>`);
    });
    return `${bankBlocks.join('')}${proseBlocks.length ? `<div class="tn-notes-box ws-bk-notes-box">${proseBlocks.join('')}</div>` : ''}`;
  };

  return `<div class="ws-bk-section">
    <div class="ws-bk-divider"><h4>${esc(grp.title)}</h4>${grp.instructions ? `<span>${esc(grp.instructions)}</span>` : ''}</div>
    ${grp.lines.length ? formatOcrGroupLines(grp.lines) : ''}
    <div class="ws-questions-list">
      ${grpQs
        .map((q) => {
          renderedNums.add(q.num);
          if (q.options?.length) {
            const g = groupQuestions([q])[0];
            return renderUnifiedReadingQuestion({
              question: q,
              group: g,
              answers: args.answers,
              flags: args.flags,
              crossed: args.crossed,
              activeQ: args.activeQ,
              submitted: args.submitted,
              paused: args.paused,
              correct: Boolean(args.evalResult.itemCorrectMap[q.id]),
              instructions: grp.instructions,
              multi: multiById.get(q.id),
              inlineInputMode: true,
            });
          }
          return renderCompactInlineCard(q);
        })
        .join('')}
    </div>
  </div>`;
}

export type { ListeningQuestion, ExamEvaluationResult };
