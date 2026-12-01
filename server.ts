import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function createGeminiClient(apiVersion?: string): GoogleGenAI {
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

function extractErrorText(err: unknown): string {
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

function formatGeminiError(err: unknown): { status: number; message: string } {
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

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

interface ChatRequestBody {
  messages?: ChatMessageInput[];
  selectedText?: string;
  surroundingContext?: string;
  pageContext?: string;
  sourceKind?: 'page' | 'chatbot';
  intent?: 'understand' | 'grammar' | 'trap' | 'general';
  useSearch?: boolean;
}

const STUDY_AGENT_SYSTEM_INSTRUCTION = `You are the IEAFL Study Agent — an empathetic, razor-sharp academic tutor supporting students preparing for five competitive exams:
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

const VOICE_LIST = ['Zephyr', 'Kore', 'Charon', 'Puck', 'Fenrir'] as const;
const ALLOWED_VOICES = new Set<string>(VOICE_LIST);
const SPEAKING_AUDIO_DIR = path.resolve(__dirname, '.speaking-audio-cache');

interface MonologueCatalogEntry {
  examMode: 'ielts' | 'nec' | 'hsg';
  text: string;
  label: string;
  testId: string;
}

function loadSpeakingMonologueCatalog(): MonologueCatalogEntry[] {
  const catalogPath = path.resolve(__dirname, 'src/speakingMonologues.json');
  const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf-8')) as {
    part2StartCue?: string;
    examinerCheckInLines?: string[];
    speakingTests?: Array<{
      id: string;
      examMode?: 'ielts' | 'nec' | 'hsg';
      turns?: Array<{ label?: string; prompt?: string; prepSec?: number }>;
    }>;
  };

  const entries: MonologueCatalogEntry[] = [];
  const seen = new Set<string>();
  const addEntry = (
    examMode: 'ielts' | 'nec' | 'hsg',
    text: string,
    label: string,
    testId: string
  ) => {
    const clean = text.trim().slice(0, 1200);
    if (!clean) return;
    const dedupe = `${examMode}|${clean}`;
    if (seen.has(dedupe)) return;
    seen.add(dedupe);
    entries.push({ examMode, text: clean, label, testId });
  };

  const modesInUse = new Set<'ielts' | 'nec' | 'hsg'>(['ielts', 'nec', 'hsg']);
  for (const test of raw.speakingTests ?? []) {
    const mode: 'ielts' | 'nec' | 'hsg' =
      test.examMode === 'nec' || test.examMode === 'hsg' ? test.examMode : 'ielts';
    modesInUse.add(mode);
    for (const turn of test.turns ?? []) {
      if (turn.prompt) {
        addEntry(mode, turn.prompt, turn.label || 'Examiner prompt', test.id);
      }
    }
  }

  for (const mode of modesInUse) {
    if (raw.part2StartCue) {
      addEntry(mode, raw.part2StartCue, 'Part 2 Start Cue', `shared-${mode}`);
    }
    for (let i = 0; i < (raw.examinerCheckInLines ?? []).length; i++) {
      addEntry(mode, raw.examinerCheckInLines![i], `Examiner Check-In ${i + 1}`, `shared-${mode}`);
    }
  }

  return entries;
}

function computeSpeakingClipKey(voiceName: string, examMode: string, cleanText: string): string {
  return crypto
    .createHash('sha256')
    .update(`${voiceName}|${examMode}|${cleanText}`)
    .digest('hex')
    .slice(0, 24);
}

function buildExaminerInstruction(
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

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // 1. Multi-turn Gemini Study Agent with Google Search Grounding & SSE Streaming (gemini-4-hydrogen)
  app.post('/api/gemini/chat', async (req, res) => {
    const wantsStream =
      Boolean((req.body as { stream?: unknown } | undefined)?.stream) ||
      Boolean(req.headers.accept?.includes('text/event-stream'));

    let clientClosed = false;
    res.on('close', () => {
      clientClosed = true;
    });

    const sendSse = (payload: Record<string, unknown>): void => {
      if (clientClosed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const body = (req.body || {}) as ChatRequestBody & { stream?: boolean };
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (messages.length === 0 && !body.selectedText) {
        res.status(400).json({ error: 'Please provide a message or selected text.' });
        return;
      }

      const ai = createGeminiClient();
      const contents = messages
        .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
        .slice(-16)
        .map((m) => ({
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: m.text.trim() }],
        }));

      // Enrich the latest user turn with right-click selection context if present
      if (body.selectedText && body.selectedText.trim()) {
        const snippet = body.selectedText.trim().slice(0, 1200);
        const surrounding = (body.surroundingContext || '').trim().slice(0, 1400);
        const pageCtx = (body.pageContext || 'IEAFL Practice Workspace').trim().slice(0, 200);
        const intentLabel =
          body.intent === 'grammar'
            ? 'The student specifically asked for a grammar & vocabulary breakdown.'
            : body.intent === 'trap'
              ? 'The student specifically asked to inspect exam traps, distractors, or scoring nuances.'
              : body.sourceKind === 'chatbot'
                ? 'The student selected part of YOUR OWN previous reply because they did not fully understand what you said.'
                : 'The student right-clicked and selected this excerpt from their test/study material because they want clarity.';

        const contextBlock = [
          `[STUDENT RIGHT-CLICK SELECTION CONTEXT]`,
          `Location: ${pageCtx}`,
          `Selected text: "${snippet}"`,
          surrounding && surrounding !== snippet ? `Surrounding context: "${surrounding}"` : '',
          `Signal: ${intentLabel}`,
          `Remember: Give a clear, digestible explanation first, then ask 2–3 targeted clarifying questions so you understand exactly what the student needs next.`,
        ]
          .filter(Boolean)
          .join('\n');

        if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
          const lastText = contents[contents.length - 1].parts[0].text;
          contents[contents.length - 1].parts[0].text = `${contextBlock}\n\nStudent's question: ${lastText}`;
        } else {
          contents.push({
            role: 'user',
            parts: [
              {
                text: `${contextBlock}\n\nStudent's question: I don't fully understand this part. Can you help me?`,
              },
            ],
          });
        }
      }

      const useSearch = body.useSearch !== false;
      const requestConfig = {
        systemInstruction: STUDY_AGENT_SYSTEM_INSTRUCTION,
        thinkingConfig: { includeThoughts: true },
        ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
      };

      if (!wantsStream) {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: requestConfig,
        });

        const text = (response.text || '').trim();
        const groundingMeta = response.candidates?.[0]?.groundingMetadata;
        const rawChunks = groundingMeta?.groundingChunks ?? [];
        const seenUris = new Set<string>();
        const sources: Array<{ title: string; uri: string }> = [];

        for (const chunk of rawChunks) {
          const uri = chunk.web?.uri;
          const title = chunk.web?.title;
          if (uri && !seenUris.has(uri)) {
            seenUris.add(uri);
            sources.push({
              title: (title || uri).trim(),
              uri,
            });
          }
        }

        const searchQueries = Array.isArray(groundingMeta?.webSearchQueries)
          ? groundingMeta.webSearchQueries.filter((q): q is string => typeof q === 'string')
          : [];

        res.json({
          text: text || 'I received an empty response. Could you tell me which exact phrase you would like me to break down?',
          sources,
          searchQueries,
          grounded: useSearch,
        });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents,
        config: requestConfig,
      });

      let fullAnswer = '';
      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      const seenQueries = new Set<string>();
      const searchQueries: string[] = [];

      for await (const chunk of stream) {
        if (clientClosed) break;

        const parts = chunk.candidates?.[0]?.content?.parts ?? [];
        let emittedTextInChunk = false;

        for (const part of parts) {
          const partObj = part as { thought?: boolean; text?: string };
          if (typeof partObj.text === 'string' && partObj.text.length > 0) {
            if (partObj.thought) {
              sendSse({ type: 'thought', text: partObj.text });
            } else {
              emittedTextInChunk = true;
              fullAnswer += partObj.text;
              sendSse({ type: 'delta', text: partObj.text });
            }
          }
        }

        if (!emittedTextInChunk && typeof chunk.text === 'string' && chunk.text.length > 0) {
          fullAnswer += chunk.text;
          sendSse({ type: 'delta', text: chunk.text });
        }

        const groundingMeta = chunk.candidates?.[0]?.groundingMetadata;
        if (groundingMeta) {
          let queriesUpdated = false;
          if (Array.isArray(groundingMeta.webSearchQueries)) {
            for (const q of groundingMeta.webSearchQueries) {
              if (typeof q === 'string' && q.trim() && !seenQueries.has(q.trim())) {
                seenQueries.add(q.trim());
                searchQueries.push(q.trim());
                queriesUpdated = true;
              }
            }
          }
          if (queriesUpdated) {
            sendSse({ type: 'search', queries: [...searchQueries] });
          }

          const rawChunks = groundingMeta.groundingChunks ?? [];
          for (const gChunk of rawChunks) {
            const uri = gChunk.web?.uri;
            const title = gChunk.web?.title;
            if (uri && !seenUris.has(uri)) {
              seenUris.add(uri);
              sources.push({
                title: (title || uri).trim(),
                uri,
              });
            }
          }
        }
      }

      if (!clientClosed) {
        if (!fullAnswer.trim()) {
          sendSse({
            type: 'delta',
            text: 'I received an empty response. Could you tell me which exact phrase you would like me to break down?',
          });
        }
        sendSse({
          type: 'done',
          sources,
          searchQueries,
          grounded: useSearch,
        });
        res.end();
      }
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      } else if (!clientClosed && !res.writableEnded) {
        sendSse({ type: 'error', error: message });
        res.end();
      }
    }
  });

  // 2. Audio Transcription via gemini-3.5-transcribe
  app.post('/api/gemini/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType, contextHint } = (req.body || {}) as {
        audioBase64?: string;
        mimeType?: string;
        contextHint?: string;
      };
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'Missing recorded audio payload.' });
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && /^audio\/[a-z0-9.+-]+/i.test(mimeType)
          ? mimeType.split(';')[0]
          : 'audio/webm';

      const ai = createGeminiClient('v1beta');
      const promptText = contextHint
        ? `Transcribe this spoken student recording accurately with natural punctuation. Context: ${String(contextHint).slice(0, 180)}. Return only the clean transcription, or an empty string if no speech is audible.`
        : 'Transcribe this spoken audio accurately with natural punctuation. Return only the clean transcription, or an empty string if no speech is audible.';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: audioBase64,
              },
            },
            { text: promptText },
          ],
        },
      });

      const rawText = (response.text || '').trim();
      const cleanedText = /^(\[?\s*(silence|no speech|inaudible|background noise|music|blank_audio)\s*\]?|\(?\s*(silence|no speech|inaudible)\s*\)?)$/i.test(
        rawText
      )
        ? ''
        : rawText;

      res.json({
        text: cleanedText,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      console.error('[Gemini Transcribe Error]', status, message);
      res.status(status).json({ error: message });
    }
  });

  // 2b. Persistent Pre-Generated Speaking Examiner Audio Store + Legacy On-Demand TTS
  fs.mkdirSync(SPEAKING_AUDIO_DIR, { recursive: true });
  const monologueCatalog = loadSpeakingMonologueCatalog();

  const ramWavCache = new Map<string, Buffer>();
  const RAM_WAV_CACHE_MAX = 96;
  const inFlightWavJobs = new Map<string, Promise<Buffer>>();

  const setRamWavCache = (key: string, buf: Buffer): void => {
    ramWavCache.delete(key);
    ramWavCache.set(key, buf);
    if (ramWavCache.size > RAM_WAV_CACHE_MAX) {
      const oldest = ramWavCache.keys().next().value;
      if (oldest) ramWavCache.delete(oldest);
    }
  };

  const getDiskClipPath = (key: string): string => path.join(SPEAKING_AUDIO_DIR, `${key}.wav`);

  const hasClipOnDisk = (key: string): boolean => {
    try {
      const stat = fs.statSync(getDiskClipPath(key));
      return stat.isFile() && stat.size > 44;
    } catch {
      return false;
    }
  };

  const readClipFromDisk = (key: string): Buffer | null => {
    try {
      const filePath = getDiskClipPath(key);
      if (!fs.existsSync(filePath)) return null;
      const buf = fs.readFileSync(filePath);
      return buf.length > 44 ? buf : null;
    } catch {
      return null;
    }
  };

  const writeClipToDisk = (key: string, buf: Buffer): void => {
    try {
      fs.mkdirSync(SPEAKING_AUDIO_DIR, { recursive: true });
      const target = getDiskClipPath(key);
      const tmp = `${target}.tmp-${process.pid}-${Date.now()}`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, target);
    } catch (err) {
      console.error('[Speaking Audio Disk Write Error]', extractErrorText(err));
    }
  };

  const synthesizeGeminiTtsWav = async (
    resolvedVoice: string,
    resolvedMode: 'ielts' | 'nec' | 'hsg',
    cleanText: string
  ): Promise<Buffer> => {
    const styleNote =
      resolvedMode === 'nec'
        ? 'Articulate, poised academic examiner speaking clearly at a measured pace'
        : resolvedMode === 'hsg'
          ? 'Warm, attentive gifted-program oral examiner speaking clearly and naturally'
          : 'Warm, composed, professional British-style IELTS Speaking examiner at a clear natural pace';

    const runCall = async (): Promise<Buffer> => {
      const ai = createGeminiClient('v1beta');
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: styleNote,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: resolvedVoice },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error('Gemini TTS returned no audio data.');
      }
      return Buffer.from(base64Audio, 'base64');
    };

    try {
      return await runCall();
    } catch (err) {
      const raw = extractErrorText(err);
      if (/429|RESOURCE_EXHAUSTED|502|503|UNAVAILABLE|fetch/i.test(raw)) {
        await new Promise((r) => setTimeout(r, 750));
        return runCall();
      }
      throw err;
    }
  };

  const getOrGenerateServerWav = async (
    resolvedVoice: string,
    resolvedMode: 'ielts' | 'nec' | 'hsg',
    cleanText: string,
    opts?: { bypassCache?: boolean }
  ): Promise<{ buffer: Buffer; key: string; source: 'memory' | 'disk' | 'shared' | 'generated' }> => {
    const key = computeSpeakingClipKey(resolvedVoice, resolvedMode, cleanText);

    if (!opts?.bypassCache) {
      const ramHit = ramWavCache.get(key);
      if (ramHit) {
        setRamWavCache(key, ramHit);
        return { buffer: ramHit, key, source: 'memory' };
      }

      const diskHit = readClipFromDisk(key);
      if (diskHit) {
        setRamWavCache(key, diskHit);
        return { buffer: diskHit, key, source: 'disk' };
      }

      const existingJob = inFlightWavJobs.get(key);
      if (existingJob) {
        const buffer = await existingJob;
        return { buffer, key, source: 'shared' };
      }
    }

    const job = synthesizeGeminiTtsWav(resolvedVoice, resolvedMode, cleanText).then((buf) => {
      if (!opts?.bypassCache) {
        writeClipToDisk(key, buf);
        setRamWavCache(key, buf);
      }
      return buf;
    });

    if (!opts?.bypassCache) {
      inFlightWavJobs.set(key, job);
      try {
        const buffer = await job;
        return { buffer, key, source: 'generated' };
      } finally {
        inFlightWavJobs.delete(key);
      }
    }

    const buffer = await job;
    return { buffer, key, source: 'generated' };
  };

  const pregenState: {
    running: boolean;
    currentVoice: string | null;
    done: number;
    total: number;
    failed: number;
    lastError: string | null;
    lastFinishedAt: number | null;
  } = {
    running: false,
    currentVoice: null,
    done: 0,
    total: 0,
    failed: 0,
    lastError: null,
    lastFinishedAt: null,
  };

  const pregenerateSpeakingBank = async (voicesToWarm: string[]): Promise<void> => {
    if (pregenState.running) return;
    if (!process.env.GEMINI_API_KEY) {
      pregenState.lastError =
        'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to pre-generate audio files.';
      return;
    }

    const validVoices = voicesToWarm.filter((v) => ALLOWED_VOICES.has(v));
    if (validVoices.length === 0) return;

    const missingTasks: Array<{ voiceName: string; entry: MonologueCatalogEntry; key: string }> = [];
    for (const voiceName of validVoices) {
      for (const entry of monologueCatalog) {
        const key = computeSpeakingClipKey(voiceName, entry.examMode, entry.text);
        if (!hasClipOnDisk(key)) {
          missingTasks.push({ voiceName, entry, key });
        }
      }
    }

    if (missingTasks.length === 0) {
      pregenState.lastError = null;
      pregenState.lastFinishedAt = Date.now();
      return;
    }

    pregenState.running = true;
    pregenState.currentVoice = missingTasks[0].voiceName;
    pregenState.done = 0;
    pregenState.total = missingTasks.length;
    pregenState.failed = 0;
    pregenState.lastError = null;

    try {
      for (const task of missingTasks) {
        pregenState.currentVoice = task.voiceName;
        try {
          await getOrGenerateServerWav(task.voiceName, task.entry.examMode, task.entry.text);
        } catch (err) {
          pregenState.failed++;
          const msg = extractErrorText(err);
          pregenState.lastError = msg;
          if (/API_KEY_INVALID|PERMISSION_DENIED|GEMINI_API_KEY/i.test(msg)) {
            break;
          }
        }
        pregenState.done++;
        await new Promise((r) => setTimeout(r, 150));
      }
    } finally {
      pregenState.running = false;
      pregenState.currentVoice = null;
      pregenState.lastFinishedAt = Date.now();
    }
  };

  const buildSpeakingBankStatus = () => {
    let totalFilesOnDisk = 0;
    let totalBytesOnDisk = 0;
    try {
      for (const entry of fs.readdirSync(SPEAKING_AUDIO_DIR)) {
        if (!entry.endsWith('.wav')) continue;
        try {
          const st = fs.statSync(path.join(SPEAKING_AUDIO_DIR, entry));
          if (st.isFile() && st.size > 44) {
            totalFilesOnDisk++;
            totalBytesOnDisk += st.size;
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }

    const voices: Record<string, { cached: number; total: number }> = {};
    for (const v of VOICE_LIST) {
      let cached = 0;
      for (const item of monologueCatalog) {
        if (hasClipOnDisk(computeSpeakingClipKey(v, item.examMode, item.text))) {
          cached++;
        }
      }
      voices[v] = { cached, total: monologueCatalog.length };
    }

    return {
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      catalogCountPerVoice: monologueCatalog.length,
      totalFilesOnDisk,
      totalBytesOnDisk,
      voices,
      pregen: { ...pregenState },
    };
  };

  app.get('/api/speaking-audio/status', (_req, res) => {
    res.json(buildSpeakingBankStatus());
  });

  app.post('/api/speaking-audio/pregenerate', (req, res) => {
    const body = (req.body || {}) as { voiceName?: string; allVoices?: boolean };
    const requestedVoices = body.allVoices
      ? [...VOICE_LIST]
      : [body.voiceName && ALLOWED_VOICES.has(body.voiceName) ? body.voiceName : 'Zephyr'];

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Check Settings > Secrets.',
        status: buildSpeakingBankStatus(),
      });
      return;
    }

    const alreadyRunning = pregenState.running;
    if (!alreadyRunning) {
      void pregenerateSpeakingBank(requestedVoices);
    }

    res.status(alreadyRunning ? 200 : 202).json({
      started: !alreadyRunning,
      status: buildSpeakingBankStatus(),
    });
  });

  app.get('/api/speaking-audio/clip', async (req, res) => {
    try {
      const rawKey = typeof req.query.key === 'string' ? req.query.key.trim() : '';
      if (rawKey && /^[a-f0-9]{16,32}$/i.test(rawKey)) {
        const ramHit = ramWavCache.get(rawKey);
        const buf = ramHit || readClipFromDisk(rawKey);
        if (!buf) {
          res.status(404).json({ error: 'Stored speaking audio clip not found.' });
          return;
        }
        if (!ramHit) setRamWavCache(rawKey, buf);
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Content-Length', String(buf.length));
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Audio-Source', ramHit ? 'memory' : 'disk');
        res.send(buf);
        return;
      }

      const rawText = typeof req.query.text === 'string' ? req.query.text : '';
      const cleanText = rawText.trim().slice(0, 1200);
      if (!cleanText) {
        res.status(400).json({ error: 'Missing speaking text or clip key.' });
        return;
      }

      const rawVoice = typeof req.query.voiceName === 'string' ? req.query.voiceName : '';
      const resolvedVoice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Zephyr';
      const rawMode = typeof req.query.examMode === 'string' ? req.query.examMode : '';
      const resolvedMode: 'ielts' | 'nec' | 'hsg' =
        rawMode === 'nec' || rawMode === 'hsg' ? rawMode : 'ielts';

      const { buffer, source } = await getOrGenerateServerWav(
        resolvedVoice,
        resolvedMode,
        cleanText
      );
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Audio-Source', source);
      res.send(buffer);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/tts', async (req, res) => {
    try {
      const { text, voiceName, examMode, mode, fresh } = (req.body || {}) as {
        text?: string;
        voiceName?: string;
        examMode?: string;
        mode?: 'server' | 'ondemand';
        fresh?: boolean;
      };
      const cleanText = typeof text === 'string' ? text.trim().slice(0, 1200) : '';
      if (!cleanText) {
        res.status(400).json({ error: 'Missing text for speech synthesis.' });
        return;
      }

      const resolvedVoice =
        voiceName && ALLOWED_VOICES.has(voiceName) ? voiceName : 'Zephyr';
      const resolvedMode: 'ielts' | 'nec' | 'hsg' =
        examMode === 'nec' || examMode === 'hsg' ? examMode : 'ielts';
      const bypassCache = mode === 'ondemand' || Boolean(fresh);

      const { buffer, key, source } = await getOrGenerateServerWav(
        resolvedVoice,
        resolvedMode,
        cleanText,
        { bypassCache }
      );

      res.json({
        audioBase64: buffer.toString('base64'),
        audioUrl: bypassCache ? undefined : `/api/speaking-audio/clip?key=${key}`,
        mimeType: 'audio/wav',
        voiceName: resolvedVoice,
        cached: source !== 'generated',
        source,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });


  // Attach Vite middleware in dev, or serve built dist/ in production
  const distDir = path.resolve(__dirname, 'dist');
  if (IS_PROD && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api/')) {
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      next();
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);

  // 3. WebSocket Bridge for Real-Time Voice Speaking Examiner (gemini-3.8-live)
  const wss = new WebSocketServer({ noServer: true });
  wss.on('error', (err) => {
    console.error('[Live WS Server Error]', extractErrorText(err));
  });

  // 4. WebSocket Bridge for Hidden Live-STT Examiner Reaction Cues (gemini-3.5-transcribe-live)
  const reactionWss = new WebSocketServer({ noServer: true });
  reactionWss.on('error', (err) => {
    console.error('[Live Reaction WS Server Error]', extractErrorText(err));
  });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      const cleanPath = url.pathname.replace(/\/+$/, '');
      if (cleanPath === '/api/live-speaking') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else if (cleanPath === '/api/live-reaction-stt') {
        reactionWss.handleUpgrade(request, socket, head, (ws) => {
          reactionWss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let sessionPromise: Promise<{
      sendRealtimeInput: (input: {
        audio?: { data: string; mimeType: string };
        text?: string;
      }) => void;
      close: () => void;
    } | null> | null = null;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>): void => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // ignore send race on closing socket
        }
      }
    };

    // Keepalive ping every 20s so Cloud Run / proxy never drops active sessions
    const pingTimer = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // ignore
        }
      }
    }, 20000);

    clientWs.on('error', (err) => {
      console.error('[Live Client WS Error]', extractErrorText(err));
    });

    const startLiveSession = (opts: {
      examMode?: string;
      turnLabel?: string;
      prompt?: string;
      voiceName?: string;
    }): void => {
      if (sessionPromise) return;
      let ai: GoogleGenAI;
      try {
        // BidiGenerateContent Live WebSocket endpoint lives under v1beta
        ai = createGeminiClient('v1beta');
      } catch (err) {
        const { message } = formatGeminiError(err);
        safeSend({ type: 'error', message });
        return;
      }

      const voiceName =
        opts.voiceName && ALLOWED_VOICES.has(opts.voiceName) ? opts.voiceName : 'Zephyr';

      sessionPromise = ai.live
        .connect({
          model: 'gemini-3.8-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: buildExaminerInstruction(
              opts.examMode || 'ielts',
              opts.turnLabel || 'Part 1',
              opts.prompt || ''
            ),
          },
          callbacks: {
            onopen: () => {
              safeSend({ type: 'ready', voiceName });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (!content) return;

              if (content.interrupted) {
                safeSend({ type: 'interrupted' });
              }
              if (content.inputTranscription?.text) {
                safeSend({
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                });
              }
              if (content.outputTranscription?.text) {
                safeSend({
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                });
              }
              for (const part of content.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({
                    type: 'audio',
                    data: part.inlineData.data,
                  });
                }
              }
              if (content.turnComplete) {
                safeSend({ type: 'turnComplete' });
              }
            },
            onerror: (err: unknown) => {
              const { message } = formatGeminiError(err);
              console.error('[Gemini Live Error]', message);
              safeSend({ type: 'error', message });
            },
            onclose: (ev: unknown) => {
              const reason =
                ev && typeof ev === 'object' && 'reason' in ev
                  ? String((ev as { reason?: unknown }).reason || '')
                  : '';
              safeSend({ type: 'closed', reason });
            },
          },
        })
        .catch((err: unknown) => {
          const { message } = formatGeminiError(err);
          console.error('[Gemini Live Connect Failed]', message);
          safeSend({ type: 'error', message });
          sessionPromise = null;
          return null;
        });
    };

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
          examMode?: string;
          turnLabel?: string;
          prompt?: string;
          voiceName?: string;
        };

        if (msg.type === 'ping') {
          safeSend({ type: 'pong' });
          return;
        }

        if (msg.type === 'start') {
          startLiveSession(msg);
          return;
        }

        if (msg.type === 'audio' && msg.data && sessionPromise) {
          void sessionPromise.then((session) => {
            if (session && !closed) {
              try {
                session.sendRealtimeInput({
                  audio: { data: msg.data as string, mimeType: 'audio/pcm;rate=16000' },
                });
              } catch {
                // ignore closed session write
              }
            }
          });
          return;
        }

        if (msg.type === 'text' && msg.text && sessionPromise) {
          void sessionPromise.then((session) => {
            if (session && !closed) {
              try {
                session.sendRealtimeInput({ text: msg.text as string });
              } catch {
                // ignore closed session write
              }
            }
          });
          return;
        }

        if (msg.type === 'stop') {
          closed = true;
          void sessionPromise?.then((session) => {
            try {
              session?.close();
            } catch {
              // ignore
            }
          });
          sessionPromise = null;
        }
      } catch {
        // Ignore malformed client messages
      }
    });

    clientWs.on('close', () => {
      closed = true;
      clearInterval(pingTimer);
      void sessionPromise?.then((session) => {
        try {
          session?.close();
        } catch {
          // ignore
        }
      });
      sessionPromise = null;
    });
  });

  reactionWss.on('connection', (clientWs: WebSocket) => {
    let sessionPromise: Promise<{
      sendRealtimeInput: (input: { audio?: { data: string; mimeType: string } }) => void;
      close: () => void;
    } | null> | null = null;
    let closed = false;
    let stagePrompt = '';
    let stageLabel = '';
    let examMode = 'ielts';

    // Ephemeral in-memory rolling transcript (never returned to client, never stored/graded)
    let finalizedWords: string[] = [];
    let interimText = '';
    let totalWordsSeen = 0;
    let lastEvalWordsSeen = 0;
    let lastEvalText = '';
    let lastEvalAt = 0;
    let evalInFlight = false;
    let windowEpoch = 0;

    const safeSend = (payload: Record<string, unknown>): void => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // ignore send race
        }
      }
    };

    const pingTimer = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // ignore
        }
      }
    }, 20000);

    const getRollingSnippet = (): { text: string; words: number } => {
      const interimWords = interimText
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const combined = [...finalizedWords, ...interimWords];
      const tail = combined.slice(-50);
      return {
        text: tail.join(' ').trim(),
        words: tail.length,
      };
    };

    const runCoherenceCheck = async (): Promise<void> => {
      if (closed || evalInFlight) return;
      const now = Date.now();
      if (now - lastEvalAt < 3200) return;

      const { text, words } = getRollingSnippet();
      if (words < 8) return;
      const newWords = totalWordsSeen - lastEvalWordsSeen;
      if (text === lastEvalText || (newWords < 5 && now - lastEvalAt < 5500)) return;

      evalInFlight = true;
      lastEvalAt = now;
      lastEvalWordsSeen = totalWordsSeen;
      lastEvalText = text;
      const epochAtStart = windowEpoch;

      try {
        const evalAi = createGeminiClient();
        const promptLines = [
          `Exam context: ${examMode.toUpperCase()} · ${stageLabel || 'Speaking Stage'}`,
          stagePrompt ? `Examiner prompt: "${stagePrompt}"` : '',
          `Candidate's recent rolling spoken snippet (~${words} words):`,
          `"${text}"`,
        ]
          .filter(Boolean)
          .join('\n');

        const response = await evalAi.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptLines,
          config: {
            systemInstruction: LIVE_REACTION_EVAL_SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                state: {
                  type: Type.STRING,
                  enum: ['coherent', 'mild_confusion', 'strong_confusion'],
                  description: 'Non-verbal examiner confusion state.',
                },
                level: {
                  type: Type.NUMBER,
                  description: 'Confusion intensity from 0.0 to 1.0.',
                },
              },
              required: ['state', 'level'],
            },
          },
        });

        if (closed || epochAtStart !== windowEpoch) return;
        const rawJson = (response.text || '').trim();
        if (!rawJson) return;
        const parsed = JSON.parse(rawJson) as { state?: string; level?: number };
        const state =
          parsed.state === 'strong_confusion' || parsed.state === 'mild_confusion'
            ? parsed.state
            : 'coherent';
        const rawLevel =
          typeof parsed.level === 'number' && Number.isFinite(parsed.level)
            ? parsed.level
            : state === 'strong_confusion'
              ? 0.92
              : state === 'mild_confusion'
                ? 0.58
                : 0;
        const level = state === 'coherent' ? 0 : Math.max(0.35, Math.min(1, rawLevel));
        safeSend({ type: 'reaction', state, level });
      } catch (err) {
        console.error('[Live Reaction Eval Error]', extractErrorText(err));
      } finally {
        evalInFlight = false;
      }
    };

    const evalTimer = setInterval(() => {
      void runCoherenceCheck();
    }, 1200);

    const startTranscribeLive = (opts: {
      prompt?: string;
      stageLabel?: string;
      examMode?: string;
    }): void => {
      if (sessionPromise) return;
      stagePrompt = typeof opts.prompt === 'string' ? opts.prompt.trim().slice(0, 600) : '';
      stageLabel = typeof opts.stageLabel === 'string' ? opts.stageLabel.trim().slice(0, 120) : '';
      examMode =
        opts.examMode === 'nec' || opts.examMode === 'hsg' ? opts.examMode : 'ielts';

      let ai: GoogleGenAI;
      try {
        ai = createGeminiClient('v1beta');
      } catch (err) {
        const { message } = formatGeminiError(err);
        safeSend({ type: 'error', message });
        return;
      }

      sessionPromise = ai.live
        .connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: [],
            },
          },
          callbacks: {
            onopen: () => {
              safeSend({ type: 'ready' });
            },
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;
              const content = message.serverContent as
                | (NonNullable<LiveServerMessage['serverContent']> & {
                    interimInputTranscription?: { text?: string };
                  })
                | undefined;
              if (!content) return;

              const interim = content.interimInputTranscription?.text;
              if (typeof interim === 'string') {
                interimText = interim.trim().slice(0, 400);
              }

              const finalChunk = content.inputTranscription?.text;
              if (typeof finalChunk === 'string' && finalChunk.trim()) {
                const words = finalChunk
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean);
                if (words.length > 0) {
                  finalizedWords.push(...words);
                  if (finalizedWords.length > 90) {
                    finalizedWords = finalizedWords.slice(-70);
                  }
                  totalWordsSeen += words.length;
                  interimText = '';
                  void runCoherenceCheck();
                }
              }
            },
            onerror: (err: unknown) => {
              const { message } = formatGeminiError(err);
              console.error('[Live Transcribe Reaction Error]', message);
              safeSend({ type: 'error', message });
            },
            onclose: () => {
              safeSend({ type: 'closed' });
            },
          },
        })
        .catch((err: unknown) => {
          const { message } = formatGeminiError(err);
          console.error('[Live Transcribe Reaction Connect Failed]', message);
          safeSend({ type: 'error', message });
          sessionPromise = null;
          return null;
        });
    };

    const cleanupSession = (): void => {
      closed = true;
      clearInterval(pingTimer);
      clearInterval(evalTimer);
      finalizedWords = [];
      interimText = '';
      void sessionPromise?.then((session) => {
        try {
          session?.close();
        } catch {
          // ignore
        }
      });
      sessionPromise = null;
    };

    clientWs.on('error', (err) => {
      console.error('[Live Reaction Client WS Error]', extractErrorText(err));
    });

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          prompt?: string;
          stageLabel?: string;
          examMode?: string;
        };
        if (msg.type === 'ping') {
          safeSend({ type: 'pong' });
          return;
        }
        if (msg.type === 'start') {
          startTranscribeLive(msg);
          return;
        }
        if (msg.type === 'reset_window') {
          windowEpoch++;
          finalizedWords = [];
          interimText = '';
          totalWordsSeen = 0;
          lastEvalWordsSeen = 0;
          lastEvalText = '';
          return;
        }
        if (
          msg.type === 'audio' &&
          typeof msg.data === 'string' &&
          msg.data.length > 0 &&
          msg.data.length <= 65536 &&
          sessionPromise
        ) {
          void sessionPromise.then((session) => {
            if (session && !closed) {
              try {
                session.sendRealtimeInput({
                  audio: { data: msg.data as string, mimeType: 'audio/pcm;rate=16000' },
                });
              } catch {
                // ignore closed session write
              }
            }
          });
          return;
        }
        if (msg.type === 'stop') {
          cleanupSession();
        }
      } catch {
        // Ignore malformed messages
      }
    });

    clientWs.on('close', () => {
      cleanupSession();
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`IEAFL server running on http://0.0.0.0:${PORT}`);
    if (process.env.GEMINI_API_KEY) {
      setTimeout(() => {
        void pregenerateSpeakingBank(['Zephyr']);
      }, 1500);
    }
  });
}

void startServer();
