import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, Modality, ThinkingLevel, Type, type LiveServerMessage } from '@google/genai';
import { createGeminiClient, extractErrorText, formatGeminiError } from '../geminiClient.ts';

const LIVE_REACTION_EVAL_SYSTEM_INSTRUCTION = `You monitor a live speaking test transcript. Decide if the student seems confused, hesitant, or asking for clarification. Return concise JSON only.`;

export function createReactionLiveWss(): WebSocketServer {
  const reactionWss = new WebSocketServer({ noServer: true });
  reactionWss.on('error', (err) => {
    console.error('[Live Reaction WS Server Error]', extractErrorText(err));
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
          model: 'gemini-3.5-flash-lite',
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


  return reactionWss;
}
