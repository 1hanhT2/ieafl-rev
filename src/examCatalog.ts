import type { AttemptRecord, CustomTestRecord, SkillId } from './firebase';
import {
  EXAM_CONFIGS,
  classifyAttempt,
  roundHalf,
  roundTen,
  roundTenth,
  type ExamId,
} from './examScoring';
import {
  LISTENING_TESTS,
  READING_TESTS,
  SPEAKING_TESTS,
  WRITING_PROMPTS,
} from './workspaceData';

export type PartCode = 'L' | 'R' | 'W' | 'S' | 'M' | 'LG';

export type CompletionStatusFilter = 'all' | 'not_started' | 'partial' | 'done';

export interface PartCodeMeta {
  code: PartCode;
  label: string;
  shortName: string;
  color: string;
  textColor: string;
}

export const ALL_PART_CODES: PartCode[] = ['L', 'R', 'W', 'S', 'M', 'LG'];

export const PART_CODE_META: Record<PartCode, PartCodeMeta> = {
  L: {
    code: 'L',
    label: 'Listening',
    shortName: 'Listening',
    color: '#2BA676',
    textColor: '#0A0A0A',
  },
  R: {
    code: 'R',
    label: 'Reading',
    shortName: 'Reading',
    color: '#D873B3',
    textColor: '#0A0A0A',
  },
  W: {
    code: 'W',
    label: 'Writing',
    shortName: 'Writing',
    color: '#A98BF7',
    textColor: '#0A0A0A',
  },
  S: {
    code: 'S',
    label: 'Speaking',
    shortName: 'Speaking',
    color: '#2370E8',
    textColor: '#FFFFFF',
  },
  M: {
    code: 'M',
    label: 'Math',
    shortName: 'Math',
    color: '#2370E8',
    textColor: '#FFFFFF',
  },
  LG: {
    code: 'LG',
    label: 'Lexico-Grammar',
    shortName: 'Lexico',
    color: '#FF5A5A',
    textColor: '#0A0A0A',
  },
};

export interface CatalogExamPart {
  id: string;
  code: PartCode;
  label: string;
  shortLabel: string;
  sectionKey: string;
  workspaceTab: SkillId;
  testId: string;
  topicTitle: string;
  durationSec: number;
  color: string;
  weightTask?: 'task1' | 'task2';
}

export interface CatalogExam {
  id: string;
  number: number;
  examId: ExamId;
  title: string;
  subtitle: string;
  sourceLabel: string;
  isFullLength: boolean;
  parts: CatalogExamPart[];
}

export interface CatalogFilterState {
  examId: 'all' | ExamId;
  sectionCodes: PartCode[];
  status: CompletionStatusFilter;
}

export interface PartCompletionInfo {
  part: CatalogExamPart;
  completed: boolean;
  attemptsCount: number;
  bestAttempt: AttemptRecord | null;
  latestAttempt: AttemptRecord | null;
  nativeBestLabel: string;
}

export interface ExamCompletionInfo {
  exam: CatalogExam;
  completedCount: number;
  totalParts: number;
  pct: number;
  status: 'not_started' | 'partial' | 'done';
  parts: PartCompletionInfo[];
  uniqueCodes: PartCode[];
  totalDurationSec: number;
}

export interface SittingPartResult {
  partId: string;
  testId: string;
  code: PartCode;
  sectionKey: string;
  scoreText: string;
  headline: string;
  band: number;
  ratio: number;
  durationSec: number;
  completedAtMs: number;
}

export interface FullExamSitting {
  examId: string;
  partIndex: number;
  startedAtMs: number;
  updatedAtMs: number;
  results: Record<string, SittingPartResult>;
}

export interface CompositeScoreSummary {
  headline: string;
  scaleLabel: string;
  subline: string;
  completedCount: number;
  totalParts: number;
  totalDurationSec: number;
  partRows: Array<{
    part: CatalogExamPart;
    result: SittingPartResult | null;
    nativeLabel: string;
  }>;
}

function lookupTestMeta(
  tab: SkillId,
  testId: string
): { title: string; durationSec: number } {
  if (tab === 'reading') {
    const t = READING_TESTS.find((x) => x.id === testId);
    if (t) return { title: t.title, durationSec: t.durationSec };
  } else if (tab === 'listening') {
    const t = LISTENING_TESTS.find((x) => x.id === testId);
    if (t) return { title: t.title, durationSec: t.durationSec };
  } else if (tab === 'writing') {
    const t = WRITING_PROMPTS.find((x) => x.id === testId);
    if (t) return { title: t.title, durationSec: t.durationSec };
  } else if (tab === 'speaking') {
    const t = SPEAKING_TESTS.find((x) => x.id === testId);
    if (t) {
      const dur = t.turns.reduce((sum, tr) => sum + tr.speakSec + (tr.prepSec || 0), 0);
      return { title: t.title, durationSec: Math.max(180, dur) };
    }
  }
  return { title: testId, durationSec: 900 };
}

function makePart(spec: {
  id: string;
  code: PartCode;
  label: string;
  shortLabel: string;
  sectionKey: string;
  workspaceTab: SkillId;
  testId: string;
  weightTask?: 'task1' | 'task2';
}): CatalogExamPart {
  const meta = lookupTestMeta(spec.workspaceTab, spec.testId);
  return {
    ...spec,
    topicTitle: meta.title,
    durationSec: meta.durationSec,
    color: PART_CODE_META[spec.code].color,
  };
}

export const BUILTIN_CATALOG_EXAMS: CatalogExam[] = [
  {
    id: 'exam-ielts-mock-01',
    number: 1,
    examId: 'ielts',
    title: 'IELTS Academic Mock 01',
    subtitle: 'Full 4-skill computer-delivered IELTS mock with Tasks 1 & 2 and 3D Speaking.',
    sourceLabel: 'IELTS Academic',
    isFullLength: true,
    parts: [
      makePart({
        id: 'ex1-l',
        code: 'L',
        label: 'Listening · Parts 2 & 3',
        shortLabel: 'Listening',
        sectionKey: 'listening',
        workspaceTab: 'listening',
        testId: 'mock-l1',
      }),
      makePart({
        id: 'ex1-r',
        code: 'R',
        label: 'Academic Reading',
        shortLabel: 'Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: 'mock-r1',
      }),
      makePart({
        id: 'ex1-w1',
        code: 'W',
        label: 'Writing Task 1 · Line Graph',
        shortLabel: 'Writing T1',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'mock-w1',
        weightTask: 'task1',
      }),
      makePart({
        id: 'ex1-w2',
        code: 'W',
        label: 'Writing Task 2 · Essay',
        shortLabel: 'Writing T2',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'mock-w2',
        weightTask: 'task2',
      }),
      makePart({
        id: 'ex1-s',
        code: 'S',
        label: 'Speaking · Parts 1–3 (3D)',
        shortLabel: 'Speaking',
        sectionKey: 'speaking',
        workspaceTab: 'speaking',
        testId: 'mock-s1',
      }),
    ],
  },
  {
    id: 'exam-ielts-rw-pack',
    number: 2,
    examId: 'ielts',
    title: 'IELTS Reading & Visual Writing Pack',
    subtitle: 'Targeted Reading passage paired with four Task 1 chart formats (Pie, Line, Stacked, Combo).',
    sourceLabel: 'IELTS Academic',
    isFullLength: false,
    parts: [
      makePart({
        id: 'ex2-r',
        code: 'R',
        label: 'Reading · Passage 2',
        shortLabel: 'Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: 'cam19-r2',
      }),
      makePart({
        id: 'ex2-w1',
        code: 'W',
        label: 'Writing Task 1 · Pie Charts',
        shortLabel: 'Pie Charts',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'sample-pie-w1',
        weightTask: 'task1',
      }),
      makePart({
        id: 'ex2-w2',
        code: 'W',
        label: 'Writing Task 1 · Line Graph',
        shortLabel: 'Line Graph',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'sample-line-w1',
        weightTask: 'task1',
      }),
      makePart({
        id: 'ex2-w3',
        code: 'W',
        label: 'Writing Task 1 · Stacked Bar',
        shortLabel: 'Stacked Bar',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'sample-stacked-w1',
        weightTask: 'task1',
      }),
      makePart({
        id: 'ex2-w4',
        code: 'W',
        label: 'Writing Task 1 · Combo Chart',
        shortLabel: 'Combo Chart',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'sample-combo-w1',
        weightTask: 'task1',
      }),
    ],
  },
  {
    id: 'exam-sat-practice-01',
    number: 3,
    examId: 'sat',
    title: 'Digital SAT Practice Test 1',
    subtitle: 'Full two-section Bluebook simulation covering Reading & Writing and Math (400–1600).',
    sourceLabel: 'Digital SAT',
    isFullLength: true,
    parts: [
      makePart({
        id: 'ex3-r',
        code: 'R',
        label: 'Reading & Writing · Module 1',
        shortLabel: 'Reading & Writing',
        sectionKey: 'rw',
        workspaceTab: 'reading',
        testId: 'sat25-rwm1',
      }),
      makePart({
        id: 'ex3-m',
        code: 'M',
        label: 'Math · Module 1 (Algebra & Functions)',
        shortLabel: 'Math',
        sectionKey: 'math',
        workspaceTab: 'reading',
        testId: 'sat25-math1',
      }),
    ],
  },
  {
    id: 'exam-cam20-test-01',
    number: 4,
    examId: 'ielts',
    title: 'Cambridge IELTS 20 · Test 1',
    subtitle: 'Complete Cambridge-style four-skill paper with Bar Chart Task 1, Essay Task 2, and Speaking.',
    sourceLabel: 'Cambridge IELTS 20',
    isFullLength: true,
    parts: [
      makePart({
        id: 'ex4-l',
        code: 'L',
        label: 'Listening · Part 1',
        shortLabel: 'Listening',
        sectionKey: 'listening',
        workspaceTab: 'listening',
        testId: 'cam20-l1',
      }),
      makePart({
        id: 'ex4-r',
        code: 'R',
        label: 'Reading · Passage 1',
        shortLabel: 'Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: 'cam20-r1',
      }),
      makePart({
        id: 'ex4-w1',
        code: 'W',
        label: 'Writing Task 1 · Bar Chart',
        shortLabel: 'Writing T1',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'cam20-w1',
        weightTask: 'task1',
      }),
      makePart({
        id: 'ex4-w2',
        code: 'W',
        label: 'Writing Task 2 · Essay',
        shortLabel: 'Writing T2',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'cam20-w2',
        weightTask: 'task2',
      }),
      makePart({
        id: 'ex4-s',
        code: 'S',
        label: 'Speaking · Full Interview (3D)',
        shortLabel: 'Speaking',
        sectionKey: 'speaking',
        workspaceTab: 'speaking',
        testId: 'cam20-s1',
      }),
    ],
  },
  {
    id: 'exam-cam19-lr',
    number: 5,
    examId: 'ielts',
    title: 'Cambridge IELTS 19 · Listening & Reading',
    subtitle: 'Focused receptive-skills sitting pairing Part 4 Academic Lecture with Passage 2.',
    sourceLabel: 'Cambridge IELTS 19',
    isFullLength: false,
    parts: [
      makePart({
        id: 'ex5-l',
        code: 'L',
        label: 'Listening · Part 4 Lecture',
        shortLabel: 'Listening',
        sectionKey: 'listening',
        workspaceTab: 'listening',
        testId: 'cam19-l4',
      }),
      makePart({
        id: 'ex5-r',
        code: 'R',
        label: 'Reading · Passage 2',
        shortLabel: 'Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: 'cam19-r2',
      }),
    ],
  },
  {
    id: 'exam-nec-2025-01',
    number: 6,
    examId: 'nec',
    title: 'NEC (HSGQG) National Mock 2025',
    subtitle: 'Full 20.0-point National English Competition paper across Parts A–D plus Day 2 Speaking.',
    sourceLabel: 'NEC · HSGQG',
    isFullLength: true,
    parts: [
      makePart({
        id: 'ex6-l',
        code: 'L',
        label: 'Part A · Academic Listening',
        shortLabel: 'Part A Listening',
        sectionKey: 'listening',
        workspaceTab: 'listening',
        testId: 'nec25-l1',
      }),
      makePart({
        id: 'ex6-lg',
        code: 'LG',
        label: 'Part B · Lexico-Grammar',
        shortLabel: 'Part B Lexico',
        sectionKey: 'lexico',
        workspaceTab: 'reading',
        testId: 'nec25-r1',
      }),
      makePart({
        id: 'ex6-r',
        code: 'R',
        label: 'Part C · Reading & Open Cloze',
        shortLabel: 'Part C Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: 'nec25-rc1',
      }),
      makePart({
        id: 'ex6-w',
        code: 'W',
        label: 'Part D · Academic Essay',
        shortLabel: 'Part D Writing',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'nec25-w1',
      }),
      makePart({
        id: 'ex6-s',
        code: 'S',
        label: 'Day 2 · Monologue Speaking',
        shortLabel: 'Day 2 Speaking',
        sectionKey: 'speaking',
        workspaceTab: 'speaking',
        testId: 'mock-s2',
      }),
    ],
  },
  {
    id: 'exam-hsg-2025-01',
    number: 7,
    examId: 'hsg',
    title: 'HSG Tiếng Anh Provincial Paper 2025',
    subtitle: 'Full 20.0-point Provincial & Gifted paper covering Listening, Lexico, Reading, Essay, and Speaking.',
    sourceLabel: 'HSG Tỉnh / TP',
    isFullLength: true,
    parts: [
      makePart({
        id: 'ex7-l',
        code: 'L',
        label: 'Part I · Listening Comprehension',
        shortLabel: 'Listening',
        sectionKey: 'listening',
        workspaceTab: 'listening',
        testId: 'hsg25-l1',
      }),
      makePart({
        id: 'ex7-lg',
        code: 'LG',
        label: 'Part II · Lexico-Grammar & Error Correction',
        shortLabel: 'Lexico',
        sectionKey: 'lexico',
        workspaceTab: 'reading',
        testId: 'hsg25-r1',
      }),
      makePart({
        id: 'ex7-r',
        code: 'R',
        label: 'Part III · Reading & Guided Cloze',
        shortLabel: 'Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: 'hsg25-rc1',
      }),
      makePart({
        id: 'ex7-w',
        code: 'W',
        label: 'Part IV · Academic Essay',
        shortLabel: 'Writing',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'hsg25-w1',
      }),
      makePart({
        id: 'ex7-s',
        code: 'S',
        label: 'Round 2 · Gifted Speaking',
        shortLabel: 'Speaking',
        sectionKey: 'speaking',
        workspaceTab: 'speaking',
        testId: 'hsg25-s1',
      }),
    ],
  },
  {
    id: 'exam-oly304-2025-01',
    number: 8,
    examId: 'olympic304',
    title: 'Olympic 30/4 Tiếng Anh HCM 2025',
    subtitle: 'Full 100-point C2 competition paper: MCQ, Open Cloze, Reading, and Key-Word Sentence Transformations.',
    sourceLabel: 'Olympic 30/4',
    isFullLength: true,
    parts: [
      makePart({
        id: 'ex8-mcq',
        code: 'LG',
        label: 'Part I · MCQ Lexico-Grammar',
        shortLabel: 'Part I MCQ',
        sectionKey: 'mcq',
        workspaceTab: 'reading',
        testId: 'oly25-mcq1',
      }),
      makePart({
        id: 'ex8-cloze',
        code: 'LG',
        label: 'Part II · Open Cloze & Word Form',
        shortLabel: 'Part II Cloze',
        sectionKey: 'cloze',
        workspaceTab: 'reading',
        testId: 'oly25-cloze1',
      }),
      makePart({
        id: 'ex8-r',
        code: 'R',
        label: 'Part III · Reading Comprehension',
        shortLabel: 'Part III Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: 'oly25-r1',
      }),
      makePart({
        id: 'ex8-w1',
        code: 'W',
        label: 'Part IV · Sentence Transformation (Set A)',
        shortLabel: 'Transform A',
        sectionKey: 'transform',
        workspaceTab: 'writing',
        testId: 'oly25-w1',
      }),
      makePart({
        id: 'ex8-w2',
        code: 'W',
        label: 'Part IV · Key-Word Rewrite Set (51–60)',
        shortLabel: 'Transform B',
        sectionKey: 'transform',
        workspaceTab: 'writing',
        testId: 'oly25-w2',
      }),
    ],
  },
];

export function getCatalogExams(testBank: CustomTestRecord[]): CatalogExam[] {
  const exams: CatalogExam[] = [...BUILTIN_CATALOG_EXAMS];
  const publishedWriting = testBank.filter((t) => t.published && t.skill === 'writing');
  if (publishedWriting.length > 0) {
    exams.push({
      id: 'exam-custom-bank',
      number: exams.length + 1,
      examId: 'ielts',
      title: 'Published Test Bank · Custom Prompts',
      subtitle: 'Custom writing tasks and transformation drills published by studio admins.',
      sourceLabel: 'Custom Bank',
      isFullLength: false,
      parts: publishedWriting.map((ct, idx) => ({
        id: `custom-part-${ct.id}`,
        code: 'W',
        label: `Custom Task ${idx + 1}`,
        shortLabel: `Task ${idx + 1}`,
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: `custom-${ct.id}`,
        topicTitle: ct.title,
        durationSec: 2400,
        color: PART_CODE_META.W.color,
      })),
    });
  }
  return exams;
}

export function getUniquePartCodes(exam: CatalogExam): PartCode[] {
  const seen = new Set<PartCode>();
  const out: PartCode[] = [];
  for (const p of exam.parts) {
    if (!seen.has(p.code)) {
      seen.add(p.code);
      out.push(p.code);
    }
  }
  return out;
}

export function computeExamCompletion(
  exam: CatalogExam,
  attempts: AttemptRecord[]
): ExamCompletionInfo {
  const partsInfo: PartCompletionInfo[] = exam.parts.map((part) => {
    const matching = attempts
      .filter((a) => a.testId === part.testId)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    if (matching.length === 0) {
      return {
        part,
        completed: false,
        attemptsCount: 0,
        bestAttempt: null,
        latestAttempt: null,
        nativeBestLabel: 'Not attempted',
      };
    }
    let best = matching[0];
    for (const m of matching) {
      if (m.band > best.band) best = m;
    }
    const classified = classifyAttempt(best);
    return {
      part,
      completed: true,
      attemptsCount: matching.length,
      bestAttempt: best,
      latestAttempt: matching[0],
      nativeBestLabel: classified.nativeSectionLabel || best.scoreText,
    };
  });

  const completedCount = partsInfo.filter((p) => p.completed).length;
  const totalParts = exam.parts.length;
  const status: 'not_started' | 'partial' | 'done' =
    completedCount === 0
      ? 'not_started'
      : completedCount >= totalParts
      ? 'done'
      : 'partial';
  const pct = totalParts > 0 ? Math.round((completedCount / totalParts) * 100) : 0;
  const totalDurationSec = exam.parts.reduce((sum, p) => sum + p.durationSec, 0);

  return {
    exam,
    completedCount,
    totalParts,
    pct,
    status,
    parts: partsInfo,
    uniqueCodes: getUniquePartCodes(exam),
    totalDurationSec,
  };
}

export function filterCatalogExams(
  completions: ExamCompletionInfo[],
  filter: CatalogFilterState
): ExamCompletionInfo[] {
  return completions.filter((item) => {
    if (filter.examId !== 'all' && item.exam.examId !== filter.examId) {
      return false;
    }
    if (filter.status !== 'all' && item.status !== filter.status) {
      return false;
    }
    if (filter.sectionCodes.length > 0) {
      for (const reqCode of filter.sectionCodes) {
        if (!item.uniqueCodes.includes(reqCode)) return false;
      }
    }
    return true;
  });
}

export function fmtMinutesShort(sec: number): string {
  const mins = Math.max(1, Math.round(sec / 60));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins} min`;
}

// --- Full-Length Exam Sitting Storage (localStorage scoped per user) ---
const SITTING_STORAGE_PREFIX = 'ieafl.fullExamSitting.v1.';

export function loadFullExamSitting(uid: string, examId: string): FullExamSitting | null {
  try {
    const raw = window.localStorage.getItem(`${SITTING_STORAGE_PREFIX}${uid}.${examId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FullExamSitting;
    if (!parsed || parsed.examId !== examId || typeof parsed.partIndex !== 'number') {
      return null;
    }
    return {
      examId: parsed.examId,
      partIndex: Math.max(0, parsed.partIndex),
      startedAtMs: Number(parsed.startedAtMs) || Date.now(),
      updatedAtMs: Number(parsed.updatedAtMs) || Date.now(),
      results: parsed.results && typeof parsed.results === 'object' ? parsed.results : {},
    };
  } catch {
    return null;
  }
}

export function saveFullExamSitting(uid: string, sitting: FullExamSitting): void {
  try {
    window.localStorage.setItem(
      `${SITTING_STORAGE_PREFIX}${uid}.${sitting.examId}`,
      JSON.stringify({ ...sitting, updatedAtMs: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearFullExamSitting(uid: string, examId: string): void {
  try {
    window.localStorage.removeItem(`${SITTING_STORAGE_PREFIX}${uid}.${examId}`);
  } catch {
    // Ignore
  }
}

export function computeFullExamComposite(
  exam: CatalogExam,
  sitting: FullExamSitting,
  attempts: AttemptRecord[]
): CompositeScoreSummary {
  const cfg = EXAM_CONFIGS[exam.examId];
  const partRows = exam.parts.map((part) => {
    const direct = sitting.results[part.id] || null;
    if (direct) {
      return {
        part,
        result: direct,
        nativeLabel: direct.headline || direct.scoreText,
      };
    }
    // Fallback to latest saved attempt if part was finished in this sitting or earlier
    const fallback = attempts.find((a) => a.testId === part.testId) || null;
    if (fallback) {
      const cls = classifyAttempt(fallback);
      return {
        part,
        result: {
          partId: part.id,
          testId: part.testId,
          code: part.code,
          sectionKey: part.sectionKey,
          scoreText: fallback.scoreText,
          headline: cls.nativeSectionLabel || fallback.scoreText,
          band: fallback.band,
          ratio: cls.ratio,
          durationSec: fallback.durationSec,
          completedAtMs: fallback.createdAtMs,
        },
        nativeLabel: cls.nativeSectionLabel || fallback.scoreText,
      };
    }
    return {
      part,
      result: null,
      nativeLabel: 'Not completed',
    };
  });

  const doneRows = partRows.filter((r) => r.result !== null);
  const totalDurationSec = doneRows.reduce((s, r) => s + (r.result?.durationSec || 0), 0);

  if (doneRows.length === 0) {
    return {
      headline: '—',
      scaleLabel: cfg.scaleName,
      subline: 'Complete at least one section to compute your exam score.',
      completedCount: 0,
      totalParts: exam.parts.length,
      totalDurationSec: 0,
      partRows,
    };
  }

  if (exam.examId === 'ielts') {
    // Group by sectionKey so Task 1 (1/3) + Task 2 (2/3) form a single Writing band
    const sectionBands: number[] = [];
    const writingRows = doneRows.filter((r) => r.part.sectionKey === 'writing');
    const otherRows = doneRows.filter((r) => r.part.sectionKey !== 'writing');
    for (const r of otherRows) {
      if (r.result) sectionBands.push(r.result.band);
    }
    if (writingRows.length > 0) {
      const t1 = writingRows.find((r) => r.part.weightTask === 'task1')?.result;
      const t2 = writingRows.find((r) => r.part.weightTask === 'task2')?.result;
      if (t1 && t2) {
        sectionBands.push(roundHalf(t1.band * (1 / 3) + t2.band * (2 / 3)));
      } else {
        const avgW =
          writingRows.reduce((s, r) => s + (r.result?.band || 0), 0) / writingRows.length;
        sectionBands.push(roundHalf(avgW));
      }
    }
    const overall = roundHalf(
      sectionBands.reduce((s, v) => s + v, 0) / Math.max(1, sectionBands.length)
    );
    return {
      headline: `Band ${overall.toFixed(1)}`,
      scaleLabel: 'IELTS Overall Band (0.0–9.0)',
      subline:
        doneRows.length === exam.parts.length
          ? `Full composite across all ${exam.parts.length} exam parts.`
          : `Provisional composite across ${doneRows.length} of ${exam.parts.length} completed parts.`,
      completedCount: doneRows.length,
      totalParts: exam.parts.length,
      totalDurationSec,
      partRows,
    };
  }

  if (exam.examId === 'sat') {
    const rwRow = doneRows.find((r) => r.part.sectionKey === 'rw');
    const mathRow = doneRows.find((r) => r.part.sectionKey === 'math');
    const rwScore = rwRow?.result ? roundTen(200 + Math.max(0, Math.min(1, rwRow.result.ratio)) * 600) : null;
    const mathScore = mathRow?.result
      ? roundTen(200 + Math.max(0, Math.min(1, mathRow.result.ratio)) * 600)
      : null;
    if (rwScore !== null && mathScore !== null) {
      const total = rwScore + mathScore;
      return {
        headline: `${total} / 1600`,
        scaleLabel: 'Digital SAT Composite (400–1600)',
        subline: `Reading & Writing ${rwScore} + Math ${mathScore}.`,
        completedCount: doneRows.length,
        totalParts: exam.parts.length,
        totalDurationSec,
        partRows,
      };
    }
    const single = rwScore ?? mathScore ?? 400;
    return {
      headline: `${single} / 800`,
      scaleLabel: 'Digital SAT Section Score',
      subline: 'Complete both Reading & Writing and Math for your 400–1600 composite.',
      completedCount: doneRows.length,
      totalParts: exam.parts.length,
      totalDurationSec,
      partRows,
    };
  }

  if (exam.examId === 'nec' || exam.examId === 'hsg') {
    // Weighted sum across sections on the 20.0 scale
    let earned = 0;
    let maxPossible = 0;
    for (const sec of cfg.sections) {
      const secRows = doneRows.filter((r) => r.part.sectionKey === sec.key);
      if (secRows.length > 0) {
        const avgRatio =
          secRows.reduce((s, r) => s + Math.max(0, Math.min(1, r.result?.ratio ?? 0)), 0) /
          secRows.length;
        earned += avgRatio * sec.maxScore;
        maxPossible += sec.maxScore;
      }
    }
    const scaled20 = maxPossible > 0 ? roundTenth((earned / maxPossible) * 20) : 0;
    return {
      headline: `${roundTenth(earned).toFixed(1)} / ${roundTenth(maxPossible).toFixed(1)} pts`,
      scaleLabel: `${cfg.short} Composite (20.0 Scale · Pace ${scaled20.toFixed(1)}/20.0)`,
      subline:
        doneRows.length === exam.parts.length
          ? `Full 20.0-point score across all ${exam.parts.length} sections.`
          : `Earned across ${doneRows.length} of ${exam.parts.length} sections.`,
      completedCount: doneRows.length,
      totalParts: exam.parts.length,
      totalDurationSec,
      partRows,
    };
  }

  // Olympic 30/4 (100-point scale)
  let earned = 0;
  let maxPossible = 0;
  for (const sec of cfg.sections) {
    const secRows = doneRows.filter((r) => r.part.sectionKey === sec.key);
    if (secRows.length > 0) {
      const avgRatio =
        secRows.reduce((s, r) => s + Math.max(0, Math.min(1, r.result?.ratio ?? 0)), 0) /
        secRows.length;
      earned += avgRatio * sec.maxScore;
      maxPossible += sec.maxScore;
    }
  }
  const scaled100 = maxPossible > 0 ? Math.round((earned / maxPossible) * 100) : 0;
  return {
    headline: `${Math.round(earned)} / ${Math.round(maxPossible)} pts`,
    scaleLabel: `Olympic 30/4 Score (Pace ${scaled100}/100)`,
    subline:
      doneRows.length === exam.parts.length
        ? `Complete score across all ${exam.parts.length} parts.`
        : `Earned across ${doneRows.length} of ${exam.parts.length} parts.`,
    completedCount: doneRows.length,
    totalParts: exam.parts.length,
    totalDurationSec,
    partRows,
  };
}
