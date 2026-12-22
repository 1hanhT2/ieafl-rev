import type { Express } from 'express';
import { Type } from '@google/genai';
import { createGeminiClient, formatGeminiError } from '../geminiClient.ts';

export function registerGradingRoutes(app: Express): void {
  const AI_GRADE_MODEL = 'gemini-4-helium';

  const countWords = (text: string): number =>
    text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;

  const clampBandScore = (val: unknown, fallback = 5.0): number => {
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num)) return fallback;
    const clamped = Math.max(0, Math.min(9, num));
    return Math.round(clamped * 2) / 2;
  };

  const parseGradeJson = (raw: string): Record<string, unknown> => {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!cleaned) {
      throw new Error('AI grader returned an empty response.');
    }
    const parsed = JSON.parse(cleaned) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('AI grader returned an unexpected JSON structure.');
    }
    return parsed as Record<string, unknown>;
  };

  const sanitizeGradeNotes = (rawNotes: unknown, fallbackNotes: string[]): string[] => {
    const valid = Array.isArray(rawNotes)
      ? rawNotes
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
    const combined = [...valid];
    for (const fb of fallbackNotes) {
      if (combined.length >= 3) break;
      if (!combined.includes(fb)) combined.push(fb);
    }
    return combined.slice(0, 5);
  };


  app.post('/api/grade/writing', async (req, res) => {
    const body = (req.body || {}) as {
      examId?: string;
      task?: 'task1' | 'task2';
      title?: string;
      prompt?: string;
      sourcePassage?: string;
      minWords?: number;
      essay?: string;
    };

    const essay = typeof body.essay === 'string' ? body.essay.trim() : '';
    const words = countWords(essay);
    if (!essay || words < 15) {
      res.status(400).json({
        error: 'Essay must be a non-empty string with at least 15 words to be graded.',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'NO_GEMINI_KEY',
      });
      return;
    }

    const taskLabel = body.task === 'task1' ? 'Task 1' : body.task === 'task2' ? 'Task 2' : 'Academic Writing';
    const minWords = typeof body.minWords === 'number' && body.minWords > 0 ? body.minWords : body.task === 'task1' ? 150 : 250;
    const promptText = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const sourcePassage = typeof body.sourcePassage === 'string' ? body.sourcePassage.trim() : '';
    const examMeta = [body.examId?.trim(), body.title?.trim(), taskLabel].filter(Boolean).join(' · ');

    const examinerPrompt = [
      'You are a strict certified IELTS / Vietnam NEC (HSGQG) / HSG academic writing examiner.',
      'Evaluate the candidate essay strictly against the official prompt (and source passage if provided) on the 0.0–9.0 band scale in 0.5 increments.',
      'Apply real exam penalties: off-topic content, missing overview or factual distortion in Task 1, underdeveloped arguments, weak paragraphing, lexical imprecision, and under-length essays below the minimum word floor.',
      '',
      examMeta ? `Exam context: ${examMeta}` : '',
      `Minimum word requirement: ${minWords} words (candidate wrote ${words} words).`,
      promptText ? `Official Prompt:\n${promptText}` : '',
      sourcePassage ? `Source Passage / Data Stimulus:\n${sourcePassage}` : '',
      `Candidate Essay:\n${essay}`,
      '',
      'Return STRICT JSON matching:',
      '{ "overall": number, "ta": number, "cc": number, "lr": number, "gra": number, "notes": string[] }',
      'Where:',
      '- ta: Task Achievement / Task Response (0.0–9.0, 0.5 steps)',
      '- cc: Coherence & Cohesion (0.0–9.0, 0.5 steps)',
      '- lr: Lexical Resource (0.0–9.0, 0.5 steps)',
      '- gra: Grammatical Range & Accuracy (0.0–9.0, 0.5 steps)',
      '- overall: Holistic band score (0.0–9.0, 0.5 steps)',
      '- notes: 3 to 5 concise, specific examiner feedback bullets citing actual strengths, weaknesses, phrasing, or prompt coverage in this essay.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: AI_GRADE_MODEL,
        contents: examinerPrompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overall: { type: Type.NUMBER },
              ta: { type: Type.NUMBER },
              cc: { type: Type.NUMBER },
              lr: { type: Type.NUMBER },
              gra: { type: Type.NUMBER },
              notes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['overall', 'ta', 'cc', 'lr', 'gra', 'notes'],
          },
        },
      });

      const parsed = parseGradeJson(response.text || '');
      const ta = clampBandScore(parsed.ta);
      const cc = clampBandScore(parsed.cc);
      const lr = clampBandScore(parsed.lr);
      const gra = clampBandScore(parsed.gra);
      const overall = clampBandScore(parsed.overall, clampBandScore((ta + cc + lr + gra) / 4));
      const qualityRatio = Math.max(0, Math.min(1, overall / 9));
      const notes = sanitizeGradeNotes(parsed.notes, [
        `Evaluated against the ${taskLabel} prompt (${words}/${minWords} words).`,
        'Review paragraph topic sentences and supporting evidence for tighter Task Response.',
        'Refine lexical precision and complex sentence control to push higher bands.',
      ]);

      res.json({
        overall,
        ta,
        cc,
        lr,
        gra,
        words,
        qualityRatio,
        notes,
        gradedBy: 'ai',
        aiModel: AI_GRADE_MODEL,
      });
    } catch (err) {
      const { message } = formatGeminiError(err);
      res.status(502).json({
        error: message || 'AI writing evaluation failed.',
        code: 'AI_GRADE_ERROR',
      });
    }
  });

  // 1c. AI Speaking Transcript Grading (gemini-4-helium)
  app.post('/api/grade/speaking', async (req, res) => {
    const body = (req.body || {}) as {
      examId?: string;
      title?: string;
      turns?: Array<{
        part?: number;
        partLabel?: string;
        label?: string;
        prompt?: string;
        transcript?: string;
      }>;
    };

    const rawTurns = Array.isArray(body.turns) ? body.turns : [];
    const nonEmptyTurns = rawTurns
      .map((turn, idx) => ({
        part: turn?.part,
        partLabel: typeof turn?.partLabel === 'string' ? turn.partLabel.trim() : '',
        label: typeof turn?.label === 'string' ? turn.label.trim() : `Turn ${idx + 1}`,
        prompt: typeof turn?.prompt === 'string' ? turn.prompt.trim() : '',
        transcript: typeof turn?.transcript === 'string' ? turn.transcript.trim() : '',
      }))
      .filter((turn) => turn.transcript.length > 0);

    const totalWords = nonEmptyTurns.reduce((sum, turn) => sum + countWords(turn.transcript), 0);
    if (nonEmptyTurns.length === 0 || totalWords < 10) {
      res.status(400).json({
        error: 'At least one non-empty speaking transcript with at least 10 total words is required.',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'NO_GEMINI_KEY',
      });
      return;
    }

    const examMeta = [body.examId?.trim(), body.title?.trim()].filter(Boolean).join(' · ');
    const formattedTurns = nonEmptyTurns
      .map((turn, idx) => {
        const header = [
          turn.part != null ? `Part ${turn.part}` : '',
          turn.partLabel,
          turn.label,
        ]
          .filter(Boolean)
          .join(' — ');
        return [
          `[Response ${idx + 1}${header ? `: ${header}` : ''}]`,
          turn.prompt ? `Prompt: ${turn.prompt}` : '',
          `Candidate Transcript (${countWords(turn.transcript)} words): ${turn.transcript}`,
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');

    const examinerPrompt = [
      'You are a strict certified IELTS / Vietnam NEC (HSGQG) / HSG speaking examiner.',
      'Evaluate the candidate speaking transcripts strictly on the 0.0–9.0 band scale in 0.5 increments.',
      'Criteria:',
      '- fc: Fluency & Coherence (development, directness, logical flow, avoidance of fragmentation/repetition)',
      '- lr: Lexical Resource (collocations, academic/idiomatic precision, paraphrasing)',
      '- gra: Grammatical Range & Accuracy (complex structures, tense/agreement control)',
      '- pr: Delivery & Pronunciation proxy inferred ONLY from transcript structure, phrasing clarity, natural spoken rhythm, and self-repair (explicitly note in feedback that audio intonation, stress, and phonetics cannot be heard from transcript alone)',
      '- overall: Holistic speaking band (0.0–9.0, 0.5 steps)',
      '- notes: 3 to 5 concise, specific examiner feedback strings citing actual details from the candidate responses, including an explicit note that Delivery/Pronunciation (pr) is a transcript-based proxy since audio intonation cannot be heard.',
      '',
      examMeta ? `Exam context: ${examMeta}` : '',
      `Answered turns: ${nonEmptyTurns.length} (${totalWords} total words).`,
      '',
      formattedTurns,
      '',
      'Return STRICT JSON: { "overall": number, "fc": number, "lr": number, "gra": number, "pr": number, "notes": string[] }',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: AI_GRADE_MODEL,
        contents: examinerPrompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overall: { type: Type.NUMBER },
              fc: { type: Type.NUMBER },
              lr: { type: Type.NUMBER },
              gra: { type: Type.NUMBER },
              pr: { type: Type.NUMBER },
              notes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['overall', 'fc', 'lr', 'gra', 'pr', 'notes'],
          },
        },
      });

      const parsed = parseGradeJson(response.text || '');
      const fc = clampBandScore(parsed.fc);
      const lr = clampBandScore(parsed.lr);
      const gra = clampBandScore(parsed.gra);
      const pr = clampBandScore(parsed.pr);
      const overall = clampBandScore(parsed.overall, clampBandScore((fc + lr + gra + pr) / 4));
      const qualityRatio = Math.max(0, Math.min(1, overall / 9));
      const notes = sanitizeGradeNotes(parsed.notes, [
        `Evaluated ${nonEmptyTurns.length} spoken turn(s) totaling ${totalWords} words.`,
        'Delivery/Pronunciation (pr) is estimated from transcript structure only; audio intonation and phonetics cannot be heard.',
        'Develop abstract reasoning with concrete examples and clear discourse markers to elevate Fluency & Coherence.',
      ]);

      res.json({
        overall,
        fc,
        lr,
        gra,
        pr,
        totalWords,
        qualityRatio,
        notes,
        gradedBy: 'ai',
        aiModel: AI_GRADE_MODEL,
      });
    } catch (err) {
      const { message } = formatGeminiError(err);
      res.status(502).json({
        error: message || 'AI speaking evaluation failed.',
        code: 'AI_GRADE_ERROR',
      });
    }
  });

  // 2. Audio Transcription via gemini-3.5-transcribe
}
