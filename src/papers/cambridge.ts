import type { ListeningTest, ReadingTest, WritingPrompt } from '../workspaceData';
import cambridge from '../data/cambridgePapers.json';
import cam17 from '../data/cam17Keys.json';
import cam21 from '../data/cam21Keys.json';
import cam17T1Listening from '../data/cam17T1Listening.json';
import cam17T2Listening from '../data/cam17T2Listening.json';
import cam17T3Listening from '../data/cam17T3Listening.json';
import cam17T4Listening from '../data/cam17T4Listening.json';
import type { TextNativeListeningPaper } from '../textNativeListening';
import { answerFields, ocrCuesForPages, ocrForPages, pages, readingBlock } from '../ocr/parseReadingOcr';
import { WRITING_VISUALS } from '../data/writingVisuals';

const transcribedListeningGlob = import.meta.glob('../data/transcribed/*-l.json', { eager: true }) as Record<
  string,
  { default?: TextNativeListeningPaper } & TextNativeListeningPaper
>;

export const TEXT_NATIVE_LISTENING: Record<string, TextNativeListeningPaper> = {
  ...Object.fromEntries(
    Object.values(transcribedListeningGlob)
      .map((m) => (m.default ?? m) as TextNativeListeningPaper)
      .filter((p) => p && p.id && Array.isArray(p.parts))
      .map((p) => [p.id, p])
  ),
  'cam17-t1-l': cam17T1Listening as TextNativeListeningPaper,
  'cam17-t2-l': cam17T2Listening as TextNativeListeningPaper,
  'cam17-t3-l': cam17T3Listening as TextNativeListeningPaper,
  'cam17-t4-l': cam17T4Listening as TextNativeListeningPaper,
};

export const camTests = cambridge.map((p) => ({ ...p, id: `cam${p.book}-t${p.test}` }));
export const camReading: ReadingTest[] = [];
export const camListening: ListeningTest[] = [];
export const camWriting: WritingPrompt[] = [];

const paperReading = camReading;
const paperListening = camListening;
const paperWriting = camWriting;

/* -------------------------------------------------------------------------- */
/* Cambridge IELTS 17 & 21 (Unified naming: "Cambridge IELTS N · Test T · …") */
/* -------------------------------------------------------------------------- */
for (const paper of camTests) {
  const { id, book, test, start, writing, script } = paper;
  const key = (book === 17 ? cam17 : cam21).find((k) => k.test === test)!;
  const source = `Cambridge IELTS ${book} · Test ${test}`;
  const folder = `cam${book}`;
  const listening = answerFields(`${id}-l`, 1, key.listening, key.listeningGroups);
  const boundaries = [0, 1, 3, 5, 6];
  const scriptPages = pages(folder, script[0], script[1]);
  const scriptCues = ocrCuesForPages(scriptPages, test);

  paperListening.push({
    id: `${id}-l`,
    examId: 'ielts',
    sectionKey: 'listening',
    source,
    title: `${source} · Listening`,
    durationSec: Math.max(2400, paper.seconds + 120),
    partLabel: '4 parts · 40 questions',
    instructions: 'Follow the four parts in the recording. Check the word limits for each section.',
    audioUrl: `/audio/${id}.m4a`,
    cues: scriptCues,
    questions: listening,
    transcriptPages: scriptCues.length > 0 ? undefined : scriptPages,
    sections: [0, 1, 2, 3].map((i) => {
      const nativePaper = TEXT_NATIVE_LISTENING[`${id}-l`];
      const textNative = nativePaper?.parts.find((p) => p.part === i + 1);
      const rawPages = pages(folder, start + boundaries[i], start + boundaries[i + 1] - 1);
      const ocr = textNative ? null : ocrForPages(rawPages);
      return {
        id: `${id}-l-${i + 1}`,
        shortLabel: `Part ${i + 1}`,
        title: `Part ${i + 1} · Questions ${10 * i + 1}–${10 * i + 10}`,
        instructions: textNative
          ? 'Enter one answer per blank.'
          : ocr && ocr.edgePages.length > 0
            ? 'OCR text with diagram/table scan preserved below.'
            : 'Read the sheet and enter one answer per field.',
        cues: [],
        passage: ocr ? ocr.passageText : undefined,
        paperPages: textNative ? undefined : (ocr && ocr.edgePages.length > 0 ? ocr.edgePages : undefined),
        textNative,
        questions: listening.slice(10 * i, 10 * i + 10),
      };
    }),
  });

  const third = start + (book === 21 && test === 1 ? 15 : 14);
  const passage = [start + 6, start + 10, third, writing];
  const breaks = [0, 13, 26, 40];
  paperReading.push({
    id: `${id}-read`,
    examId: 'ielts',
    sectionKey: 'reading',
    source,
    title: `${source} · Reading`,
    durationSec: 3600,
    subtitle: '3 passages · 40 questions',
    paragraphs: [],
    questions: [],
    sections: [0, 1, 2].map((i) =>
      readingBlock(
        `${id}-r${i + 1}`,
        `Passage ${i + 1}`,
        breaks[i] + 1,
        key.reading.slice(breaks[i], breaks[i + 1]),
        pages(folder, passage[i], passage[i + 1] - 1),
        key.readingGroups
      )
    ),
  });

  const visual = WRITING_VISUALS[`${id}-w`];

  paperWriting.push({
    id: `${id}-w`,
    examId: 'ielts',
    sectionKey: 'writing',
    source,
    title: `${source} · Writing`,
    durationSec: 3600,
    task: 'task2',
    minWords: 400,
    prompt: 'Complete both writing tasks.',
    tasks: [
      {
        id: `${id}-task1`,
        shortLabel: 'Task 1',
        title: 'Task 1 · Report',
        task: 'task1',
        minWords: 150,
        prompt: paper.task1,
        ...(visual
          ? { charts: visual.charts, tables: visual.tables, paperPages: visual.paperPages }
          : { paperPages: pages(folder, writing) }),
      },
      {
        id: `${id}-task2`,
        shortLabel: 'Task 2',
        title: 'Task 2 · Essay',
        task: 'task2',
        minWords: 250,
        prompt: paper.task2,
      },
    ],
  });
}

