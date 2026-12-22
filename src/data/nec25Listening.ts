import paper from './transcribed/hsgqg-2024-25.json';
import type { TextNativeListeningPart } from '../textNativeListening';

type SourceQuestion = { num: number; prompt: string; options?: string[] };
type SourceSection = {
  id: string;
  instructions: string;
  questions?: SourceQuestion[];
  passageParagraphs?: string[];
};

const sections = paper.sections as SourceSection[];
const source = (part: number) => sections.find((section) => section.id === `nec-2425-listening-p${part}`)!;
const p1 = source(1);
const p3 = source(3);
const p4 = source(4);
const summary = p4.passageParagraphs!.join(' ').replace(/\(19\)\s*/g, '');
const matchLabels = ['Africa', 'Sri Lanka', 'The Mekong delta', 'The United Nations', 'The world'];
const bank: Array<[string, string]> = [
  ['A', 'is having geographical features damaged and removed due to sand extraction.'],
  ['B', 'is imposing a strict prohibition on the extraction of sand from beaches and rivers.'],
  ['C', 'is facing risks from wild animals as a result of sand removal.'],
  ['D', 'is consuming sand at the rate of more than 37 pounds per person per day.'],
  ['E', 'is having rare reptiles swept away together with sand from the rivers.'],
  ['F', 'is being faced with agricultural problems due to excessive exploitation of sand.'],
  ['G', 'is facing threats from extreme weather phenomena, especially in its coastal areas.'],
  ['H', 'is exploiting and using sand in a more unregulated manner than water.'],
  ['I', 'is proposing reducing demand for mining sand by means of reusing and recycling.'],
  ['J', 'is facing the problem of fresh water getting undrinkable due to salinisation.'],
];

export const nec25ListeningParts: TextNativeListeningPart[] = [
  {
    part: 1, title: 'Part 1 · Questions 1–5',
    blocks: [{
      kind: 'match', range: 'Questions 1–5',
      instructions: 'Listen to two friends discussing technology and social media. For each statement, choose the male speaker (M), the female speaker (F), or both speakers (B).',
      boxTitle: 'Speakers',
      boxOptions: [['M', 'Male speaker'], ['F', 'Female speaker'], ['B', 'Both speakers']],
      items: p1.questions!.map((q) => ({ num: q.num, label: q.prompt })),
    }],
  },
  {
    part: 2, title: 'Part 2 · Questions 6–10',
    blocks: [{
      kind: 'match', range: 'Questions 6–10',
      instructions: 'Listen to a news report on the sand crisis. Match each item in Column I with a statement A–J from Column II.',
      boxTitle: 'Column II', boxOptions: bank, interaction: 'drag-select',
      items: matchLabels.map((label, i) => ({ num: i + 6, label })),
    }],
  },
  {
    part: 3, title: 'Part 3 · Questions 11–15',
    blocks: [{
      kind: 'mcq', range: 'Questions 11–15',
      instructions: 'Listen to a talk about hurricanes. Choose the correct answer, A, B, C or D.',
      items: p3.questions!.map((q) => ({
        num: q.num,
        prompt: q.prompt,
        options: q.options!.map((option): [string, string] => {
          const match = option.match(/^([A-D])\.\s*(.*)$/);
          if (!match) throw new Error(`Invalid NEC 2025 option: ${option}`);
          return [match[1], match[2]];
        }),
      })),
    }],
  },
  {
    part: 4, title: 'Part 4 · Questions 16–25',
    blocks: [{
      kind: 'notes',
      instructions: 'Listen to a discussion about managing Gen Z in the workplace. Complete the summary using NO MORE THAN THREE WORDS from the recording for each answer.',
      title: 'Managing Gen Z in the workplace',
      groups: [{ items: [{ text: summary.replace(/\{\{q(\d+)\}\}/g, '{{$1}}') }] }],
    }],
  },
];

/** Prompts are also used by review and question-navigation surfaces. */
export const nec25ListeningPrompts = new Map<number, string>([
  ...p1.questions!.map((q): [number, string] => [q.num, q.prompt]),
  ...matchLabels.map((label, i): [number, string] => [i + 6, label]),
  ...p3.questions!.map((q): [number, string] => [q.num, q.prompt]),
  ...Array.from({ length: 10 }, (_, i): [number, string] => {
    const num = i + 16;
    const sentence = summary.split(/(?<=[.!?])\s+/).find((text) => text.includes(`{{q${num}}}`))!;
    return [num, sentence.replace(/\{\{q(\d+)\}\}/g, (_match, n: string) => Number(n) === num ? '____' : `[${n}]`)];
  }),
]);
