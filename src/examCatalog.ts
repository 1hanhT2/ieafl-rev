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
import { collections, transcribed } from 'virtual:ieafl-practice-collections';
import cambridgeSpeakingWriting from './data/cambridgeSpeakingWriting.json';
import { camTests } from './fullPapers';
const { recentIeltsActuals, olympic2023Papers, necMockPapers, necMockPapers2, hsg2024Papers,
  dhbbMorePapers, addedHsgPapers, dtqgPapers } = collections;

export type PartCode = 'L' | 'R' | 'W' | 'S' | 'M' | 'LG';

export type CompletionStatusFilter = 'all' | 'not_started' | 'partial' | 'done';

export type ExamBranch = 'thpt' | 'thcs';
export type ExamBranchFilter = 'all' | ExamBranch;

export type ExamTier =
  | 'nec'
  | 'dtqg'
  | 'dhbb'
  | 'tinh_tp'
  | 'thcs_provincial'
  | 'thcs_district';
export type ExamTierFilter = 'all' | ExamTier;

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
  branch?: ExamBranch;
  tier?: ExamTier;
  tierLabel?: string;
  title: string;
  subtitle: string;
  sourceLabel: string;
  source?: string;
  tags?: string[];
  isFullLength: boolean;
  parts: CatalogExamPart[];
}

export interface CatalogFilterState {
  examId: 'all' | ExamId;
  branch?: ExamBranchFilter;
  tier?: ExamTierFilter;
  sectionCodes: PartCode[];
  status: CompletionStatusFilter;
  searchQuery?: string;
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

type UnnumberedCatalogExam = Omit<CatalogExam, 'number'>;

const builtinCatalogExams: UnnumberedCatalogExam[] = [
  ...camTests.map(({ book, test, id }): UnnumberedCatalogExam => ({
    id: `exam-${id}`, examId: 'ielts', isFullLength: true,
    title: `Cambridge IELTS ${book} · Academic Test ${test}`,
    sourceLabel: `Cambridge IELTS ${book}`,
    subtitle: '40 listening questions, three reading passages, both writing tasks and all three speaking parts.',
    parts: [
      makePart({ id: `${id}-l`, code: 'L', label: 'Listening · 4 parts', shortLabel: 'Listening',
        sectionKey: 'listening', workspaceTab: 'listening', testId: `${id}-l` }),
      makePart({ id: `${id}-r`, code: 'R', label: 'Academic Reading · 3 passages', shortLabel: 'Reading',
        sectionKey: 'reading', workspaceTab: 'reading', testId: `${id}-read` }),
      makePart({ id: `${id}-w`, code: 'W', label: 'Academic Writing · Tasks 1 and 2', shortLabel: 'Writing',
        sectionKey: 'writing', workspaceTab: 'writing', testId: `${id}-w` }),
      makePart({ id: `${id}-s`, code: 'S', label: 'Speaking · Parts 1–3', shortLabel: 'Speaking',
        sectionKey: 'speaking', workspaceTab: 'speaking', testId: `${id}-s` }),
    ],
  })),
  {
    id: 'exam-nec25-official', examId: 'hsg', branch: 'thpt', tier: 'nec', tierLabel: 'THPT · NEC',
    title: 'HSGQG 2024–2025',
    sourceLabel: 'NEC · HSGQG', isFullLength: true,
    subtitle: 'National paper with the original recording, 95 keyed questions, summary, essay and a Day 2 speaking topic draw.',
    tags: ['nec', 'national', 'hsgqg', '2025'],
    parts: [
      makePart({ id: 'nec25-official-l', code: 'L', label: 'Listening · 1–25', shortLabel: 'Listening',
        sectionKey: 'listening', workspaceTab: 'listening', testId: 'nec25-official-l' }),
      makePart({ id: 'nec25-official-lg', code: 'LG', label: 'Language in use · 26–45', shortLabel: 'Lexico',
        sectionKey: 'lexico', workspaceTab: 'reading', testId: 'nec25-official-lg' }),
      makePart({ id: 'nec25-official-read', code: 'R', label: 'Reading · 46–95', shortLabel: 'Reading',
        sectionKey: 'reading', workspaceTab: 'reading', testId: 'nec25-official-read' }),
      makePart({ id: 'nec25-official-w', code: 'W', label: 'Summary and essay',
        shortLabel: 'Writing', sectionKey: 'writing', workspaceTab: 'writing', testId: 'nec25-official-w' }),
      makePart({ id: 'nec25-official-s', code: 'S', label: 'Day 2 · Speaking topic draw',
        shortLabel: 'Speaking', sectionKey: 'speaking', workspaceTab: 'speaking',
        testId: 'nec25-official-s' }),
    ],
  },
  ...buildTranscribedHsgqgCatalogExams('nec'),
  {
    id: 'exam-nec18-official', examId: 'hsg', branch: 'thpt', tier: 'nec', tierLabel: 'THPT · NEC',
    title: 'HSGQG 2017–2018',
    sourceLabel: 'NEC · HSGQG', isFullLength: true,
    subtitle: 'Original recording, written paper and the official Day 2 speaking topic draw.',
    tags: ['nec', 'national', 'hsgqg', '2018'],
    parts: [
      makePart({ id: 'nec18-official-l', code: 'L', label: 'Listening · 1–25', shortLabel: 'Listening',
        sectionKey: 'listening', workspaceTab: 'listening', testId: 'nec18-official-l' }),
      makePart({ id: 'nec18-official-lg', code: 'LG', label: 'Language in use · 26–45', shortLabel: 'Lexico',
        sectionKey: 'lexico', workspaceTab: 'reading', testId: 'nec18-official-lg' }),
      makePart({ id: 'nec18-official-read', code: 'R', label: 'Reading · 46–95', shortLabel: 'Reading',
        sectionKey: 'reading', workspaceTab: 'reading', testId: 'nec18-official-read' }),
      makePart({ id: 'nec18-official-w', code: 'W', label: 'Summary, report and essay',
        shortLabel: 'Writing', sectionKey: 'writing', workspaceTab: 'writing', testId: 'nec18-official-w' }),
      makePart({ id: 'nec18-official-s', code: 'S', label: 'Day 2 · Speaking topic draw',
        shortLabel: 'Speaking', sectionKey: 'speaking', workspaceTab: 'speaking',
        testId: 'nec18-official-s' }),
    ],
  },
  {

    id: 'exam-sat-practice-01',
    examId: 'sat',
    title: 'Digital SAT Practice Test 1',
    subtitle: 'Full two-section Bluebook simulation covering Reading & Writing and Math (400–1600).',
    sourceLabel: 'Digital SAT',
    isFullLength: true,
    parts: [
      makePart({
        id: 'ex3-r',
        code: 'R',
        label: 'Reading & Writing · Modules 1 & 2',
        shortLabel: 'Reading & Writing',
        sectionKey: 'rw',
        workspaceTab: 'reading',
        testId: 'sat25-rwm1',
      }),
      makePart({
        id: 'ex3-m',
        code: 'M',
        label: 'Math · Modules 1 & 2',
        shortLabel: 'Math',
        sectionKey: 'math',
        workspaceTab: 'reading',
        testId: 'sat25-math1',
      }),
    ],
  },
  {
    id: 'exam-hsg-2025-01',
    examId: 'hsg',
    branch: 'thpt',
    tier: 'tinh_tp',
    tierLabel: 'THPT · Tỉnh/TP',
    title: 'HSG Tỉnh/TP · Writing & Speaking',
    subtitle: 'Bình Phước 2023–24 chart and essay tasks with a supplementary Round 2 speaking mock.',
    sourceLabel: 'HSG Tỉnh / TP',
    tags: ['thpt', 'regional', 'provincial', 'tinh_tp', 'hsg'],
    isFullLength: false,
    parts: [
      makePart({
        id: 'ex7-w',
        code: 'W',
        label: 'Bình Phước · Chart description & essay',
        shortLabel: 'Writing',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: 'hsg-bp24-w',
      }),
      makePart({
        id: 'ex7-s',
        code: 'S',
        label: 'Round 2 · Gifted Speaking (supplementary mock)',
        shortLabel: 'Speaking',
        sectionKey: 'speaking',
        workspaceTab: 'speaking',
        testId: 'hsg25-s1',
      }),
    ],
  },
  ...buildRecentIeltsCatalogExams(),
  ...buildNecMockCatalogExams(),

  ...buildDtqgCatalogExams(),
  ...buildTranscribedHsgqgCatalogExams('dtqg'),
  ...buildHsg2024CatalogExams(),
  ...buildDhbbMoreCatalogExams(),
  ...buildCambridgeSpeakingWritingCatalogExams(),
  ...buildOlympic2023CatalogExams(),

];

export const BUILTIN_CATALOG_EXAMS = builtinCatalogExams.map((exam, index) => ({
  ...exam,
  number: String(index + 1).padStart(2, '0'),
}));

function buildRecentIeltsCatalogExams(): UnnumberedCatalogExam[] {
  const rTests = recentIeltsActuals.readingTests;
  const lTests = recentIeltsActuals.listeningTests;
  const packs: UnnumberedCatalogExam[] = [];
  const packCount = 10;

  let rCursor = 0;
  let lCursor = 0;

  for (let i = 0; i < packCount; i++) {
    const packNum = i + 1;
    const isLast = i === packCount - 1;
    const rSlice = isLast ? rTests.slice(rCursor) : rTests.slice(rCursor, rCursor + 3);
    const lSlice = isLast ? lTests.slice(lCursor) : lTests.slice(lCursor, lCursor + 1);
    rCursor += rSlice.length;
    lCursor += lSlice.length;

    const parts: CatalogExamPart[] = [];
    lSlice.forEach((lt, li) => {
      parts.push(
        makePart({
          id: `ex-roat-${packNum}-l${li + 1}`,
          code: 'L',
          label: lSlice.length > 1 ? `Listening ${li + 1} · ${lt.title}` : `Listening · ${lt.title}`,
          shortLabel: lSlice.length > 1 ? `Listening ${li + 1}` : 'Listening',
          sectionKey: 'listening',
          workspaceTab: 'listening',
          testId: lt.id,
        })
      );
    });
    rSlice.forEach((rt, ri) => {
      parts.push(
        makePart({
          id: `ex-roat-${packNum}-r${ri + 1}`,
          code: 'R',
          label: `Reading Passage ${ri + 1} · ${rt.title}`,
          shortLabel: `Passage ${ri + 1}`,
          sectionKey: 'reading',
          workspaceTab: 'reading',
          testId: rt.id,
        })
      );
    });

    const topicsSummary = [...lSlice.map((t) => t.title), ...rSlice.map((t) => t.title)].join(' · ');
    packs.push({
      id: `exam-ielts-actual-${String(packNum).padStart(2, '0')}`,
      examId: 'ielts',
      title: `IELTS Actual Practice Set ${String(packNum).padStart(2, '0')}`,
      subtitle: `Recent Online Actual Tests (${lSlice.length} Listening, ${rSlice.length} Reading): ${topicsSummary}`,
      sourceLabel: 'IELTS Actual Tests',
      isFullLength: false,
      parts,
    });
  }

  return packs;
}

function buildNecMockCatalogExams(): UnnumberedCatalogExam[] {
  return [...necMockPapers.papers, ...necMockPapers2.papers].map((p) => {
    const pad = String(p.paperNum).padStart(2, '0');
    const listening = LISTENING_TESTS.find(t => t.id === `nec-road-${pad}-l`);
    return {
      id: `exam-nec-road-${pad}`,
      examId: 'hsg',
      branch: 'thpt',
      tier: 'nec',
      tierLabel: 'THPT · NEC',
      title: `Road to NEC · Practice Test ${pad}`,
      subtitle: listening
        ? 'Full Day 1 mock: four listening recordings, lexico-grammar, reading, summary and essay.'
        : 'Written mock: lexico-grammar, reading, summary and essay.',
      sourceLabel: 'Road to NEC',
      tags: ['thpt', 'national', 'nec', 'hsgqg'],
      isFullLength: Boolean(listening),
      parts: [
        ...(listening ? [makePart({
          id: `ex-nec-${pad}-l`, code: 'L', label: 'Part A · Listening (25 items)',
          shortLabel: 'Part A Listening', sectionKey: 'listening', workspaceTab: 'listening',
          testId: listening.id,
        })] : []),
        makePart({
          id: `ex-nec-${pad}-lg`,
          code: 'LG',
          label: 'Part B · Lexico-Grammar (20 items)',
          shortLabel: 'Part B Lexico',
          sectionKey: 'lexico',
          workspaceTab: 'reading',
          testId: p.lexicoId,
        }),
        makePart({
          id: `ex-nec-${pad}-r`,
          code: 'R',
          label: 'Part C · Full Reading Paper (50 items)',
          shortLabel: 'Part C Reading',
          sectionKey: 'reading',
          workspaceTab: 'reading',
          testId: p.readingId,
        }),
        makePart({
          id: `ex-nec-${pad}-w`,
          code: 'W',
          label: 'Part D · Summary & Academic Essay',
          shortLabel: 'Part D Writing',
          sectionKey: 'writing',
          workspaceTab: 'writing',
          testId: p.writingId,
        }),
      ],
    };
  });
}

function buildOlympic2023CatalogExams(): UnnumberedCatalogExam[] {
  return olympic2023Papers.papers.map((p) => {
    const pad = String(p.paperNum).padStart(2, '0');
    return {
      id: `exam-oly304-2023-${pad}`,
      examId: 'olympic304',
      title: `Olympic 30/4 2023 · Practice Paper ${pad}`,
      subtitle: 'Full 100-point C2 paper: Part I MCQ (40), Part II Cloze & Word Form (40), Part III Reading & Gapped Text (20), and Part IV Transformations.',
      sourceLabel: 'Olympic 30/4 · 2023',
      isFullLength: true,
      parts: [
        makePart({
          id: `ex-oly23-${pad}-mcq`,
          code: 'LG',
          label: 'Part I · MCQ Lexico-Grammar (40)',
          shortLabel: 'Part I MCQ',
          sectionKey: 'mcq',
          workspaceTab: 'reading',
          testId: p.mcqId,
        }),
        makePart({
          id: `ex-oly23-${pad}-cloze`,
          code: 'LG',
          label: 'Part II · Cloze & Word Form (40)',
          shortLabel: 'Part II Cloze',
          sectionKey: 'cloze',
          workspaceTab: 'reading',
          testId: p.clozeId,
        }),
        makePart({
          id: `ex-oly23-${pad}-r`,
          code: 'R',
          label: 'Part III · Reading & Gapped Text (20)',
          shortLabel: 'Part III Reading',
          sectionKey: 'reading',
          workspaceTab: 'reading',
          testId: p.readId,
        }),
        makePart({
          id: `ex-oly23-${pad}-w`,
          code: 'W',
          label: 'Part IV · Sentence Transformation',
          shortLabel: 'Transform',
          sectionKey: 'transform',
          workspaceTab: 'writing',
          testId: p.transformId,
        }),
      ],
    };
  });
}


function buildHsg2024CatalogExams(): UnnumberedCatalogExam[] {
  return hsg2024Papers.papers
    .filter((paper) => paper.paperNum !== 3)
    .map((paper) => {
      const pad = String(paper.paperNum).padStart(2, '0');
      const listeningId = (paper as { listeningId?: string }).listeningId;
      const parts: CatalogExamPart[] = [];
      if (listeningId) {
        parts.push(
          makePart({
            id: `ex-hsg24-${pad}-l`,
            code: 'L',
            label: 'Part A · Listening (4 Parts · Full Audio)',
            shortLabel: 'Listening',
            sectionKey: 'listening',
            workspaceTab: 'listening',
            testId: listeningId,
          })
        );
      }
      parts.push(
        makePart({
          id: `ex-hsg24-${pad}-lg`,
          code: 'LG',
          label: 'Lexico-Grammar',
          shortLabel: 'Lexico',
          sectionKey: 'lexico',
          workspaceTab: 'reading',
          testId: paper.lexicoId,
        }),
        makePart({
          id: `ex-hsg24-${pad}-r`,
          code: 'R',
          label: 'Reading',
          shortLabel: 'Reading',
          sectionKey: 'reading',
          workspaceTab: 'reading',
          testId: paper.readingId,
        }),
        makePart({
          id: `ex-hsg24-${pad}-w`,
          code: 'W',
          label: 'Writing',
          shortLabel: 'Writing',
          sectionKey: 'writing',
          workspaceTab: 'writing',
          testId: paper.writingId,
        })
      );
      return {
        id: `exam-hsg24-${pad}`,
        examId: 'hsg',
        branch: 'thpt',
        tier: 'dhbb',
        tierLabel: 'THPT · DHBB',
        title: `DHBB 2024 · ${paper.school}`,
        subtitle: listeningId
          ? 'Full DHBB paper with stitched Listening audio, Lexico-Grammar, Reading, and Writing.'
          : 'Lexico-Grammar, Reading, and Writing',
        sourceLabel: 'DHBB 2024',
        tags: ['thpt', 'regional', 'dhbb', 'hsg'],
        isFullLength: Boolean(listeningId),
        parts,
      };
    });
}

function buildDhbbMoreCatalogExams(): UnnumberedCatalogExam[] {
  return [...addedHsgPapers.papers, ...dhbbMorePapers.papers].map((paper) => {
    const pad = String(paper.paperNum).padStart(2, '0');
    const yr = paper.year || 2024;
    const parts: CatalogExamPart[] = [];
    if (paper.listeningId) {
      parts.push(
        makePart({
          id: `ex-dhbb-${pad}-l`,
          code: 'L',
          label: 'Part A · Listening (4 Parts · Full Audio)',
          shortLabel: 'Listening',
          sectionKey: 'listening',
          workspaceTab: 'listening',
          testId: paper.listeningId,
        })
      );
    }
    parts.push(
      makePart({
        id: `ex-dhbb-${pad}-lg`,
        code: 'LG',
        label: 'Part B · Lexico-Grammar',
        shortLabel: 'Lexico',
        sectionKey: 'lexico',
        workspaceTab: 'reading',
        testId: paper.lexicoId,
      }),
      makePart({
        id: `ex-dhbb-${pad}-r`,
        code: 'R',
        label: 'Part C · Reading',
        shortLabel: 'Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: paper.readingId,
      }),
      makePart({
        id: `ex-dhbb-${pad}-w`,
        code: 'W',
        label: 'Part D · Writing',
        shortLabel: 'Writing',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: paper.writingId,
      })
    );
    return {
      id: `exam-dhbb-${yr}-${pad}`,
      examId: 'hsg',
      branch: 'thpt',
      tier: 'dhbb',
      tierLabel: 'THPT · DHBB',
      title: `DHBB ${yr} · ${paper.school}`,
      subtitle: paper.listeningId
        ? 'Full DHBB paper with stitched Listening audio, Lexico-Grammar, Reading, and Writing.'
        : 'DHBB paper covering Lexico-Grammar, Reading, and Writing.',
      sourceLabel: `DHBB ${yr}`,
      tags: ['thpt', 'regional', 'dhbb', 'hsg', String(yr)],
      isFullLength: Boolean(paper.listeningId),
      parts,
    };
  });
}

function buildDtqgCatalogExams(): UnnumberedCatalogExam[] {
  return dtqgPapers.papers.map((paper) => {
    const pad = String(paper.paperNum).padStart(2, '0');
    const yr = paper.year || 2026;
    const parts: CatalogExamPart[] = [];
    if (paper.listeningId) {
      parts.push(
        makePart({
          id: `ex-dtqg-${pad}-l`,
          code: 'L',
          label: 'Section I · Listening (Full Audio)',
          shortLabel: 'Listening',
          sectionKey: 'listening',
          workspaceTab: 'listening',
          testId: paper.listeningId,
        })
      );
    }
    parts.push(
      makePart({
        id: `ex-dtqg-${pad}-lg`,
        code: 'LG',
        label: 'Section II · Lexico-Grammar & Language in Use',
        shortLabel: 'Lexico',
        sectionKey: 'lexico',
        workspaceTab: 'reading',
        testId: paper.lexicoId,
      }),
      makePart({
        id: `ex-dtqg-${pad}-r`,
        code: 'R',
        label: 'Section III · Reading',
        shortLabel: 'Reading',
        sectionKey: 'reading',
        workspaceTab: 'reading',
        testId: paper.readingId,
      }),
      makePart({
        id: `ex-dtqg-${pad}-w`,
        code: 'W',
        label: 'Section IV · Writing',
        shortLabel: 'Writing',
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: paper.writingId,
      })
    );
    return {
      id: `exam-dtqg-${yr}-${pad}`,
      examId: 'hsg',
      branch: 'thpt',
      tier: 'dtqg',
      tierLabel: 'THPT · ĐTQG',
      title: `Lập ĐTQG ${yr} · ${paper.school}`,
      subtitle: paper.listeningId
        ? 'National Team Selection paper with full Listening audio, Language in Use, Reading, and Writing.'
        : 'National Team Selection written paper covering Language in Use, Reading, and Writing.',
      sourceLabel: `Lập ĐTQG ${yr}`,
      tags: ['thpt', 'dtqg', 'đtqg', 'team-selection', 'hsg', 'nec', String(yr)],
      isFullLength: Boolean(paper.listeningId),
      parts,
    };
  });
}

function buildCambridgeSpeakingWritingCatalogExams(): UnnumberedCatalogExam[] {
  const pairs = cambridgeSpeakingWriting.pairs.filter(pair =>
    !camTests.some(p => p.book === pair.book && p.test === pair.test));
  const books = new Set(pairs.map((pair) => pair.book));

  return [...books].map((book) => ({
    id: `exam-cam${book}-ws`,
    examId: 'ielts',
    title: `Cambridge IELTS ${book} — Writing & Speaking`,
    subtitle: 'Writing Task 2 and Speaking for Tests 1 and 2',
    sourceLabel: `Cambridge IELTS ${book}`,
    isFullLength: false,
    parts: pairs.filter((pair) => pair.book === book).flatMap((pair) => [
      makePart({
        id: `ex-cam${book}-t${pair.test}-w2`,
        code: 'W',
        label: `Test ${pair.test} Writing Task 2`,
        shortLabel: `Test ${pair.test} Writing`,
        sectionKey: 'writing',
        workspaceTab: 'writing',
        testId: pair.writingId,
        weightTask: 'task2',
      }),
      makePart({
        id: `ex-cam${book}-t${pair.test}-s`,
        code: 'S',
        label: `Test ${pair.test} Speaking`,
        shortLabel: `Test ${pair.test} Speaking`,
        sectionKey: 'speaking',
        workspaceTab: 'speaking',
        testId: pair.speakingId,
      }),
    ]),
  }));
}

function buildTranscribedHsgqgCatalogExams(tierFilter?: string): UnnumberedCatalogExam[] {
  const SUPERSEDED_TRANSCRIBED_IDS = new Set([
    'hsgqg-2017-18',
    'hsgqg-2024-25',
    'selection-2025-26-an-giang',
  ]);
  return transcribed
    .filter(({ paper }) => !SUPERSEDED_TRANSCRIBED_IDS.has(paper.paperId) && (!tierFilter || paper.tier === tierFilter))
    .map(({ paper }) => {
      const parts: CatalogExamPart[] = [];
      if (paper.listeningId) {
        parts.push(
          makePart({
            id: `${paper.paperId}-part-l`,
            code: 'L',
            label: 'Section I · Listening (Full Audio)',
            shortLabel: 'Listening',
            sectionKey: 'listening',
            workspaceTab: 'listening',
            testId: paper.listeningId,
          })
        );
      }
      if (paper.lexicoId) {
        parts.push(
          makePart({
            id: `${paper.paperId}-part-lg`,
            code: 'LG',
            label: 'Section II · Lexico-Grammar',
            shortLabel: 'Lexico',
            sectionKey: 'lexico',
            workspaceTab: 'reading',
            testId: paper.lexicoId,
          })
        );
      }
      if (paper.readingId) {
        parts.push(
          makePart({
            id: `${paper.paperId}-part-r`,
            code: 'R',
            label: 'Section III · Reading',
            shortLabel: 'Reading',
            sectionKey: 'reading',
            workspaceTab: 'reading',
            testId: paper.readingId,
          })
        );
      }
      if (paper.writingId) {
        parts.push(
          makePart({
            id: `${paper.paperId}-part-w`,
            code: 'W',
            label: 'Section IV · Writing',
            shortLabel: 'Writing',
            sectionKey: 'writing',
            workspaceTab: 'writing',
            testId: paper.writingId,
          })
        );
      }
      if (SPEAKING_TESTS.some((s) => s.id === `${paper.paperId}-s`)) {
        parts.push(
          makePart({
            id: `${paper.paperId}-part-s`,
            code: 'S',
            label: 'Day 2 · Speaking topic draw',
            shortLabel: 'Speaking',
            sectionKey: 'speaking',
            workspaceTab: 'speaking',
            testId: `${paper.paperId}-s`,
          })
        );
      }
      return {
        id: `exam-${paper.paperId}`,
        examId: 'hsg',
        branch: 'thpt',
        tier: paper.tier,
        tierLabel: paper.tierLabel,
        title: paper.title,
        subtitle: paper.listeningId
          ? `Full paper with Listening audio and transcribed sections from ${paper.title}.`
          : `Transcribed sections from ${paper.title}.`,
        sourceLabel: paper.tier === 'nec' ? `HSGQG ${paper.yearLabel}` : paper.yearLabel,
        tags: ['thpt', paper.tier, 'hsg', paper.yearLabel],
        isFullLength: Boolean(paper.listeningId),
        parts,
      };
    });
}

export function getCatalogExams(testBank: CustomTestRecord[]): CatalogExam[] {
  const exams: CatalogExam[] = BUILTIN_CATALOG_EXAMS.map((exam) => ({ ...exam, number: Number(exam.number) }));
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
        testId: ct.id,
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
  const query = filter.searchQuery?.trim().toLowerCase();
  return completions.filter((item) => {
    if (filter.examId !== 'all' && item.exam.examId !== filter.examId) {
      return false;
    }
    if (filter.examId === 'hsg') {
      if (filter.branch && filter.branch !== 'all' && item.exam.branch !== filter.branch) {
        return false;
      }
      if (filter.tier && filter.tier !== 'all' && item.exam.tier !== filter.tier) {
        return false;
      }
    }
    if (query) {
      const { title, subtitle, sourceLabel, source, examId, branch, tier, tierLabel, tags, parts } = item.exam;
      const fields = [
        title, subtitle, sourceLabel, source, examId, branch, tier, tierLabel, ...(tags ?? []),
        ...parts.flatMap((part) => [part.topicTitle, part.label, part.shortLabel]),
      ];
      if (!fields.some((field) => field?.toLowerCase().includes(query))) return false;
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

export function computeCompositeScoreSummary(
  exam: Pick<CatalogExam, 'examId' | 'parts'>,
  sitting: FullExamSitting | null | undefined,
  attempts: AttemptRecord[]
): CompositeScoreSummary {
  const cfg = EXAM_CONFIGS[exam.examId];
  const partRows = exam.parts.map((part) => {
    const direct = sitting?.results[part.id] ?? null;
    if (direct) {
      return {
        part,
        result: direct,
        nativeLabel: direct.headline || direct.scoreText,
      };
    }
    const fallback = sitting ? null : attempts.find((a) => a.testId === part.testId);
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

  if (exam.examId === 'hsg') {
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

  if (exam.examId === 'chuyen_anh') {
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
    const scaled10 = maxPossible > 0 ? roundTenth((earned / maxPossible) * 10) : 0;
    return {
      headline: `${roundTenth(earned).toFixed(1)} / ${roundTenth(maxPossible).toFixed(1)} pts`,
      scaleLabel: `${cfg.short} Composite (10.0 Scale · Pace ${scaled10.toFixed(1)}/10.0)`,
      subline:
        doneRows.length === exam.parts.length
          ? `Full 10.0-point score across all ${exam.parts.length} sections.`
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

export const computeFullExamComposite = computeCompositeScoreSummary;
