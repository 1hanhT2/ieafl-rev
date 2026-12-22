/**
 * Writing prompt pack assembly, unit descriptors, and Gemini AI grading helpers
 * extracted from `src/workspace.ts`.
 */
import {
  WRITING_PROMPTS,
  evaluateSpeakingRubric,
  evaluateWritingRubric,
  type SpeakingRubricResult,
  type SpeakingTest,
  type WritingPrompt,
  type WritingRubricResult,
  type WritingTaskBlock,
} from '../workspaceData';
import type { ExamId } from '../examScoring';
import {
  looksLikeTransformationPrompt,
  parseTransformationWorksheet,
  type CustomTransformSet,
} from '../sentenceTransform';
import type { CloudSnapshot } from './types';

export type WritingGradePrompt = Pick<WritingPrompt, 'task' | 'title' | 'prompt' | 'sourcePassage' | 'minWords'> & {
  examId: string;
};

export interface WritingUnitDescriptor {
  storageKey: string;
  promptObj: WritingPrompt;
  taskBlock?: WritingTaskBlock;
  title: string;
  source: string;
  shortLabel: string;
  taskType: 'task1' | 'task2';
  minWords: number;
  promptText: string;
  sourcePassage?: string;
  chartSpec?: WritingPrompt['chartSpec'];
  charts?: WritingPrompt['charts'];
  tableData?: WritingPrompt['tableData'];
  tables?: WritingPrompt['tables'];
  transformItems?: WritingPrompt['transformItems'];
  isCustomLocal?: boolean;
}

export function getWritingPack(allPrompts: WritingPrompt[], current: WritingPrompt): WritingPrompt[] {
  if (!current.groupId) return [current];
  const pack = allPrompts.filter((p) => p.groupId === current.groupId);
  return pack.length > 1 ? pack : [current];
}

export function getWritingTaskStorageKey(promptId: string, taskId: string): string {
  return `${promptId}::${taskId}`;
}

export function getAllWritingPrompts(
  snap: CloudSnapshot,
  customTransformSets: CustomTransformSet[]
): WritingPrompt[] {
  const localTransforms: WritingPrompt[] = customTransformSets.map((set) => ({
    id: set.id,
    examId: 'olympic304',
    sectionKey: 'transform',
    task: 'task1',
    source: set.source,
    title: set.title,
    durationSec: set.durationSec,
    minWords: Math.max(20, set.items.length * 5),
    prompt:
      'Complete the second sentence so that it has a similar meaning to the first sentence, using the word given in brackets without changing it.',
    transformItems: set.items,
    isCustomLocal: true,
  }));

  const customWriting: WritingPrompt[] = snap.testBank
    .filter((item) => item.skill === 'writing' && (item.published || snap.isAdmin))
    .map((item) => {
      const isTransform = looksLikeTransformationPrompt(item.prompt);
      const srcLower = `${item.source} ${item.title}`.toLowerCase();
      const examId: ExamId =
        isTransform || /olympic/.test(srcLower)
          ? 'olympic304'
          : /chuyên anh|\bchuyen anh\b|\bca\b/.test(srcLower)
            ? 'chuyen_anh'
            : /\bhsg\b|\bnec\b|hsgqg|\bdhbb\b|\bdtqg\b|đtqg/.test(srcLower)
              ? 'hsg'
              : 'ielts';
      const sectionKey = isTransform || examId === 'olympic304' ? 'transform' : 'writing';
      const parsedItems = isTransform ? parseTransformationWorksheet(item.prompt) : undefined;
      return {
        id: item.id,
        examId,
        sectionKey,
        task: (isTransform ? 'task1' : 'task2') as 'task1' | 'task2',
        source: `${item.source} (Custom Bank)`,
        title: item.title,
        durationSec: isTransform ? 1200 : 2400,
        minWords: isTransform ? Math.max(20, (parsedItems?.length || 4) * 5) : 250,
        prompt: isTransform
          ? 'Complete the second sentence so that it has a similar meaning to the first sentence, using the starter or keyword given without changing it.'
          : item.prompt,
        transformItems: parsedItems && parsedItems.length > 0 ? parsedItems : undefined,
      };
    });
  return [...WRITING_PROMPTS, ...localTransforms, ...customWriting];
}

export function buildWritingUnitDescriptors(
  current: WritingPrompt,
  allPrompts: WritingPrompt[]
): { mode: 'tasks' | 'pack' | 'single'; units: WritingUnitDescriptor[]; packPrompts: WritingPrompt[] } {
  if (current.tasks && current.tasks.length > 0) {
    return {
      mode: 'tasks',
      packPrompts: [current],
      units: current.tasks.map((t) => ({
        storageKey: getWritingTaskStorageKey(current.id, t.id),
        promptObj: current,
        taskBlock: t,
        title: t.title,
        source: current.source,
        shortLabel: t.shortLabel,
        taskType: t.task,
        minWords: t.minWords,
        promptText: t.prompt,
        sourcePassage: t.sourcePassage,
        chartSpec: t.chartSpec,
        charts: t.charts,
        tableData: t.tableData,
        tables: t.tables,
        transformItems: t.transformItems,
      })),
    };
  }
  const pack = getWritingPack(allPrompts, current);
  if (pack.length > 1) {
    return {
      mode: 'pack',
      packPrompts: pack,
      units: pack.map((p) => ({
        storageKey: p.id,
        promptObj: p,
        title: p.title,
        source: p.source,
        shortLabel: p.shortLabel || p.title,
        taskType: p.task,
        minWords: p.minWords,
        promptText: p.prompt,
        sourcePassage: p.sourcePassage,
        chartSpec: p.chartSpec,
        charts: p.charts,
        tableData: p.tableData,
        tables: p.tables,
        transformItems: p.transformItems,
        isCustomLocal: p.isCustomLocal,
      })),
    };
  }
  return {
    mode: 'single',
    packPrompts: [current],
    units: [
      {
        storageKey: current.id,
        promptObj: current,
        title: current.title,
        source: current.source,
        shortLabel: current.shortLabel || current.title,
        taskType: current.task,
        minWords: current.minWords,
        promptText: current.prompt,
        sourcePassage: current.sourcePassage,
        chartSpec: current.chartSpec,
        charts: current.charts,
        tableData: current.tableData,
        tables: current.tables,
        transformItems: current.transformItems,
        isCustomLocal: current.isCustomLocal,
      },
    ],
  };
}

export function getWritingUnitShortCount(
  unit: WritingUnitDescriptor,
  writingDrafts: Record<string, string>,
  transformAnswers: Record<string, Record<string, string>>
): { text: string; done: boolean } {
  if (unit.transformItems && unit.transformItems.length > 0) {
    const map = transformAnswers[unit.storageKey] || {};
    const filled = unit.transformItems.filter((it) => (map[it.id] || '').trim().length > 0).length;
    return {
      text: `${filled}/${unit.transformItems.length}`,
      done: filled === unit.transformItems.length && unit.transformItems.length > 0,
    };
  }
  const draft = writingDrafts[unit.storageKey] || '';
  const words = draft.trim() ? draft.trim().split(/\s+/).filter(Boolean).length : 0;
  return {
    text: `${words}w`,
    done: words >= unit.minWords,
  };
}

export async function requestAiGrade<K extends string>(
  skill: 'writing' | 'speaking',
  payload: object,
  numericFields: readonly K[]
): Promise<Record<K, number> & { gradedBy: 'ai'; aiModel: string; notes: string[] }> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetch(`/api/grade/${skill}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (response.status === 503) {
      const error = await response.json();
      if (error?.code === 'NO_GEMINI_KEY') {
        throw new Error('Gemini grading is currently unavailable on this server.');
      }
    }
    if (response.status === 400 && skill === 'writing') {
      throw new Error('Gemini requires at least 15 words for a writing grade.');
    }
    if (response.status !== 200) throw new Error('Gemini grading is temporarily unavailable.');
    const grade = await response.json();
    if (
      grade?.gradedBy !== 'ai' ||
      typeof grade.aiModel !== 'string' ||
      !grade.aiModel.trim() ||
      !Array.isArray(grade.notes) ||
      !grade.notes.every((note: unknown) => typeof note === 'string') ||
      !numericFields.every((field) => Number.isFinite(grade[field]))
    ) {
      throw new Error('Gemini returned an incomplete grade.');
    }
    return grade;
  } catch (err) {
    if (controller.signal.aborted) throw new Error('Gemini grading timed out.');
    if (err instanceof SyntaxError) throw new Error('Gemini returned an unreadable grade.');
    if (err instanceof TypeError) throw new Error('Could not reach the Gemini grading service.');
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function gradeWritingWithAi(
  prompt: WritingGradePrompt,
  essay: string
): Promise<WritingRubricResult> {
  try {
    const grade = await requestAiGrade(
      'writing',
      {
        examId: prompt.examId,
        task: prompt.task,
        title: prompt.title,
        prompt: prompt.prompt,
        sourcePassage: prompt.sourcePassage,
        minWords: prompt.minWords,
        essay,
      },
      ['overall', 'ta', 'cc', 'lr', 'gra', 'words', 'qualityRatio']
    );
    const { paragraphs, sentences } = evaluateWritingRubric(essay, prompt.minWords, prompt.task === 'task1');
    return { ...grade, paragraphs, sentences };
  } catch (err) {
    return {
      ...evaluateWritingRubric(essay, prompt.minWords, prompt.task === 'task1'),
      gradedBy: 'heuristic',
      aiError: err instanceof Error ? err.message : 'Gemini grading failed.',
    };
  }
}

export async function gradeSpeakingWithAi(
  test: SpeakingTest,
  responses: Record<number, string>
): Promise<SpeakingRubricResult> {
  const turns = test.turns.map(({ part, partLabel, label, prompt }, idx) => ({
    part,
    partLabel,
    label,
    prompt,
    transcript: responses[idx]?.trim() ?? '',
  }));
  try {
    const grade = await requestAiGrade(
      'speaking',
      { examId: test.examId, title: test.title, turns },
      ['overall', 'fc', 'lr', 'gra', 'pr', 'totalWords', 'qualityRatio']
    );
    return {
      ...grade,
      pron: grade.pr,
      hasSpeech: true,
      turnsAnswered: turns.filter((turn) => turn.transcript).length,
    };
  } catch (err) {
    return {
      ...evaluateSpeakingRubric(responses, test.turns),
      gradedBy: 'heuristic',
      aiError: err instanceof Error ? err.message : 'Gemini grading failed.',
    };
  }
}
