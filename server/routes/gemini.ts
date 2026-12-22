import type { Express } from 'express';
import { Type } from '@google/genai';
import {
  STUDY_AGENT_SYSTEM_INSTRUCTION,
  createGeminiClient,
  formatGeminiError,
  type ChatRequestBody,
} from '../geminiClient.ts';

export function registerGeminiRoutes(app: Express): void {
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // 1. Multi-turn Gemini Study Agent with Google Search Grounding & SSE Streaming (gemini-4-helium)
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
          model: 'gemini-4-helium',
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
        model: 'gemini-4-helium',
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

  // 1b. AI Academic Writing Grading (gemini-4-helium)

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

  // 2. On-Demand "Explain Why" Question Breakdown (gemini-4-helium)
  app.post('/api/gemini/explain', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        examTitle?: string;
        sectionTitle?: string;
        qNum?: number | string;
        prompt?: string;
        userAnswer?: string;
        correctAnswer?: string;
        options?: string[];
        passageExcerpt?: string;
      };

      const qNum = body.qNum;
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      const correctAnswer = typeof body.correctAnswer === 'string' ? body.correctAnswer.trim() : '';
      if (qNum === undefined || qNum === null || String(qNum).trim() === '' || !prompt || !correctAnswer) {
        res.status(400).json({ error: 'Missing required fields: qNum, prompt, and correctAnswer.' });
        return;
      }

      const ai = createGeminiClient();
      const userAnswer = typeof body.userAnswer === 'string' ? body.userAnswer.trim() : '';
      const examTitle = typeof body.examTitle === 'string' ? body.examTitle.trim().slice(0, 160) : '';
      const sectionTitle = typeof body.sectionTitle === 'string' ? body.sectionTitle.trim().slice(0, 160) : '';
      const options = Array.isArray(body.options)
        ? body.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0).slice(0, 12)
        : [];
      const passageExcerpt =
        typeof body.passageExcerpt === 'string' ? body.passageExcerpt.trim().slice(0, 2500) : '';

      const userPrompt = [
        examTitle ? `Exam: ${examTitle}` : '',
        sectionTitle ? `Section: ${sectionTitle}` : '',
        `Question #${qNum}: ${prompt.slice(0, 800)}`,
        options.length ? `Options:\n${options.map((o) => `- ${o}`).join('\n')}` : '',
        `Correct answer: ${correctAnswer}`,
        userAnswer ? `Student's answer: ${userAnswer}` : `Student's answer: (blank / skipped)`,
        passageExcerpt ? `Relevant passage excerpt:\n${passageExcerpt}` : '',
        '',
        'Write a crisp 2–4 sentence exam-coach explanation covering: (1) why the correct answer is right, (2) why the student’s choice misses if wrong or skipped, and (3) the exact lexical, grammatical, or textual clue to spot next time. Plain text only, no markdown headers.',
      ]
        .filter((line) => line !== '')
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-helium',
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        config: {
          systemInstruction:
            'You are a concise, precise exam tutor for IELTS, Digital SAT, NEC/HSGQG, HSG, and Olympic 30/4 English exams. Give direct 2–4 sentence breakdowns with no fluff.',
        },
      });

      const explanation = (response.text || '').trim();
      if (!explanation) {
        res.status(502).json({ error: 'Gemini returned an empty explanation. Please try again.' });
        return;
      }

      res.json({ explanation });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });
}
