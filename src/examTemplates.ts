/**
 * Compatibility barrel for `src/exam/*`.
 *
 * Decomposed from a 2,840-line monolith into focused modules:
 *   - `src/exam/types.ts`         — Section & canonical question specs
 *   - `src/exam/grading.ts`       — Normalization, matching, reading & listening graders
 *   - `src/exam/palette.ts`       — Palette items, answered counts & gate metadata
 *   - `src/exam/blockRenderer.ts` — Single 3 -> 1 question renderer on questionPrimitives
 *   - `src/exam/renderers/*`     — Per-template section shells
 */
export * from './exam/types';
export {
  matchesObjectiveAnswer,
  matchesReadingAnswer,
  groupSharedReadingQuestions,
  detectMultiSelectGroups,
  isStructuredExam,
  isSatPerQuestionExam,
  sectionHasHighlightablePassage,
  activeViewHasHighlighter,
  isErrorRowAnswered,
  evaluateErrorCorrectionSection,
  evaluateReadingTest,
  matchesListeningAnswer,
  gradeListeningTest,
} from './exam/grading';
export {
  getSectionItemCount,
  getSectionAnsweredCount,
  getTestPaletteItems,
  getTestTotalQuestionCount,
  getTestStartGateMeta,
} from './exam/palette';
export {
  renderUnifiedReadingBank,
  renderUnifiedReadingQuestion,
  renderUnifiedListeningQuestion,
  renderCanonicalOcrGroup,
  renderExplanationDetails,
} from './exam/blockRenderer';
export { renderErrorSelection } from './exam/renderers/errorCorrection';
export { renderSatReferenceModal } from './exam/renderers/satModule';
export { renderStructuredExamBody, syncInlineExamDom } from './exam/renderers/index';
