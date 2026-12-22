import type { ListeningQuestion, ListeningTest, ReadingQuestion, ReadingTest } from '../workspaceData';
import type {
  ErrorCorrectionEval,
  ErrorCorrectionKey,
  ErrorCorrectionRowEval,
  ErrorCorrectionSection,
  ExamEvaluationResult,
  ExamSectionBlock,
  ListeningGradeResult,
  ReadingMultiSelectGroup,
  ReadingSplitSection,
  SharedReadingQuestionGroup,
} from './types';

export function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normWord(val: string): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/^["'`“”‘’(\[]+|["'`“”‘’.,;:!?)\]]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function normLineNum(val: string): number | null {
  const match = String(val ?? '').match(/^\s*(?:line\s*)?(\d+)\s*$/i);
  const lineNum = Number(match?.[1]);
  return Number.isSafeInteger(lineNum) ? lineNum : null;
}

export function optionLetter(opt: string): string {
  const trimmed = opt.trim();
  const m = trimmed.match(/^([A-H])(?:\.|\)|\s)/i);
  if (m) return m[1].toUpperCase();
  return trimmed.slice(0, 6);
}

const objectiveWordVariants = new Map(Object.entries({
  colour: 'color', organisation: 'organization', centre: 'center', behaviour: 'behavior',
  labour: 'labor', programme: 'program', defence: 'defense', analyse: 'analyze',
  travelling: 'traveling', neighbour: 'neighbor', favour: 'favor', flavour: 'flavor',
  realise: 'realize', recognise: 'recognize', honour: 'honor', metre: 'meter',
  fibre: 'fiber', catalogue: 'catalog',
}));

const cardinalWords = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen', 'twenty',
];
const ordinalWords = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const ordinalNumbers = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];

cardinalWords.forEach((word, number) => objectiveWordVariants.set(word, String(number)));
ordinalWords.forEach((word, index) => objectiveWordVariants.set(word, ordinalNumbers[index]));

function normObjectiveAnswer(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/^(?:(?!-\d)[\s\p{P}])+|[\s\p{P}]+$/gu, '')
    .replace(/(?<=[\p{L}\p{N}])[-‐‑]+(?=[\p{L}\p{N}])/gu, ' ')
    .split(/\s+/)
    .map((word) => objectiveWordVariants.get(word) ?? word)
    .join(' ');
}

export function matchesObjectiveAnswer(userVal: string, primary: string, accepted?: string[]): boolean {
  const userAnswer = normObjectiveAnswer(userVal);
  return Boolean(userAnswer) && [primary, ...(accepted ?? [])].some((answer) => normObjectiveAnswer(answer) === userAnswer);
}

export function matchesAccepted(userVal: string, primary: string, accepted?: string[]): boolean {
  return matchesObjectiveAnswer(userVal, primary, accepted);
}

export function matchesExactAnswer(userVal: string, primary: string, accepted?: string[]): boolean {
  const u = normWord(userVal);
  return Boolean(u) && [primary, ...(accepted ?? [])].some((answer) => normWord(answer) === u);
}

export function normalizeTfngValue(raw: string): string {
  const k = String(raw ?? '').trim().toUpperCase().replace(/[.]+$/, '');
  if (k === 'T') return 'TRUE';
  if (k === 'F') return 'FALSE';
  if (k === 'Y') return 'YES';
  if (k === 'N') return 'NO';
  if (k === 'NG') return 'NOT GIVEN';
  return k;
}

export function isTfngOptionSet(options?: string[]): boolean {
  if (!options || options.length !== 3) return false;
  const set = new Set(options.map((o) => normalizeTfngValue(o)));
  return (
    set.size === 3 &&
    set.has('NOT GIVEN') &&
    ((set.has('TRUE') && set.has('FALSE')) || (set.has('YES') && set.has('NO')))
  );
}

export function matchesReadingAnswer(userVal: string, q: ReadingQuestion): boolean {
  const accepted = (q as { acceptedAnswers?: string[] }).acceptedAnswers;
  if (q.type === 'tfng' || isTfngOptionSet(q.options)) {
    const u = normalizeTfngValue(userVal);
    if (Boolean(u) && [q.answer, ...(accepted ?? [])].some((answer) => normalizeTfngValue(answer) === u)) {
      return true;
    }
  }
  if (q.type === 'completion' && (!q.options?.length || q.prompt.includes('{{blank}}'))) {
    return matchesObjectiveAnswer(userVal, q.answer, accepted);
  }
  if (matchesExactAnswer(userVal, q.answer, accepted)) return true;
  if (q.type === 'mc') {
    const letter = /^([A-J])[.)]\s+/i.exec(userVal.trim())?.[1];
    if (letter && matchesExactAnswer(letter, q.answer, accepted)) return true;
  }
  return false;
}

export const romanHeading = /^([ivxlcdm]+)(?:[.)\s]+(.*))?$/i;
const letterOption = /^[A-Z]{1,2}$/i;

export function sameReadingOptions(a: ReadingQuestion, b: ReadingQuestion): boolean {
  return Boolean(a.options?.length) && a.options?.length === b.options?.length &&
    a.options!.every((option) => b.options!.includes(option));
}

export function matchesHeadingOption(a: string, b: string): boolean {
  if (normWord(a) === normWord(b)) return true;
  const left = a.trim().match(romanHeading);
  const right = b.trim().match(romanHeading);
  if (left && right) return left[1].toLowerCase() === right[1].toLowerCase();
  return Boolean((left?.[2] && normWord(left[2]) === normWord(b)) ||
    (right?.[2] && normWord(right[2]) === normWord(a)));
}


export function groupSharedReadingQuestions(
  questions: ReadingQuestion[],
  headingsList?: string[]
): SharedReadingQuestionGroup[] {
  const isHeading = (q: ReadingQuestion) => q.type === 'heading' || Boolean(
    headingsList?.length && q.options && q.options.length >= 5 &&
    (q.options.every((opt) => romanHeading.test(opt.trim())) ||
      q.options.every((opt) => headingsList.some((heading) => matchesHeadingOption(opt, heading))))
  );
  const groups: SharedReadingQuestionGroup[] = [];
  for (let i = 0; i < questions.length;) {
    const first = questions[i];
    const options = first.options ?? [];
    let end = i + 1;
    let kind: SharedReadingQuestionGroup['kind'] = 'question';
    if (isHeading(first)) {
      kind = 'heading-bank';
      while (end < questions.length && isHeading(questions[end])) end++;
    } else if (options.length >= 4 && options.every((opt) => letterOption.test(opt.trim()))) {
      kind = 'letter-strip';
    } else if (options.length >= 5 && options.every((opt) => !letterOption.test(opt.trim()))) {
      while (end < questions.length && !isHeading(questions[end]) && sameReadingOptions(first, questions[end])) end++;
      if (end > i + 1) kind = 'shared-bank';
    }
    groups.push({
      kind,
      id: first.id,
      questions: questions.slice(i, end),
      options: kind === 'heading-bank' && headingsList?.length ? headingsList : options,
    });
    i = end;
  }
  return groups;
}


export function detectMultiSelectGroups(questions: ReadingQuestion[]): ReadingMultiSelectGroup[] {
  const groups: ReadingMultiSelectGroup[] = [];
  const slotPattern = /\(\s*([1-5])\s+of\s+([2-5])\s*\)/i;
  const ordinalPattern = /\b(first|second|third)\s+(?:strategy|reason|choice|answer|option|letter|statement|measure|feature|point)s?\b/i;
  const choosePattern = /\bchoose\s+(two|three|2|3)\b/i;
  const ordinals = ['first', 'second', 'third'];
  const stem = (prompt: string) => normWord(prompt.replace(slotPattern, '').replace(ordinalPattern, 'slot'));

  for (let i = 0; i < questions.length; i++) {
    const first = questions[i];
    const slot = first.prompt.match(slotPattern);
    const ordinal = first.prompt.match(ordinalPattern);
    const choose = first.prompt.match(choosePattern);
    if ((slot && slot[1] !== '1') || (ordinal && ordinal[1].toLowerCase() !== 'first')) continue;
    if (!slot && !ordinal && !choose) continue;

    const third = questions[i + 2];
    const nextOrdinal = third?.prompt.match(ordinalPattern)?.[1].toLowerCase();
    const size = slot ? Number(slot[2]) : choose ? (/three|3/i.test(choose[1]) ? 3 : 2) :
      (nextOrdinal === 'third' && sameReadingOptions(first, third) && stem(third.prompt) === stem(first.prompt) ? 3 : 2);
    const siblings = questions.slice(i, i + size);
    if (siblings.length !== size || !siblings.every((q, index) => {
      if (!sameReadingOptions(first, q) && !(slot && !first.options && !q.options)) return false;
      const qSlot = q.prompt.match(slotPattern);
      const qOrdinal = q.prompt.match(ordinalPattern);
      if (slot) return Number(qSlot?.[1]) === index + 1 && Number(qSlot?.[2]) === size && stem(q.prompt) === stem(first.prompt);
      if (ordinal) return qOrdinal?.[1].toLowerCase() === ordinals[index] && stem(q.prompt) === stem(first.prompt);
      return stem(q.prompt) === stem(first.prompt);
    })) continue;

    groups.push({
      questions: siblings,
      grade(answers) {
        const duplicateIds = new Set<string>();
        const seen = new Set<string>();
        const keys = [...new Map(siblings.map((q) => [normWord(q.answer), q])).values()];
        const owners = new Map<ReadingQuestion, ReadingQuestion>();
        function matchPick(pick: ReadingQuestion, visited: Set<ReadingQuestion>): boolean {
          for (const key of keys) {
            if (visited.has(key) || !matchesReadingAnswer(answers[pick.id], key)) continue;
            visited.add(key);
            const owner = owners.get(key);
            if (owner && !matchPick(owner, visited)) continue;
            owners.set(key, pick);
            return true;
          }
          return false;
        }
        for (const q of siblings) {
          const value = normWord(answers[q.id]);
          if (!value) continue;
          if (seen.has(value)) duplicateIds.add(q.id);
          else matchPick(q, new Set());
          seen.add(value);
        }
        return { correctIds: new Set(Array.from(owners.values(), (q) => q.id)), duplicateIds };
      },
    });
    i += size - 1;
  }
  return groups;
}

export function renderStemWithBlank(stem: string): string {
  const escaped = esc(stem);
  return escaped.replace(/_{3,}/g, '<span class="ws-mcq-blank" aria-hidden="true"></span>');
}

function parseNumericFractionOrDecimal(val: string): number | null {
  const s = String(val ?? '').trim().replace(/\s+/g, '');
  if (!s) return null;
  if (/^[+-]?\d+(\.\d+)?$|^[+-]?\.\d+$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  const fracMatch = s.match(/^([+-]?\d+)\/([+-]?\d+)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }
  return null;
}

export function matchesSatSprAnswer(userVal: string, primary: string, accepted?: string[]): boolean {
  if (matchesExactAnswer(userVal, primary, accepted)) return true;
  const uNum = parseNumericFractionOrDecimal(userVal);
  if (uNum === null) return false;
  const targets = [primary, ...(accepted || [])];
  for (const t of targets) {
    const tNum = parseNumericFractionOrDecimal(t);
    if (tNum !== null && Math.abs(uNum - tNum) <= 1e-5) {
      return true;
    }
  }
  return false;
}

export function isStructuredExam(test: ReadingTest): boolean {
  return Array.isArray(test.sections) && test.sections.length > 0;
}

export function isSatPerQuestionExam(test: ReadingTest): boolean {
  return (
    isStructuredExam(test) &&
    test.sections!.every((s) => s.template === 'sat-module')
  );
}

export function sectionHasHighlightablePassage(section: ExamSectionBlock): boolean {
  return (
    section.template === 'inline-cloze' ||
    section.template === 'gapped-text' ||
    section.template === 'multiple-matching' ||
    section.template === 'reading-split' ||
    section.template === 'word-form-passage' ||
    section.template === 'sat-module'
  );
}

export function activeViewHasHighlighter(test: ReadingTest, activeSectionIdx: number): boolean {
  if (!isStructuredExam(test)) return test.paragraphs.length > 0;
  const sections = test.sections!;
  if (activeSectionIdx < 0) {
    return sections.some((s) => sectionHasHighlightablePassage(s));
  }
  const sec = sections[activeSectionIdx] || sections[0];
  return sec ? sectionHasHighlightablePassage(sec) : false;
}


export function isInlineReadingCompletion(_section: Pick<ReadingSplitSection, 'instructions'>, question: ReadingQuestion): boolean {
  return question.type === 'completion' && question.prompt.includes('{{blank}}');
}

export function readingAnswerValue(question: ReadingQuestion, answers: Record<string, string>): string {
  return question.type === 'completion' && question.prompt.includes('{{blank}}')
    ? (answers[`${question.id}:inline`] || '').trim()
    : (answers[question.id] || '').trim();
}

export function isErrorRowAnswered(rowId: string, answers: Record<string, string>): boolean {
  const line = (answers[`${rowId}:line`] || '').trim();
  const mistake = (answers[`${rowId}:mistake`] || '').trim();
  const correction = (answers[`${rowId}:correction`] || '').trim();
  return (mistake.length > 0 && correction.length > 0) || (line.length > 0 && mistake.length > 0);
}


export function evaluateErrorCorrectionSection(
  section: ErrorCorrectionSection,
  answers: Record<string, string>
): ErrorCorrectionEval {
  const requireLine = section.lineNumbered !== false;
  const usedKeyIds = new Set<string>();
  const rows: Record<string, ErrorCorrectionRowEval> = {};
  let correctCount = 0;

  // Pass 1: exact matches (line when line-numbered + mistake + correction)
  const pendingRows: Array<{
    key: ErrorCorrectionKey;
    lineVal: string;
    lineNum: number | null;
    mistakeVal: string;
    correctionVal: string;
  }> = [];

  for (const rowSlot of section.keys) {
    const lineVal = (answers[`${rowSlot.id}:line`] || '').trim();
    const mistakeVal = (answers[`${rowSlot.id}:mistake`] || '').trim();
    const correctionVal = (answers[`${rowSlot.id}:correction`] || '').trim();
    const parsedLineNum = normLineNum(lineVal);
    const lineNum = parsedLineNum !== null && parsedLineNum >= 1 && parsedLineNum <= section.lines.length
      ? parsedLineNum
      : null;

    const exactMatch = section.keys.find(
      (k) =>
        !usedKeyIds.has(k.id) &&
        (!requireLine || lineNum === k.lineNum) &&
        matchesAccepted(mistakeVal, k.mistake, k.acceptedMistakes) &&
        matchesAccepted(correctionVal, k.correction, k.acceptedCorrections)
    );

    if (exactMatch) {
      usedKeyIds.add(exactMatch.id);
      correctCount++;
      rows[rowSlot.id] = {
        rowId: rowSlot.id,
        rowNum: rowSlot.num,
        lineVal,
        mistakeVal,
        correctionVal,
        status: 'correct',
        matchedKey: exactMatch,
        note: `${requireLine ? `Line ${exactMatch.lineNum}: ` : ''}"${exactMatch.mistake}" -> "${exactMatch.correction}". ${exactMatch.explanation}`,
      };
    } else {
      pendingRows.push({ key: rowSlot, lineVal, lineNum, mistakeVal, correctionVal });
    }
  }

  // Pass 2: check partial matches
  for (const row of pendingRows) {
    const { lineNum } = row;
    const partialKey = section.keys.find(
      (k) =>
        !usedKeyIds.has(k.id) &&
        (requireLine
          ? (matchesAccepted(row.mistakeVal, k.mistake, k.acceptedMistakes) &&
              matchesAccepted(row.correctionVal, k.correction, k.acceptedCorrections)) ||
            (lineNum === k.lineNum &&
              matchesAccepted(row.mistakeVal, k.mistake, k.acceptedMistakes))
          : matchesAccepted(row.mistakeVal, k.mistake, k.acceptedMistakes))
    );

    if (partialKey) {
      const missingLine = requireLine && lineNum !== partialKey.lineNum;
      rows[row.key.id] = {
        rowId: row.key.id,
        rowNum: row.key.num,
        lineVal: row.lineVal,
        mistakeVal: row.mistakeVal,
        correctionVal: row.correctionVal,
        status: 'partial',
        matchedKey: partialKey,
        note: missingLine
          ? `Check line number: "${partialKey.mistake}" -> "${partialKey.correction}" is on Line ${partialKey.lineNum}.`
          : `${requireLine ? `Mistake spotted on Line ${partialKey.lineNum}` : 'Mistake spotted'}, but correction should be "${partialKey.correction}".`,
      };
    } else {
      rows[row.key.id] = {
        rowId: row.key.id,
        rowNum: row.key.num,
        lineVal: row.lineVal,
        mistakeVal: row.mistakeVal,
        correctionVal: row.correctionVal,
        status: 'wrong',
        note:
          !row.lineVal && !row.mistakeVal && !row.correctionVal
            ? 'No answer entered.'
            : `Does not match any of the ${section.keys.length} target errors in the passage.`,
      };
    }
  }

  return {
    correctCount,
    totalCount: section.keys.length,
    rows,
    matchedKeyIds: usedKeyIds,
  };
}

export function evaluateReadingTest(
  test: ReadingTest,
  answers: Record<string, string>
): ExamEvaluationResult {
  const itemCorrectMap: Record<string, boolean> = {};
  const errorCorrectionEvals: Record<string, ErrorCorrectionEval> = {};
  let correct = 0;
  let total = 0;
  let answered = 0;

  function scoreReadingQuestions(questions: ReadingQuestion[], headingsList?: string[]): void {
    const groupedResults = new Map<string, boolean>();
    for (const group of detectMultiSelectGroups(questions)) {
      const { correctIds } = group.grade(answers);
      for (const q of group.questions) groupedResults.set(q.id, correctIds.has(q.id));
    }
    for (const group of groupSharedReadingQuestions(questions, headingsList)) {
      for (const q of group.questions) {
        total++;
        const value = (answers[q.id] || '').trim();
        if (value) answered++;
        const ok = groupedResults.get(q.id) ?? (matchesReadingAnswer(value, q) ||
          (group.kind === 'heading-bank' && Boolean(value) && matchesHeadingOption(value, q.answer)));
        itemCorrectMap[q.id] = ok;
        if (ok) correct++;
      }
    }
  }

  if (!isStructuredExam(test)) {
    scoreReadingQuestions(test.questions);
    return { correct, total, answered, itemCorrectMap, errorCorrectionEvals };
  }

  for (const section of test.sections!) {
    switch (section.template) {
      case 'mcq-sheet':
        for (const it of section.items) {
          total++;
          const u = (answers[it.id] || '').trim();
          if (u.length > 0) answered++;
          const ok = normWord(u) === normWord(it.answer);
          itemCorrectMap[it.id] = ok;
          if (ok) correct++;
        }
        break;
      case 'word-form-sentences':
      case 'word-form-passage':
      case 'inline-cloze':
        for (const it of section.items) {
          total++;
          const u = (answers[it.id] || '').trim();
          if (u.length > 0) answered++;
          const ok = 'options' in it && it.options?.length
            ? matchesExactAnswer(u, it.answer, it.acceptedAnswers)
            : matchesAccepted(u, it.answer, it.acceptedAnswers);
          itemCorrectMap[it.id] = ok;
          if (ok) correct++;
        }
        break;
      case 'error-correction': {
        const ecEval = evaluateErrorCorrectionSection(section, answers);
        errorCorrectionEvals[section.id] = ecEval;
        total += ecEval.totalCount;
        correct += ecEval.correctCount;
        for (const k of section.keys) {
          if (isErrorRowAnswered(k.id, answers)) answered++;
          itemCorrectMap[k.id] = ecEval.rows[k.id]?.status === 'correct';
        }
        break;
      }
      case 'gapped-text':
        for (const sl of section.slots) {
          total++;
          const u = (answers[sl.id] || '').trim();
          if (u.length > 0) answered++;
          const ok = normWord(u) === normWord(sl.answer);
          itemCorrectMap[sl.id] = ok;
          if (ok) correct++;
        }
        break;
      case 'multiple-matching':
        for (const st of section.statements) {
          total++;
          const u = (answers[st.id] || '').trim();
          if (u.length > 0) answered++;
          const ok = normWord(u) === normWord(st.answer);
          itemCorrectMap[st.id] = ok;
          if (ok) correct++;
        }
        break;
      case 'reading-split':
        scoreReadingQuestions(
          section.questions.filter((item) => !isInlineReadingCompletion(section, item)),
          section.headingsList?.map(({ numeral, text }) => `${numeral}. ${text}`)
        );
        for (const q of section.questions.filter((item) => isInlineReadingCompletion(section, item))) {
          const value = readingAnswerValue(q, answers);
          if (value) answered++;
          const ok = matchesAccepted(value, q.answer, q.acceptedAnswers);
          itemCorrectMap[q.id] = ok;
          if (ok) correct++;
          total++;
        }
        break;
      case 'sat-module':
        for (const it of section.items) {
          total++;
          const u = (answers[it.id] || '').trim();
          if (u.length > 0) answered++;
          const ok =
            it.questionType === 'spr'
              ? matchesSatSprAnswer(u, it.answer, it.acceptedAnswers)
              : normWord(u) === normWord(it.answer);
          itemCorrectMap[it.id] = ok;
          if (ok) correct++;
        }
        break;
    }
  }

  return { correct, total, answered, itemCorrectMap, errorCorrectionEvals };
}


/**
 * Unified Listening answer matcher (consolidated from src/workspace.ts).
 */
export function matchesListeningAnswer(question: ListeningQuestion, value: string): boolean {
  const answer = value.trim().toLowerCase();
  if (question.type === 'mc' || question.options?.length) {
    return Boolean(answer) && question.answers.some((key) => key.trim().toLowerCase() === answer);
  }
  const [primary, ...accepted] = question.answers;
  return primary !== undefined && matchesObjectiveAnswer(value, primary, accepted);
}

/**
 * Unified Listening grader (consolidated from src/workspace.ts).
 */
export function gradeListeningTest(test: ListeningTest, answers: Record<string, string>): ListeningGradeResult {
  const correct = new Set<string>();
  const duplicates = new Set<string>();
  const keys = new Map<string, string[]>();
  const blocks = test.sections?.map((section) => section.questions) ?? [test.questions];
  for (const questions of blocks) {
    const normalized: ReadingQuestion[] = questions.map((q) => {
      const size = q.prompt.match(/\b(?:choose|which)\s+(two|three|2|3)\b/i)?.[1].toLowerCase();
      const slot = q.prompt.match(/\s*\((first|second|third)\b[^)]*\)\s*$/i);
      const numbered = q.prompt.match(/\s*\([^()]*\b([1-3])\)\s*$/);
      const suffix = slot ?? numbered;
      let prompt = q.prompt;
      if (size && suffix && !/\d of \d/i.test(q.prompt)) {
        const position = slot
          ? ['first', 'second', 'third'].indexOf(slot[1].toLowerCase()) + 1
          : Number(suffix[1]);
        const length = size === 'three' || size === '3' ? 3 : 2;
        prompt = `${q.prompt.slice(0, suffix.index).trim()} (${position} of ${length})`;
      } else if (size && /^which\b/i.test(prompt)) {
        prompt = prompt.replace(/^which\b/i, 'Choose');
      }
      return {
        ...q,
        prompt,
        type: q.type,
        answer: q.answers[0] ?? '',
        acceptedAnswers: q.answers.slice(1),
        evidenceParagraph: '',
      };
    });
    for (const group of detectMultiSelectGroups(normalized)) {
      const result = group.grade(answers);
      result.correctIds.forEach((id) => correct.add(id));
      result.duplicateIds.forEach((id) => duplicates.add(id));
      const groupKeys = group.questions.map((q) => q.answer);
      group.questions.forEach((q) => keys.set(q.id, groupKeys));
    }
  }
  test.questions.forEach((q) => {
    if (!keys.has(q.id) && matchesListeningAnswer(q, answers[q.id] || '')) correct.add(q.id);
  });
  return { correct, duplicates, keys };
}
