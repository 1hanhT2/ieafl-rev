/**
 * Listening section metadata, DOM count sync, audio URL resolution & transcript
 * evidence locator extracted from `src/workspace.ts`.
 */
import firebaseConfig from '../../firebase-applet-config.json';
import type { ListeningSectionBlock, ListeningTest } from '../workspaceData';
import type { TextNativeListeningPart } from '../textNativeListening';

export function isSubstantiveListeningPassage(passage?: string): boolean {
  return Boolean(passage && passage.trim().length >= 80);
}

/**
 * Synthesizes a `TextNativeListeningPart` with inline cloze blanks when a
 * listening section has a substantive `passage` containing gap placeholders
 * referencing question numbers from `sec.questions`.
 */
export function synthesizeListeningTextNative(
  sec: ListeningSectionBlock
): TextNativeListeningPart | undefined {
  if (sec.textNative) return sec.textNative;
  if (!isSubstantiveListeningPassage(sec.passage)) return undefined;

  const validNums = new Set(sec.questions.map((q) => q.num));
  if (validNums.size === 0) return undefined;

  const matched = new Set<number>();
  const replaceIfValid = (match: string, rawNum: string): string => {
    const num = Number(rawNum);
    if (!Number.isFinite(num) || !validNums.has(num)) return match;
    matched.add(num);
    return `{{${num}}}`;
  };

  const transformed = sec
    .passage!.replace(/\{\{\s*q?(\d+)\s*\}\}/gi, replaceIfValid)
    .replace(/\(\s*(\d+)\s*\)\s*_{2,}/g, replaceIfValid)
    .replace(/(?<![\dA-Za-z])(\d+)\s*\.\s*_{2,}/g, replaceIfValid)
    .replace(/(?<![\dA-Za-z])(\d+)\s+_{2,}/g, replaceIfValid)
    .replace(/_{2,}\s*\(\s*(\d+)\s*\)/g, replaceIfValid);

  const enoughMatched =
    matched.size >= 2 || (sec.questions.length > 0 && matched.size === sec.questions.length);
  if (!enoughMatched) return undefined;

  const paragraphs = transformed
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return undefined;

  const partMatch = /part\s*(\d+)/i.exec(sec.shortLabel || sec.title) || /-p(\d+)$/i.exec(sec.id);
  const partNum = partMatch ? Number(partMatch[1]) : 1;

  return {
    part: partNum,
    title: sec.title,
    blocks: [
      {
        kind: 'notes',
        instructions: sec.instructions,
        title: sec.shortLabel || sec.title,
        groups: [
          {
            items: paragraphs.map((text) => ({ text })),
          },
        ],
      },
    ],
  };
}

function firebaseAudioUrl(filename: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${firebaseConfig.storageBucket}/o/audio%2F${encodeURIComponent(filename)}?alt=media`;
}

function extractAudioFilename(raw: string): string {
  const withoutQuery = raw.split(/[?#]/, 1)[0];
  const segment = withoutQuery.replace(/\\/g, '/').split('/').pop() || '';
  try {
    return decodeURIComponent(segment).trim();
  } catch {
    return segment.trim();
  }
}

export function resolveListeningAudioUrl(test: ListeningTest): string | null {
  const rawUrl = test.audioUrl?.trim();
  if (rawUrl && /^https?:\/\//i.test(rawUrl)) return rawUrl;

  const rawSource = rawUrl || test.audioFile?.trim();
  if (!rawSource) return null;

  const filename = extractAudioFilename(rawSource);
  if (!filename) return null;

  const base = import.meta.env.VITE_AUDIO_BASE_URL?.trim();
  if (base) {
    if (base.toLowerCase() === 'firebase') return firebaseAudioUrl(filename);
    return `${base.replace(/\/+$/, '')}/${encodeURIComponent(filename)}`;
  }

  if (import.meta.env.DEV) {
    return `/audio/${encodeURIComponent(filename)}`;
  }
  return import.meta.env.VITE_AUDIO_HOST?.trim().toLowerCase() === 'local'
    ? `/audio/${encodeURIComponent(filename)}`
    : firebaseAudioUrl(filename);
}

export function getListeningSectionsMeta(test: ListeningTest, answers: Record<string, string>) {
  const sections = test.sections || [];
  let offset = 0;
  return sections.map((sec, idx) => {
    const cueStart = offset;
    const cueEnd = offset + sec.cues.length;
    offset = cueEnd;
    const answered = sec.questions.filter((q) => (answers[q.id] || '').trim().length > 0).length;
    return {
      sec,
      idx,
      cueStart,
      cueEnd,
      answered,
      total: sec.questions.length,
    };
  });
}

export function syncListeningCountsDom(
  root: HTMLElement,
  test: ListeningTest,
  answers: Record<string, string>
): void {
  const meta = getListeningSectionsMeta(test, answers);
  const totalQ = test.questions.length;
  const totalAnswered = test.questions.filter((q) => (answers[q.id] || '').trim().length > 0).length;

  meta.forEach((m) => {
    const tabCount = root.querySelector<HTMLElement>(`[data-listen-tab-count="${m.idx}"]`);
    if (tabCount) tabCount.textContent = `${m.answered}/${m.total}`;
    const tabBtn = root.querySelector<HTMLElement>(`[data-listening-sec="${m.idx}"]`);
    if (tabBtn) tabBtn.classList.toggle('is-complete', m.answered === m.total && m.total > 0);
    const headCount = root.querySelector<HTMLElement>(`[data-listen-sec-header-count="${m.sec.id}"]`);
    if (headCount) headCount.textContent = `${m.answered}/${m.total} answered`;
  });

  const dockCount = root.querySelector('[data-listen-total-count]');
  if (dockCount) dockCount.textContent = `${totalAnswered}/${test.questions.length} answered`;
  const progText = root.querySelector<HTMLElement>('[data-listen-progress-text]');
  if (progText) progText.textContent = `${totalAnswered}/${totalQ} answered`;
  const progShort = root.querySelector<HTMLElement>('[data-listen-progress-short]');
  if (progShort) progShort.textContent = `${totalAnswered}/${totalQ}`;

  test.questions.forEach((q) => {
    const pal = root.querySelector<HTMLElement>(`[data-listen-pal-id="${q.id}"]`);
    if (pal) pal.classList.toggle('is-answered', (answers[q.id] || '').trim().length > 0);
  });
}

export function findListeningEvidence(
  test: ListeningTest,
  answers: Record<string, string>,
  question: ListeningTest['questions'][number],
  answer: string
): number {
  const meta = getListeningSectionsMeta(test, answers).find((m) =>
    m.sec.questions.some((q) => q.id === question.id)
  );
  const start = meta?.cueStart ?? 0;
  const end = meta?.cueEnd ?? test.cues.length;
  const questions = meta?.sec.questions ?? test.questions;
  const position = questions.findIndex((q) => q.id === question.id);
  const cues = test.cues.slice(start, end);
  const highlighted = cues.flatMap((cue, index) => (cue.highlightPhrase ? [index] : []));
  const orderedCue = highlighted.length === questions.length ? highlighted[position] : undefined;
  const normalize = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const key = normalize(answer.replace(/^[A-Z][.)]\s+/i, ''));
  const contains = (text: string) => Boolean(key) && ` ${normalize(text)} `.includes(` ${key} `);
  const exact = highlighted.find((index) => contains(cues[index].highlightPhrase ?? ''));
  if (exact !== undefined) return start + exact;

  const words = (value: string) => new Set(normalize(value).split(' ').filter((word) => word.length > 3));
  const keyWords = words(key);
  const explanation = words(question.explanation);
  let bestIndex = orderedCue ?? -1;
  let bestScore = orderedCue === undefined ? 2 : 4;
  cues.forEach((cue, index) => {
    const tokens = words(cue.text);
    const overlap = (terms: Set<string>) => [...terms].filter((word) => tokens.has(word)).length;
    const matches = overlap(keyWords);
    const score =
      (contains(cue.text) ? 5 : 0) +
      matches * 2 +
      overlap(explanation) +
      (cue.highlightPhrase ? 1 : 0);
    if (
      score > bestScore ||
      (score === bestScore &&
        orderedCue !== undefined &&
        Math.abs(index - orderedCue) < Math.abs(bestIndex - orderedCue))
    ) {
      bestScore = score;
      bestIndex = index;
    }
  });
  return bestIndex < 0 ? -1 : start + bestIndex;
}
