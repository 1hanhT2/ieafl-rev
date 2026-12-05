import type { ReadingParagraph, ReadingQuestion, ReadingTest } from './workspaceData';

export type ExamSectionTemplate =
  | 'mcq-sheet'
  | 'word-form-sentences'
  | 'word-form-passage'
  | 'error-correction'
  | 'inline-cloze'
  | 'gapped-text'
  | 'multiple-matching'
  | 'reading-split'
  | 'sat-module';

export interface McqSheetItem {
  id: string;
  num: number;
  stem: string;
  options: string[];
  answer: string;
  tag?: string;
  explanation: string;
}

export interface WordFormSentenceItem {
  id: string;
  num: number;
  /** Use {{blank}} where the inline text input should render. */
  sentence: string;
  rootWord: string;
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
}

export interface WordFormPassageItem {
  id: string;
  num: number;
  rootWord: string;
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
}

export interface ErrorCorrectionLine {
  lineNum: number;
  text: string;
}

export interface ErrorCorrectionKey {
  id: string;
  num: number;
  lineNum: number;
  mistake: string;
  acceptedMistakes?: string[];
  correction: string;
  acceptedCorrections?: string[];
  explanation: string;
}

export interface InlineClozeItem {
  id: string;
  num: number;
  options?: string[];
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
}

export interface GappedTextSlot {
  id: string;
  num: number;
  answer: string; // e.g. 'C'
  explanation: string;
}

export interface GappedTextBankParagraph {
  letter: string;
  text: string;
}

export interface MultipleMatchingSectionText {
  letter: string;
  title?: string;
  text: string;
}

export interface MultipleMatchingStatement {
  id: string;
  num: number;
  statement: string;
  answer: string; // e.g. 'B'
  explanation: string;
}

export interface ExamSectionBlockBase {
  id: string;
  shortLabel: string;
  title: string;
  instructions: string;
  pointsLabel?: string;
  template: ExamSectionTemplate;
}

export interface McqSheetSection extends ExamSectionBlockBase {
  template: 'mcq-sheet';
  items: McqSheetItem[];
}

export interface WordFormSentencesSection extends ExamSectionBlockBase {
  template: 'word-form-sentences';
  items: WordFormSentenceItem[];
}

export interface WordFormPassageSection extends ExamSectionBlockBase {
  template: 'word-form-passage';
  passageTitle: string;
  /** Array of paragraphs using {{id}} tokens where inline inputs render. */
  passageParagraphs: string[];
  items: WordFormPassageItem[];
}

export interface ErrorCorrectionSection extends ExamSectionBlockBase {
  template: 'error-correction';
  passageTitle?: string;
  lines: ErrorCorrectionLine[];
  keys: ErrorCorrectionKey[];
}

export interface InlineClozeSection extends ExamSectionBlockBase {
  template: 'inline-cloze';
  clozeMode: 'open' | 'guided';
  passageTitle: string;
  /** Array of paragraphs using {{id}} tokens where inline inputs/slots render. */
  passageParagraphs: string[];
  items: InlineClozeItem[];
}

export interface GappedTextSection extends ExamSectionBlockBase {
  template: 'gapped-text';
  articleTitle: string;
  articleSubtitle?: string;
  /** Alternating prose chunks and gap slot references. */
  segments: Array<
    | { kind: 'paragraph'; text: string }
    | { kind: 'gap'; slotId: string }
  >;
  slots: GappedTextSlot[];
  bank: GappedTextBankParagraph[];
}

export interface MultipleMatchingSection extends ExamSectionBlockBase {
  template: 'multiple-matching';
  passageTitle: string;
  sections: MultipleMatchingSectionText[];
  statements: MultipleMatchingStatement[];
}

export interface ReadingSplitSection extends ExamSectionBlockBase {
  template: 'reading-split';
  passageTitle: string;
  paragraphs: ReadingParagraph[];
  headingsList?: Array<{ numeral: string; text: string }>;
  questions: ReadingQuestion[];
}

export interface SatModuleItem {
  id: string;
  num: number;
  domain: string;
  questionType: 'mc' | 'spr';
  stimulusLabel?: string;
  stimulusText: string;
  diagramSvg?: string;
  prompt: string;
  options?: string[];
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
}

export interface SatModuleSection extends ExamSectionBlockBase {
  template: 'sat-module';
  subject: 'rw' | 'math';
  moduleNumber: 1 | 2;
  items: SatModuleItem[];
}

export type ExamSectionBlock =
  | McqSheetSection
  | WordFormSentencesSection
  | WordFormPassageSection
  | ErrorCorrectionSection
  | InlineClozeSection
  | GappedTextSection
  | MultipleMatchingSection
  | ReadingSplitSection
  | SatModuleSection;

export interface ExamPaletteItem {
  id: string;
  num: number;
  sectionIdx: number;
  answered: boolean;
  flagged: boolean;
  correct?: boolean;
}

export interface ErrorCorrectionRowEval {
  rowId: string;
  rowNum: number;
  lineVal: string;
  mistakeVal: string;
  correctionVal: string;
  status: 'correct' | 'partial' | 'wrong';
  matchedKey?: ErrorCorrectionKey;
  note: string;
}

export interface ErrorCorrectionEval {
  correctCount: number;
  totalCount: number;
  rows: Record<string, ErrorCorrectionRowEval>;
  matchedKeyIds: Set<string>;
}

export interface ExamEvaluationResult {
  correct: number;
  total: number;
  answered: number;
  itemCorrectMap: Record<string, boolean>;
  errorCorrectionEvals: Record<string, ErrorCorrectionEval>;
}

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normWord(val: string): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/^["'`“”‘’(\[]+|["'`“”‘’.,;:!?)\]]+$/g, '')
    .replace(/\s+/g, ' ');
}

function normLineNum(val: string): number | null {
  const m = String(val ?? '').match(/\d+/);
  return m ? Number(m[0]) : null;
}

function optionLetter(opt: string): string {
  const trimmed = opt.trim();
  const m = trimmed.match(/^([A-H])(?:\.|\)|\s)/i);
  if (m) return m[1].toUpperCase();
  return trimmed.slice(0, 6);
}

function matchesAccepted(userVal: string, primary: string, accepted?: string[]): boolean {
  const u = normWord(userVal);
  if (!u) return false;
  if (u === normWord(primary)) return true;
  if (accepted && accepted.some((a) => normWord(a) === u)) return true;
  return false;
}

function renderStemWithBlank(stem: string): string {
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

function matchesSatSprAnswer(userVal: string, primary: string, accepted?: string[]): boolean {
  if (matchesAccepted(userVal, primary, accepted)) return true;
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

export function getSectionItemCount(section: ExamSectionBlock): number {
  switch (section.template) {
    case 'mcq-sheet':
    case 'word-form-sentences':
    case 'word-form-passage':
    case 'inline-cloze':
      return section.items.length;
    case 'error-correction':
      return section.keys.length;
    case 'gapped-text':
      return section.slots.length;
    case 'multiple-matching':
      return section.statements.length;
    case 'reading-split':
      return section.questions.length;
    case 'sat-module':
      return section.items.length;
  }
}

export function isErrorRowAnswered(rowId: string, answers: Record<string, string>): boolean {
  const line = (answers[`${rowId}:line`] || '').trim();
  const mistake = (answers[`${rowId}:mistake`] || '').trim();
  const correction = (answers[`${rowId}:correction`] || '').trim();
  return (mistake.length > 0 && correction.length > 0) || (line.length > 0 && mistake.length > 0);
}

export function getSectionAnsweredCount(
  section: ExamSectionBlock,
  answers: Record<string, string>
): number {
  switch (section.template) {
    case 'mcq-sheet':
    case 'word-form-sentences':
    case 'word-form-passage':
    case 'inline-cloze':
      return section.items.filter((it) => (answers[it.id] || '').trim().length > 0).length;
    case 'error-correction':
      return section.keys.filter((k) => isErrorRowAnswered(k.id, answers)).length;
    case 'gapped-text':
      return section.slots.filter((sl) => (answers[sl.id] || '').trim().length > 0).length;
    case 'multiple-matching':
      return section.statements.filter((st) => (answers[st.id] || '').trim().length > 0).length;
    case 'reading-split':
      return section.questions.filter((q) => (answers[q.id] || '').trim().length > 0).length;
    case 'sat-module':
      return section.items.filter((it) => (answers[it.id] || '').trim().length > 0).length;
  }
}

export function evaluateErrorCorrectionSection(
  section: ErrorCorrectionSection,
  answers: Record<string, string>
): ErrorCorrectionEval {
  const usedKeyIds = new Set<string>();
  const rows: Record<string, ErrorCorrectionRowEval> = {};
  let correctCount = 0;

  // Pass 1: exact matches (line + mistake + correction)
  const pendingRows: Array<{
    key: ErrorCorrectionKey;
    lineVal: string;
    mistakeVal: string;
    correctionVal: string;
  }> = [];

  for (const rowSlot of section.keys) {
    const lineVal = (answers[`${rowSlot.id}:line`] || '').trim();
    const mistakeVal = (answers[`${rowSlot.id}:mistake`] || '').trim();
    const correctionVal = (answers[`${rowSlot.id}:correction`] || '').trim();
    const lineNum = normLineNum(lineVal);

    const exactMatch = section.keys.find(
      (k) =>
        !usedKeyIds.has(k.id) &&
        (lineNum === null || lineNum === k.lineNum) &&
        matchesAccepted(mistakeVal, k.mistake, k.acceptedMistakes) &&
        matchesAccepted(correctionVal, k.correction, k.acceptedCorrections)
    );

    if (exactMatch && lineNum === exactMatch.lineNum) {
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
        note: `Line ${exactMatch.lineNum}: "${exactMatch.mistake}" -> "${exactMatch.correction}". ${exactMatch.explanation}`,
      };
    } else {
      pendingRows.push({ key: rowSlot, lineVal, mistakeVal, correctionVal });
    }
  }

  // Pass 2: check partial matches (e.g., right mistake+correction without line, or right line+mistake)
  for (const row of pendingRows) {
    const lineNum = normLineNum(row.lineVal);
    const partialKey = section.keys.find(
      (k) =>
        !usedKeyIds.has(k.id) &&
        ((matchesAccepted(row.mistakeVal, k.mistake, k.acceptedMistakes) &&
          matchesAccepted(row.correctionVal, k.correction, k.acceptedCorrections)) ||
          (lineNum === k.lineNum &&
            matchesAccepted(row.mistakeVal, k.mistake, k.acceptedMistakes)))
    );

    if (partialKey) {
      const missingLine = lineNum !== partialKey.lineNum;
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
          : `Mistake spotted on Line ${partialKey.lineNum}, but correction should be "${partialKey.correction}".`,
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
            : 'Does not match any of the 5 target errors in the passage.',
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

  if (!isStructuredExam(test)) {
    test.questions.forEach((q) => {
      total++;
      const u = (answers[q.id] || '').trim();
      if (u.length > 0) answered++;
      const ok = normWord(u) === normWord(q.answer);
      itemCorrectMap[q.id] = ok;
      if (ok) correct++;
    });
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
          const ok = matchesAccepted(u, it.answer, it.acceptedAnswers);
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
        for (const q of section.questions) {
          total++;
          const u = (answers[q.id] || '').trim();
          if (u.length > 0) answered++;
          const ok = normWord(u) === normWord(q.answer);
          itemCorrectMap[q.id] = ok;
          if (ok) correct++;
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

export function getTestPaletteItems(
  test: ReadingTest,
  answers: Record<string, string>,
  flags: Record<string, boolean>,
  evalResult?: ExamEvaluationResult
): ExamPaletteItem[] {
  if (!isStructuredExam(test)) {
    return test.questions.map((q) => ({
      id: q.id,
      num: q.num,
      sectionIdx: 0,
      answered: (answers[q.id] || '').trim().length > 0,
      flagged: Boolean(flags[q.id]),
      correct: evalResult ? Boolean(evalResult.itemCorrectMap[q.id]) : undefined,
    }));
  }

  const list: ExamPaletteItem[] = [];
  test.sections!.forEach((section, secIdx) => {
    switch (section.template) {
      case 'mcq-sheet':
      case 'word-form-sentences':
      case 'word-form-passage':
      case 'inline-cloze':
        section.items.forEach((it) => {
          list.push({
            id: it.id,
            num: it.num,
            sectionIdx: secIdx,
            answered: (answers[it.id] || '').trim().length > 0,
            flagged: Boolean(flags[it.id]),
            correct: evalResult ? Boolean(evalResult.itemCorrectMap[it.id]) : undefined,
          });
        });
        break;
      case 'error-correction':
        section.keys.forEach((k) => {
          list.push({
            id: k.id,
            num: k.num,
            sectionIdx: secIdx,
            answered: isErrorRowAnswered(k.id, answers),
            flagged: Boolean(flags[k.id]),
            correct: evalResult ? Boolean(evalResult.itemCorrectMap[k.id]) : undefined,
          });
        });
        break;
      case 'gapped-text':
        section.slots.forEach((sl) => {
          list.push({
            id: sl.id,
            num: sl.num,
            sectionIdx: secIdx,
            answered: (answers[sl.id] || '').trim().length > 0,
            flagged: Boolean(flags[sl.id]),
            correct: evalResult ? Boolean(evalResult.itemCorrectMap[sl.id]) : undefined,
          });
        });
        break;
      case 'multiple-matching':
        section.statements.forEach((st) => {
          list.push({
            id: st.id,
            num: st.num,
            sectionIdx: secIdx,
            answered: (answers[st.id] || '').trim().length > 0,
            flagged: Boolean(flags[st.id]),
            correct: evalResult ? Boolean(evalResult.itemCorrectMap[st.id]) : undefined,
          });
        });
        break;
      case 'reading-split':
        section.questions.forEach((q) => {
          list.push({
            id: q.id,
            num: q.num,
            sectionIdx: secIdx,
            answered: (answers[q.id] || '').trim().length > 0,
            flagged: Boolean(flags[q.id]),
            correct: evalResult ? Boolean(evalResult.itemCorrectMap[q.id]) : undefined,
          });
        });
        break;
      case 'sat-module':
        section.items.forEach((it) => {
          list.push({
            id: it.id,
            num: it.num,
            sectionIdx: secIdx,
            answered: (answers[it.id] || '').trim().length > 0,
            flagged: Boolean(flags[it.id]),
            correct: evalResult ? Boolean(evalResult.itemCorrectMap[it.id]) : undefined,
          });
        });
        break;
    }
  });
  return list;
}

export function getTestTotalQuestionCount(test: ReadingTest): number {
  if (!isStructuredExam(test)) return test.questions.length;
  return test.sections!.reduce((sum, s) => sum + getSectionItemCount(s), 0);
}

export function getTestStartGateMeta(test: ReadingTest, clockStr: string): string[] {
  const totalQ = getTestTotalQuestionCount(test);
  if (!isStructuredExam(test)) {
    return [`${totalQ} Questions`, `${test.paragraphs.length} Paragraphs`, `Time Limit: ${clockStr}`];
  }
  const partNames = test.sections!.map((s) => s.shortLabel).join(' · ');
  const unitLabel = isSatPerQuestionExam(test) ? 'Modules' : 'Parts';
  return [`${totalQ} Questions`, `${test.sections!.length} ${unitLabel} (${partNames})`, `Time Limit: ${clockStr}`];
}

export interface RenderStructuredExamArgs {
  test: ReadingTest;
  activeSectionIdx: number; // -1 for All Parts, or 0..N-1
  answers: Record<string, string>;
  flags: Record<string, boolean>;
  crossed: Record<string, boolean>;
  activeQ: number;
  satQuestionIdx?: number;
  satNavOpen?: boolean;
  submitted: boolean;
  paused: boolean;
  savingAttempt: boolean;
  evalResult: ExamEvaluationResult;
}

function renderYourAnswersStrip(
  entries: Array<{ id: string; num: number; displayVal: string; correct?: boolean }>,
  submitted: boolean
): string {
  return `
    <div class="ws-ans-strip" aria-label="Your answers summary grid">
      <div class="ws-ans-strip-head t-micro fw-600">Your answers:</div>
      <div class="ws-ans-strip-grid">
        ${entries
          .map((e) => {
            const filled = e.displayVal.trim().length > 0;
            const cls = submitted
              ? e.correct
                ? ' is-correct'
                : ' is-wrong'
              : filled
                ? ' is-filled'
                : '';
            return `
              <button type="button" class="ws-ans-cell tnum${cls}" data-jump-q="${e.num}" data-ans-strip-cell="${esc(e.id)}" title="Jump to question ${e.num}">
                <span class="ws-ans-cell-num t-micro">${e.num}.</span>
                <span class="ws-ans-cell-val t-micro" data-ans-strip-val="${esc(e.id)}">${filled ? esc(e.displayVal) : '—'}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function renderSectionHeader(
  section: ExamSectionBlock,
  answeredInSec: number,
  totalInSec: number,
  showSubmitBtn: boolean,
  submitted: boolean,
  paused: boolean,
  savingAttempt: boolean
): string {
  return `
    <div class="ws-tpl-head">
      <div class="ws-tpl-head-copy">
        <div class="ws-tpl-eyebrow t-micro fw-600">
          <span>${esc(section.shortLabel)}</span>
          ${section.pointsLabel ? `<span aria-hidden="true">·</span><span>${esc(section.pointsLabel)}</span>` : ''}
          <span aria-hidden="true">·</span>
          <span class="tnum" data-sec-header-count="${esc(section.id)}">${answeredInSec}/${totalInSec} answered</span>
        </div>
        <h3 class="t-lead" style="margin-top:4px;">${esc(section.title)}</h3>
        <p class="t-small ws-tpl-inst">${esc(section.instructions)}</p>
      </div>
      ${
        showSubmitBtn && !submitted
          ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-reading-submit-btn" ${savingAttempt || paused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
          : ''
      }
    </div>
  `;
}

function renderMcqSheetSection(section: McqSheetSection, args: RenderStructuredExamArgs, isFirstVisible: boolean): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const stripEntries = section.items.map((it) => {
    const val = args.answers[it.id] || '';
    return {
      id: it.id,
      num: it.num,
      displayVal: val ? optionLetter(val) : '',
      correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined,
    };
  });

  return `
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}
      <div class="ws-mcq-list">
        ${section.items
          .map((it) => {
            const val = args.answers[it.id] || '';
            const flagged = Boolean(args.flags[it.id]);
            const isCurrent = args.activeQ === it.num;
            const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[it.id]);
            return `
              <div class="ws-mcq-row${isCurrent ? ' is-current' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${it.num}" data-q-num="${it.num}">
                <div class="ws-mcq-row-top">
                  <div class="ws-mcq-stem t-body">
                    <span class="ws-mcq-num tnum fw-600">${it.num}.</span>
                    <span>${renderStemWithBlank(it.stem)}</span>
                    ${it.tag ? `<span class="ws-mcq-tag t-micro">${esc(it.tag)}</span>` : ''}
                  </div>
                  <button type="button" class="chip-toggle t-micro" data-flag-q="${esc(it.id)}" aria-pressed="${flagged ? 'true' : 'false'}">
                    ${flagged ? '(Flagged)' : '(Flag)'}
                  </button>
                </div>
                <div class="ws-mcq-opts-grid">
                  ${it.options
                    .map((opt, oi) => {
                      const crossKey = `${it.id}:${oi}`;
                      const crossed = Boolean(args.crossed[crossKey]);
                      const checked = val === opt;
                      const isKeyOpt = args.submitted && normWord(opt) === normWord(it.answer);
                      return `
                        <div class="ws-mcq-opt${checked ? ' is-selected' : ''}${crossed ? ' is-crossed' : ''}${isKeyOpt ? ' is-key-opt' : ''}">
                          <label class="ws-opt-label t-small" style="flex:1;min-width:0;">
                            <input type="radio" name="rq-${esc(it.id)}" value="${esc(opt)}" ${checked ? 'checked' : ''} ${args.submitted || args.paused ? 'disabled' : ''} data-rq="${esc(it.id)}"/>
                            <span>${esc(opt)}</span>
                          </label>
                          <button type="button" class="ws-strike-btn t-micro" data-cross="${esc(crossKey)}" aria-pressed="${crossed ? 'true' : 'false'}" title="Cross out option">✕</button>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                ${
                  args.submitted
                    ? `<div class="ws-solution-box t-micro">
                        <strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Key: <span class="fw-600">${esc(it.answer)}</span><br/>
                        ${esc(it.explanation)}
                      </div>`
                    : ''
                }
              </div>
            `;
          })
          .join('')}
      </div>
      ${renderYourAnswersStrip(stripEntries, args.submitted)}
    </section>
  `;
}

function renderWordFormSentencesSection(
  section: WordFormSentencesSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const stripEntries = section.items.map((it) => ({
    id: it.id,
    num: it.num,
    displayVal: (args.answers[it.id] || '').trim(),
    correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined,
  }));

  return `
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}
      <ol class="ws-wf-list">
        ${section.items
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
                    ${flagged ? '(Flagged)' : '(Flag)'}
                  </button>
                </div>
                ${
                  args.submitted
                    ? `<div class="ws-solution-box t-micro">
                        <strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Key: <span class="fw-600">${esc(it.answer)}</span>${it.acceptedAnswers?.length ? ` (also accepted: ${esc(it.acceptedAnswers.join(', '))})` : ''}<br/>
                        ${esc(it.explanation)}
                      </div>`
                    : ''
                }
              </li>
            `;
          })
          .join('')}
      </ol>
      ${renderYourAnswersStrip(stripEntries, args.submitted)}
    </section>
  `;
}

function renderPassageWithInlineInputs(
  paragraphs: string[],
  itemsById: Map<string, { id: string; num: number; answer: string; rootWord?: string }>,
  args: RenderStructuredExamArgs,
  mode: 'word-form' | 'open-cloze' | 'guided-cloze'
): string {
  return paragraphs
    .map((para) => {
      const tokens = para.split(/(\{\{[^}]+\}\})/g);
      const html = tokens
        .map((tok) => {
          const m = tok.match(/^\{\{([^}]+)\}\}$/);
          if (!m) return esc(tok);
          const itemId = m[1];
          const item = itemsById.get(itemId);
          if (!item) return '';
          const val = args.answers[item.id] || '';
          const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[item.id]);
          const isCurrent = args.activeQ === item.num;

          if (mode === 'guided-cloze') {
            const labelText = val ? val.replace(/^[A-D]\.\s*/i, '') : 'choose…';
            return `<button type="button" class="ws-guided-slot tnum${val ? ' is-filled' : ''}${isCurrent ? ' is-current' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" data-guided-focus="${item.num}" data-guided-slot="${esc(item.id)}" aria-label="Blank ${item.num}"><strong>(${item.num})</strong> <span>${esc(labelText)}</span></button>`;
          }

          return `<span class="ws-inline-blank-wrap" id="ws-q-${item.num}" data-q-num="${item.num}"><strong class="ws-blank-num t-micro tnum">(${item.num})</strong><input type="text" class="ws-inline-blank${mode === 'word-form' ? ' is-wf' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" data-rq-inline="${esc(item.id)}" data-q-num="${item.num}" data-wf-rail-target="${esc(item.id)}" value="${esc(val)}" placeholder="${mode === 'word-form' ? (item.rootWord ? item.rootWord.toLowerCase() + '…' : 'word…') : 'ONE WORD'}" autocomplete="off" spellcheck="false" aria-label="Blank ${item.num}" ${args.submitted || args.paused ? 'disabled' : ''}/></span>`;
        })
        .join('');
      return `<p class="t-body ws-prose-p">${html}</p>`;
    })
    .join('');
}

function renderWordFormPassageSection(
  section: WordFormPassageSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const itemsById = new Map(section.items.map((it) => [it.id, it]));
  const stripEntries = section.items.map((it) => ({
    id: it.id,
    num: it.num,
    displayVal: (args.answers[it.id] || '').trim(),
    correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined,
  }));

  return `
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="ws-wf-passage-box">
        <div class="ws-wf-passage-prose" id="ws-passage-body">
          <h4 class="t-lead ws-passage-title">${esc(section.passageTitle)}</h4>
          <div class="ws-prose-flow">
            ${renderPassageWithInlineInputs(section.passageParagraphs, itemsById, args, 'word-form')}
          </div>
        </div>
        <aside class="ws-wf-rail" aria-label="Root words column">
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
                  </li>
                `;
              })
              .join('')}
          </ol>
        </aside>
      </div>

      ${renderYourAnswersStrip(stripEntries, args.submitted)}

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

function renderErrorCorrectionSection(
  section: ErrorCorrectionSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const ecEval = args.submitted ? args.evalResult.errorCorrectionEvals[section.id] : undefined;

  return `
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.keys.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="ws-err-passage">
        ${section.passageTitle ? `<div class="ws-err-passage-head t-small fw-600">${esc(section.passageTitle)}</div>` : ''}
        <p class="t-micro ws-err-hint">Tip: Click any numbered line below to drop its line number into your next empty row.</p>
        <div class="ws-err-lines" id="ws-passage-body">
          ${section.lines
            .map((ln) => {
              const hasOfficialError = args.submitted && section.keys.some((k) => k.lineNum === ln.lineNum);
              return `
                <button type="button" class="ws-err-line${hasOfficialError ? ' is-error-line' : ''}" data-err-line-pick="${ln.lineNum}" ${args.submitted || args.paused ? 'disabled' : ''}>
                  <span class="ws-err-lnum t-micro tnum fw-600">Line ${ln.lineNum}</span>
                  <span class="ws-err-ltext t-body">${esc(ln.text)}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="ws-err-table-wrap">
        <div class="ws-ans-strip-head t-micro fw-600">Your answers: (Any order accepted — list Line, Mistake, and Correction)</div>
        <table class="ws-err-table">
          <thead>
            <tr class="t-micro">
              <th style="width:54px;">#</th>
              <th style="width:92px;">Line</th>
              <th>Mistake</th>
              <th>Correction</th>
              ${args.submitted ? '<th style="width:110px;">Status</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${section.keys
              .map((rowSlot) => {
                const lineVal = args.answers[`${rowSlot.id}:line`] || '';
                const mistakeVal = args.answers[`${rowSlot.id}:mistake`] || '';
                const correctionVal = args.answers[`${rowSlot.id}:correction`] || '';
                const rowEval = ecEval?.rows[rowSlot.id];
                const rowCls =
                  args.submitted && rowEval
                    ? rowEval.status === 'correct'
                      ? ' is-correct'
                      : rowEval.status === 'partial'
                        ? ' is-partial'
                        : ' is-wrong'
                    : '';
                return `
                  <tr class="ws-err-tr${rowCls}" id="ws-q-${rowSlot.num}" data-q-num="${rowSlot.num}">
                    <td class="t-micro fw-600 tnum">${rowSlot.num}.</td>
                    <td>
                      <input type="text" inputmode="numeric" class="ws-err-input t-small tnum" data-err-field="line" data-err-row="${esc(rowSlot.id)}" data-q-num="${rowSlot.num}" value="${esc(lineVal)}" placeholder="1–${section.lines.length}" autocomplete="off" ${args.submitted || args.paused ? 'disabled' : ''}/>
                    </td>
                    <td>
                      <input type="text" class="ws-err-input t-small" data-err-field="mistake" data-err-row="${esc(rowSlot.id)}" data-q-num="${rowSlot.num}" value="${esc(mistakeVal)}" placeholder="Incorrect word / phrase…" autocomplete="off" spellcheck="false" ${args.submitted || args.paused ? 'disabled' : ''}/>
                    </td>
                    <td>
                      <input type="text" class="ws-err-input t-small" data-err-field="correction" data-err-row="${esc(rowSlot.id)}" data-q-num="${rowSlot.num}" value="${esc(correctionVal)}" placeholder="Corrected word / phrase…" autocomplete="off" spellcheck="false" ${args.submitted || args.paused ? 'disabled' : ''}/>
                    </td>
                    ${
                      args.submitted && rowEval
                        ? `<td class="t-micro fw-600">${rowEval.status === 'correct' ? 'CORRECT' : rowEval.status === 'partial' ? 'PARTIAL' : 'INCORRECT'}</td>`
                        : ''
                    }
                  </tr>
                  ${
                    args.submitted && rowEval
                      ? `<tr class="ws-err-feedback-row${rowCls}"><td colspan="5" class="t-micro">${esc(rowEval.note)}</td></tr>`
                      : ''
                  }
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>

      ${
        args.submitted && ecEval
          ? `<div class="ws-key-grid">
              <div class="ws-key-grid-head t-micro fw-600">OFFICIAL ERROR CORRECTION KEY (${ecEval.correctCount}/${ecEval.totalCount} FOUND)</div>
              ${section.keys
                .map((k) => {
                  const found = ecEval.matchedKeyIds.has(k.id);
                  return `
                    <div class="ws-key-row${found ? ' is-correct' : ' is-wrong'} t-micro">
                      <span class="tnum fw-600">Line ${k.lineNum} · ${found ? 'FOUND' : 'MISSED'}</span>
                      <span><strong>${esc(k.mistake)}</strong> → <strong>${esc(k.correction)}</strong> — ${esc(k.explanation)}</span>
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

function renderInlineClozeSection(
  section: InlineClozeSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const itemsById = new Map(section.items.map((it) => [it.id, it]));
  const stripEntries = section.items.map((it) => {
    const val = (args.answers[it.id] || '').trim();
    return {
      id: it.id,
      num: it.num,
      displayVal: section.clozeMode === 'guided' && val ? optionLetter(val) : val,
      correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined,
    };
  });

  return `
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.items.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <article class="ws-cloze-passage-frame" id="ws-passage-body">
        <h4 class="t-lead ws-passage-title">${esc(section.passageTitle)}</h4>
        <div class="ws-prose-flow">
          ${renderPassageWithInlineInputs(
            section.passageParagraphs,
            itemsById,
            args,
            section.clozeMode === 'guided' ? 'guided-cloze' : 'open-cloze'
          )}
        </div>
      </article>

      ${
        section.clozeMode === 'guided'
          ? `<div class="ws-guided-grid">
              ${section.items
                .map((it) => {
                  const val = args.answers[it.id] || '';
                  const flagged = Boolean(args.flags[it.id]);
                  const isCurrent = args.activeQ === it.num;
                  const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[it.id]);
                  return `
                    <div class="ws-guided-card${isCurrent ? ' is-current' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${it.num}" data-q-num="${it.num}">
                      <div class="ws-q-top">
                        <span class="t-micro fw-600 tnum">Blank (${it.num})</span>
                        <button type="button" class="chip-toggle t-micro" data-flag-q="${esc(it.id)}" aria-pressed="${flagged ? 'true' : 'false'}">${flagged ? '(Flagged)' : '(Flag)'}</button>
                      </div>
                      <div class="ws-guided-opts">
                        ${(it.options || [])
                          .map((opt, oi) => {
                            const crossKey = `${it.id}:${oi}`;
                            const crossed = Boolean(args.crossed[crossKey]);
                            const checked = val === opt;
                            const isKeyOpt = args.submitted && normWord(opt) === normWord(it.answer);
                            return `
                              <div class="ws-mcq-opt${checked ? ' is-selected' : ''}${crossed ? ' is-crossed' : ''}${isKeyOpt ? ' is-key-opt' : ''}">
                                <label class="ws-opt-label t-small" style="flex:1;min-width:0;">
                                  <input type="radio" name="rq-${esc(it.id)}" value="${esc(opt)}" ${checked ? 'checked' : ''} ${args.submitted || args.paused ? 'disabled' : ''} data-rq="${esc(it.id)}"/>
                                  <span>${esc(opt)}</span>
                                </label>
                                <button type="button" class="ws-strike-btn t-micro" data-cross="${esc(crossKey)}" aria-pressed="${crossed ? 'true' : 'false'}" title="Cross out option">✕</button>
                              </div>
                            `;
                          })
                          .join('')}
                      </div>
                      ${
                        args.submitted
                          ? `<div class="ws-solution-box t-micro">
                              <strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Key: <span class="fw-600">${esc(it.answer)}</span><br/>
                              ${esc(it.explanation)}
                            </div>`
                          : ''
                      }
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : ''
      }

      ${renderYourAnswersStrip(stripEntries, args.submitted)}

      ${
        args.submitted && section.clozeMode === 'open'
          ? `<div class="ws-key-grid">
              <div class="ws-key-grid-head t-micro fw-600">OFFICIAL OPEN CLOZE KEY</div>
              ${section.items
                .map((it) => {
                  const ok = Boolean(args.evalResult.itemCorrectMap[it.id]);
                  const userVal = (args.answers[it.id] || '').trim() || '—';
                  return `
                    <div class="ws-key-row${ok ? ' is-correct' : ' is-wrong'} t-micro">
                      <span class="tnum fw-600">(${it.num})</span>
                      <span><strong>${ok ? 'CORRECT' : 'INCORRECT'}</strong> · Yours: <em>${esc(userVal)}</em> · Key: <strong>${esc(it.answer)}</strong>${it.acceptedAnswers?.length ? ` / ${esc(it.acceptedAnswers.join(' / '))}` : ''} — ${esc(it.explanation)}</span>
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

function renderGappedTextSection(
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
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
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
                      <span class="t-micro fw-600 tnum">GAP ${slot.num} ${isTarget && !args.submitted ? '· ACTIVE TARGET' : ''}</span>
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
                        <button type="button" class="chip-toggle t-micro" data-flag-q="${esc(slot.id)}" aria-pressed="${flagged ? 'true' : 'false'}">${flagged ? '(Flagged)' : '(Flag)'}</button>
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
            <span class="t-micro fw-600">MISSING PARAGRAPHS (${section.bank.length} OPTIONS · 1 EXTRA)</span>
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

function renderMultipleMatchingSection(
  section: MultipleMatchingSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);
  const letters = section.sections.map((s) => s.letter);
  const stripEntries = section.statements.map((st) => ({
    id: st.id,
    num: st.num,
    displayVal: (args.answers[st.id] || '').trim().toUpperCase(),
    correct: args.submitted ? Boolean(args.evalResult.itemCorrectMap[st.id]) : undefined,
  }));

  return `
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.statements.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="ws-reading-split" style="margin-top:16px;">
        <article class="ws-pane ws-passage-pane" id="ws-passage-body" aria-label="Matching sections">
          <h4 class="t-lead">${esc(section.passageTitle)}</h4>
          <p class="t-micro" style="margin-top:4px;opacity:0.75;">Select any phrase and right-click to highlight (or press Alt+H) to mark evidence.</p>
          <div class="ws-passage-body">
            ${section.sections
              .map((sec) => {
                const isEvidence =
                  args.submitted &&
                  section.statements.some((st) => st.num === args.activeQ && st.answer === sec.letter);
                return `
                  <div class="ws-para${isEvidence ? ' is-evidence' : ''}" data-para="${esc(sec.letter)}">
                    <span class="ws-para-tag t-micro fw-600">${esc(sec.letter)}</span>
                    <div>
                      ${sec.title ? `<p class="t-small fw-600" style="margin-bottom:4px;">${esc(sec.title)}</p>` : ''}
                      <p class="t-body">${esc(sec.text)}</p>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </article>

        <div class="ws-pane ws-questions-pane" aria-label="Matching statements matrix">
          <table class="ws-mm-table">
            <thead>
              <tr class="t-micro">
                <th style="width:42px;">#</th>
                <th>In which section does the writer mention…</th>
                <th style="width:${Math.max(128, letters.length * 36)}px;text-align:center;">Section (${esc(letters[0])}–${esc(letters[letters.length - 1])})</th>
              </tr>
            </thead>
            <tbody>
              ${section.statements
                .map((st) => {
                  const val = (args.answers[st.id] || '').trim().toUpperCase();
                  const isCurrent = args.activeQ === st.num;
                  const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[st.id]);
                  return `
                    <tr class="ws-mm-row${isCurrent ? ' is-current' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${st.num}" data-q-num="${st.num}">
                      <td class="t-micro fw-600 tnum">${st.num}.</td>
                      <td class="t-small">${esc(st.statement)}</td>
                      <td>
                        <div class="ws-mm-btns">
                          ${letters
                            .map((lt) => {
                              const selected = val === lt;
                              const isKey = args.submitted && st.answer === lt;
                              return `<button type="button" class="ws-mm-btn t-micro fw-600${selected ? ' is-selected' : ''}${isKey ? ' is-key' : ''}" data-mm-pick="${esc(st.id)}:${esc(lt)}" data-q-num="${st.num}" ${args.submitted || args.paused ? 'disabled' : ''}>${esc(lt)}</button>`;
                            })
                            .join('')}
                        </div>
                      </td>
                    </tr>
                    ${
                      args.submitted
                        ? `<tr class="ws-err-feedback-row${isCorrect ? ' is-correct' : ' is-wrong'}">
                            <td colspan="3" class="t-micro">
                              <strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Key: <strong>Section ${esc(st.answer)}</strong> — ${esc(st.explanation)}
                            </td>
                          </tr>`
                        : ''
                    }
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${renderYourAnswersStrip(stripEntries, args.submitted)}
    </section>
  `;
}

function renderReadingSplitSection(
  section: ReadingSplitSection,
  args: RenderStructuredExamArgs,
  isFirstVisible: boolean
): string {
  const answeredInSec = getSectionAnsweredCount(section, args.answers);

  return `
    <section class="ws-pane ws-tpl-sheet" aria-label="${esc(section.title)}">
      ${renderSectionHeader(section, answeredInSec, section.questions.length, isFirstVisible, args.submitted, args.paused, args.savingAttempt)}

      <div class="ws-reading-split" style="margin-top:16px;">
        <article class="ws-pane ws-passage-pane" id="ws-passage-body" aria-label="Reading passage">
          <h4 class="t-lead">${esc(section.passageTitle)}</h4>
          <p class="t-micro" style="margin-top:4px;opacity:0.75;">Select any phrase and right-click to highlight (or press Alt+H) to annotate evidence.</p>
          <div class="ws-passage-body">
            ${section.paragraphs
              .map((p) => {
                const isEvidence =
                  args.submitted &&
                  section.questions.some(
                    (q) => q.num === args.activeQ && q.evidenceParagraph === p.label
                  );
                return `
                  <div class="ws-para${isEvidence ? ' is-evidence' : ''}" data-para="${esc(p.label)}">
                    <span class="ws-para-tag t-micro fw-600">${esc(p.label)}</span>
                    <p class="t-body">${esc(p.text)}</p>
                  </div>
                `;
              })
              .join('')}
          </div>
        </article>

        <div class="ws-pane ws-questions-pane" aria-label="Reading questions">
          ${
            section.headingsList && section.headingsList.length > 0
              ? `<div class="ws-headings-box">
                  <div class="ws-headings-box-head t-micro fw-600">LIST OF HEADINGS</div>
                  <ul class="ws-headings-list t-small">
                    ${section.headingsList
                      .map((h) => `<li><strong class="tnum">${esc(h.numeral)}.</strong> ${esc(h.text)}</li>`)
                      .join('')}
                  </ul>
                </div>`
              : ''
          }
          <div class="ws-questions-list" style="margin-top:${section.headingsList?.length ? '14px' : '0'};">
            ${section.questions
              .map((q) => {
                const val = args.answers[q.id] || '';
                const flagged = Boolean(args.flags[q.id]);
                const isCurrent = args.activeQ === q.num;
                const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[q.id]);
                return `
                  <div class="ws-q-card${isCurrent ? ' is-current' : ''}${args.submitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${q.num}" data-q-num="${q.num}">
                    <div class="ws-q-top">
                      <span class="t-micro fw-600 tnum">Q${String(q.num).padStart(2, '0')} · ${q.type.toUpperCase()}</span>
                      <button type="button" class="chip-toggle t-micro" data-flag-q="${esc(q.id)}" aria-pressed="${flagged ? 'true' : 'false'}">
                        ${flagged ? '(Flagged)' : '(Flag)'}
                      </button>
                    </div>
                    <p class="t-small fw-600" style="margin-top:8px;">${esc(q.prompt)}</p>
                    ${
                      q.options
                        ? `<div class="ws-options">
                            ${q.options
                              .map((opt, oi) => {
                                const crossKey = `${q.id}:${oi}`;
                                const crossed = Boolean(args.crossed[crossKey]);
                                const checked = val === opt;
                                return `
                                  <div class="ws-opt-row${crossed ? ' is-crossed' : ''}">
                                    <label class="ws-opt-label t-small">
                                      <input type="radio" name="rq-${esc(q.id)}" value="${esc(opt)}" ${checked ? 'checked' : ''} ${args.submitted || args.paused ? 'disabled' : ''} data-rq="${esc(q.id)}"/>
                                      <span>${esc(opt)}</span>
                                    </label>
                                    <button type="button" class="ws-strike-btn t-micro" data-cross="${esc(crossKey)}" aria-pressed="${crossed ? 'true' : 'false'}" title="Cross out option">✕</button>
                                  </div>
                                `;
                              })
                              .join('')}
                          </div>`
                        : `<div style="margin-top:10px;">
                            <input type="text" class="text-input t-small" data-rq-inline="${esc(q.id)}" data-q-num="${q.num}" value="${esc(val)}" placeholder="Type answer from passage…" ${args.submitted || args.paused ? 'disabled' : ''}/>
                          </div>`
                    }
                    ${
                      args.submitted
                        ? `<div class="ws-solution-box t-micro">
                            <strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Key: <span class="fw-600">${esc(q.answer)}</span> · Evidence: Paragraph ${esc(q.evidenceParagraph)}<br/>
                            ${esc(q.explanation)}
                          </div>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    </section>
  `;
}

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

function renderSatModuleRunner(args: RenderStructuredExamArgs): string {
  const sections = (args.test.sections || []).filter(
    (s): s is SatModuleSection => s.template === 'sat-module'
  );
  const modIdx = Math.max(0, Math.min(sections.length - 1, args.activeSectionIdx < 0 ? 0 : args.activeSectionIdx));
  const activeMod = sections[modIdx] || sections[0];
  const items = activeMod.items;
  const qIdx = Math.max(0, Math.min(items.length - 1, args.satQuestionIdx ?? 0));
  const item = items[qIdx] || items[0];

  const totalQ = args.evalResult.total;
  const totalAnswered = args.evalResult.answered;
  const val = args.answers[item.id] || '';
  const flagged = Boolean(args.flags[item.id]);
  const isCorrect = args.submitted && Boolean(args.evalResult.itemCorrectMap[item.id]);
  const isMath = activeMod.subject === 'math';
  const hasPrevMod = modIdx > 0;
  const hasNextMod = modIdx < sections.length - 1;
  const isFirstInMod = qIdx === 0;
  const isLastInMod = qIdx >= items.length - 1;

  const moduleTabsHtml = `
    <div class="ws-sec-bar" role="tablist" aria-label="Digital SAT Modules">
      <div class="ws-sec-tabs">
        ${sections
          .map((sec, idx) => {
            const secAns = getSectionAnsweredCount(sec, args.answers);
            const secTot = sec.items.length;
            const isActive = idx === modIdx;
            return `
              <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="ws-sec-tab t-micro${isActive ? ' is-active' : ''}${secAns === secTot ? ' is-complete' : ''}" data-sat-mod="${idx}">
                <span class="fw-600">${esc(sec.shortLabel)}</span>
                <span class="tnum ws-sec-tab-count" data-sec-tab-count="${idx}">${secAns}/${secTot}</span>
              </button>
            `;
          })
          .join('')}
      </div>
      <div class="ws-sec-bar-right">
        ${
          isMath
            ? `<button type="button" class="chip-toggle t-micro" id="ws-sat-ref-btn">(Reference Sheet)</button>`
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
    <div class="ws-structured-paper ws-sat-paper">
      <div class="ws-paper-banner">
        <div>
          <p class="t-micro fw-600" style="color:var(--cobalt);">${esc(args.test.source)} · ${esc(activeMod.title)}</p>
          <h2 class="t-h2" style="margin-top:4px;">${esc(args.test.title)}</h2>
          <p class="t-micro" style="margin-top:4px;opacity:0.78;">${esc(activeMod.instructions)}</p>
        </div>
      </div>
      ${moduleTabsHtml}

      <div class="ws-sat-split">
        <article class="ws-pane ws-sat-stimulus-pane" id="ws-passage-body" aria-label="Question stimulus">
          <div class="ws-sat-stim-head">
            <span class="t-micro fw-600" style="color:var(--cobalt);">${esc(item.stimulusLabel || (isMath ? 'PROBLEM SETUP' : 'PASSAGE EXCERPT'))} · ${esc(item.domain)}</span>
            <span class="t-micro tnum">Module ${activeMod.moduleNumber} · Question ${qIdx + 1} of ${items.length}</span>
          </div>
          <div class="ws-sat-stim-body">
            <p class="t-body ws-prose-p">${esc(item.stimulusText)}</p>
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
              ${flagged ? '(Marked for Review)' : '(Mark for Review)'}
            </button>
          </div>

          <p class="t-body fw-600 ws-sat-stem">${esc(item.prompt)}</p>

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
                            <span>${esc(opt)}</span>
                          </label>
                          <button type="button" class="ws-strike-btn t-micro" data-cross="${esc(crossKey)}" aria-pressed="${crossed ? 'true' : 'false'}" title="Eliminate choice">✕</button>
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
                  <strong>${isCorrect ? 'CORRECT' : 'INCORRECT'}</strong> · Official Key: <span class="fw-600">${esc(item.answer)}</span>${item.acceptedAnswers?.length ? ` (also accepted: ${esc(item.acceptedAnswers.join(', '))})` : ''}<br/>
                  ${esc(item.explanation)}
                </div>`
              : ''
          }
        </section>
      </div>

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
                    ${items
                      .map((it, idx) => {
                        const ans = (args.answers[it.id] || '').trim().length > 0;
                        const flg = Boolean(args.flags[it.id]);
                        const cur = idx === qIdx;
                        const ok = args.submitted ? Boolean(args.evalResult.itemCorrectMap[it.id]) : undefined;
                        return `<button type="button" class="ws-pal-btn t-micro tnum${ans ? ' is-answered' : ''}${flg ? ' is-flagged' : ''}${cur ? ' is-current' : ''}${args.submitted ? (ok ? ' is-correct' : ' is-wrong') : ''}" data-sat-jump-q="${idx}">${it.num}${flg ? '*' : ''}</button>`;
                      })
                      .join('')}
                  </div>
                </div>`
              : ''
          }
          <button type="button" class="ws-sat-nav-btn t-micro fw-600" id="ws-sat-nav-toggle" aria-expanded="${args.satNavOpen ? 'true' : 'false'}">
            <span class="tnum">Question ${qIdx + 1} of ${items.length}</span>
            <span aria-hidden="true">${args.satNavOpen ? '▲' : '▼'}</span>
          </button>
        </div>

        <div class="ws-sat-footer-right">
          ${
            !isFirstInMod
              ? `<button type="button" class="chip-toggle t-micro" data-sat-step="-1">← Back</button>`
              : hasPrevMod
                ? `<button type="button" class="chip-toggle t-micro" data-sat-mod="${modIdx - 1}">← Module ${sections[modIdx - 1].moduleNumber}</button>`
                : ''
          }
          ${
            !isLastInMod
              ? `<button type="button" class="btn-primary btn-sm t-micro" data-sat-step="1"><span>Next →</span></button>`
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

export function renderStructuredExamBody(args: RenderStructuredExamArgs): string {
  if (isSatPerQuestionExam(args.test)) {
    return renderSatModuleRunner(args);
  }
  const sections = args.test.sections || [];
  const showAll = args.activeSectionIdx < 0;
  const visibleEntries = showAll
    ? sections.map((sec, idx) => ({ sec, idx }))
    : [{ sec: sections[args.activeSectionIdx] || sections[0], idx: Math.min(args.activeSectionIdx, sections.length - 1) }];

  const totalQ = args.evalResult.total;
  const totalAnswered = args.evalResult.answered;

  const sectionTabsHtml =
    sections.length > 1
      ? `
        <div class="ws-sec-bar" role="tablist" aria-label="Paper sections">
          <div class="ws-sec-tabs">
            ${sections
              .map((sec, idx) => {
                const secAns = getSectionAnsweredCount(sec, args.answers);
                const secTotal = getSectionItemCount(sec);
                const isActive = !showAll && idx === args.activeSectionIdx;
                return `
                  <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="ws-sec-tab t-micro${isActive ? ' is-active' : ''}${secAns === secTotal ? ' is-complete' : ''}" data-reading-sec="${idx}">
                    <span class="fw-600">${esc(sec.shortLabel)}</span>
                    <span class="tnum ws-sec-tab-count" data-sec-tab-count="${idx}">${secAns}/${secTotal}</span>
                  </button>
                `;
              })
              .join('')}
            <button type="button" role="tab" aria-selected="${showAll ? 'true' : 'false'}" class="ws-sec-tab t-micro${showAll ? ' is-active' : ''}" data-reading-sec="-1">
              <span class="fw-600">All Parts</span>
              <span class="tnum ws-sec-tab-count" data-exam-progress-short>${totalAnswered}/${totalQ}</span>
            </button>
          </div>
          <div class="ws-sec-bar-right">
            <span class="t-micro tnum" data-exam-progress-text>${totalAnswered}/${totalQ} answered</span>
            ${
              !args.submitted
                ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-reading-submit-top" ${args.savingAttempt || args.paused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
                : ''
            }
          </div>
        </div>
      `
      : '';

  const renderedSections = visibleEntries
    .map(({ sec }, localIdx) => {
      const showSubmitHere = sections.length === 1 && localIdx === 0;
      switch (sec.template) {
        case 'mcq-sheet':
          return renderMcqSheetSection(sec, args, showSubmitHere);
        case 'word-form-sentences':
          return renderWordFormSentencesSection(sec, args, showSubmitHere);
        case 'word-form-passage':
          return renderWordFormPassageSection(sec, args, showSubmitHere);
        case 'error-correction':
          return renderErrorCorrectionSection(sec, args, showSubmitHere);
        case 'inline-cloze':
          return renderInlineClozeSection(sec, args, showSubmitHere);
        case 'gapped-text':
          return renderGappedTextSection(sec, args, showSubmitHere);
        case 'multiple-matching':
          return renderMultipleMatchingSection(sec, args, showSubmitHere);
        case 'reading-split':
          return renderReadingSplitSection(sec, args, showSubmitHere);
        case 'sat-module':
          return '';
      }
    })
    .join('');

  const partPagerHtml =
    sections.length > 1 && !showAll
      ? `
        <div class="ws-sec-pager">
          <div>
            ${
              args.activeSectionIdx > 0
                ? `<button type="button" class="chip-toggle t-micro" data-reading-sec="${args.activeSectionIdx - 1}">← Previous: ${esc(sections[args.activeSectionIdx - 1].shortLabel)}</button>`
                : ''
            }
          </div>
          <div>
            ${
              args.activeSectionIdx < sections.length - 1
                ? `<button type="button" class="btn-primary btn-sm t-micro" data-reading-sec="${args.activeSectionIdx + 1}"><span>Next: ${esc(sections[args.activeSectionIdx + 1].shortLabel)} →</span></button>`
                : !args.submitted
                  ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-reading-submit-btn" ${args.savingAttempt || args.paused ? 'disabled' : ''}><span>Submit &amp; Score Full Paper</span></button>`
                  : ''
            }
          </div>
        </div>
      `
      : '';

  return `
    <div class="ws-structured-paper">
      <div class="ws-paper-banner">
        <div>
          <p class="t-micro fw-600" style="color:var(--cobalt);">${esc(args.test.source)}</p>
          <h2 class="t-h2" style="margin-top:4px;">${esc(args.test.title)}</h2>
          <p class="t-micro" style="margin-top:4px;opacity:0.78;">${esc(args.test.subtitle)}</p>
        </div>
      </div>
      ${sectionTabsHtml}
      <div class="ws-structured-sections">
        ${renderedSections}
      </div>
      ${partPagerHtml}
    </div>
  `;
}

/**
 * Live DOM update for inline text inputs so typing never causes a full re-render or cursor loss.
 */
export function syncInlineExamDom(
  rootEl: HTMLElement,
  test: ReadingTest,
  answers: Record<string, string>,
  flags: Record<string, boolean>
): void {
  if (!isStructuredExam(test)) return;
  const sections = test.sections!;
  let totalAnswered = 0;
  let totalQ = 0;

  sections.forEach((sec, idx) => {
    const secAns = getSectionAnsweredCount(sec, answers);
    const secTot = getSectionItemCount(sec);
    totalAnswered += secAns;
    totalQ += secTot;

    const tabCount = rootEl.querySelector<HTMLElement>(`[data-sec-tab-count="${idx}"]`);
    if (tabCount) tabCount.textContent = `${secAns}/${secTot}`;

    const headCount = rootEl.querySelector<HTMLElement>(`[data-sec-header-count="${sec.id}"]`);
    if (headCount) headCount.textContent = `${secAns}/${secTot} answered`;
  });

  const progText = rootEl.querySelector<HTMLElement>('[data-exam-progress-text]');
  if (progText) progText.textContent = `${totalAnswered}/${totalQ} answered`;
  const progShort = rootEl.querySelector<HTMLElement>('[data-exam-progress-short]');
  if (progShort) progShort.textContent = `${totalAnswered}/${totalQ}`;

  // Update answer strip cells & word-form rail filled states
  const palette = getTestPaletteItems(test, answers, flags);
  palette.forEach((p) => {
    const palBtn = rootEl.querySelector<HTMLElement>(`[data-pal-id="${p.id}"]`);
    if (palBtn) {
      palBtn.classList.toggle('is-answered', p.answered);
    }
    const stripVal = rootEl.querySelector<HTMLElement>(`[data-ans-strip-val="${p.id}"]`);
    const stripCell = rootEl.querySelector<HTMLElement>(`[data-ans-strip-cell="${p.id}"]`);
    if (stripVal && stripCell) {
      const raw = (answers[p.id] || '').trim();
      stripVal.textContent = raw || '—';
      stripCell.classList.toggle('is-filled', raw.length > 0);
    }
    const railBtn = rootEl.querySelector<HTMLElement>(`[data-wf-rail-btn="${p.id}"]`);
    if (railBtn) {
      railBtn.classList.toggle('is-filled', p.answered);
    }
  });
}
