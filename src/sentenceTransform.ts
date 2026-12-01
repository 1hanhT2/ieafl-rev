export interface SentenceTransformItem {
  id: string;
  num: number;
  original: string;
  keyword?: string;
  prefix: string;
  suffix: string;
  answers?: string[];
  note?: string;
}

export interface CustomTransformSet {
  id: string;
  source: string;
  title: string;
  durationSec: number;
  items: SentenceTransformItem[];
  createdAtMs: number;
}

export interface TransformItemEvaluation {
  itemId: string;
  num: number;
  userAnswer: string;
  filled: boolean;
  hasKey: boolean;
  isCorrect: boolean | null;
  acceptedAnswers: string[];
  note?: string;
}

export interface TransformSetEvaluation {
  answeredCount: number;
  keyedCount: number;
  correctCount: number;
  totalCount: number;
  ratio: number;
  itemResults: TransformItemEvaluation[];
  notes: string[];
}

const CUSTOM_TRANSFORM_STORAGE_KEY = 'ieafl.customTransformSets.v1';

const BLANK_TOKEN_RE = /(_{2,}|\[blank\]|\{\s*blank\s*\}|…{2,}|\.{4,})/i;
const TRAILING_ELLIPSIS_RE = /(\s*)(?:\.{3}|…)\s*$/;

function cleanSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function extractKeywordFromLine(line: string): { cleaned: string; keyword?: string } {
  let cleaned = line.trim();
  let keyword: string | undefined;

  // Match trailing (KEYWORD) or [KEYWORD] with all-caps letters/spaces/hyphens
  const trailingParen = /\s*\(([A-Z][A-Z0-9\s/-]{1,28})\)\s*$/.exec(cleaned);
  if (trailingParen) {
    keyword = trailingParen[1].trim();
    cleaned = cleaned.slice(0, trailingParen.index).trim();
  } else {
    const trailingBracket = /\s*\[([A-Z][A-Z0-9\s/-]{1,28})\]\s*$/.exec(cleaned);
    if (trailingBracket) {
      keyword = trailingBracket[1].trim();
      cleaned = cleaned.slice(0, trailingBracket.index).trim();
    }
  }

  // Match leading [KEYWORD] or (KEYWORD)
  if (!keyword) {
    const leading = /^\s*(?:\[([A-Z][A-Z0-9\s/-]{1,28})\]|\(([A-Z][A-Z0-9\s/-]{1,28})\))\s+/.exec(cleaned);
    if (leading) {
      keyword = (leading[1] || leading[2]).trim();
      cleaned = cleaned.slice(leading[0].length).trim();
    }
  }

  return { cleaned, keyword };
}

function extractTrailingAnswerKey(line: string): { cleaned: string; answers?: string[] } {
  // Trailing [answer 1 | answer 2] where at least one lowercase letter exists so [DIM] isn't confused
  const m = /\s*\[([^\]]*[a-z][^\]]*)\]\s*$/.exec(line);
  if (!m) return { cleaned: line.trim() };
  const answers = m[1]
    .split('|')
    .map((s) => cleanSpaces(s))
    .filter(Boolean);
  return {
    cleaned: line.slice(0, m.index).trim(),
    answers: answers.length > 0 ? answers : undefined,
  };
}

export function splitTemplateAroundBlank(template: string): { prefix: string; suffix: string } {
  const raw = template.trim();
  if (!raw) return { prefix: '', suffix: '' };

  const blankMatch = BLANK_TOKEN_RE.exec(raw);
  if (blankMatch && blankMatch.index !== undefined) {
    const prefix = raw.slice(0, blankMatch.index);
    const suffix = raw.slice(blankMatch.index + blankMatch[0].length);
    return {
      prefix: prefix.length > 0 && !/\s$/.test(prefix) ? `${prefix} ` : prefix,
      suffix:
        suffix.length > 0 && !/^[\s.,;:!?)]/.test(suffix) ? ` ${suffix}` : suffix,
    };
  }

  const ellMatch = TRAILING_ELLIPSIS_RE.exec(raw);
  if (ellMatch && ellMatch.index !== undefined) {
    const base = raw.slice(0, ellMatch.index).trim();
    return {
      prefix: base ? `${base} ` : '',
      suffix: '.',
    };
  }

  return {
    prefix: `${raw} `,
    suffix: '',
  };
}

export function formatItemTemplateLine(item: Pick<SentenceTransformItem, 'prefix' | 'suffix'>): string {
  const p = item.prefix || '';
  const s = item.suffix || '';
  return `${p}____${s}`.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Parses numbered sentence-transformation worksheets (including PDF copy-pastes like
 * "51. Original sentence. (VIEW)\nHe enrolled ... ______ his career ...") into structured items.
 */
export function parseTransformationWorksheet(rawText: string): SentenceTransformItem[] {
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  // Group into numbered blocks if numbered items exist; otherwise treat blank-containing pairs
  const blocks: Array<{ num: number; lines: string[] }> = [];
  let currentBlock: { num: number; lines: string[] } | null = null;

  for (const line of lines) {
    const numMatch = /^(\d{1,3})[.)]\s*(.*)$/.exec(line);
    if (numMatch) {
      if (currentBlock) blocks.push(currentBlock);
      currentBlock = {
        num: Number(numMatch[1]),
        lines: numMatch[2] ? [numMatch[2].trim()] : [],
      };
    } else if (currentBlock) {
      currentBlock.lines.push(line);
    } else {
      currentBlock = { num: 1, lines: [line] };
    }
  }
  if (currentBlock) blocks.push(currentBlock);

  const items: SentenceTransformItem[] = [];

  blocks.forEach((block, idx) => {
    const workingLines = [...block.lines];
    let keyword: string | undefined;
    let answers: string[] | undefined;
    let note: string | undefined;

    // Extract Key: / Answer: / Note: helper lines if present
    const remaining: string[] = [];
    for (const l of workingLines) {
      const keyLine = /^(?:key|answer|ans)\s*[:=-]\s*(.+)$/i.exec(l);
      if (keyLine) {
        const parsed = keyLine[1]
          .split('|')
          .map((s) => cleanSpaces(s))
          .filter(Boolean);
        if (parsed.length > 0) answers = parsed;
        continue;
      }
      const noteLine = /^(?:note|grammar)\s*[:=-]\s*(.+)$/i.exec(l);
      if (noteLine) {
        note = cleanSpaces(noteLine[1]);
        continue;
      }
      if (/^(?:\([A-Z][A-Z0-9\s/-]{1,28}\)|\[[A-Z][A-Z0-9\s/-]{1,28}\])$/.test(l)) {
        keyword = l.slice(1, -1).trim();
        continue;
      }
      remaining.push(l);
    }

    if (remaining.length === 0) return;

    // Case A: Single or merged line containing arrow "→" or "->"
    const joined = remaining.join(' ');
    const arrowParts = joined.split(/\s*(?:→|->)\s*/);
    if (arrowParts.length >= 2) {
      const origRes = extractKeywordFromLine(arrowParts[0]);
      if (origRes.keyword && !keyword) keyword = origRes.keyword;

      let rhs = arrowParts.slice(1).join(' -> ');
      const rhsKey = extractTrailingAnswerKey(rhs);
      if (rhsKey.answers && !answers) answers = rhsKey.answers;
      rhs = rhsKey.cleaned;

      const rhsKw = extractKeywordFromLine(rhs);
      if (rhsKw.keyword && !keyword) keyword = rhsKw.keyword;

      const { prefix, suffix } = splitTemplateAroundBlank(rhsKw.cleaned);
      items.push({
        id: `tf-${block.num}-${idx}`,
        num: block.num,
        original: origRes.cleaned,
        keyword,
        prefix,
        suffix,
        answers,
        note,
      });
      return;
    }

    // Case B: Multi-line worksheet block (e.g. Prompt + (KEYWORD) lines followed by blank line)
    let splitIdx = remaining.findIndex((l) => BLANK_TOKEN_RE.test(l));
    if (splitIdx === -1 && remaining.length >= 2) {
      // Find last line starting after keyword or second half
      splitIdx = remaining.length - 1;
    }

    if (splitIdx > 0) {
      const origRaw = remaining.slice(0, splitIdx).join(' ');
      const origRes = extractKeywordFromLine(origRaw);
      if (origRes.keyword && !keyword) keyword = origRes.keyword;

      let tmplRaw = remaining.slice(splitIdx).join(' ');
      const tmplKey = extractTrailingAnswerKey(tmplRaw);
      if (tmplKey.answers && !answers) answers = tmplKey.answers;
      tmplRaw = tmplKey.cleaned;

      const tmplKw = extractKeywordFromLine(tmplRaw);
      if (tmplKw.keyword && !keyword) keyword = tmplKw.keyword;

      const { prefix, suffix } = splitTemplateAroundBlank(tmplKw.cleaned);
      items.push({
        id: `tf-${block.num}-${idx}`,
        num: block.num,
        original: origRes.cleaned,
        keyword,
        prefix,
        suffix,
        answers,
        note,
      });
    } else {
      // Single line with a blank
      let single = remaining[0];
      const keyRes = extractTrailingAnswerKey(single);
      if (keyRes.answers && !answers) answers = keyRes.answers;
      single = keyRes.cleaned;

      const kwRes = extractKeywordFromLine(single);
      if (kwRes.keyword && !keyword) keyword = kwRes.keyword;

      const { prefix, suffix } = splitTemplateAroundBlank(kwRes.cleaned);
      items.push({
        id: `tf-${block.num}-${idx}`,
        num: block.num,
        original: '',
        keyword,
        prefix,
        suffix,
        answers,
        note,
      });
    }
  });

  return items;
}

export function serializeTransformationWorksheet(items: SentenceTransformItem[]): string {
  return items
    .map((item, idx) => {
      const n = item.num || idx + 1;
      const kw = item.keyword ? ` (${item.keyword.toUpperCase()})` : '';
      const header = item.original ? `${n}. ${item.original}${kw}` : `${n}.${kw}`;
      const tmpl = formatItemTemplateLine(item);
      const ans = item.answers && item.answers.length > 0 ? ` [${item.answers.join(' | ')}]` : '';
      return `${header}\n${tmpl}${ans}`;
    })
    .join('\n\n');
}

export function looksLikeTransformationPrompt(promptText: string): boolean {
  const hasNumberedBlanks =
    /(?:^|\n)\s*\d{1,3}[.)]\s+[\s\S]*?(?:_{3,}|\[blank\]|→|->)/i.test(promptText);
  if (!hasNumberedBlanks) return false;
  const parsed = parseTransformationWorksheet(promptText);
  return parsed.length >= 2;
}

function normalizeTransformResponse(text: string, suffix: string): string {
  let out = text
    .trim()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  // Strip trailing sentence punctuation if suffix already provides it
  if (suffix.trim().startsWith('.')) {
    out = out.replace(/[.!?]+$/, '').trim();
  }
  return out;
}

export function evaluateTransformationAnswers(
  items: SentenceTransformItem[],
  userAnswers: Record<string, string>
): TransformSetEvaluation {
  let answeredCount = 0;
  let keyedCount = 0;
  let correctCount = 0;

  const itemResults: TransformItemEvaluation[] = items.map((item) => {
    const raw = (userAnswers[item.id] || '').trim();
    const filled = raw.length > 0;
    if (filled) answeredCount++;

    const accepted = (item.answers || []).map((a) => a.trim()).filter(Boolean);
    const hasKey = accepted.length > 0;
    let isCorrect: boolean | null = null;

    if (hasKey) {
      keyedCount++;
      const normUser = normalizeTransformResponse(raw, item.suffix);
      isCorrect =
        filled &&
        accepted.some((ans) => normalizeTransformResponse(ans, item.suffix) === normUser);
      if (isCorrect) correctCount++;
    }

    return {
      itemId: item.id,
      num: item.num,
      userAnswer: raw,
      filled,
      hasKey,
      isCorrect,
      acceptedAnswers: accepted,
      note: item.note,
    };
  });

  const totalCount = Math.max(1, items.length);
  const ratio =
    keyedCount > 0
      ? Math.max(0.25, Math.min(0.98, correctCount / keyedCount))
      : Math.max(0.25, Math.min(0.92, (answeredCount / totalCount) * 0.85));

  const notes: string[] = [];
  if (keyedCount > 0) {
    notes.push(
      `Matched ${correctCount} of ${keyedCount} keyed sentence transformations (${answeredCount}/${items.length} blanks completed).`
    );
  } else {
    notes.push(
      `Completed ${answeredCount} of ${items.length} custom transformation blanks (custom set without fixed answer keys).`
    );
  }
  if (answeredCount < items.length) {
    notes.push(
      `${items.length - answeredCount} transformation textbox${items.length - answeredCount === 1 ? ' is' : 'es are'} still blank.`
    );
  }
  const missed = itemResults.filter((r) => r.isCorrect === false);
  if (missed.length > 0) {
    notes.push(
      `Review item${missed.length === 1 ? '' : 's'} ${missed.map((m) => `#${m.num}`).join(', ')} against the target structure and keyword constraint.`
    );
  }

  return {
    answeredCount,
    keyedCount,
    correctCount,
    totalCount: items.length,
    ratio,
    itemResults,
    notes,
  };
}

export function loadCustomTransformSets(): CustomTransformSet[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_TRANSFORM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is CustomTransformSet =>
        Boolean(s && typeof s.id === 'string' && typeof s.title === 'string' && Array.isArray(s.items) && s.items.length > 0)
    );
  } catch {
    return [];
  }
}

export function saveCustomTransformSet(nextSet: CustomTransformSet): CustomTransformSet[] {
  const existing = loadCustomTransformSets().filter((s) => s.id !== nextSet.id);
  const updated = [nextSet, ...existing].slice(0, 30);
  try {
    window.localStorage.setItem(CUSTOM_TRANSFORM_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota failures
  }
  return updated;
}

export function deleteCustomTransformSet(id: string): CustomTransformSet[] {
  const updated = loadCustomTransformSets().filter((s) => s.id !== id);
  try {
    window.localStorage.setItem(CUSTOM_TRANSFORM_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export const SAMPLE_WORKSHEET_TEMPLATE = `51. He enrolled in an intensive coding course because he wanted to switch his career to software development. (VIEW)
He enrolled in an intensive coding course ____________________ his career to software development. [with a view to switching]

52. I really regret not listening to my supervisor's advice before submitting the proposal. (WISH)
I ____________________ my supervisor's advice before submitting the proposal. [wish I had listened to | wish I'd listened to]

53. She was so shocked by the sudden news that she couldn't say a single word. (LOSS)
The sudden news left ____________________. [her at a loss for words]`;
