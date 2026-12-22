import type { ListeningQuestion, ReadingParagraph, ReadingQuestion, ReadingTest } from '../workspaceData';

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
  wordBank?: string[];
  items: WordFormPassageItem[];
}

export interface ErrorCorrectionSection extends ExamSectionBlockBase {
  template: 'error-correction';
  passageTitle?: string;
  /** Defaults to true when omitted; set false for unnumbered prose passages. */
  lineNumbered?: boolean;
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

export interface OcrQuestionGroup { title: string; instructions: string; kind: 'notes' | 'tfng' | 'ynng' | 'list'; lines: string[]; qNums: number[]; }
export interface ReadingSplitSection extends ExamSectionBlockBase {
  ocrQuestionGroups?: OcrQuestionGroup[];
  paperPages?: string[];
  template: 'reading-split';
  passageTitle: string;
  paragraphs: ReadingParagraph[];
  footnotes?: string[];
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


export type SharedReadingQuestionGroup = {
  kind: 'heading-bank' | 'shared-bank' | 'letter-strip' | 'question';
  id: string;
  questions: ReadingQuestion[];
  options: string[];
};

export interface ReadingMultiSelectGroup {
  questions: ReadingQuestion[];
  grade(answers: Record<string, string>): { correctIds: Set<string>; duplicateIds: Set<string> };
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
  satEliminatorActive?: boolean;
  satModule2Unlocked?: boolean;
  mobilePane?: 'passage' | 'questions';
  submitted: boolean;
  reviewFilter?: 'all' | 'wrong' | 'flagged';
  paused: boolean;
  savingAttempt: boolean;
  evalResult: ExamEvaluationResult;
}


export interface UnifiedReadingBankSpec {
  group: SharedReadingQuestionGroup;
  answers: Record<string, string>;
  crossed: Record<string, boolean>;
  locked: boolean;
}

export interface UnifiedReadingQuestionSpec {
  question: ReadingQuestion;
  group: SharedReadingQuestionGroup;
  answers: Record<string, string>;
  flags: Record<string, boolean>;
  crossed: Record<string, boolean>;
  activeQ: number;
  submitted: boolean;
  paused: boolean;
  correct: boolean;
  instructions?: string;
  multi?: { questions: ReadingQuestion[]; duplicateIds: Set<string> };
  promptOverride?: string;
  bannerHtml?: string;
  inlineInputMode?: boolean;
  useHeadingJumpEvidence?: boolean;
  explanationStyle?: 'details' | 'inline';
}

export interface UnifiedListeningQuestionSpec {
  question: ListeningQuestion;
  value: string;
  keys: string[];
  flagged: boolean;
  crossed: Record<string, boolean>;
  submitted: boolean;
  paused: boolean;
  correct: boolean;
  duplicate: boolean;
  isIelts: boolean;
  evidenceCueIndex: number;
  limitLabel?: string;
}

export interface ListeningGradeResult {
  correct: Set<string>;
  duplicates: Set<string>;
  keys: Map<string, string[]>;
}
