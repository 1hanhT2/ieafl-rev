import type { ListeningCue, ReadingParagraph } from '../workspaceData';
import type { OcrQuestionGroup, ReadingSplitSection } from '../examTemplates';
import ocrPagesRaw from '../data/ocrPages.json';

export interface OcrPageEntry {
  w: number;
  h: number;
  paragraphs: string[];
  edgeCase?: boolean;
  edgeReason?: string;
}

export const OCR_PAGES = ocrPagesRaw as Record<string, OcrPageEntry>;

export function pages(folder: string, first: number, last = first) {
  return Array.from({ length: last - first + 1 }, (_, i) => `/papers/${folder}/${first + i}.jpg`);
}

/* -------------------------------------------------------------------------- */
/* OCR Normalization, Reflow & Section Parsing                                */
/* -------------------------------------------------------------------------- */
const RUNNING_HEADER_RE = /^(?:Test\s+(?:\d|[lI])|READING|LISTENING|WRITING|SPEAKING|Audioscripts?|Page\s+\d+\s+[oO]f\s+\d+(?:\s+pages)?|pages)$/i;
const PASSAGE_PREAMBLE_RE = /^(?:READING PASSAGE\s+\d+|You should spend (?:about\s+)?\d+\s+minutes\b)/i;
const Q_START_RE = /^(?:Questions?\s+\d+(?:\s*(?:[–\-—]|and)\s*\d+)?|Complete the (?:notes|summary|table|sentences|flow-?chart) below|Do the following statements|Choose (?:the correct|ONE WORD|TWO WORDS|THREE WORDS|NO MORE THAN)|Write your answers in boxes|Match each\b|Reading Passage\s+\d+\s+has\b|Look at the following\b)/i;
const Q_GROUP_RE = /^Questions?\s+(\d+)(?:\s*(?:[–\-—]|and)\s*(\d+))?/i;
const INST_LINE_RE = /^(?:Complete the|Complete each|Do the following|Choose |Match |Reading Passage\s+\d+\s+has|Which (?:section|paragraph)|Look at the following|In boxes|Write (?:your answers|the correct letters?)\b|You may use any letter|NB\b|TRUE\b|FALSE\b|YES\b|NO\b|NOT GIVEN\b|if the statement|if the writer|if it is impossible)/i;
const FOOTER_NOISE_RE = /^(?:(?:g\s+|\.\s*|→\s*)p\.\s*\d{2,3}$|\.\s*\d{2,3}$|g\s+\d{2,3}$|Page\s+\d+\s+[oO]f\s+\d+|pages$|1\s+14$)/i;

function normalizeOcrNumToken(tok: string): number | null {
  const t = tok
    .trim()
    .replace(/[.,;:)]+$/, '')
    .replace(/^[lI]{2}\|$/, '1')
    .replace(/^[lI|]\s*[lI|]$/, '11')
    .replace(/^[lI|][Oo]$/, '10')
    .replace(/^[lI|]$/, '1')
    .replace(/O/g, '0')
    .replace(/[lI]/g, '1');
  if (!/^\d{1,2}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 40 ? n : null;
}

function isRunningNoise(line: string): boolean {
  const t = line.trim();
  if (!t) return true;
  if (RUNNING_HEADER_RE.test(t)) return true;
  if (/^\d{3,}$/.test(t)) return true; // 3-digit book page numbers only (never Q1–40)
  if (/^\d{2}$/.test(t) && Number(t) > 40) return true; // 2-digit numbers > 40 are page numbers
  return false;
}

function reflowBrokenLines(lines: string[]): string[] {
  // Only reflow when average line length is short (indicates OCR emitted per-visual-line wraps)
  if (lines.length < 18) return lines;
  const avg = lines.reduce((sum, l) => sum + l.length, 0) / lines.length;
  if (avg > 140) return lines;

  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const prev = out[out.length - 1];
    const isShortLabel = /^[A-H]$/.test(line);
    const prevIsLabel = prev ? /^[A-H]$/.test(prev) : false;
    const prevEndsSentence = prev ? /[.?!:"'”)]$/.test(prev) : true;
    const startsContinuation = /^[a-z(,;:\-]/.test(line);

    if (prev && !isShortLabel && !prevIsLabel && (startsContinuation || (!prevEndsSentence && prev.length < 360))) {
      out[out.length - 1] = `${prev} ${line}`.replace(/\s+([.,;:!?])/g, '$1').replace(/\s{2,}/g, ' ');
    } else {
      out.push(line);
    }
  }
  return out;
}

function cleanInlineBlankGlyphs(text: string): string {
  return text
    .replace(/[\u201e\uFFFD]+/g, ' ')
    .replace(/(\b\d{1,2})\s*(?:\.\s*){2,}/g, '$1 ')
    .replace(/(\b\d{1,2})\s+[.„]\s+([a-z,])/g, '$1 $2')
    .replace(/(\b\d{1,2})\s+[—–-]\s+([a-z])/g, '$1 $2')
    .replace(/(\b\d{1,2})\s+([.,;:])/g, '$1$2')
    .replace(/(\b\d{1,2})\.\s*,/g, '$1,')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function stripAnswerGridTail(lines: string[]): string[] {
  const idx = lines.findIndex((l) => /\bYour answers\s*:?\s*$/i.test(l) || /^Your answers\s*:/i.test(l));
  if (idx < 0) return lines;
  const head = lines.slice(0, idx);
  const tailRemoved = lines[idx].replace(/\s*Your answers\s*:?.*$/i, '').trim();
  if (tailRemoved) head.push(tailRemoved);
  return head;
}

export function sliceRawLines(pagePaths: string[], startRe?: RegExp, endRe?: RegExp): { lines: string[]; edgePages: string[] } {
  let raw: string[] = [];
  const edgePages: string[] = [];
  for (const p of pagePaths) {
    const entry = OCR_PAGES[p];
    if (!entry) {
      edgePages.push(p);
      continue;
    }
    if (entry.edgeCase) edgePages.push(p);
    for (const para of entry.paragraphs) {
      const cleaned = cleanInlineBlankGlyphs(para).replace(/\s*Page\s+\d+\s+[oO]f\s+\d+(?:\s+pages)?\s*$/i, '').trim();
      if (cleaned && !isRunningNoise(cleaned)) raw.push(cleaned);
    }
  }
  if (startRe) {
    const idx = raw.findIndex((l) => startRe.test(l));
    if (idx >= 0) {
      const m = raw[idx].match(startRe);
      const cutAt = m && m.index ? raw[idx].slice(m.index).trim() : raw[idx];
      raw = [cutAt, ...raw.slice(idx + 1)];
    }
  }
  if (endRe) {
    const idx = raw.findIndex((l, i) => i > 0 && endRe.test(l));
    if (idx >= 0) {
      const m = raw[idx].match(endRe);
      const before = m && m.index ? raw[idx].slice(0, m.index).trim() : '';
      raw = before ? [...raw.slice(0, idx), before] : raw.slice(0, idx);
    }
  }
  return { lines: raw.filter(Boolean), edgePages };
}

export function ocrForPages(pagePaths: string[]): {
  paragraphs: ReadingParagraph[];
  passageText: string;
  passageTitle: string;
  edgePages: string[];
} {
  const { lines, edgePages } = sliceRawLines(pagePaths);
  const body = reflowBrokenLines(stripAnswerGridTail(lines));
  const passageTitle =
    body.length > 0 && body[0].length <= 92 && !/[.!]$/.test(body[0])
      ? body[0]
      : '';
  const bodyParas = passageTitle ? body.slice(1) : body;
  return {
    paragraphs: bodyParas.map((text, idx) => ({ label: String(idx + 1), text })),
    passageText: body.join('\n\n'),
    passageTitle,
    edgePages,
  };
}

export function splitBySequentialQuestions(text: string, qNums: number[]): Map<number, string> {
  const chunks = new Map<number, string>();
  const positions: Array<{ num: number; idx: number; end: number }> = [];
  let cursor = 0;
  for (const num of qNums) {
    // Allow minor OCR substitutions for leading 1/0 inside question numbers only at start or after whitespace/punct
    const numPattern = num === 10 ? '(?:10|IO)' : num === 11 ? '(?:11|II|I\\s+I)' : String(num);
    const re = new RegExp(`(?:^|(?<=[\\s.?!;:"'”)]))(?:${numPattern})(?=\\s+[A-Za-z'“"(])`, 'g');
    re.lastIndex = cursor;
    const m = re.exec(text);
    if (!m) continue;
    positions.push({ num, idx: m.index, end: m.index + m[0].length });
    cursor = m.index + m[0].length;
  }
  for (let i = 0; i < positions.length; i++) {
    const start = positions[i].end;
    const end = i + 1 < positions.length ? positions[i + 1].idx : text.length;
    chunks.set(positions[i].num, text.slice(start, end).trim());
  }
  return chunks;
}

export function splitBySequentialOptions(text: string, maxLetter: string): { stem: string; options: string[] } | null {
  const maxCode = maxLetter.toUpperCase().charCodeAt(0);
  if (maxCode < 66 || maxCode > 74) return null; // B..J
  const positions: Array<{ letter: string; idx: number; end: number }> = [];
  let cursor = 0;
  for (let code = 65; code <= maxCode; code++) {
    const letter = String.fromCharCode(code);
    // Avoid splitting inside phrases like "Section A", "Part B", "Type C", etc.
    const re = new RegExp(`(?<!\\b(?:Section|Paragraph|Part|Box|Group|Type|Grade|Vitamin|Letter|Option|Figure|Table)\\s)\\s+${letter}[.)]?\\s+(?=[A-Za-z0-9'“"(])`, 'g');
    re.lastIndex = cursor;
    const m = re.exec(text);
    if (!m) return null;
    positions.push({ letter, idx: m.index, end: m.index + m[0].length });
    cursor = m.index + m[0].length;
  }
  const stem = text.slice(0, positions[0].idx).trim();
  const options = positions.map((pos, i) => {
    const end = i + 1 < positions.length ? positions[i + 1].idx : text.length;
    return `${pos.letter}. ${text.slice(pos.end, end).trim()}`;
  });
  if (!stem || options.some((opt) => opt.length < 4)) return null;
  return { stem, options };
}

export function parseOcrReadingPages(
  pagePaths: string[],
  firstQ: number,
  lastQ: number
): {
  passageTitle: string;
  paragraphs: ReadingParagraph[];
  footnotes: string[];
  ocrQuestionGroups: OcrQuestionGroup[];
  promptByNum: Map<number, string>;
  tfngByNum: Map<number, 'tfng' | 'ynng'>;
  mcNums: Set<number>;
  optionsByNum: Map<number, string[]>;
  edgePages: string[];
} {
  const { lines: rawParas, edgePages } = sliceRawLines(pagePaths);
  // These OCR tokens are handwritten answers, not printed question text.
  if (pagePaths.includes('/papers/cam21/19.jpg')) {
    for (let i = 0; i < rawParas.length; i++) {
      rawParas[i] = rawParas[i]
        .replace(/\bI\s+\.{3,}mining\.{3,}/i, '1')
        .replace(/\b2\s+\.{3,}educaiim\.{3,}/i, '2')
        .replace(/\b3\s+\.{3,}nQLes[._\u201e]*/i, '3 ')
        .replace(/\b5\s+\.{3,}yeniß[.]*/i, '5 ');
    }
  }
  if (pagePaths.includes('/papers/cam21/29.jpg')) {
    const index = rawParas.findIndex((line) => line.includes('The invention of high-fructose corn syrup was a positive development. High-fructose corn syrup'));
    if (index >= 0) rawParas.splice(index, 1,
      'The invention of high-fructose corn syrup was a positive development.',
      'High-fructose corn syrup is an ingredient in many processed foods.');
  }

  const splitIdx = rawParas.findIndex((line) => Q_START_RE.test(line));
  const passageRaw = (splitIdx >= 0 ? rawParas.slice(0, splitIdx) : rawParas)
    .filter((line) => !PASSAGE_PREAMBLE_RE.test(line) && !RUNNING_HEADER_RE.test(line));
  const questionsRaw = splitIdx >= 0 ? rawParas.slice(splitIdx) : [];

  const passageTitle =
    passageRaw.length > 0 && passageRaw[0].length <= 96 && !/[.!]$/.test(passageRaw[0])
      ? passageRaw[0]
      : '';
  const bodyRaw = passageTitle ? passageRaw.slice(1) : passageRaw;
  const footnotes: string[] = [];
  const prose = bodyRaw.filter((line) => {
    const definition = /^(?:[•*]\s*)?[A-Za-z][A-Za-z'’ -]{0,32}:\s*(?:\(|[a-z])/.test(line);
    if (definition) footnotes.push(line);
    return !definition;
  });
  const bodyReflowed = reflowBrokenLines(prose);

  // Heal cross-page paragraph splits when reflowBrokenLines skipped long-paragraph pages
  const joinedBody: string[] = [];
  for (const raw of bodyReflowed) {
    const line = raw.trim();
    if (!line) continue;
    const prev = joinedBody[joinedBody.length - 1];
    if (prev && !/[.?!:"'”)]$/.test(prev) && /^[a-z]/.test(line) && !/^[A-H]\s+[a-z]/.test(line)) {
      joinedBody[joinedBody.length - 1] = `${prev} ${line}`.replace(/\s{2,}/g, ' ');
    } else {
      joinedBody.push(line);
    }
  }

  // Merge standalone section labels ("A", "B", ...) with the paragraph that immediately follows them
  const paragraphs: ReadingParagraph[] = [];
  let pendingLabel: string | null = null;
  const labelled = joinedBody.some((line) => /^A\s+[A-Z]/.test(line)) &&
    joinedBody.some((line) => /^B\s+[A-Z]/.test(line));
  let currentLabel: string | null = null;
  for (const line of joinedBody) {
    if (/^[A-H]$/.test(line.trim())) {
      pendingLabel = line.trim();
      continue;
    }
    const parts = labelled ? line.split(/(?<=[.!?])\s+(?=[B-H]\s+[A-Z])/): [line];
    for (const part of parts) {
      const match = labelled ? part.match(/^([A-H])\s+(.+)$/) : null;
      if (match) currentLabel = match[1];
      const label = match?.[1] ?? pendingLabel ?? currentLabel ?? String(paragraphs.length + 1);
      pendingLabel = null;
      paragraphs.push({ label, text: match?.[2] ?? part });
    }
  }

  const ocrQuestionGroups: OcrQuestionGroup[] = [];
  const promptByNum = new Map<number, string>();
  const tfngByNum = new Map<number, 'tfng' | 'ynng'>();
  const mcNums = new Set<number>();
  const optionsByNum = new Map<number, string[]>();
  let cur: { title: string; instLines: string[]; lines: string[]; startN: number; endN: number } | null = null;

  const flushGroup = () => {
    if (!cur) return;
    const allText = cur.instLines.join(' ') + ' ' + cur.lines.join(' ');
    const isYnng = /\bYES\b/.test(allText) && /\bNO\b/.test(allText) && /\bNOT GIVEN\b/.test(allText);
    const isTfng = !isYnng && /\bTRUE\b/.test(allText) && /\bFALSE\b/.test(allText) && /\bNOT GIVEN\b/.test(allText);
    const hasWordBank = /\b(?:list of words|list of phrases|correct letter,\s*A\s*[–\-—]\s*[F-J]|box below)\b/i.test(allText);
    const isNotes = !isYnng && !isTfng && !hasWordBank && /\b(?:Complete the notes|Complete the summary|Complete the sentences|ONE WORD|TWO WORDS|THREE WORDS)\b/i.test(allText);
    const kind: OcrQuestionGroup['kind'] = isYnng ? 'ynng' : isTfng ? 'tfng' : isNotes ? 'notes' : 'list';

    const cleanLines = stripAnswerGridTail(cur.lines).filter((l) => !FOOTER_NOISE_RE.test(l.trim()) && !isRunningNoise(l));
    const qNums: number[] = [];
    for (let n = Math.max(firstQ, cur.startN); n <= Math.min(lastQ, cur.endN); n++) {
      qNums.push(n);
      if (isTfng) tfngByNum.set(n, 'tfng');
      else if (isYnng) tfngByNum.set(n, 'ynng');
    }
    const range = cur.instLines.join(' ').match(/\b(?:letter|letters|researcher|person|ending)[^.\n]*?\bA\s*[–—-]\s*([F-J]|[B-E])\b/i);
    const explicit = cur.instLines.join(' ').match(/\bA,\s*B,\s*C\s+or\s+D\b/i);
    const lastLetter = range?.[1]?.toUpperCase() ?? (explicit ? 'D' : '');
    if (lastLetter && !isTfng && !isYnng) {
      const options = Array.from({ length: lastLetter.charCodeAt(0) - 64 }, (_, i) => String.fromCharCode(65 + i));
      qNums.forEach((n) => optionsByNum.set(n, options));
    }

    if (isTfng || isYnng) {
      // Split paragraphs where deskewed OCR merged multiple numbered statements (e.g. "37 ... 38 ... 39 ... 40 ...")
      const expandedLines: string[] = [];
      for (const raw of cleanLines) {
        const parts = raw.trim().split(/(?<=[.?!;])\s+(?=(?:[lI][Oo\d]|[lI]{2}|\d{1,2})\s+[A-Z])/);
        for (const pt of parts) {
          const t = pt.trim();
          if (t) expandedLines.push(t);
        }
      }
      const unassigned: string[] = [];
      let pendingNum: number | null = null;
      for (const raw of expandedLines) {
        const line = raw.trim();
        if (!line || /^(?:if the writer|if it is impossible|if the statement|NOT GIVEN\s+if)/i.test(line)) continue;
        const standalone = normalizeOcrNumToken(line);
        if (standalone !== null && qNums.includes(standalone)) {
          pendingNum = standalone;
          continue;
        }
        const mInline = line.match(/^(\S{1,2})\s+(.+)$/);
        if (mInline) {
          const inlineNum = normalizeOcrNumToken(mInline[1]);
          if (inlineNum !== null && qNums.includes(inlineNum) && !promptByNum.has(inlineNum)) {
            promptByNum.set(inlineNum, mInline[2].trim());
            pendingNum = null;
            continue;
          }
        }
        if (pendingNum !== null && !promptByNum.has(pendingNum)) {
          promptByNum.set(pendingNum, line);
          pendingNum = null;
        } else if (line.length >= 16) {
          unassigned.push(line);
        }
      }
      const missing = qNums.filter((n) => !promptByNum.has(n));
      for (let i = 0; i < Math.min(missing.length, unassigned.length); i++) {
        promptByNum.set(missing[i], unassigned[i]);
      }
    } else if (isNotes) {
      for (let i = 0; i < cleanLines.length; i++) {
        if (qNums.includes(10)) cleanLines[i] = cleanLines[i].replace(/\bIO\b/g, '10');
        if (qNums.includes(11)) cleanLines[i] = cleanLines[i].replace(/\bI\s+I\b/g, '11');
      }
      const merged: string[] = [];
      for (const raw of cleanLines) {
        const line = raw.trim();
        if (!line) continue;
        const startsLower = /^[a-z.,;:]/.test(line);
        const prev = merged[merged.length - 1];
        if (prev && startsLower && !/^[•●▪]/.test(line) && prev.length < 180) {
          merged[merged.length - 1] = `${prev} ${line}`.replace(/\s{2,}/g, ' ');
        } else {
          merged.push(line);
        }
      }
      cleanLines.length = 0;
      cleanLines.push(...merged);
      let pendingNum: number | null = null;
      for (const line of cleanLines) {
        const standalone = normalizeOcrNumToken(line);
        if (standalone !== null && qNums.includes(standalone)) {
          pendingNum = standalone;
          continue;
        }
        if (pendingNum !== null && !promptByNum.has(pendingNum)) {
          promptByNum.set(pendingNum, `____ ${line}`.trim());
          pendingNum = null;
        }
        for (const n of qNums) {
          if (promptByNum.has(n)) continue;
          const reNum = n === 10
            ? /(^|\s)(?:10|IO)(?=\s|[.,;:)]|$)/
            : new RegExp(`(^|\\s)${n}(?=\\s|[.,;:)]|$)`);
          if (reNum.test(line)) {
            promptByNum.set(n, line.replace(reNum, '$1____').trim());
          }
        }
      }
    } else {
      const instText = cur.instLines.join(' ');
      const isChooseMulti = /\bchoose\s+(?:two|three)\s+letters\b/i.test(instText);
      const isMcqGroup = !isChooseMulti && /\bchoose the correct letter,\s*A,\s*B,\s*C(?:\s+or\s+D)?\b/i.test(instText);
      const isSummaryWordBank = /\bComplete the summary\b/i.test(instText) && /\b(?:list of words|list of phrases)\b/i.test(allText);
      const hasExplicitOptionBank = !isSummaryWordBank && !isChooseMulti && !isMcqGroup && (
        /\b(?:list of (?:researchers|people|theories|countries|ideas|items|features|categories)|correct ending)\b/i.test(instText) ||
        cleanLines.some((line) => /^(?:List of |[A-J]\s+\S)/.test(line.trim()))
      );
      let groupLines = cleanLines;

      if (isChooseMulti) {
        const joined = cleanLines.join(' ').replace(/\s{2,}/g, ' ').trim();
        const maxOpt = lastLetter || 'E';
        const parsedMulti = splitBySequentialOptions(joined, maxOpt);
        if (parsedMulti) {
          groupLines = [parsedMulti.stem, ...parsedMulti.options];
          qNums.forEach((n, i) => promptByNum.set(n, `Choice (${i + 1} of ${qNums.length})`));
        } else {
          const fallbackStem = cleanLines.find((line) => !/^[A-E]\s/.test(line));
          if (fallbackStem) {
            const cleanStem = fallbackStem.replace(/\s+A\s+.*$/, '').trim();
            qNums.forEach((n, i) => promptByNum.set(n, `Choice (${i + 1} of ${qNums.length})`));
            if (cleanStem && !groupLines.some((l) => l.startsWith(cleanStem))) groupLines = [cleanStem, ...cleanLines];
          }
        }
      } else if (isMcqGroup) {
        const joined = cleanLines.join(' ').replace(/\s{2,}/g, ' ').trim();
        const maxOpt = lastLetter || (/\bA,\s*B,\s*C\s+or\s+D\b/i.test(instText) ? 'D' : 'C');
        const qChunks = splitBySequentialQuestions(joined, qNums);
        const parsedCountBefore = mcNums.size;
        for (const n of qNums) {
          const chunk = qChunks.get(n);
          if (!chunk) continue;
          const parsedMcq = splitBySequentialOptions(chunk, maxOpt);
          if (parsedMcq) {
            promptByNum.set(n, parsedMcq.stem);
            optionsByNum.set(n, parsedMcq.options);
            mcNums.add(n);
          } else {
            promptByNum.set(n, chunk);
          }
        }
        const allParsed = qNums.every((n) => mcNums.has(n));
        if (allParsed && mcNums.size > parsedCountBefore) {
          groupLines = [];
        } else if (qChunks.size > 0) {
          // Keep only unparsed question chunks so parsed MCQ cards aren't duplicated above
          const unparsed = qNums
            .filter((n) => !mcNums.has(n))
            .map((n) => (qChunks.get(n) ? `${n} ${qChunks.get(n)}` : ''))
            .filter(Boolean);
          groupLines = unparsed;
        }
      } else if (isSummaryWordBank) {
        // Full summary prose and word bank remain once in grp.lines; keep per-row prompts compact.
        for (const n of qNums) {
          promptByNum.set(n, `Blank ${n}`);
        }
      } else {
        let pendingNum: number | null = null;
        const unnumbered: string[] = [];
        const bankLines: string[] = [];
        const numberedBoundary = new RegExp(`\\s+(?=(?:${qNums.join('|')})\\s+[A-Za-z])`, 'g');
        let inOptions = false;
        const consumedPrompts = new Set<string>();
        for (const raw of cleanLines.flatMap((line) => line.split(numberedBoundary))) {
          const line = raw.trim();
          if (!line) continue;
          if (/^(?:List of |[A-J]\s+\S)/.test(line)) {
            inOptions = true;
          }
          if (inOptions) {
            const prevBank = bankLines[bankLines.length - 1];
            const startsOptionHeader = /^(?:List of |[A-J]\s+\S)/.test(line);
            if (prevBank && !startsOptionHeader && !/^List of /i.test(prevBank)) {
              bankLines[bankLines.length - 1] = `${prevBank} ${line}`.replace(/\s{2,}/g, ' ');
            } else {
              bankLines.push(line);
            }
            continue;
          }
          const standalone = normalizeOcrNumToken(line);
          if (standalone !== null && qNums.includes(standalone)) {
            pendingNum = standalone;
            continue;
          }
          const mStart = line.match(/^(\S{1,2})\s+(.+)$/);
          if (mStart) {
            const n = normalizeOcrNumToken(mStart[1]);
            if (n !== null && qNums.includes(n) && !promptByNum.has(n)) {
              promptByNum.set(n, mStart[2].trim());
              consumedPrompts.add(line);
              pendingNum = null;
              continue;
            }
          }
          if (pendingNum !== null && !promptByNum.has(pendingNum) && line.length >= 4) {
            promptByNum.set(pendingNum, line);
            consumedPrompts.add(line);
            pendingNum = null;
          } else if (line.length >= 16) {
            unnumbered.push(line);
          }
        }
        const missing = qNums.filter((n) => !promptByNum.has(n));
        unnumbered.forEach((line, i) => {
          if (missing[i] !== undefined) {
            promptByNum.set(missing[i], line);
            consumedPrompts.add(line);
          }
        });
        if (hasExplicitOptionBank) {
          groupLines = bankLines;
        } else {
          // Drop numbered/assigned statement lines already shown on the interactive cards below
          groupLines = cleanLines
            .flatMap((line) => line.split(numberedBoundary))
            .map((line) => line.trim())
            .filter((line) => line && !consumedPrompts.has(line) && normalizeOcrNumToken(line) === null);
        }
      }

      ocrQuestionGroups.push({
        title: cur.title,
        instructions: cur.instLines.filter((l) => !FOOTER_NOISE_RE.test(l.trim())).join(' ').trim(),
        kind,
        lines: groupLines,
        qNums,
      });
      cur = null;
      return;
    }

    ocrQuestionGroups.push({
      title: cur.title,
      instructions: cur.instLines.filter((l) => !FOOTER_NOISE_RE.test(l.trim())).join(' ').trim(),
      kind,
      lines: cleanLines,
      qNums,
    });
    cur = null;
  };

  for (const rawLine of questionsRaw) {
    const line = rawLine.trim();
    if (!line || isRunningNoise(line)) continue;
    const gm = line.match(Q_GROUP_RE);
    if (gm) {
      flushGroup();
      const sN = Number(gm[1]);
      const eN = gm[2] ? Number(gm[2]) : sN;
      cur = {
        title: sN === eN ? `Question ${sN}` : `Questions ${sN}–${eN}`,
        instLines: [],
        lines: [],
        startN: sN,
        endN: eN,
      };
      continue;
    }
    if (!cur) cur = { title: `Questions ${firstQ}–${lastQ}`, instLines: [], lines: [], startN: firstQ, endN: lastQ };
    if (INST_LINE_RE.test(line)) {
      const trailingQuestion = line.match(/^(.*?sheet\.)\s+(\d{1,2}\s+.+)$/i);
      if (trailingQuestion) {
        cur.instLines.push(trailingQuestion[1]);
        cur.lines.push(trailingQuestion[2]);
      } else cur.instLines.push(line);
    }
    else cur.lines.push(line);
  }
  flushGroup();
  return { passageTitle, paragraphs, footnotes, ocrQuestionGroups, promptByNum, tfngByNum, mcNums, optionsByNum, edgePages };
}

export function ocrCuesForPages(pagePaths: string[], testNum?: number): ListeningCue[] {
  const cues: ListeningCue[] = [];
  // Matches inline ("PETER: Hello"), standalone ("PETER:"), spaced ("FRANK :"), bulleted ("THOMAS •"), and OCR'd ("LUCY'.")
  const speakerInlineRe = /^([A-Z][A-Z0-9 ']{1,18}?)\s*(?::|•|'\.)\s*(.*)$/;
  const partRe = /^(?:p\s*ART|PART)\s*(\d)\b/i;
  const seenSpeakers = new Map<string, 'host' | 'guest'>();
  let curSpeaker = 'Speaker';
  let curRole: 'host' | 'guest' = 'host';
  const testMarkerRe = testNum ? new RegExp(`^TEST\\s+${testNum}\\b`) : null;
  const nextTestMarkerRe = testNum ? new RegExp(`^TEST\\s+${testNum + 1}\\b`) : null;
  const hasTestMarker = testMarkerRe
    ? pagePaths.some((p) => (OCR_PAGES[p]?.paragraphs ?? []).some((l) => testMarkerRe.test(l.trim())))
    : false;
  let seenTestStart = !testNum || !hasTestMarker;

  const stripInlineQMarkers = (t: string): string =>
    t
      .replace(/(?:^|\s)Q[0-9lIOi]{1,3}(?:\/[0-9lIOi]{1,3})?(?=\s|$)/g, ' ')
      .replace(/(?:^|\s)0(?:[1-9]|[12]\d|3\d|40|0[1-9]|0[12]\d|03\d|040)(?:\/[0-9lI]{1,3})?(?=\s|$)/g, ' ')
      .replace(/\s+1\s+14\s*$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

  for (const p of pagePaths) {
    const entry = OCR_PAGES[p];
    if (!entry) continue;
    for (const rawPara of entry.paragraphs) {
      let trimmed = rawPara.trim();
      if (nextTestMarkerRe?.test(trimmed)) return cues.filter((c) => c.text.trim().length > 0);
      if (testMarkerRe?.test(trimmed)) { seenTestStart = true; continue; }
      if (!trimmed || /^Audioscripts?$/i.test(trimmed) || isRunningNoise(trimmed)) {
        continue;
      }
      if (!seenTestStart) {
        if (testMarkerRe && testMarkerRe.test(trimmed)) seenTestStart = true;
        continue;
      }
      if (/^TEST\s+\d+$/i.test(trimmed)) continue;

      const pm = partRe.exec(trimmed);
      if (pm) {
        curSpeaker = `PART ${pm[1]}`;
        cues.push({ speaker: curSpeaker, voiceRole: 'lecturer', text: '—' });
        continue;
      }

      trimmed = trimmed.replace(/^p\s*H[ilI1]L\s*:/i, 'PHIL:');
      const sm = speakerInlineRe.exec(trimmed);
      if (sm && sm[1].replace(/\s+/g, '').length >= 2 && sm[1] === sm[1].toUpperCase()) {
        const sp = sm[1].replace(/\s{2,}/g, ' ').replace(/F\s+ERG\s+US/, 'FERGUS').trim();
        if (!seenSpeakers.has(sp)) {
          seenSpeakers.set(sp, seenSpeakers.size % 2 === 0 ? 'host' : 'guest');
        }
        curSpeaker = sp;
        curRole = seenSpeakers.get(sp) ?? 'host';
        const rest = stripInlineQMarkers(sm[2]);
        cues.push({ speaker: curSpeaker, voiceRole: curRole, text: rest });
        continue;
      }

      trimmed = stripInlineQMarkers(trimmed);
      if (!trimmed) continue;

      const prevCue = cues[cues.length - 1];
      const isMonologuePart = /^PART\s+\d$/i.test(curSpeaker);
      if (prevCue && prevCue.text !== '—' && (!isMonologuePart || (prevCue.text.length + trimmed.length < 720))) {
        prevCue.text = prevCue.text ? `${prevCue.text} ${trimmed}` : trimmed;
      } else {
        cues.push({ speaker: curSpeaker, voiceRole: isMonologuePart ? 'lecturer' : curRole, text: trimmed });
      }
    }
  }
  return cues.filter((c) => c.text.trim().length > 0);
}

export function answerFields(id: string, first: number, keys: string[][], groups: number[][] = []) {
  return keys.map((answers, index) => {
    const num = first + index;
    const group = groups.find((g) => g.includes(num));
    const prompt = group
      ? `Choose ${group.length} letters (${group.indexOf(num) + 1} of ${group.length})`
      : 'Answer as instructed on the paper.';
    return {
      id: `${id}-q${num}`,
      num,
      type: 'completion' as const,
      prompt,
      answers,
      explanation: `Answer key · Question ${num}`,
    };
  });
}

export function readingBlock(
  id: string,
  shortLabel: string,
  first: number,
  keys: string[][],
  paperPages: string[],
  groups: number[][] = []
): ReadingSplitSection {
  const last = first + keys.length - 1;
  const range = `${first}–${last}`;
  const parsed = parseOcrReadingPages(paperPages, first, last);
  const hasVisualEdge = parsed.edgePages.length > 0;
  return {
    id,
    template: 'reading-split',
    title: `${shortLabel} · Questions ${range}`,
    shortLabel,
    instructions: hasVisualEdge
      ? 'Converted via local OCR. Visual diagram/table page(s) kept alongside the text.'
      : 'Read the passage and complete the questions below.',
    passageTitle: parsed.passageTitle,
    paragraphs: parsed.paragraphs,
    footnotes: parsed.footnotes,
    ocrQuestionGroups: parsed.ocrQuestionGroups.length > 0 ? parsed.ocrQuestionGroups : undefined,
    paperPages: hasVisualEdge ? parsed.edgePages : undefined,
    questions: answerFields(id, first, keys, groups).map(({ answers, ...q }) => {
      const tfKind = parsed.tfngByNum.get(q.num);
      const isMc = parsed.mcNums.has(q.num);
      const parsedPrompt = parsed.promptByNum.get(q.num);
      return {
        ...q,
        type: tfKind ? 'tfng' : isMc ? 'mc' : q.type,
        options: tfKind === 'ynng'
          ? ['YES', 'NO', 'NOT GIVEN']
          : tfKind === 'tfng'
            ? ['TRUE', 'FALSE', 'NOT GIVEN']
            : parsed.optionsByNum.get(q.num),
        prompt: parsedPrompt || q.prompt,
        answer: answers[0],
        acceptedAnswers: answers.slice(1),
        evidenceParagraph: '',
      };
    }),
  };
}

