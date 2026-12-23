import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express } from 'express';
import {
  ALLOWED_VOICES,
  VOICE_LIST,
  createGeminiClient,
  extractErrorText,
  formatGeminiError,
} from '../geminiClient.ts';

interface MonologueCatalogEntry {
  examMode: 'ielts' | 'nec' | 'hsg';
  text: string;
  label: string;
  testId: string;
}

export function createAudioRoutes(rootDir: string) {
  const __dirname = rootDir;
  const SPEAKING_AUDIO_DIR = path.resolve(rootDir, '.speaking-audio-cache');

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


  let pregenerateSpeakingBankRef: (voices?: string[]) => Promise<void> = async () => {};

  function registerAudioRoutes(app: Express): void {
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

  const SPEAKING_CACHE_BUCKET =
    process.env.SPEAKING_CACHE_BUCKET?.trim() || 'windy-backbone-457901-t7.firebasestorage.app';

  const readClipFromStorage = async (key: string): Promise<Buffer | null> => {
    try {
      const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(SPEAKING_CACHE_BUCKET)}/o/speaking-cache%2F${encodeURIComponent(`${key}.wav`)}?alt=media`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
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

      const storageHit = await readClipFromStorage(key);
      if (storageHit) {
        writeClipToDisk(key, storageHit);
        setRamWavCache(key, storageHit);
        return { buffer: storageHit, key, source: 'disk' };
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

  // 2c. Authentic Listening Audio Streamer (local disk in Dev, AUDIO_BASE_URL redirect in Prod)
  const DEFAULT_LOCAL_AUDIO_DIR =
    'D:\\(03) Study\\RESTORED_Material\\2 IELTS\\Extracted_Exercises\\Recent Online Actual Tests';
  const listeningAudioIndex = new Map<string, string>();
  const audioDirCandidates = [
    process.env.LOCAL_AUDIO_DIR?.trim(),
    DEFAULT_LOCAL_AUDIO_DIR,
    path.resolve(__dirname, 'public', 'audio'),
  ].filter((d): d is string => Boolean(d));

  const indexListeningAudioDir = (dir: string, depth = 0): void => {
    if (depth > 3 || !fs.existsSync(dir)) return;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          indexListeningAudioDir(full, depth + 1);
        } else if (entry.isFile() && /\.(mp4|m4a|mp3|wav)$/i.test(entry.name)) {
          if (!listeningAudioIndex.has(entry.name)) {
            listeningAudioIndex.set(entry.name, full);
          }
        }
      }
    } catch {
      // ignore unreadable dirs
    }
  };
  for (const dir of audioDirCandidates) {
    indexListeningAudioDir(dir);
  }

  app.get('/api/listening-audio/:filename', (req, res) => {
    const filename = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid audio filename.' });
      return;
    }

    const cdnBase = process.env.AUDIO_BASE_URL?.trim();
    if (cdnBase) {
      res.redirect(302, `${cdnBase.replace(/\/+$/, '')}/${encodeURIComponent(filename)}`);
      return;
    }

    let localPath = listeningAudioIndex.get(filename);
    if (!localPath || !fs.existsSync(localPath)) {
      for (const dir of audioDirCandidates) {
        indexListeningAudioDir(dir);
      }
      localPath = listeningAudioIndex.get(filename);
    }
    if (!localPath || !fs.existsSync(localPath)) {
      res.status(404).json({ error: 'Listening audio file not found on server.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType =
      ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.wav'
          ? 'audio/wav'
          : 'audio/mp4';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(localPath);
  });


    pregenerateSpeakingBankRef = (voices?: string[]) => pregenerateSpeakingBank(voices ?? [...VOICE_LIST]);
  }

  return {
    registerAudioRoutes,
    pregenerateSpeakingBank: (voices?: string[]) => pregenerateSpeakingBankRef(voices),
  };
}
