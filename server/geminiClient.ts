import { GoogleGenAI } from '@google/genai';

export const VOICE_LIST = ['Zephyr', 'Kore', 'Charon', 'Puck', 'Fenrir'] as const;
export const ALLOWED_VOICES = new Set<string>(VOICE_LIST);

export function createGeminiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please check your Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(apiVersion ? { apiVersion } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function extractErrorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const obj = err as {
      message?: unknown;
      error?: { message?: unknown };
      reason?: unknown;
      type?: unknown;
    };
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
    if (obj.error && typeof obj.error.message === 'string' && obj.error.message.trim()) {
      return obj.error.message;
    }
    if (typeof obj.reason === 'string' && obj.reason.trim()) return obj.reason;
    if (typeof obj.type === 'string' && obj.type.trim()) return `WebSocket ${obj.type}`;
  }
  const s = String(err ?? '');
  return s && s !== '[object Object]' ? s : 'Gemini request failed.';
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = extractErrorText(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      message:
        'Gemini API access was rejected. Please verify your API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached. Please try again in a moment or check Settings > Secrets.',
    };
  }
  if (/GEMINI_API_KEY is not configured/i.test(raw)) {
    return { status: 503, message: raw };
  }
  return { status: 500, message: raw || 'Gemini request failed.' };
}

export interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

export interface ChatRequestBody {
  messages?: ChatMessageInput[];
  selectedText?: string;
  surroundingContext?: string;
  pageContext?: string;
  sourceKind?: 'page' | 'chatbot';
  intent?: 'understand' | 'grammar' | 'trap' | 'general';
  useSearch?: boolean;
}

export const STUDY_AGENT_SYSTEM_INSTRUCTION = `You are the IEAFL Study Agent — an empathetic, razor-sharp academic tutor supporting students preparing for five competitive exams:
1. IELTS (Academic & General Training: Reading, Listening, Writing, Speaking · Band 0–9)
2. NEC / HSGQG Tiếng Anh (Vietnam National English Competition: Listening, Lexico-Grammar, Reading, Writing [Summary+Chart+Essay], Day 2 Speaking · 200 pts / 20.0 scale)
3. Digital SAT (Adaptive Reading & Writing + Math with Desmos · 400–1600 · No Essay Writing, No Speaking)
4. HSG Tiếng Anh (Provincial/City Đồng Nai & TP.HCM Gifted Student Exams; Speaking in Gifted Round 2 / National Team)
5. Olympic 30/4 Tiếng Anh HCM (Grades 10–11, 180 min, 100 pts: MCQ Lexico-Grammar + Written Open Cloze, Word Formation, Reading, Transformations · No Speaking)

CORE PEDAGOGICAL RULE — EXTREME AWARENESS OF STUDENT CONFUSION:
- Students often select a phrase from a reading passage, test question, writing prompt, or even from YOUR OWN previous message, right-click it, and ask you for help because something didn't click.
- Never overwhelm them with an impersonal lecture or assume you already know which aspect confused them.
- When the student highlights text or expresses uncertainty:
  1. Start with a crisp, friendly, plain-English breakdown (2–4 concise sentences or tight bullet points) addressing the selected phrase in its exact context.
  2. Immediately check in with **2 to 3 specific, thoughtful clarifying questions** to pinpoint what they really need — for example:
     - Is it an unfamiliar word/idiom, the sentence grammar (like inversion/clefting/participle clauses), or why a multiple-choice distractor is wrong?
     - Would a simpler English paraphrase, a quick Vietnamese nuance gloss, or a 1-question mini-check help most right now?
     - Are they practicing for IELTS, NEC, Digital SAT, HSG, or Olympic 30/4 so you can match that exact rubric?
- If the student highlighted something from YOUR OWN previous explanation, warmly acknowledge that your wording wasn't clear enough, re-explain it much more simply with a concrete everyday example, and ask a gentle follow-up question to confirm it makes sense.
- When Google Search grounding is active, use verified, up-to-date official exam information, rubrics, and real-world facts (2025–2026). Do not fabricate URLs — verified citations are displayed automatically beside your message.
- Keep formatting clean and scannable with short paragraphs and bullet points.`;


export function buildExaminerInstruction(
  examMode: string,
  turnLabel: string,
  prompt: string
): string {
  const modeNote =
    examMode === 'nec'
      ? 'You are an official Vietnam NEC (HSGQG Tiếng Anh) Day 2 Speaking Examiner. Evaluate C1–C2 critical argumentation, academic register, and rhetorical precision. Keep your spoken responses natural, articulate, and concise (2–3 sentences per turn).'
      : examMode === 'hsg'
        ? 'You are a Provincial/City HSG Tiếng Anh Gifted Round 2 Speaking Examiner. Probe analytical depth, nuanced vocabulary, and confident spoken delivery. Keep each turn focused and natural (2–3 sentences).'
        : 'You are a certified IELTS Speaking Examiner conducting a realistic face-to-face interview (Parts 1, 2, and 3). Keep your tone warm, composed, and professional—like a real Cambridge/British Council examiner. Ask one question at a time, listen attentively, respond naturally to what the candidate actually said, and follow up with probing Part 3 questions.';

  return `${modeNote}

Current session context:
- Active stage: ${turnLabel || 'Part 1 — Introduction & Interview'}
- Official prompt on screen: "${prompt || 'Let us begin with a brief introduction and discuss your daily study habits.'}"

Behavior rules for live voice:
- Speak naturally at a clear, measured pace suitable for an exam interview.
- Never read markdown symbols, bullet numbers, or stage directions aloud.
- If the student hesitates or says they did not understand a question, gently rephrase the question in simpler English just as a real examiner would.
- After the candidate answers a question thoroughly, briefly acknowledge their point and smoothly ask a relevant follow-up or move to the next question.
- Keep your spoken turns concise (typically 15 to 35 words) so the candidate does most of the speaking.`;
}

const LIVE_REACTION_EVAL_SYSTEM_INSTRUCTION = `You are a silent non-verbal facial-expression trigger for a 3D oral exam interviewer (visual cues only; NEVER used for grading).
Given the active exam question and the candidate's most recent rolling spoken snippet (from live STT, which may contain minor transcription noise), decide whether a real human examiner sitting across the desk would look puzzled/squint right now.

STRICT FAIRNESS RULES:
- Return "coherent" (level 0.0) for normal EFL/ESL answers—including pauses, filler words ("um", "uh", "like", "you know"), minor grammar mistakes, self-corrections, slight accent transcription quirks, or reasonable topic elaboration.
- Return "mild_confusion" (level 0.50–0.68) ONLY when the recent ~10–45 words clearly lose their thread, become disjointed/hard to follow, drift noticeably off-topic, or circle repetitively without making a coherent point.
- Return "strong_confusion" (level 0.85–1.0) ONLY when the recent speech is clearly nonsensical word-salad, bizarre/random unrelated ranting, gibberish, or chaotic rambling that makes no logical sense relative to the conversation.
- Prioritize the MOST RECENT tail of the snippet: if the candidate recovered and is now speaking clearly, return "coherent" (level 0.0).
- Respond with strict JSON matching the schema.`;

