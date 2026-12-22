import type { ListeningTest, ReadingTest, SpeakingTest, WritingPrompt } from '../workspaceData';
import summary from '../data/nec25Summary.json';
import stress from '../data/nec18Summary.json';
import { buildNec25LgSections, buildNec25ReadingSections } from '../data/nec25Sections';
import { buildNec18LgSections, buildNec18ReadingSections } from '../data/nec18Sections';
import { nec25ListeningParts, nec25ListeningPrompts } from '../data/nec25Listening';
import { answerFields, ocrCuesForPages, pages, sliceRawLines, stripAnswerGridTail } from '../ocr/parseReadingOcr';
import { TEXT_NATIVE_LISTENING } from './cambridge';
import hsgqgSpeakingData from '../data/hsgqgSpeaking.json';
import { HSGQG_WRITING_VISUALS } from '../data/hsgqgWritingVisuals';
import { WRITING_VISUALS } from '../data/writingVisuals';

export const hsgqgSpeakingTests: SpeakingTest[] = hsgqgSpeakingData as SpeakingTest[];

export const necReading: ReadingTest[] = [];
export const necListening: ListeningTest[] = [];
export const necWriting: WritingPrompt[] = [];

const paperReading = necReading;
const paperListening = necListening;
const paperWriting = necWriting;


/* -------------------------------------------------------------------------- */
/* HSGQG 2024–25 (NEC 25) — Clean shared-page slicing & Part 1–5 labels       */
/* -------------------------------------------------------------------------- */
const nec25Source = 'HSGQG 2024–25';
const nec25 = { source: nec25Source, examId: 'hsg' as const };
const answers = (keys: string) => keys.split('|').map((k) => k.split('/'));
const nec25Listening = answerFields(
  'nec25-official-l',
  1,
  answers(
    'F|B|M|F|M|G|C|F|I|A|D|C|C|B|A|lazy, entitled/lazy and entitled/lazy entitled|a demographic|bell curve|having it all|financial stability|quiet quitting|quirks|personal attributes|resilience|communicate with'
  )
).map((q) => ({
  ...q,
  type: q.num <= 15 ? 'mc' as const : 'completion' as const,
  prompt: nec25ListeningPrompts.get(q.num)!,
}));

paperListening.push({
  ...nec25,
  id: 'nec25-official-l',
  sectionKey: 'listening',
  title: `${nec25Source} · Listening`,
  partLabel: '4 parts · 25 questions',
  durationSec: 2100,
  audioUrl: '/audio/nec25-official.m4a',
  instructions: 'Listen to each part twice, as recorded. Answer questions 1–25.',
  cues: [],
  questions: nec25Listening,
  sections: [0, 5, 10, 15].map((start, i) => {
    return {
      id: `nec25-l-part${i + 1}`,
      shortLabel: `Part ${i + 1}`,
      title: `Part ${i + 1} · Questions ${start + 1}–${i === 3 ? 25 : start + 5}`,
      instructions: nec25ListeningParts[i].blocks[0].instructions,
      textNative: nec25ListeningParts[i],
      cues: [],
      questions: nec25Listening.slice(start, i === 3 ? 25 : start + 5),
    };
  }),
});

paperReading.push(
  {
    ...nec25,
    id: 'nec25-official-lg',
    sectionKey: 'lexico',
    title: `${nec25Source} · Language in Use`,
    subtitle: 'Questions 26–45',
    durationSec: 1500,
    paragraphs: [],
    questions: [],
    sections: buildNec25LgSections(),
  },
  {
    ...nec25,
    id: 'nec25-official-read',
    sectionKey: 'reading',
    title: `${nec25Source} · Reading`,
    subtitle: 'Questions 46–95',
    durationSec: 3600,
    paragraphs: [],
    questions: [],
    sections: buildNec25ReadingSections(),
  }
);

paperWriting.push(
  {
    ...nec25,
    id: 'nec25-official-w',
    sectionKey: 'writing',
    title: `${nec25Source} · Writing`,
    task: 'task2',
    prompt: 'Complete both tasks.',
    minWords: 420,
    durationSec: 3600,
    tasks: [
      {
        id: 'nec25-summary',
        title: 'Part 1 · Summary',
        shortLabel: 'Part 1',
        task: 'task1',
        minWords: 120,
        sourcePassage: summary,
        prompt: 'Summarise the extract in your own words in 120–150 words.',
      },
      {
        id: 'nec25-essay',
        title: 'Part 2 · Essay',
        shortLabel: 'Part 2',
        task: 'task2',
        minWords: 300,
        prompt:
          'One’s true happiness should derive from their own achievements that benefit others. To what extent do you agree or disagree with this statement? Provide specific reasons and examples to support your answer.',
      },
    ],
  },
  {
    ...nec25,
    id: 'hsg-bp24-w',
    source: 'Bình Phước 2023–24',
    sectionKey: 'writing',
    title: 'Bình Phước 2023–24 · Writing',
    task: 'task2',
    minWords: 300,
    durationSec: 3000,
    prompt: 'Complete the chart description and essay.',
    tasks: [
      {
        id: 'bp24-chart',
        title: 'Part 1 · Chart Report',
        shortLabel: 'Part 1',
        task: 'task1',
        minWords: 100,
        prompt:
          'Compare the percentage of time Australian mothers and fathers spent helping their children with four activities in 2013. Summarise the main features and make comparisons where relevant.',
        charts: WRITING_VISUALS['hsg-bp24-w'].charts,
      },
      {
        id: 'bp24-essay',
        title: 'Part 2 · Essay',
        shortLabel: 'Part 2',
        task: 'task2',
        minWords: 200,
        prompt:
          'In recent years, an increasing number of companies have been hiring celebrities to advertise their products. This practice is believed to do more harm than good to their customers. To what extent do you agree or disagree? Give reasons for your answer and include relevant examples.',
      },
    ],
  }
);

export const necSpeaking: SpeakingTest = {
  ...nec25,
  id: 'nec25-official-s',
  sectionKey: 'speaking',
  examMode: 'nec',
  title: `${nec25Source} · Speaking`,
  turns: [
    {
      part: 2,
      label: 'Question 1',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'Many insist that stricter regulations and higher costs for travellers are needed to protect vulnerable ecosystems and communities. To what extent do you agree or disagree with this view?',
    },
    {
      part: 2,
      label: 'Question 2',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'A positive attitude should be considered an invaluable asset in personal and professional relationships. To what extent do you agree or disagree with this view?',
    },
    {
      part: 2,
      label: 'Question 3',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'Cooperative learning is the most effective approach for students to achieve academic success. To what extent do you agree or disagree with this view?',
    },
    {
      part: 2,
      label: 'Question 4',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'Tertiary education should be accessible exclusively to high school graduates with excellent or good academic records. To what extent do you agree or disagree with this view?',
    },
    {
      part: 2,
      label: 'Question 5',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'There are both advantages and disadvantages of the merit-based rewarding system in modern society. Discuss this statement and give your own opinion.',
    },
    {
      part: 2,
      label: 'Question 6',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'An ideal syllabus should be the one that promotes students’ desire to learn, instead of encouraging them to focus on exam results. Discuss this statement and give your own opinion.',
    },
    {
      part: 2,
      label: 'Question 7',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'Some believe that access to education is the most important factor in reducing inequality. To what extent do you agree or disagree with this view?',
    },
    {
      part: 2,
      label: 'Question 8',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'The advantages of prioritising collective benefits over individual rights outweigh the disadvantages. To what extent do you agree or disagree with this view?',
    },
    {
      part: 2,
      label: 'Question 9',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'Educational institutions’ emphasis on standardised testing leaves less room for intellectual curiosity and holistic personal development. Discuss this statement and give your own opinion.',
    },
    {
      part: 2,
      label: 'Question 10',
      prepSec: 300,
      speakSec: 300,
      prompt:
        'People should adopt vegetarianism out of environmental and ethical concerns. Discuss this statement and give your own opinion.',
    },
  ],
};

/* -------------------------------------------------------------------------- */
/* HSGQG 2018 (NEC 18) — Clean shared-page slicing & Part 1–5 labels          */
/* -------------------------------------------------------------------------- */
const nec18Source = 'HSGQG 2018';
const older = { examId: 'hsg' as const, source: nec18Source };
const olderListening = answerFields(
  'nec18-official-l',
  1,
  answers(
    'T/true|F/false|F/false|F/false|T/true|pervasive environment|acutely|trailblazers|silo driven development/silo-driven development|proactive integration|act bold|status quo|value chain|D|D|A|B|B|such honor/such honour|word of mouth|obscure quotations|service provider|archive|sampling|laymen'
  )
);

const nec18LSlices: Array<{ page: number; start: RegExp; end?: RegExp }> = [
  { page: 1, start: /Part\s+1\.\s+For questions/i, end: /Part\s+2\.\s+For questions/i },
  { page: 1, start: /Part\s+2\.\s+For questions/i },
  { page: 2, start: /Part\s+3\.\s+For questions/i, end: /Part\s+4\.\s+For questions/i },
  { page: 2, start: /Part\s+4\.\s+For questions/i },
];
paperListening.push({
  ...older,
  id: 'nec18-official-l',
  sectionKey: 'listening',
  title: `${nec18Source} · Listening`,
  partLabel: '4 parts · 25 questions',
  durationSec: 2280,
  audioUrl: '/audio/nec18-official.m4a',
  instructions: 'Follow the original recording and answer questions 1–25.',
  cues: [],
  questions: olderListening,
  sections: [0, 5, 13, 18].map((start, i) => {
    const end = [5, 13, 18, 25][i];
    const sl = nec18LSlices[i];
    const textNative = TEXT_NATIVE_LISTENING['nec18-official-l']?.parts.find((p) => p.part === i + 1);
    const sliced = textNative ? null : sliceRawLines(pages('nec18', sl.page), sl.start, sl.end);
    return {
      id: `nec18-l-part${i + 1}`,
      shortLabel: `Part ${i + 1}`,
      title: `Part ${i + 1} · Questions ${start + 1}–${end}`,
      instructions: textNative ? 'Follow the numbered questions below.' : 'Follow the numbered blanks below.',
      passage: textNative ? undefined : stripAnswerGridTail(sliced!.lines).join('\n\n'),
      textNative,
      cues: [],
      questions: olderListening.slice(start, end),
    };
  }),
});

paperReading.push(
  {
    ...older,
    id: 'nec18-official-lg',
    sectionKey: 'lexico',
    title: `${nec18Source} · Language in Use`,
    subtitle: 'Questions 26–45',
    durationSec: 1200,
    paragraphs: [],
    questions: [],
    sections: buildNec18LgSections(),
  },
  {
    ...older,
    id: 'nec18-official-read',
    sectionKey: 'reading',
    title: `${nec18Source} · Reading`,
    subtitle: 'Questions 46–95',
    durationSec: 3300,
    paragraphs: [],
    questions: [],
    sections: buildNec18ReadingSections(),
  }
);

paperWriting.push({
  ...older,
  id: 'nec18-official-w',
  sectionKey: 'writing',
  title: `${nec18Source} · Writing`,
  task: 'task2',
  prompt: 'Complete all three tasks.',
  minWords: 600,
  durationSec: 4200,
  tasks: [
    {
      id: 'nec18-summary',
      title: 'Part 1 · Summary',
      shortLabel: 'Part 1',
      task: 'task1',
      minWords: 100,
      sourcePassage: stress,
      prompt: 'Summarise the extract in your own words in 100–120 words.',
    },
    {
      id: 'nec18-chart',
      title: 'Part 2 · Table Report',
      shortLabel: 'Part 2',
      task: 'task1',
      minWords: 150,
      prompt:
        'The table below gives information on sales of five car brands in part of world market from 2012 to 2016. Describe the information in the table and make comparisons where relevant. You should write about 150 words.',
      tables: HSGQG_WRITING_VISUALS['hsgqg-2017-18:2'].tables,
    },
    {
      id: 'nec18-essay',
      title: 'Part 3 · Essay',
      shortLabel: 'Part 3',
      task: 'task2',
      minWords: 350,
      prompt:
        'More and more children are performing their talents on reality shows. Some people welcome this as a way to nurture young talents; others are worried that rising to fame at such an early age may disrupt children’s personal development. Present argumentation to highlight your opinion on this matter. Give reasons and specific examples to support your opinion(s).',
    },
  ],
});

