import type { ReadingTest } from '../workspaceData';
import type { ExamEvaluationResult, ExamPaletteItem, ExamSectionBlock } from './types';
import { isErrorRowAnswered, isInlineReadingCompletion, isStructuredExam, readingAnswerValue } from './grading';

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
      return section.questions.filter((q) =>
        readingAnswerValue(q, answers).length > 0
      ).length;
    case 'sat-module':
      return section.items.filter((it) => (answers[it.id] || '').trim().length > 0).length;
  }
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
            id: q.type === 'completion' && q.prompt.includes('{{blank}}') ? `${q.id}:inline` : q.id,
            num: q.num,
            sectionIdx: secIdx,
            answered: readingAnswerValue(q, answers).length > 0,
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
  return [`${getTestTotalQuestionCount(test)} Questions`, `Time Limit: ${clockStr}`];
}


export function getSectionQuestionRefs(
  section: ExamSectionBlock,
  answers: Record<string, string>,
  flags: Record<string, boolean>,
  evalResult: ExamEvaluationResult,
  submitted: boolean
): Array<{ num: number; id: string; answered: boolean; flagged: boolean; correct: boolean }> {
  const mapRow = (id: string, num: number, answered: boolean) => ({
    num,
    id,
    answered,
    flagged: Boolean(flags[id]),
    correct: submitted ? Boolean(evalResult.itemCorrectMap[id]) : false,
  });

  switch (section.template) {
    case 'mcq-sheet':
    case 'word-form-sentences':
    case 'word-form-passage':
    case 'inline-cloze':
      return section.items.map((it) => mapRow(it.id, it.num, (answers[it.id] || '').trim().length > 0));
    case 'error-correction':
      return section.keys.map((k) => mapRow(k.id, k.num, isErrorRowAnswered(k.id, answers)));
    case 'gapped-text':
      return section.slots.map((sl) => mapRow(sl.id, sl.num, (answers[sl.id] || '').trim().length > 0));
    case 'multiple-matching':
      return section.statements.map((st) => mapRow(st.id, st.num, (answers[st.id] || '').trim().length > 0));
    case 'reading-split':
      return section.questions.map((q) => mapRow(
        q.id,
        q.num,
        readingAnswerValue(q, answers).length > 0
      ));
    case 'sat-module':
      return [];
  }
}

