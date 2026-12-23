/**
 * Shared pure-TypeScript Question UI Primitives ("LEGO Blocks").
 *
 * Single source of truth for the `.tn-*` and original `.ws-bank-card` /
 * `.ws-match-row` design system across Reading, Listening, Lexico-Grammar,
 * and OCR booklet renderers. Emits existing `data-*` hooks so event binding,
 * highlighter ranges, drag-and-drop, and SSR verification scripts remain intact.
 */

export type QuestionChannel = 'reading' | 'listening';

export function escHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const PROMPT_BLANK_TOKEN_RE =
  /(?:\(\s*\d+\s*\)\s*_{2,}|\b\d+\s*[.)]\s*_{2,}|_{3,}\s*\(\s*\d+\s*\)|_{3,}|\{\{(?:q)?\d+\}\}|\{\{blank\}\}|(?:\(\s*\d+\s*\)\s*)?\.{5,})/gi;

export function renderPromptWithInlineBlank(
  promptText: string,
  inputHtml: string
): { hasInlineBlank: boolean; html: string } {
  const raw = String(promptText ?? '');
  const re = new RegExp(PROMPT_BLANK_TOKEN_RE.source, 'gi');
  const matches = [...raw.matchAll(re)];
  if (!matches.length) {
    return { hasInlineBlank: false, html: escHtml(raw) };
  }
  let html = '';
  let cursor = 0;
  matches.forEach((m, idx) => {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const before = raw.slice(cursor, start);
    const after = raw.slice(end);
    html += escHtml(before);
    const prevChar = before.length ? before[before.length - 1] : '';
    if (prevChar && /[A-Za-z0-9]/.test(prevChar)) {
      html += ' ';
    }
    html +=
      idx === 0
        ? `<span class="ws-inline-prompt-blank">${inputHtml}</span>`
        : '<span class="ws-mcq-blank" aria-hidden="true"></span>';
    const nextChar = after.length ? after[0] : '';
    if (nextChar && /[A-Za-z0-9]/.test(nextChar)) {
      html += ' ';
    }
    cursor = end;
  });
  html += escHtml(raw.slice(cursor));
  return { hasInlineBlank: true, html };
}

export interface QuestionBadgeProps {
  qid: string;
  num: number | string;
  channel?: QuestionChannel;
  flagged?: boolean;
  disabled?: boolean;
  /** Optional explicit aria-label override */
  ariaLabel?: string;
}

export function renderQuestionBadge(props: QuestionBadgeProps): string {
  const {
    qid,
    num,
    channel = 'reading',
    flagged = false,
    disabled = false,
    ariaLabel,
  } = props;
  const flagAttr = channel === 'listening' ? 'data-listen-flag' : 'data-flag-q';
  const label = ariaLabel ?? `Flag question ${num}`;
  return `<button type="button" class="tn-q-badge${flagged ? ' is-flagged' : ''}" ${flagAttr}="${escHtml(qid)}" aria-pressed="${flagged ? 'true' : 'false'}" aria-label="${escHtml(label)}" title="Click to flag Q${escHtml(num)}"${disabled ? ' disabled' : ''}>${escHtml(num)}</button>`;
}

export interface ExplainWhySpec {
  qid: string;
  num: number;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  options?: string[];
}

export function renderExplainWhyTrigger(spec: ExplainWhySpec): string {
  const { qid, num, prompt, userAnswer, correctAnswer, options } = spec;
  return `<button type="button" class="btn-text t-micro ws-explain-why-btn" data-explain-why="${escHtml(qid)}" data-explain-num="${num}" data-explain-key="${escHtml(correctAnswer)}" data-explain-user="${escHtml(userAnswer)}" data-explain-prompt="${escHtml(prompt.slice(0, 450))}" data-explain-opts="${escHtml((options || []).join(' || ').slice(0, 500))}">✨ Explain why</button><div class="ws-explain-ai-box t-small" data-explain-out="${escHtml(qid)}" hidden></div>`;
}

export interface SolutionFeedbackProps {
  correct: boolean;
  keyText?: string;
  evidenceParagraph?: string;
  explanation?: string;
  /** Custom pre-escaped explanation HTML (e.g. with KaTeX or custom formatting) */
  explanationHtml?: string;
  explainTriggerHtml?: string;
  labelCorrect?: string;
  labelWrong?: string;
}

export function renderLocateEvidenceButton(evidence: string): string {
  return evidence
    ? `<button type="button" class="btn-text t-micro" data-locate-evidence="${escHtml(evidence)}">Locate Evidence (Para ${escHtml(evidence)}) →</button>`
    : '';
}

export function renderSolutionFeedback(props: SolutionFeedbackProps): string {
  const {
    correct,
    keyText,
    evidenceParagraph,
    explanation,
    explanationHtml,
    explainTriggerHtml = '',
    labelCorrect = 'Correct',
    labelWrong = 'Missed',
  } = props;
  const expContent = explanationHtml
    ? `<div class="ws-review-explanation t-small">${explanationHtml}</div>`
    : explanation
      ? `<div class="ws-review-explanation t-small">${escHtml(explanation)}</div>`
      : '';
  return `<div class="ws-solution-box t-micro"><strong>${escHtml(correct ? labelCorrect : labelWrong)}</strong>${correct || !keyText ? '' : ` · Key: <span class="fw-600">${escHtml(keyText)}</span>`}${evidenceParagraph ? ` ${renderLocateEvidenceButton(evidenceParagraph)}` : ''}${expContent}${explainTriggerHtml}</div>`;
}

export interface QuestionCardProps {
  id?: string;
  num?: number;
  qid?: string;
  badge?: string;
  promptHtml?: string;
  bodyHtml: string;
  feedbackHtml?: string;
  isCurrent?: boolean;
  submitted?: boolean;
  correct?: boolean;
  extraClass?: string;
}

export function renderQuestionCard(props: QuestionCardProps): string {
  const {
    id,
    num,
    qid,
    badge,
    promptHtml,
    bodyHtml,
    feedbackHtml = '',
    isCurrent = false,
    submitted = false,
    correct = false,
    extraClass = '',
  } = props;
  const stateCls = submitted ? (correct ? ' is-correct' : ' is-wrong') : '';
  const currentCls = isCurrent ? ' is-current' : '';
  const extra = extraClass ? ` ${extraClass}` : '';
  const idAttr = id ? ` id="${escHtml(id)}"` : '';
  const numAttr = num !== undefined ? ` data-q-num="${escHtml(num)}"` : '';
  const qidAttr = qid ? ` data-qid="${escHtml(qid)}"` : '';
  const headHtml =
    badge || promptHtml
      ? `<div class="tn-mcq-prompt">${badge || ''}<span>${promptHtml || ''}</span></div>`
      : '';
  return `<div class="tn-mcq-item${currentCls}${stateCls}${extra}"${idAttr}${numAttr}${qidAttr}>${headHtml}${bodyHtml}${feedbackHtml}</div>`;
}

export interface OptionItem {
  value: string;
  letter?: string;
  label: string;
  selected?: boolean;
  isKey?: boolean;
  crossed?: boolean;
  crossKey?: string;
  btnClass?: string;
  /** Extra raw attributes to attach to the option `<button>` */
  btnAttrs?: string;
}

export interface OptionListProps {
  items: OptionItem[];
  locked?: boolean;
  showCrossOut?: boolean;
  crossAttr?: 'data-cross' | 'data-listen-cross';
  extraClass?: string;
}

export function renderOptionList(props: OptionListProps): string {
  const {
    items,
    locked = false,
    showCrossOut = true,
    crossAttr = 'data-cross',
    extraClass = '',
  } = props;
  const cls = extraClass ? ` ${extraClass}` : '';
  return `<div class="tn-opt-list${cls}">${items
    .map((item) => {
      const btnCls = item.btnClass ? ` ${item.btnClass}` : '';
      const letterHtml = item.letter
        ? `<span class="tn-opt-letter">${escHtml(item.letter)}</span>`
        : '';
      const strikeHtml =
        showCrossOut && item.crossKey
          ? `<button type="button" class="tn-strike-btn" ${crossAttr}="${escHtml(item.crossKey)}" aria-pressed="${item.crossed ? 'true' : 'false'}" aria-label="Cross out option ${escHtml(item.letter || item.value)}" title="Cross out option"${locked ? ' disabled' : ''}>✕</button>`
          : '';
      return `<div class="tn-opt-row${item.crossed ? ' is-crossed' : ''}"><button type="button" class="tn-opt-btn${btnCls}${item.selected ? ' is-selected' : ''}${item.isKey ? ' is-key' : ''}"${item.btnAttrs ? ` ${item.btnAttrs}` : ''}${locked ? ' disabled' : ''}>${letterHtml}<span>${escHtml(item.label)}</span></button>${strikeHtml}</div>`;
    })
    .join('')}</div>`;
}

export interface TfngControlProps {
  qid: string;
  num: number;
  prompt: string;
  scale: 'tfng' | 'ynng';
  value: string;
  answerKey: string;
  flagged?: boolean;
  submitted?: boolean;
  paused?: boolean;
  correct?: boolean;
  feedbackHtml?: string;
}

function normalizeTfngKey(raw: string): string {
  const k = raw.trim().toUpperCase();
  if (k === 'T') return 'TRUE';
  if (k === 'F') return 'FALSE';
  if (k === 'Y') return 'YES';
  if (k === 'N') return 'NO';
  if (k === 'NG') return 'NOT GIVEN';
  return k;
}

export function renderTfngControl(props: TfngControlProps): string {
  const {
    qid,
    num,
    prompt,
    scale,
    value,
    answerKey,
    flagged = false,
    submitted = false,
    paused = false,
    correct = false,
    feedbackHtml = '',
  } = props;
  const locked = submitted || paused;
  const opts = scale === 'ynng' ? ['YES', 'NO', 'NOT GIVEN'] : ['TRUE', 'FALSE', 'NOT GIVEN'];
  const fullKey = normalizeTfngKey(answerKey);
  const valNorm = normalizeTfngKey(value);
  const bodyHtml = `<input type="hidden" data-rq="${escHtml(qid)}" value="${escHtml(value)}"/>${renderOptionList({
    showCrossOut: false,
    locked,
    items: opts.map((opt) => ({
      value: opt,
      label: opt,
      selected: valNorm === opt,
      isKey: submitted && fullKey === opt,
      btnClass: 'ws-tfng-btn',
      btnAttrs: `data-rq-tile="${escHtml(qid)}" data-val="${escHtml(opt)}" aria-pressed="${valNorm === opt}"`,
    })),
  })}`;
  return renderQuestionCard({
    id: `ws-q-${num}`,
    num,
    qid,
    badge: renderQuestionBadge({ qid, num, flagged, disabled: paused }),
    promptHtml: escHtml(prompt),
    bodyHtml,
    feedbackHtml,
    submitted,
    correct,
  });
}

export interface InlineBlankProps {
  qid: string;
  num: number;
  value: string;
  channel?: QuestionChannel;
  flagged?: boolean;
  submitted?: boolean;
  paused?: boolean;
  correct?: boolean;
  keyText?: string;
  placeholder?: string;
  wrapId?: string;
  /** Optional raw data-attr override on the input */
  inputAttr?: string;
}

export function renderInlineBlank(props: InlineBlankProps): string {
  const {
    qid,
    num,
    value,
    channel = 'listening',
    flagged = false,
    submitted = false,
    paused = false,
    correct = false,
    keyText,
    placeholder = '…',
    wrapId,
    inputAttr,
  } = props;
  const stateCls = submitted ? (correct ? ' is-correct' : ' is-wrong') : '';
  const dataAttr =
    inputAttr ??
    (channel === 'listening'
      ? `data-lq-text="${escHtml(qid)}"`
      : `data-rq-inline="${escHtml(qid)}" data-q-num="${escHtml(num)}"`);
  const idAttr = wrapId ? ` id="${escHtml(wrapId)}"` : '';
  let keyHtml = '';
  if (submitted && !correct && keyText) {
    const variants = keyText.split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
    if (variants.length > 1) {
      keyHtml = `<span class="tn-blank-key-group"><span class="tn-blank-key">${escHtml(variants[0])}</span><details class="tn-blank-key-more"><summary class="tn-blank-key-toggle" title="Show all ${variants.length} accepted answers">+${variants.length - 1} more</summary><div class="tn-blank-key-list">${variants.slice(1).map((v) => `<span class="tn-blank-key-alt">${escHtml(v)}</span>`).join('')}</div></details></span>`;
    } else {
      keyHtml = `<span class="tn-blank-key">${escHtml(keyText)}</span>`;
    }
  }
  return `<span class="tn-blank-wrap"${idAttr}>${renderQuestionBadge({ qid, num, channel, flagged, disabled: paused })}<input type="text" class="tn-blank-input${stateCls}" ${dataAttr} aria-label="Question ${escHtml(num)}" autocomplete="off" spellcheck="false" value="${escHtml(value)}" placeholder="${escHtml(placeholder)}"${submitted || paused ? ' disabled' : ''}/>${keyHtml}</span>`;
}

export interface LetterTileOption {
  letter: string;
  selected?: boolean;
  isKey?: boolean;
  isUsed?: boolean;
  btnAttrs?: string;
}

export interface LetterTileGroupProps {
  options: LetterTileOption[];
  variant?: 'mm' | 'tn';
  locked?: boolean;
  ariaLabel?: string;
}

export function renderLetterTileGroup(props: LetterTileGroupProps): string {
  const { options, variant = 'mm', locked = false, ariaLabel } = props;
  const wrapCls = variant === 'tn' ? 'tn-match-tiles' : 'ws-mm-btns';
  const btnCls = variant === 'tn' ? 'tn-tile-btn' : 'ws-mm-btn t-micro fw-600';
  const labelAttr = ariaLabel ? ` role="group" aria-label="${escHtml(ariaLabel)}"` : '';
  return `<div class="${wrapCls}"${labelAttr}>${options
    .map((o) => {
      const attrs = o.btnAttrs ? ` ${o.btnAttrs}` : '';
      return `<button type="button" class="${btnCls}${o.selected ? ' is-selected' : ''}${o.isUsed ? ' is-used' : ''}${o.isKey ? ' is-key' : ''}"${attrs}${o.selected !== undefined ? ` aria-pressed="${o.selected}"` : ''}${locked ? ' disabled' : ''}>${escHtml(o.letter)}</button>`;
    })
    .join('')}</div>`;
}

export interface DragDropBankOption {
  code: string;
  text: string;
  value: string;
  usedInNums?: number[];
  crossed?: boolean;
  crossKey?: string;
  crossAttr?: string;
  itemAttrs?: string;
}

export interface DragDropBankProps {
  title: string;
  hint?: string;
  options: DragDropBankOption[];
  locked?: boolean;
  open?: boolean;
  ariaLabel?: string;
}

/**
 * Original collapsible `.ws-bank-card` / `.ws-bank-item` drag-and-drop bank
 * with `Used in Q…` pills, dimmed used state, and cross-out buttons.
 */
export function renderDragDropBank(props: DragDropBankProps): string {
  const {
    title,
    hint = 'Drag or select · used dim',
    options,
    locked = false,
    open = true,
    ariaLabel,
  } = props;
  return `<details class="ws-bank-card ws-bank-details" aria-label="${escHtml(ariaLabel || title)}"${open ? ' open' : ''}>
    <summary class="ws-bank-head" style="cursor:pointer;">
      <span class="ws-bank-title">${escHtml(title)}</span>
      <span class="ws-bank-hint">${escHtml(hint)}</span>
      <span class="ws-bank-toggle-cue" aria-hidden="true"></span>
    </summary>
    <ul class="ws-bank-list" style="list-style:none;margin:0;">
      ${options
        .map((opt) => {
          const usedNums = opt.usedInNums ?? [];
          const isUsed = usedNums.length > 0;
          const usedTag = isUsed
            ? `<span class="ws-bank-used-tag tnum">Used in ${usedNums.map((n) => `Q${n}`).join(', ')}</span>`
            : '';
          const crossBtn = opt.crossKey
            ? `<button type="button" class="ws-bank-cross-btn" ${opt.crossAttr || `data-cross-opt="${escHtml(opt.crossKey)}" data-cross="${escHtml(opt.crossKey)}"`} aria-label="Cross out ${escHtml(opt.code)}" aria-pressed="${opt.crossed ? 'true' : 'false'}"${locked ? ' disabled' : ''}>✕</button>`
            : '';
          return `<li class="ws-bank-item${isUsed ? ' is-used' : ''}${opt.crossed ? ' is-crossed' : ''}" draggable="${!locked}"${opt.itemAttrs ? ` ${opt.itemAttrs}` : ''}>
            <span class="ws-bank-code">${escHtml(opt.code)}</span>
            <span class="ws-bank-text">${escHtml(opt.text)}</span>
            <span class="ws-bank-item-right">${usedTag}${crossBtn}</span>
          </li>`;
        })
        .join('')}
    </ul>
  </details>`;
}

export interface DropMatchRowProps {
  id?: string;
  qid: string;
  num: number;
  labelHtml: string;
  badgeHtml: string;
  selectHtml: string;
  rowAttrs?: string;
  feedbackHtml?: string;
  isCurrent?: boolean;
  submitted?: boolean;
  correct?: boolean;
}

export function renderDropMatchRow(props: DropMatchRowProps): string {
  const {
    id,
    qid,
    num,
    labelHtml,
    badgeHtml,
    selectHtml,
    rowAttrs = '',
    feedbackHtml = '',
    isCurrent = false,
    submitted = false,
    correct = false,
  } = props;
  const stateCls = submitted ? (correct ? ' is-correct' : ' is-wrong') : '';
  const idAttr = id ? ` id="${escHtml(id)}"` : '';
  return `<div class="ws-match-row ws-drop-zone${isCurrent ? ' is-current' : ''}${stateCls}"${idAttr} data-q-num="${escHtml(num)}" data-qid="${escHtml(qid)}"${rowAttrs ? ` ${rowAttrs}` : ''}>
    <div class="ws-match-row-head">
      <div class="tn-mcq-prompt">${badgeHtml}<span>${labelHtml}</span></div>
    </div>
    <div class="ws-match-row-control">${selectHtml}</div>
    ${feedbackHtml}
  </div>`;
}

export interface ErrorLineToken {
  idx: number;
  text: string;
  start: number;
  end: number;
  isWord: boolean;
}

const ERROR_WORD_TOKEN_RE = /[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*/g;

export function tokenizeErrorLine(text: string): ErrorLineToken[] {
  const raw = String(text ?? '');
  const tokens: ErrorLineToken[] = [];
  const re = new RegExp(ERROR_WORD_TOKEN_RE.source, 'g');
  let cursor = 0;
  let wordIdx = 0;
  for (const m of raw.matchAll(re)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (start > cursor) {
      tokens.push({
        idx: -1,
        text: raw.slice(cursor, start),
        start: cursor,
        end: start,
        isWord: false,
      });
    }
    tokens.push({
      idx: wordIdx++,
      text: m[0],
      start,
      end,
      isWord: true,
    });
    cursor = end;
  }
  if (cursor < raw.length) {
    tokens.push({
      idx: -1,
      text: raw.slice(cursor),
      start: cursor,
      end: raw.length,
      isWord: false,
    });
  }
  return tokens;
}

export function resolveWholeWordSpan(
  tokens: ErrorLineToken[],
  phrase: string
): { startIdx: number; endIdx: number } | null {
  const words = tokens.filter((t) => t.isWord);
  if (!words.length) return null;
  const targetMatches = [...String(phrase ?? '').matchAll(new RegExp(ERROR_WORD_TOKEN_RE.source, 'g'))];
  if (!targetMatches.length) return null;
  const target = targetMatches.map((m) => m[0].toLowerCase());
  const limit = words.length - target.length;
  for (let i = 0; i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < target.length; j++) {
      if (words[i + j].text.toLowerCase() !== target[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return {
        startIdx: words[i].idx,
        endIdx: words[i + target.length - 1].idx,
      };
    }
  }
  return null;
}

export function renderErrorPickableLine(opts: {
  lineNum: number;
  text: string;
  picks: Array<{
    rowId: string;
    num: number;
    startIdx: number;
    endIdx: number;
    status?: 'correct' | 'partial' | 'wrong';
  }>;
  missedRanges?: Array<{ startIdx: number; endIdx: number; correction: string }>;
  locked: boolean;
}): string {
  const { lineNum, text, picks, missedRanges = [], locked } = opts;
  const tokens = tokenizeErrorLine(text);
  const wordsByIdx = new Map<number, ErrorLineToken>();
  for (const tok of tokens) {
    if (tok.isWord) wordsByIdx.set(tok.idx, tok);
  }

  const pickByStart = new Map<number, (typeof picks)[number]>();
  const usedWordRanges: Array<[number, number]> = [];
  const sortedPicks = [...picks]
    .filter((p) => p.startIdx >= 0 && p.endIdx >= p.startIdx && wordsByIdx.has(p.startIdx) && wordsByIdx.has(p.endIdx))
    .sort((a, b) => a.startIdx - b.startIdx || a.num - b.num);
  for (const p of sortedPicks) {
    if (usedWordRanges.some(([s, e]) => p.startIdx <= e && p.endIdx >= s)) continue;
    pickByStart.set(p.startIdx, p);
    usedWordRanges.push([p.startIdx, p.endIdx]);
  }

  const missedByStart = new Map<number, (typeof missedRanges)[number]>();
  const sortedMissed = [...missedRanges]
    .filter((m) => m.startIdx >= 0 && m.endIdx >= m.startIdx && wordsByIdx.has(m.startIdx) && wordsByIdx.has(m.endIdx))
    .sort((a, b) => a.startIdx - b.startIdx);
  for (const m of sortedMissed) {
    if (usedWordRanges.some(([s, e]) => m.startIdx <= e && m.endIdx >= s)) continue;
    missedByStart.set(m.startIdx, m);
    usedWordRanges.push([m.startIdx, m.endIdx]);
  }

  let html = '';
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok.isWord) {
      html += escHtml(tok.text);
      continue;
    }

    const pick = pickByStart.get(tok.idx);
    if (pick) {
      const endTok = wordsByIdx.get(pick.endIdx)!;
      const slice = text.slice(tok.start, endTok.end);
      const statusCls = pick.status ? ` is-${pick.status}` : '';
      const clearBtn = locked
        ? ''
        : `<button type="button" class="ws-err-pick-clear" data-err-clear-row="${escHtml(pick.rowId)}" aria-label="Remove Q${pick.num} selection" title="Remove selection">×</button>`;
      html += `<span class="ws-err-pick-chip${statusCls}" data-err-pick-row="${escHtml(pick.rowId)}" data-err-pick-line="${lineNum}" data-err-pick-start="${pick.startIdx}" data-err-pick-end="${pick.endIdx}"><span class="ws-err-pick-num tnum">${pick.num}</span><span class="ws-err-pick-text">${escHtml(slice)}</span>${clearBtn}</span>`;
      while (i + 1 < tokens.length && tokens[i + 1].end <= endTok.end) {
        i++;
      }
      continue;
    }

    const missed = missedByStart.get(tok.idx);
    if (missed) {
      const endTok = wordsByIdx.get(missed.endIdx)!;
      const slice = text.slice(tok.start, endTok.end);
      html += `<mark class="ws-err-missed-key" title="${escHtml(`Correction: ${missed.correction}`)}">${escHtml(slice)}</mark>`;
      while (i + 1 < tokens.length && tokens[i + 1].end <= endTok.end) {
        i++;
      }
      continue;
    }

    html += `<button type="button" class="ws-err-word" data-err-word-line="${lineNum}" data-err-word-idx="${tok.idx}" data-err-word-text="${escHtml(tok.text)}"${locked ? ' disabled' : ''}>${escHtml(tok.text)}</button>`;
  }
  return html;
}

export function renderRootWordChip(
  rootWord: string,
  opts?: { isExample?: boolean; exampleLabel?: string }
): string {
  return `<span class="ws-wf-root-chip${opts?.isExample ? ' is-example' : ''}">(${opts?.isExample ? `${escHtml(opts.exampleLabel || '0')}. ` : ''}${escHtml(rootWord.toUpperCase())})</span>`;
}
