import type {
  ListeningQuestion,
  ListeningSectionBlock,
  ListeningTest,
  ReadingTest,
  WritingPrompt,
  WritingTaskBlock,
} from './workspaceData';
import type { ExamSectionBlock, ErrorCorrectionKey, ErrorCorrectionSection, WordFormPassageItem, WordFormPassageSection } from './examTemplates';
import type { ExamTier } from './examCatalog';
import type { TextNativeListeningPart } from './textNativeListening';
import { HSGQG_WRITING_VISUALS } from './data/hsgqgWritingVisuals';

const AUDIO_URL_ALIASES: Record<string, string> = {
  'hsgqg-2017-18': '/audio/nec18-official.m4a',
  'hsgqg-2024-25': '/audio/nec25-official.m4a',
  'selection-2025-26-an-giang': '/audio/dtqg26-an-giang.m4a',
};

export interface RawTranscribedPaper {
  id: string;
  kind?: string;
  examId?: string;
  tier?: string;
  source?: string;
  title: string;
  sections?: Array<Record<string, unknown>>;
}

function normalizeTier(rawTier?: string, id?: string): { tier: ExamTier; tierLabel: string } {
  const t = String(rawTier || id || '').toLowerCase();
  if (t.includes('quoc_gia') || t.includes('national') || t === 'nec' || t.startsWith('hsgqg')) {
    return { tier: 'nec', tierLabel: 'THPT · NEC' };
  }
  if (t.includes('dtqg') || t.includes('ldtqg') || t.includes('team') || t.includes('selection')) {
    return { tier: 'dtqg', tierLabel: 'THPT · ĐTQG' };
  }
  if (t.includes('dhbb') || t.includes('regional')) {
    return { tier: 'dhbb', tierLabel: 'THPT · DHBB' };
  }
  return { tier: 'tinh_tp', tierLabel: 'THPT · Tỉnh/TP' };
}

function classifySection(sec: Record<string, unknown>): 'listening' | 'lexico' | 'reading' | 'writing' | 'speaking' {
  const id = String(sec.id || '').toLowerCase();
  const title = String(sec.title || '').toLowerCase();
  if (
    id.includes('lexico') ||
    id.includes('language') ||
    id.includes('wordform') ||
    id.includes('word-form') ||
    id.includes('error') ||
    sec.template === 'mcq-sheet' ||
    sec.template === 'word-form-sentences' ||
    sec.template === 'word-form-passage' ||
    sec.template === 'error-correction'
  ) {
    return 'lexico';
  }
  if (id.includes('listening') || title.includes('listening')) return 'listening';
  if ((id.includes('reading') || title.includes('reading')) &&
      !id.includes('language-use') && !id.includes('wordform') && !id.includes('word-form') &&
      !id.includes('error-correction')) return 'reading';
  if (id.includes('reading') || title.includes('reading')) return 'reading';
  if (id.includes('writing') || title.includes('writing')) return 'writing';
  if (id.includes('speaking') || title.includes('speaking')) return 'speaking';
  return 'reading';
}

function isRubricParagraph(p: { label?: string; text?: string }): boolean {
  const label = String(p?.label || '').trim();
  const text = String(p?.text || '').trim();
  return /official\s+answer[\s-]*key\s+rubric/i.test(label) || /^official\s+answer[\s-]*key\s+rubric\b/i.test(text);
}

function stripPromptPrefix(text: string): string {
  return text
    .replace(/^(?:[IVX]+\.\s*)?WRITING\s*[·.]\s*Part\s*\d+\.?\s*/i, '')
    .replace(/^Part\s*\d+\.\s*/i, '')
    .trim();
}

function stripRubricTail(text: string): string {
  return text
    .replace(/\s*Official\s+answer[\s-]*key\s+rubric[\s\S]*$/i, '')
    .trim();
}

function splitCombinedWritingSection(
  paper: RawTranscribedPaper,
  sec: Record<string, unknown>
): WritingTaskBlock[] | null {
  const title = String(sec.title || '').trim();
  const rawInstructions = stripRubricTail(String(sec.instructions || '').trim());
  const isCombined =
    sec.id === 'hsgqg-2023-24-writing' ||
    (/parts\s*1\s*[–-]\s*3/i.test(title) && /Part\s*1\./i.test(rawInstructions) && /Part\s*2\./i.test(rawInstructions) && /Part\s*3\./i.test(rawInstructions));
  if (!isCombined) return null;

  const partsMatch = rawInstructions.match(
    /Part\s*1\.\s*([\s\S]*?)\s*Part\s*2\.\s*([\s\S]*?)\s*Part\s*3\.\s*([\s\S]*)/i
  );
  if (!partsMatch) return null;

  const rawParas = Array.isArray(sec.paragraphs)
    ? (sec.paragraphs as Array<{ label?: string; text?: string }>).filter((p) => !isRubricParagraph(p))
    : [];
  const p1Source = rawParas
    .filter((p) => /part\s*1|source\s*passage/i.test(String(p.label || '')))
    .map((p) => String(p.text || '').trim())
    .filter(Boolean)
    .join('\n\n');

  const part2Visuals = HSGQG_WRITING_VISUALS[`${paper.id}:2`];

  const tasks: WritingTaskBlock[] = [
    {
      id: `${paper.id}-w-1`,
      shortLabel: 'Writing · Part 1',
      title: 'IV. Writing · Part 1 · Summary',
      task: 'task1',
      minWords: 120,
      prompt: stripPromptPrefix(partsMatch[1]),
      ...(p1Source ? { sourcePassage: p1Source } : {}),
    },
    {
      id: `${paper.id}-w-2`,
      shortLabel: 'Writing · Part 2',
      title: 'IV. Writing · Part 2 · Visual Report',
      task: 'task1',
      minWords: 150,
      prompt: stripPromptPrefix(partsMatch[2]),
      ...(part2Visuals?.charts ? { charts: part2Visuals.charts } : {}),
      ...(part2Visuals?.tables ? { tables: part2Visuals.tables } : {}),
    },
    {
      id: `${paper.id}-w-3`,
      shortLabel: 'Writing · Part 3',
      title: 'IV. Writing · Part 3 · Essay',
      task: 'task2',
      minWords: /350\s*words/i.test(partsMatch[3]) ? 350 : 300,
      prompt: stripPromptPrefix(partsMatch[3]),
    },
  ];
  return tasks;
}

function extractWritingTasks(paper: RawTranscribedPaper, writingSecs: Array<Record<string, unknown>>): WritingTaskBlock[] {
  const out: WritingTaskBlock[] = [];
  writingSecs.forEach((sec, idx) => {
    const combined = splitCombinedWritingSection(paper, sec);
    if (combined) {
      out.push(...combined);
      return;
    }

    const title = String(sec.title || `Task ${idx + 1}`).trim();
    const shortLabel = String(sec.shortLabel || `Task ${idx + 1}`).trim();
    const rawInstructions = stripPromptPrefix(stripRubricTail(String(sec.instructions || '').trim()));
    const rawPassageTitle = String(sec.passageTitle || '').trim();
    const passageTitle = /^(?:extract|essay\s*topic)$/i.test(rawPassageTitle) ? '' : rawPassageTitle;
    const filteredParas = Array.isArray(sec.paragraphs)
      ? (sec.paragraphs as Array<{ label?: string; text?: string }>).filter((p) => !isRubricParagraph(p))
      : [];
    const paragraphs = filteredParas
      .map((p) => String(p.text || '').trim())
      .filter(Boolean)
      .join('\n\n');

    const partMatch = /part\s*(\d+)/i.exec(title) || /part\s*(\d+)/i.exec(shortLabel);
    const partNum = partMatch ? Number(partMatch[1]) : idx + 1;
    const visuals = HSGQG_WRITING_VISUALS[`${paper.id}:${partNum}`];
    const isEssay = /essay/i.test(`${title} ${String(sec.id || '')}`);
    const isVisualReport = Boolean(visuals) || /chart|table|report|graph|diagram/i.test(`${title} ${String(sec.id || '')}`);

    let prompt = rawInstructions || title;
    let sourcePassage: string | undefined;

    if (isEssay) {
      // Keep essay topics in `prompt`, never in `sourcePassage`
      if (paragraphs) {
        const cleanedLead = prompt.replace(/:\s*$/, '');
        prompt = `${cleanedLead}\n\n${paragraphs}`;
      }
    } else if (isVisualReport && visuals) {
      // Attach structured charts/tables and omit prose chart dumps
      sourcePassage = undefined;
    } else if (paragraphs) {
      sourcePassage = [passageTitle, paragraphs].filter(Boolean).join('\n\n');
    } else if (/read the following extract|summari[sz]e|use your own words/i.test(rawInstructions)) {
      const splitMatch = rawInstructions.match(
        /^([\s\S]*?\b(?:between\s+\d+\s+and\s+\d+|at\s+least\s+\d+|about\s+\d+|no\s+more\s+than\s+\d+)\s+words(?:\s+long)?[.!?])\s+([\s\S]{150,})$/i
      );
      if (splitMatch && splitMatch[1].trim().length >= 25) {
        prompt = splitMatch[1].trim();
        sourcePassage = [passageTitle, splitMatch[2].trim()].filter(Boolean).join('\n\n');
      }
    }

    if (prompt.length < 25) {
      prompt = [title, prompt].filter(Boolean).join(' — ');
    }

    const minWords = isEssay ? (/350\s*words/i.test(prompt) ? 350 : 300) : isVisualReport ? 150 : 120;
    out.push({
      id: `${paper.id}-w-${out.length + 1}`,
      shortLabel,
      title,
      task: isEssay ? 'task2' : 'task1',
      minWords,
      prompt,
      ...(sourcePassage ? { sourcePassage } : {}),
      ...(visuals?.charts ? { charts: visuals.charts } : {}),
      ...(visuals?.tables ? { tables: visuals.tables } : {}),
    });
  });
  return out;
}

function normalizeAnswers(answer: unknown, acceptedAnswers?: unknown): string[] {
  const list: string[] = [];
  const push = (v: unknown) => {
    const s = String(v ?? '').trim();
    if (s && !list.some((x) => x.toLowerCase() === s.toLowerCase())) list.push(s);
  };
  push(answer);
  if (Array.isArray(acceptedAnswers)) acceptedAnswers.forEach(push);
  return list;
}

function normalizeTfngAnswers(answer: unknown, acceptedAnswers?: unknown): string[] {
  const base = normalizeAnswers(answer, acceptedAnswers);
  if (!base.length) return [];
  const out: string[] = [];
  const push = (s: string) => {
    if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
  };
  for (const a of base) {
    const u = a.toUpperCase();
    if (u === 'T' || u === 'TRUE') {
      push('T');
      push('True');
    } else if (u === 'F' || u === 'FALSE') {
      push('F');
      push('False');
    } else if (u === 'NG' || u === 'NOT GIVEN') {
      push('NG');
      push('Not Given');
    } else {
      push(a);
    }
  }
  return out;
}

function parseMcOption(opt: string, index: number): [string, string] {
  const trimmed = String(opt ?? '').trim();
  const m = /^([A-J])[.)]\s*(.*)$/.exec(trimmed);
  if (m) return [m[1], m[2].trim()];
  return [String.fromCharCode(65 + index), trimmed];
}

function formatRange(nums: number[]): string {
  if (!nums.length) return '';
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return min === max ? `Question ${min}` : `Questions ${min}–${max}`;
}

function convertListeningSection(
  paperId: string,
  sec: Record<string, unknown>,
  idx: number
): ListeningSectionBlock {
  const secId = `${paperId}-l-p${idx + 1}`;
  const title = String(sec.title || `Part ${idx + 1}`).trim();
  const shortLabel = String(sec.shortLabel || `Part ${idx + 1}`).trim();
  const instructions = String(sec.instructions || '').trim();
  const template = String(sec.template || '');

  if (template === 'inline-cloze') {
    const rawItems = Array.isArray(sec.items) ? (sec.items as Array<Record<string, unknown>>) : [];
    const idToNum = new Map<string, number>();
    const questions: ListeningQuestion[] = rawItems.map((it, i) => {
      const num = Number(it.num ?? i + 1);
      const itemId = String(it.id ?? `q${num}`);
      idToNum.set(itemId, num);
      return {
        id: `${secId}-${itemId}`,
        num,
        type: 'completion',
        prompt: `Blank ${num}`,
        answers: normalizeAnswers(it.answer, it.acceptedAnswers),
        explanation: String(it.explanation || '').trim(),
      };
    });

    const passageParagraphs = Array.isArray(sec.passageParagraphs)
      ? (sec.passageParagraphs as string[])
      : [];
    const noteItems = passageParagraphs
      .map((p) =>
        String(p ?? '')
          .replace(/\{\{([^}]+)\}\}/g, (match, rawKey: string) => {
            const key = rawKey.trim();
            if (idToNum.has(key)) return `{{${idToNum.get(key)}}}`;
            if (/^\d+$/.test(key)) return `{{${key}}}`;
            return match;
          })
          .trim()
      )
      .filter(Boolean)
      .map((text) => ({ text }));

    const textNative: TextNativeListeningPart = {
      part: idx + 1,
      title,
      blocks: [
        {
          kind: 'notes',
          instructions,
          title: String(sec.passageTitle || title).trim(),
          groups: [{ items: noteItems }],
        },
      ],
    };

    return {
      id: secId,
      shortLabel,
      title,
      instructions,
      cues: [],
      questions,
      textNative,
    };
  }

  if (template === 'multiple-matching') {
    const rawSections = Array.isArray(sec.sections) ? (sec.sections as Array<Record<string, unknown>>) : [];
    const rawStatements = Array.isArray(sec.statements) ? (sec.statements as Array<Record<string, unknown>>) : [];

    const boxOptions: Array<[string, string]> = rawSections.map((s, i) => [
      String(s.letter || String.fromCharCode(65 + i)).trim(),
      String(s.text || '').trim(),
    ]);
    const options = boxOptions.map(([letter, text]) => (text ? `${letter}. ${text}` : letter));

    const items = rawStatements.map((st, i) => ({
      num: Number(st.num ?? i + 1),
      label: String(st.statement || st.prompt || '').trim(),
    }));

    const questions: ListeningQuestion[] = rawStatements.map((st, i) => {
      const num = Number(st.num ?? i + 1);
      const qid = String(st.id ?? `q${num}`);
      return {
        id: `${secId}-${qid}`,
        num,
        type: 'mc',
        prompt: String(st.statement || st.prompt || '').trim(),
        options,
        answers: normalizeAnswers(st.answer, st.acceptedAnswers),
        explanation: String(st.explanation || '').trim(),
      };
    });

    const textNative: TextNativeListeningPart = {
      part: idx + 1,
      title,
      blocks: [
        {
          kind: 'match',
          range: formatRange(items.map((it) => it.num)),
          instructions,
          boxTitle: String(sec.passageTitle || 'Options').trim(),
          boxOptions,
          items,
        },
      ],
    };

    return {
      id: secId,
      shortLabel,
      title,
      instructions,
      cues: [],
      questions,
      textNative,
    };
  }

  // reading-split (or fallback)
  const rawQuestions = Array.isArray(sec.questions) ? (sec.questions as Array<Record<string, unknown>>) : [];
  const allTfng = rawQuestions.length > 0 && rawQuestions.every((q) => q.type === 'tfng');
  const allMc =
    rawQuestions.length > 0 &&
    rawQuestions.every((q) => q.type === 'mc' && Array.isArray(q.options) && q.options.length >= 2);

  if (allTfng) {
    const includeNg =
      /not given/i.test(instructions) ||
      rawQuestions.some((q) => /\b(ng|not given)\b/i.test(String(q.answer ?? '')));
    const boxOptions: Array<[string, string]> = [
      ['T', 'True'],
      ['F', 'False'],
      ...(includeNg ? ([['NG', 'Not Given']] as Array<[string, string]>) : []),
    ];
    const options = boxOptions.map(([letter]) => letter);
    const items = rawQuestions.map((q, i) => ({
      num: Number(q.num ?? i + 1),
      label: String(q.prompt || '').trim(),
    }));
    const questions: ListeningQuestion[] = rawQuestions.map((q, i) => {
      const num = Number(q.num ?? i + 1);
      const qid = String(q.id ?? `q${num}`);
      return {
        id: `${secId}-${qid}`,
        num,
        type: 'mc',
        prompt: String(q.prompt || '').trim(),
        options,
        answers: normalizeTfngAnswers(q.answer, q.acceptedAnswers),
        explanation: String(q.explanation || '').trim(),
      };
    });
    const textNative: TextNativeListeningPart = {
      part: idx + 1,
      title,
      blocks: [
        {
          kind: 'match',
          range: formatRange(items.map((it) => it.num)),
          instructions,
          boxTitle: 'Decision',
          boxOptions,
          items,
        },
      ],
    };
    return {
      id: secId,
      shortLabel,
      title,
      instructions,
      cues: [],
      questions,
      textNative,
    };
  }

  if (allMc) {
    const items = rawQuestions.map((q, i) => {
      const opts = (q.options as string[]).map((opt, oi) => parseMcOption(opt, oi));
      return {
        num: Number(q.num ?? i + 1),
        prompt: String(q.prompt || '').trim(),
        options: opts,
      };
    });
    const questions: ListeningQuestion[] = rawQuestions.map((q, i) => {
      const num = Number(q.num ?? i + 1);
      const qid = String(q.id ?? `q${num}`);
      const opts = (q.options as string[]).map((o) => String(o ?? '').trim());
      return {
        id: `${secId}-${qid}`,
        num,
        type: 'mc',
        prompt: String(q.prompt || '').trim(),
        options: opts,
        answers: normalizeAnswers(q.answer, q.acceptedAnswers),
        explanation: String(q.explanation || '').trim(),
      };
    });
    const textNative: TextNativeListeningPart = {
      part: idx + 1,
      title,
      blocks: [
        {
          kind: 'mcq',
          range: formatRange(items.map((it) => it.num)),
          instructions,
          items,
        },
      ],
    };
    return {
      id: secId,
      shortLabel,
      title,
      instructions,
      cues: [],
      questions,
      textNative,
    };
  }

  // completion / short-answer fallback
  const paragraphsText = Array.isArray(sec.paragraphs)
    ? (sec.paragraphs as Array<{ text?: string }>)
        .map((p) => String(p?.text ?? '').trim())
        .filter(Boolean)
        .join('\n\n')
    : '';
  const combinedPassage = paragraphsText
    ? [String(sec.passageTitle || '').trim(), paragraphsText].filter(Boolean).join('\n\n')
    : '';
  const passage = combinedPassage.trim().length >= 80 ? combinedPassage : undefined;
  const questions: ListeningQuestion[] = rawQuestions.map((q, i) => {
    const num = Number(q.num ?? i + 1);
    const qid = String(q.id ?? `q${num}`);
    return {
      id: `${secId}-${qid}`,
      num,
      type: 'completion',
      prompt: String(q.prompt || `Question ${num}`).trim(),
      answers: normalizeAnswers(q.answer, q.acceptedAnswers),
      explanation: String(q.explanation || '').trim(),
    };
  });

  // Convert substantive passages containing `{{qN}}` / `{{N}}` blanks into textNative notes
  if (passage && questions.length > 0) {
    const validNums = new Set(questions.map((q) => q.num));
    const matched = new Set<number>();
    const transformed = passage.replace(/\{\{\s*q?(\d+)\s*\}\}/gi, (match, rawNum: string) => {
      const num = Number(rawNum);
      if (!Number.isFinite(num) || !validNums.has(num)) return match;
      matched.add(num);
      return `{{${num}}}`;
    });
    if (matched.size >= 2 || matched.size === questions.length) {
      const noteItems = transformed
        .split(/\n\s*\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((text) => ({ text }));
      const textNative: TextNativeListeningPart = {
        part: idx + 1,
        title,
        blocks: [
          {
            kind: 'notes',
            instructions,
            title: String(sec.passageTitle || shortLabel || title).trim(),
            groups: [{ items: noteItems }],
          },
        ],
      };
      return {
        id: secId,
        shortLabel,
        title,
        instructions,
        cues: [],
        questions,
        textNative,
      };
    }
  }

  return {
    id: secId,
    shortLabel,
    title,
    instructions,
    ...(passage ? { passage } : {}),
    cues: [],
    questions,
  };
}

export interface TranscribedHsgqgMeta {
  paperId: string;
  title: string;
  source: string;
  yearLabel: string;
  tier: ExamTier;
  tierLabel: string;
  listeningId: string | null;
  lexicoId: string | null;
  readingId: string | null;
  writingId: string | null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maybeConvertWordFormPassage(sec: Record<string, unknown>): WordFormPassageSection | null {
  if (sec.template !== 'reading-split') return null;
  const rawParagraphs = Array.isArray(sec.paragraphs)
    ? (sec.paragraphs as Array<{ text?: string }>)
        .map((p) => String(p?.text ?? '').trim())
        .filter(Boolean)
    : [];
  const rawQuestions = Array.isArray(sec.questions)
    ? (sec.questions as Array<Record<string, unknown>>)
    : [];
  if (!rawParagraphs.length || !rawQuestions.length) return null;

  const qByNum = new Map<number, Record<string, unknown>>();
  rawQuestions.forEach((q, i) => {
    const num = Number(q.num ?? i + 1);
    if (Number.isFinite(num)) qByNum.set(num, q);
  });

  let joined = rawParagraphs.join('\n\n');
  if (sec.id === 'hsgqg-2023-24-lexico-wordform') {
    joined = joined.replace(
      'positive and (NEGATE) connotations',
      'positive and negative (0. NEGATE) connotations'
    );
  }

  const tokenRe = /\(\s*(\d+)\s*\.\s*([A-Z][A-Za-z'-]*)\s*\)/g;
  const rootByNum = new Map<number, string>();
  const converted = joined.replace(tokenRe, (match, rawNum: string, root: string) => {
    const num = Number(rawNum);
    const q = qByNum.get(num);
    if (!q) return match;
    if (!rootByNum.has(num)) rootByNum.set(num, root);
    const qid = String(q.id ?? `q${num}`);
    return `{{${qid}}}`;
  });

  if (rootByNum.size < 2) return null;

  const passageParagraphs = converted
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const items: WordFormPassageItem[] = rawQuestions.map((q, i) => {
    const num = Number(q.num ?? i + 1);
    const id = String(q.id ?? `q${num}`);
    const acceptedAnswers = Array.isArray(q.acceptedAnswers)
      ? q.acceptedAnswers.map((a) => String(a ?? '').trim()).filter(Boolean)
      : undefined;
    return {
      id,
      num,
      rootWord: rootByNum.get(num) ?? '',
      answer: String(q.answer ?? '').trim(),
      ...(acceptedAnswers && acceptedAnswers.length ? { acceptedAnswers } : {}),
      explanation: String(q.explanation ?? '').trim(),
    };
  });

  return {
    id: String(sec.id ?? ''),
    shortLabel: String(sec.shortLabel ?? '').trim(),
    title: String(sec.title ?? '').trim(),
    instructions: String(sec.instructions ?? '').trim(),
    template: 'word-form-passage',
    passageTitle: String(sec.passageTitle ?? '').trim(),
    passageParagraphs,
    items,
  };
}

function maybeConvertErrorCorrection(sec: Record<string, unknown>): ErrorCorrectionSection | null {
  if (sec.template !== 'reading-split') return null;
  const secId = String(sec.id ?? '').toLowerCase();
  const instructions = String(sec.instructions ?? '').trim();
  const isErrorLike =
    secId.includes('error') || /grammatical mistakes|underline the mistakes/i.test(instructions);
  if (!isErrorLike) return null;

  const rawQuestions = Array.isArray(sec.questions)
    ? (sec.questions as Array<Record<string, unknown>>)
    : [];
  const rawParagraphs = Array.isArray(sec.paragraphs)
    ? (sec.paragraphs as Array<{ text?: string }>)
        .map((p) => String(p?.text ?? '').trim())
        .filter(Boolean)
    : [];
  if (!rawQuestions.length || !rawParagraphs.length) return null;

  const arrowRe = /\s*(?:→|->)\s*/;
  if (!rawQuestions.every((q) => arrowRe.test(String(q.answer ?? '')))) return null;

  const lines = rawParagraphs
    .join('\n\n')
    .split(/\n{2,}/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text, idx) => ({ lineNum: idx + 1, text }));

  const keys: ErrorCorrectionKey[] = rawQuestions.map((q, i) => {
    const num = Number(q.num ?? i + 1);
    const id = String(q.id ?? `q${num}`);
    const rawAnswer = String(q.answer ?? '').trim();
    const parts = rawAnswer.split(arrowRe);
    const mistake = (parts[0] ?? '').trim();
    const rightSide = parts.slice(1).join(' → ').trim();
    const rightAlts = rightSide
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const primaryCorrection = rightAlts[0] ?? '';

    const acceptedCorrections: string[] = [];
    const seen = new Set<string>();
    const pushUnique = (val: string) => {
      const s = val.trim();
      if (!s) return;
      const key = s.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        acceptedCorrections.push(s);
      }
    };
    rightAlts.forEach(pushUnique);
    if (Array.isArray(q.acceptedAnswers)) {
      for (const entry of q.acceptedAnswers) {
        String(entry ?? '')
          .split(/\s*\/\s*/)
          .forEach(pushUnique);
      }
    }

    let lineNum = 1;
    if (mistake) {
      const wholeWordRe = new RegExp(`\\b${escapeRegExp(mistake)}\\b`, 'i');
      const found = lines.find((ln) => wholeWordRe.test(ln.text));
      if (found) lineNum = found.lineNum;
    }

    return {
      id,
      num,
      lineNum,
      mistake,
      correction: primaryCorrection,
      ...(acceptedCorrections.length ? { acceptedCorrections } : {}),
      explanation: String(q.explanation ?? '').trim(),
    };
  });

  return {
    id: String(sec.id ?? ''),
    shortLabel: String(sec.shortLabel ?? '').trim(),
    title: String(sec.title ?? '').trim(),
    instructions,
    template: 'error-correction',
    lineNumbered: false,
    passageTitle: String(sec.passageTitle ?? '').trim(),
    lines,
    keys,
  } as ErrorCorrectionSection;
}

export function ingestTranscribedPaper(paper: RawTranscribedPaper) {
  const listeningTests: ListeningTest[] = [];
  const readingTests: ReadingTest[] = [];
  const writingPrompts: WritingPrompt[] = [];
  const listeningSecs: Array<Record<string, unknown>> = [];
  const lexicoSecs: ExamSectionBlock[] = [];
  const readingSecs: ExamSectionBlock[] = [];
  const writingSecs: Array<Record<string, unknown>> = [];

  for (const sec of paper.sections || []) {
    const kind = classifySection(sec);
    if (kind === 'listening') listeningSecs.push(sec);
    else if (kind === 'lexico') {
      const normalized =
        maybeConvertWordFormPassage(sec) ??
        maybeConvertErrorCorrection(sec) ??
        (sec as unknown as ExamSectionBlock);
      lexicoSecs.push(normalized);
    }
    else if (kind === 'reading') readingSecs.push(sec as unknown as ExamSectionBlock);
    else if (kind === 'writing') writingSecs.push(sec);
  }

  const listeningId = listeningSecs.length > 0 ? `${paper.id}-l` : null;
  const lexicoId = lexicoSecs.length > 0 ? `${paper.id}-lg` : null;
  const readingId = readingSecs.length > 0 ? `${paper.id}-r` : null;
  const writingId = writingSecs.length > 0 ? `${paper.id}-w` : null;
  const source = paper.source || paper.title;

  if (listeningId) {
    const sections = listeningSecs.map((sec, idx) => convertListeningSection(paper.id, sec, idx));
    const questions = sections.flatMap((s) => s.questions);
    const totalQ = questions.length;
    listeningTests.push({
      id: listeningId,
      examId: 'hsg',
      sectionKey: 'listening',
      source,
      title: `${paper.title} · Listening`,
      partLabel: `${listeningSecs.length} parts · ${totalQ} questions`,
      instructions: 'Listen to each part twice, as recorded.',
      durationSec: 2100,
      audioUrl: AUDIO_URL_ALIASES[paper.id] ?? `/audio/${paper.id}.m4a`,
      cues: [],
      questions,
      sections,
    });
  }

  if (lexicoId) {
    readingTests.push({
      id: lexicoId,
      examId: 'hsg',
      sectionKey: 'lexico',
      source,
      title: `${paper.title} · Lexico-Grammar`,
      subtitle: '',
      durationSec: 1800,
      paragraphs: [],
      questions: [],
      sections: lexicoSecs,
    });
  }

  if (readingId) {
    readingTests.push({
      id: readingId,
      examId: 'hsg',
      sectionKey: 'reading',
      source,
      title: `${paper.title} · Reading`,
      subtitle: '',
      durationSec: 3600,
      paragraphs: [],
      questions: [],
      sections: readingSecs,
    });
  }

  if (writingId) {
    const tasks = extractWritingTasks(paper, writingSecs);
    writingPrompts.push({
      id: writingId,
      examId: 'hsg',
      sectionKey: 'writing',
      task: 'task2',
      source,
      title: `${paper.title} · Writing`,
      minWords: 450,
      durationSec: 3600,
      prompt: tasks.map((t) => `${t.title}\n${t.prompt}`).join('\n\n---\n\n'),
      tasks,
    });
  }

  const { tier, tierLabel } = normalizeTier(paper.tier, paper.id);
  const yearMatch = /\b(20\d{2}(?:[–-]\d{2,4})?)\b/.exec(paper.title) || /\b(20\d{2}(?:[–-]\d{2,4})?)\b/.exec(source);
  const metadata: TranscribedHsgqgMeta = {
    paperId: paper.id,
    title: paper.title,
    source,
    yearLabel: yearMatch ? yearMatch[1] : paper.id,
    tier,
    tierLabel,
    listeningId,
    lexicoId,
    readingId,
    writingId,
  };
  return { metadata, listeningTests, readingTests, writingPrompts };
}
