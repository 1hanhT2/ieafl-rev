import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import {
  ALLOWED_VOICES,
  buildExaminerInstruction,
  createGeminiClient,
  extractErrorText,
  formatGeminiError,
} from '../geminiClient.ts';

export function createSpeakingLiveWss(): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  wss.on('error', (err) => {
    console.error('[Live WS Server Error]', extractErrorText(err));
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


  return wss;
}
