/**
 * Compatibility barrel for assembled Reading, Listening, and Writing papers.
 *
 * Decomposed from a 1,107-line monolith into focused modules:
 *   - `src/ocr/parseReadingOcr.ts` — OCR reflow, sequential splitting & cue parsing
 *   - `src/papers/cambridge.ts`    — Cambridge IELTS 17 & 21 paper assembly
 *   - `src/papers/nec.ts`          — HSGQG 2024–25, NEC 2018 & Bình Phước assembly
 */
import type { ListeningTest, ReadingTest, WritingPrompt } from './workspaceData';
import { camListening, camReading, camTests, camWriting } from './papers/cambridge';
import { necListening, necReading, necSpeaking, necWriting } from './papers/nec';

export const paperReading: ReadingTest[] = [...camReading, ...necReading];
export const paperListening: ListeningTest[] = [...camListening, ...necListening];
export const paperWriting: WritingPrompt[] = [...camWriting, ...necWriting];
export { camTests, necSpeaking };
