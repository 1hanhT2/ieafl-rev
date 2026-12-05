import type { User } from 'firebase/auth';
import {
  signInWithGoogle,
  signOutUser,
  saveAttempt,
  deleteAttempt,
  updateUserGoals,
  createCustomTest,
  toggleCustomTestPublish,
  deleteCustomTest,
  type UserProfile,
  type AttemptRecord,
  type CustomTestRecord,
  type SkillId,
} from './firebase';
import {
  READING_TESTS,
  LISTENING_TESTS,
  WRITING_PROMPTS,
  SPEAKING_TESTS,
  PART2_START_CUE,
  EXAMINER_CHECKIN_LINES,
  SKILL_META,
  evaluateWritingRubric,
  evaluateSpeakingRubric,
  type ListeningTest,
  type WritingPrompt,
  type WritingTaskBlock,
  type WritingRubricResult,
  type SpeakingRubricResult,
} from './workspaceData';
import { renderChartModule, tableDataToBarSpec } from './charts';
import {
  SAMPLE_WORKSHEET_TEMPLATE,
  deleteCustomTransformSet,
  evaluateTransformationAnswers,
  loadCustomTransformSets,
  looksLikeTransformationPrompt,
  parseTransformationWorksheet,
  type CustomTransformSet,
  type TransformSetEvaluation,
} from './sentenceTransform';
import {
  EXAM_CONFIGS,
  EXAM_ORDER,
  buildNativeObjectiveScore,
  buildNativeRubricScore,
  classifyAttempt,
  computeExamForecast,
  getStoredFocusExam,
  isValidExamId,
  saveExamGoalLocal,
  setStoredFocusExam,
  type ExamId,
} from './examScoring';
import {
  createExaminer3DController,
  type AvatarStatus,
} from './examiner3d';
import {
  EXAMINER_SETTINGS_EVENT,
  getExaminerSettings,
} from './examinerSettings';
import {
  createSpeakingStageEngine,
  type StageRecorderController,
} from './speakingEngine';
import { createLiveReactionMonitor } from './liveReactionMonitor';
import {
  enhanceIeaflSelects,
  closeAllIeaflDropdowns,
} from './ieaflSelect';
import {
  clearFullExamSitting,
  computeExamCompletion,
  computeFullExamComposite,
  filterCatalogExams,
  getCatalogExams,
  loadFullExamSitting,
  saveFullExamSitting,
  type CatalogExam,
  type CatalogFilterState,
  type CompletionStatusFilter,
  type FullExamSitting,
  type PartCode,
} from './examCatalog';
import {
  renderCatalogView,
  renderExamDetailModal,
  renderFullExamSummaryView,
  renderRunnerContextBar,
} from './catalogView';
import {
  activeViewHasHighlighter,
  evaluateReadingTest,
  getTestPaletteItems,
  getTestStartGateMeta,
  getTestTotalQuestionCount,
  isSatPerQuestionExam,
  isStructuredExam,
  renderSatReferenceModal,
  renderStructuredExamBody,
  syncInlineExamDom,
} from './examTemplates';

export type WorkspaceTab = 'catalog' | 'reading' | 'listening' | 'writing' | 'speaking' | 'progress' | 'admin';

export interface WorkspaceMountOptions {
  exam?: string;
  section?: string;
  test?: string;
}

export interface CloudSnapshot {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  profile: UserProfile | null;
  attempts: AttemptRecord[];
  testBank: CustomTestRecord[];
  authError: string | null;
}

interface WorkspaceController {
  mount: (container: HTMLElement, initialTab?: string, opts?: WorkspaceMountOptions) => void;
  unmount: () => void;
  notifyCloudUpdate: (snap: CloudSnapshot) => void;
  getTab: () => WorkspaceTab;
}

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function fmtDateShort(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function googleMarkSvg(): string {
  return `<svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" style="flex-shrink:0;">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33A9 9 0 0 0 9 18z"/>
    <path fill="#FBBC05" d="M3.97 10.71A5.41 5.41 0 0 1 3.69 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3.01-2.33z"/>
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/>
  </svg>`;
}

function pixelIcon(kind: WorkspaceTab): string {
  const colorMap: Record<WorkspaceTab, string> = {
    catalog: '#2370E8',
    reading: '#D873B3',
    listening: '#2BA676',
    writing: '#A98BF7',
    speaking: '#2370E8',
    progress: '#22C98A',
    admin: '#FF5A5A',
  };
  const maps: Record<WorkspaceTab, string[]> = {
    catalog: ['11111011111','12221012221','12221012221','12221012221','11111011111','00000000000','11111011111','12221012221','12221012221','12221012221','11111011111'],
    reading: ['11111011111','12221012221','12121012121','12221012221','12121012121','12221012221','12121012121','12221012221','11111111111','00001210000','00001110000'],
    listening: ['00011111000','00122222100','01210001210','12100000121','12100000121','11100000111','12100000121','12100000121','12100000121','01100000110','00000000000'],
    writing: ['00000001110','00000012211','00000122121','00001221210','00012212100','00122121000','01221210000','01212100000','01121000000','01110000000','11111111111'],
    speaking: ['00011111000','00122222100','00121212100','00122222100','00122222100','00011111000','01000100010','00111111100','00000100000','00011111000','00000000000'],
    progress: ['00000000111','00000000121','00000111121','00000121121','00111121121','00121121121','00121121121','11121121121','12121121121','12121121121','11111111111'],
    admin: ['11111111111','12222222221','11111111111','12100000121','12222222221','11111111111','12100000121','12222222221','11111111111','00011111000','00111111100'],
  };
  let rects = '';
  const rows = maps[kind];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '0') continue;
      const fill = ch === '1' ? '#0A0A0A' : colorMap[kind];
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
    }
  }
  return `<svg width="16" height="16" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true" style="display:block;flex-shrink:0;">${rects}</svg>`;
}

function playBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 660;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {
    // Ignore audio context block
  }
}

function playCheckInBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.12);
    });
  } catch {
    // Ignore audio context block
  }
}

function playAutoPauseBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [659.25, 440];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.065, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.15);
    });
  } catch {
    // Ignore audio context block
  }
}

type TimedSectionKey = 'reading' | 'listening' | 'writing';
type TimedSectionPhase = 'idle' | 'active' | 'paused' | 'submitted';

const SECTION_CHECKIN_IDLE_SEC = 45;
const SECTION_AUTOPAUSE_IDLE_SEC = 75;

export function createWorkspaceController(
  getCloud: () => CloudSnapshot,
  onSyncGoalsSuccess: (profile: UserProfile) => void
): WorkspaceController {
  let rootEl: HTMLElement | null = null;
  let activeTab: WorkspaceTab = 'catalog';
  let progressFocusExam: ExamId = getStoredFocusExam();
  let progressShowAllExams = false;
  let statusNotice = '';
  let statusKind: 'ok' | 'err' | '' = '';
  let authBusy = false;

  // Exam Catalog & Full-Length Runner State
  let catalogFilter: CatalogFilterState = {
    examId: 'all',
    sectionCodes: [],
    status: 'all',
  };
  let selectedModalExamId: string | null = null;
  let runnerMode: 'single' | 'full' | 'standalone' = 'standalone';
  let activeCatalogExamId: string | null = null;
  let activeCatalogPartIndex = 0;
  let activeFullSitting: FullExamSitting | null = null;
  let showFullSummary = false;

  // Reading Player State
  let readingTestIdx = 0;
  let readingSectionIdx = 0;
  let satQuestionIdx = 0;
  let satNavOpen = false;
  let satRefSheetOpen = false;
  let readingAnswers: Record<string, string> = {};
  let readingFlags: Record<string, boolean> = {};
  let readingCrossed: Record<string, boolean> = {};
  let readingActiveQ = 1;
  let readingPhase: TimedSectionPhase = 'idle';
  let readingTimeLeft = READING_TESTS[0].durationSec;
  let readingTimerId: number | null = null;
  let readingPauseReason = '';
  let readingInactivitySec = 0;
  let readingPauseOfferVisible = false;
  let readingHighlightColor: 'yellow' | 'pink' | 'mint' = 'yellow';
  let readingSavedCloud = false;

  // Listening Player State
  let listeningTestIdx = 0;
  let listeningSectionIdx = 0;
  let listeningAnswers: Record<string, string> = {};
  let listeningPhase: TimedSectionPhase = 'idle';
  let listeningTimeLeft = LISTENING_TESTS[0].durationSec;
  let listeningTimerId: number | null = null;
  let listeningPauseReason = '';
  let listeningInactivitySec = 0;
  let listeningPauseOfferVisible = false;
  let listeningPlaying = false;
  let listeningCueIdx = -1;
  let listeningWasPlayingOnPause = false;
  let listeningResumeCueIdx = 0;
  let listeningPlayCount = 0;
  let listeningExamLock = true;
  let listeningRate = 1.0;
  let listeningSavedCloud = false;

  // Writing Studio & Sentence Transformation State
  let writingPromptId = WRITING_PROMPTS[0].id;
  let writingSectionIdx = 0;
  let writingDrafts: Record<string, string> = {};
  let writingPhase: TimedSectionPhase = 'idle';
  let writingTimeLeft = WRITING_PROMPTS[0].durationSec;
  let writingTimerId: number | null = null;
  let writingPauseReason = '';
  let writingInactivitySec = 0;
  let writingPauseOfferVisible = false;
  let writingResult: WritingRubricResult | null = null;
  let writingResultsById: Record<string, WritingRubricResult> = {};
  let writingSavedCloud = false;

  let transformAnswers: Record<string, Record<string, string>> = {};
  let transformEval: TransformSetEvaluation | null = null;
  let transformEvalsById: Record<string, TransformSetEvaluation> = {};
  let customTransformSets: CustomTransformSet[] = loadCustomTransformSets();

  // Speaking Examiner State (3D-Stage-First Game-Level Engine: Pre-Generated Gemini 3.8 TTS + Uninterrupted Recorder + Time-Freeze Pause)
  type SpeakingStagePhase =
    | 'idle'
    | 'examiner_speaking'
    | 'prep'
    | 'candidate_speaking'
    | 'stage_clear'
    | 'scoring'
    | 'complete';
  type StageProgressState = 'locked' | 'active' | 'transcribing' | 'cleared';
  type SpeakingPreloadState = 'idle' | 'loading' | 'ready';

  let speakingTestIdx = 0;
  let speakingTurnIdx = 0;
  function getActiveSpeakingTest() {
    return SPEAKING_TESTS[speakingTestIdx] || SPEAKING_TESTS[0];
  }
  let speakingPhase: SpeakingStagePhase = 'idle';
  let speakingPaused = false;
  let speakingPauseReason = '';
  let speakingPauseOfferVisible = false;
  let speakingCheckInBusy = false;
  let speakingCheckInCount = 0;
  let speakingLastCheckInIdx = -1;
  let speakingTimeLeft = SPEAKING_TESTS[0].turns[0].speakSec;
  let speakingTimerId: number | null = null;
  let speakingClockToken = 0;
  let speakingClockOnZero: (() => void) | null = null;
  let speakingTransitionTimerId: number | null = null;
  let speakingTransitionRemainingMs = 0;
  let speakingTransitionStartedAt = 0;
  let speakingTransitionCallback: (() => void) | null = null;
  let speakingSessionToken = 0;
  let speakingResponses: Record<number, string> = {};
  let speakingStageErrors: Record<number, string> = {};
  let speakingStageStates: Record<number, StageProgressState> = {};
  let speakingStagePromises: Record<number, Promise<void>> = {};
  let speakingNotes = '';
  let speakingResult: SpeakingRubricResult | null = null;
  let speakingSavedCloud = false;
  let speakingTranscriptOpen = false;
  let speakingSpeechHeard = false;
  let activeStageRecorder: StageRecorderController | null = null;
  let speakingMicMuted = false;
  let speakingMicUnavailableReason = '';

  // Behind-the-scenes Preload State (3D model + pre-generated Gemini TTS clips)
  let speakingPreloadState: SpeakingPreloadState = 'idle';
  let speakingPreloadKey = '';
  let speakingPreloadAudioDone = 0;
  let speakingPreloadAudioTotal = 0;
  let speakingPreloadAudioLabel = '';
  let speakingPreloadAudioFailed = 0;
  let speakingPreloadAbort: AbortController | null = null;

  const speakingEngine = createSpeakingStageEngine();
  const examiner3d = createExaminer3DController();
  const examiner3dHost = document.createElement('div');
  examiner3dHost.className = 'ws-3d-canvas-host';
  let avatarStatus: AvatarStatus = examiner3d.getStatus();
  let reactionMonitorToken = 0;
  const liveReactionMonitor = createLiveReactionMonitor({
    onReaction(state, level) {
      if (
        reactionMonitorToken !== speakingSessionToken ||
        speakingPhase !== 'candidate_speaking' ||
        speakingPaused ||
        speakingMicMuted ||
        speakingCheckInBusy ||
        !getExaminerSettings().liveReactionCues
      ) {
        return;
      }
      if (state === 'coherent') {
        examiner3d.setConfusion(0, { source: 'speech' });
      } else if (state === 'mild_confusion') {
        examiner3d.setConfusion(Math.max(0.52, Math.min(0.68, level)), {
          source: 'speech',
          holdSec: 3.6,
        });
      } else {
        examiner3d.setConfusion(Math.max(0.84, Math.min(1.0, level)), {
          source: 'speech',
          holdSec: 4.4,
        });
      }
    },
  });

  function playStageClearChime(): void {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.055, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.17);
      });
    } catch {
      // ignore blocked audio context
    }
  }

  function getSpeakingPreloadClips(): Array<{ label: string; text: string }> {
    const activeTest = getActiveSpeakingTest();
    const clips: Array<{ label: string; text: string }> = activeTest.turns.map((t, idx) => ({
      label: `Stage ${String(idx + 1).padStart(2, '0')} · ${t.label}`,
      text: t.prompt,
    }));
    if (activeTest.turns.some((t) => Boolean(t.prepSec))) {
      clips.push({
        label: 'Part 2 · Start Speaking Cue',
        text: PART2_START_CUE,
      });
    }
    EXAMINER_CHECKIN_LINES.forEach((line, idx) => {
      clips.push({
        label: `Examiner Check-In ${String(idx + 1).padStart(2, '0')}`,
        text: line,
      });
    });
    return clips;
  }

  function pickExaminerCheckInLine(): string {
    const total = EXAMINER_CHECKIN_LINES.length;
    let idx = Math.floor(Math.random() * total);
    if (total > 1 && idx === speakingLastCheckInIdx) {
      idx = (idx + 1) % total;
    }
    speakingLastCheckInIdx = idx;
    return EXAMINER_CHECKIN_LINES[idx];
  }

  function isSpeakingPreloadComplete(): boolean {
    return speakingPreloadState === 'ready' && avatarStatus.state !== 'loading';
  }

  function updatePreloadOverlayDom(): void {
    if (activeTab !== 'speaking') return;
    const overlay = document.getElementById('ws-3d-preload-overlay');
    if (!overlay) return;

    const modelDone = avatarStatus.state !== 'loading';
    const modelPct =
      avatarStatus.state === 'ready'
        ? 100
        : avatarStatus.state === 'error'
          ? 100
          : Math.max(5, Math.min(99, avatarStatus.progress ?? 10));

    const audioTotal = Math.max(1, speakingPreloadAudioTotal);
    const audioPct =
      speakingPreloadState === 'ready'
        ? 100
        : Math.round((speakingPreloadAudioDone / audioTotal) * 100);
    const audioDone = speakingPreloadState === 'ready';
    const allReady = modelDone && audioDone;

    const titleEl = document.getElementById('ws-preload-title');
    const subEl = document.getElementById('ws-preload-sub');
    const modelStateEl = document.getElementById('ws-preload-model-state');
    const modelFillEl = document.getElementById('ws-preload-model-fill');
    const audioStateEl = document.getElementById('ws-preload-audio-state');
    const audioFillEl = document.getElementById('ws-preload-audio-fill');
    const startWrapEl = document.getElementById('ws-preload-start-wrap');

    const prefs = getExaminerSettings();
    const isServerStore = prefs.audioDeliveryMode !== 'ondemand';

    if (titleEl) {
      titleEl.textContent = allReady ? 'Speaking Room Ready' : 'Preparing Speaking Room…';
    }
    if (subEl) {
      subEl.textContent = allReady
        ? isServerStore
          ? '3D examiner and pre-generated server audio files are loaded for instant transitions.'
          : '3D examiner and on-demand voice clips are ready for zero-delay transitions.'
        : isServerStore
          ? 'Loading 3D examiner model and pre-generated speaking audio files from server…'
          : 'Loading 3D examiner model and synthesizing examiner voices on demand…';
    }
    if (modelStateEl) {
      if (avatarStatus.state === 'ready') {
        modelStateEl.textContent = `Ready · ${avatarStatus.label} (${avatarStatus.format})`;
      } else if (avatarStatus.state === 'error') {
        modelStateEl.textContent = avatarStatus.error || 'Avatar fallback active';
      } else {
        modelStateEl.textContent = `Loading ${avatarStatus.label}… ${modelPct}%`;
      }
    }
    if (modelFillEl) {
      modelFillEl.style.width = `${modelPct}%`;
      modelFillEl.classList.toggle('is-done', modelDone);
    }

    if (audioStateEl) {
      if (audioDone) {
        const modeLabel = isServerStore ? 'server store' : 'on-demand';
        audioStateEl.textContent =
          speakingPreloadAudioFailed > 0
            ? `${speakingPreloadAudioDone}/${speakingPreloadAudioTotal} clips cached (${speakingPreloadAudioFailed} fallback)`
            : `All ${speakingPreloadAudioTotal} audio clips ready · ${prefs.voiceName} (${modeLabel})`;
      } else {
        audioStateEl.textContent = `${speakingPreloadAudioDone}/${speakingPreloadAudioTotal} · ${speakingPreloadAudioLabel || (isServerStore ? 'Fetching server audio…' : 'Synthesizing voice…')}`;
      }
    }
    if (audioFillEl) {
      audioFillEl.style.width = `${audioPct}%`;
      audioFillEl.classList.toggle('is-done', audioDone);
    }

    if (startWrapEl) {
      startWrapEl.style.display = allReady ? 'flex' : 'none';
    }
    if (rootEl && speakingPhase === 'idle') {
      rootEl.querySelectorAll<HTMLButtonElement>('[data-speak-jump]').forEach((btn) => {
        btn.disabled = !allReady;
      });
    }
  }

  function cancelSpeakingPreload(): void {
    if (speakingPreloadAbort) {
      speakingPreloadAbort.abort();
      speakingPreloadAbort = null;
    }
    if (speakingPreloadState === 'loading') {
      speakingPreloadState = 'idle';
      speakingPreloadKey = '';
    }
  }

  function ensureSpeakingPreload(force = false): void {
    const snap = getCloud();
    if (!snap.authReady || !snap.user || activeTab !== 'speaking') return;

    const activeTest = getActiveSpeakingTest();
    const prefs = getExaminerSettings();
    const examMode = activeTest.examMode || 'ielts';
    const nextKey = `${activeTest.id}|${prefs.voiceName}|${examMode}|${prefs.audioDeliveryMode}`;

    if (!force && speakingPreloadKey === nextKey && (speakingPreloadState === 'loading' || speakingPreloadState === 'ready')) {
      updatePreloadOverlayDom();
      return;
    }

    cancelSpeakingPreload();
    const clips = getSpeakingPreloadClips();
    const abortCtrl = new AbortController();
    speakingPreloadAbort = abortCtrl;
    speakingPreloadKey = nextKey;
    speakingPreloadState = 'loading';
    speakingPreloadAudioDone = 0;
    speakingPreloadAudioTotal = clips.length;
    speakingPreloadAudioLabel = clips[0]?.label || 'Initializing…';
    speakingPreloadAudioFailed = 0;
    updatePreloadOverlayDom();

    void speakingEngine
      .pregenerateAllClips(
        clips,
        prefs.voiceName,
        examMode,
        (info) => {
          if (abortCtrl.signal.aborted) return;
          speakingPreloadAudioDone = info.done;
          speakingPreloadAudioTotal = info.total;
          speakingPreloadAudioLabel = info.currentLabel;
          speakingPreloadAudioFailed = info.failedCount;
          updatePreloadOverlayDom();
        },
        abortCtrl.signal,
        prefs.audioDeliveryMode
      )
      .then((res) => {
        if (abortCtrl.signal.aborted) return;
        speakingPreloadAudioDone = res.done;
        speakingPreloadAudioTotal = res.total;
        speakingPreloadAudioFailed = res.failedCount;
        speakingPreloadState = 'ready';
        if (speakingPreloadAbort === abortCtrl) {
          speakingPreloadAbort = null;
        }
        updatePreloadOverlayDom();
      });
  }

  examiner3d.onStatusChange((next) => {
    avatarStatus = next;
    if (activeTab !== 'speaking') return;
    updatePreloadOverlayDom();
  });

  function onExaminerSettingsUpdated(): void {
    const prefs = getExaminerSettings();
    if (!prefs.liveReactionCues) {
      liveReactionMonitor.stop();
      examiner3d.clearConfusion();
    }
    if (activeTab === 'speaking') {
      void examiner3d.applySavedSettings();
      if (speakingPhase === 'idle') {
        ensureSpeakingPreload(false);
      }
    }
  }

  function applyNoSpeechConfusionProgress(
    elapsedNoSpeechSec: number,
    checkInSec: number,
    token: number
  ): void {
    if (
      token !== speakingSessionToken ||
      speakingPhase !== 'candidate_speaking' ||
      speakingPaused ||
      speakingMicMuted ||
      speakingSpeechHeard ||
      speakingCheckInBusy ||
      !getExaminerSettings().liveReactionCues
    ) {
      return;
    }
    if (speakingCheckInCount === 0) {
      // First quiet window before automatic check-in dialogue: gently grow puzzled halfway in
      const startSec = Math.max(3.8, checkInSec * 0.48);
      if (elapsedNoSpeechSec < startSec) {
        examiner3d.setConfusion(0, { source: 'absence' });
        return;
      }
      const p = Math.min(1, (elapsedNoSpeechSec - startSec) / Math.max(1, checkInSec - startSec));
      examiner3d.setConfusion(0.52 + p * 0.28, { source: 'absence' });
    } else {
      // Second quiet window before auto-pause: show clearer '?' / '?!' confusion
      const startSec = Math.max(3.0, checkInSec * 0.36);
      if (elapsedNoSpeechSec < startSec) {
        examiner3d.setConfusion(0.18, { source: 'absence' });
        return;
      }
      const p = Math.min(1, (elapsedNoSpeechSec - startSec) / Math.max(1, checkInSec - startSec));
      examiner3d.setConfusion(0.62 + p * 0.34, { source: 'absence' });
    }
  }

  function startLiveReactionStreamForStage(
    turn: { prompt: string; label: string },
    examMode: string,
    token: number
  ): void {
    liveReactionMonitor.stop();
    if (!getExaminerSettings().liveReactionCues) return;
    const stream = speakingEngine.getMicStream();
    if (!stream) return;
    reactionMonitorToken = token;
    liveReactionMonitor.start({
      stream,
      audioCtx: speakingEngine.getAudioContext(),
      prompt: turn.prompt,
      stageLabel: turn.label,
      examMode,
    });
    if (speakingPaused || speakingMicMuted) {
      liveReactionMonitor.setActive(false);
    }
  }

  // Progress & Admin form status
  let savingAttempt = false;
  let savingGoals = false;
  let adminBusy = false;

  function stopSpeakingClock(clearCallbacks = true): void {
    if (speakingTimerId !== null) {
      window.clearInterval(speakingTimerId);
      speakingTimerId = null;
    }
    if (speakingTransitionTimerId !== null) {
      window.clearTimeout(speakingTransitionTimerId);
      speakingTransitionTimerId = null;
    }
    if (clearCallbacks) {
      speakingClockOnZero = null;
      speakingTransitionCallback = null;
      speakingTransitionRemainingMs = 0;
    }
  }

  function abortActiveSpeakingRun(releaseMic = false): void {
    speakingSessionToken++;
    speakingPaused = false;
    speakingPauseReason = '';
    speakingPauseOfferVisible = false;
    speakingCheckInBusy = false;
    speakingCheckInCount = 0;
    stopSpeakingClock(true);
    liveReactionMonitor.stop();
    speakingEngine.setExaminerPaused(false);
    speakingEngine.stopExaminerPlayback();
    if (activeStageRecorder) {
      const rec = activeStageRecorder;
      activeStageRecorder = null;
      void rec.stop();
    }
    if (releaseMic) {
      speakingEngine.releaseMicrophone();
    }
    speakingMicMuted = false;
    speakingSpeechHeard = false;
    examiner3d.clearConfusion();
    examiner3d.setPaused(false);
    examiner3d.setAudioLevels(0, 0);
    examiner3d.setMood('idle');
  }

  function resetSpeakingExamState(releaseMic = false): void {
    abortActiveSpeakingRun(releaseMic);
    const activeTest = getActiveSpeakingTest();
    speakingTurnIdx = 0;
    speakingPhase = 'idle';
    speakingTimeLeft = activeTest.turns[0]?.speakSec ?? 45;
    speakingResponses = {};
    speakingStageErrors = {};
    speakingStageStates = {};
    speakingStagePromises = {};
    speakingNotes = '';
    speakingResult = null;
    speakingSavedCloud = false;
    speakingTranscriptOpen = false;
    speakingMicUnavailableReason = '';
  }

  function stopSectionTimer(section: TimedSectionKey): void {
    if (section === 'reading' && readingTimerId !== null) {
      window.clearInterval(readingTimerId);
      readingTimerId = null;
    } else if (section === 'listening' && listeningTimerId !== null) {
      window.clearInterval(listeningTimerId);
      listeningTimerId = null;
    } else if (section === 'writing' && writingTimerId !== null) {
      window.clearInterval(writingTimerId);
      writingTimerId = null;
    }
  }

  function clearAllTimers(): void {
    stopSectionTimer('reading');
    stopSectionTimer('listening');
    stopSectionTimer('writing');
    if (readingPhase === 'active') readingPhase = 'paused';
    if (listeningPhase === 'active') listeningPhase = 'paused';
    if (writingPhase === 'active') writingPhase = 'paused';
    stopListeningPlayback();
    cancelSpeakingPreload();
    abortActiveSpeakingRun(true);
    examiner3d.unmount();
  }

  function stopListeningPlayback(): void {
    listeningPlaying = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  function getSectionPhase(section: TimedSectionKey): TimedSectionPhase {
    if (section === 'reading') return readingPhase;
    if (section === 'listening') return listeningPhase;
    return writingPhase;
  }

  function renderSectionOfferBannerHtml(section: TimedSectionKey): string {
    return `
      <div class="ws-pause-offer-card is-inline" id="ws-${section}-offer-card" role="status" aria-live="polite">
        <div class="ws-pause-offer-copy">
          <span class="t-micro fw-600" style="color:var(--cobalt);">INACTIVITY CHECK-IN · BEEP ALERT</span>
          <span class="t-small">No activity detected — pause the exam or click I'm Here to continue.</span>
        </div>
        <div class="ws-pause-offer-actions">
          <button type="button" class="btn-primary btn-sm t-micro" data-sec-offer-pause="${section}"><span>Pause Exam</span></button>
          <button type="button" class="chip-toggle t-micro" data-sec-offer-here="${section}">(I'm Here)</button>
        </div>
      </div>
    `;
  }

  function bindSectionOfferBannerEvents(slot: Element, section: TimedSectionKey): void {
    slot.querySelector<HTMLButtonElement>(`[data-sec-offer-pause="${section}"]`)?.addEventListener('click', () => {
      pauseSectionExam(section);
    });
    slot.querySelector<HTMLButtonElement>(`[data-sec-offer-here="${section}"]`)?.addEventListener('click', () => {
      playBeep();
      resetSectionInactivity(section, true);
    });
  }

  function syncSectionOfferDom(section: TimedSectionKey): void {
    const slot = document.getElementById(`ws-${section}-offer-slot`);
    if (!slot) return;
    const visible =
      section === 'reading'
        ? readingPauseOfferVisible && readingPhase === 'active'
        : section === 'listening'
          ? listeningPauseOfferVisible && listeningPhase === 'active'
          : writingPauseOfferVisible && writingPhase === 'active';
    if (!visible) {
      if (slot.innerHTML !== '') slot.innerHTML = '';
      return;
    }
    slot.innerHTML = renderSectionOfferBannerHtml(section);
    bindSectionOfferBannerEvents(slot, section);
  }

  function resetSectionInactivity(section: TimedSectionKey, hideOffer = true): void {
    if (section === 'reading') {
      readingInactivitySec = 0;
      if (hideOffer && readingPauseOfferVisible) {
        readingPauseOfferVisible = false;
        syncSectionOfferDom('reading');
      }
    } else if (section === 'listening') {
      listeningInactivitySec = 0;
      if (hideOffer && listeningPauseOfferVisible) {
        listeningPauseOfferVisible = false;
        syncSectionOfferDom('listening');
      }
    } else {
      writingInactivitySec = 0;
      if (hideOffer && writingPauseOfferVisible) {
        writingPauseOfferVisible = false;
        syncSectionOfferDom('writing');
      }
    }
  }

  function pauseSectionExam(section: TimedSectionKey, reason = ''): void {
    if (getSectionPhase(section) !== 'active') return;
    stopSectionTimer(section);

    if (section === 'reading') {
      readingPhase = 'paused';
      readingPauseReason = reason;
      readingPauseOfferVisible = false;
      readingInactivitySec = 0;
    } else if (section === 'listening') {
      listeningWasPlayingOnPause = listeningPlaying;
      listeningResumeCueIdx = Math.max(0, listeningCueIdx);
      stopListeningPlayback();
      listeningPhase = 'paused';
      listeningPauseReason = reason;
      listeningPauseOfferVisible = false;
      listeningInactivitySec = 0;
    } else {
      writingPhase = 'paused';
      writingPauseReason = reason;
      writingPauseOfferVisible = false;
      writingInactivitySec = 0;
    }
    render();
  }

  function startSectionTimer(section: TimedSectionKey): void {
    stopSectionTimer(section);
    const id = window.setInterval(() => {
      if (getSectionPhase(section) !== 'active') {
        stopSectionTimer(section);
        return;
      }

      if (section === 'reading') {
        if (readingTimeLeft > 0) {
          readingTimeLeft--;
          const el = document.getElementById('ws-reading-clock');
          if (el) el.textContent = fmtClock(readingTimeLeft);
        }
        if (readingTimeLeft <= 0) {
          stopSectionTimer('reading');
          playAutoPauseBeep();
          void submitReadingExam(true);
          return;
        }
        readingInactivitySec++;
        if (readingInactivitySec === SECTION_CHECKIN_IDLE_SEC && !readingPauseOfferVisible) {
          readingPauseOfferVisible = true;
          playCheckInBeep();
          syncSectionOfferDom('reading');
        } else if (readingInactivitySec >= SECTION_AUTOPAUSE_IDLE_SEC) {
          playAutoPauseBeep();
          pauseSectionExam(
            'reading',
            `Paused automatically after inactivity — clock frozen at ${fmtClock(readingTimeLeft)}. Click Resume whenever you're ready.`
          );
        }
      } else if (section === 'listening') {
        if (listeningTimeLeft > 0) {
          listeningTimeLeft--;
          const el = document.getElementById('ws-listening-clock');
          if (el) el.textContent = fmtClock(listeningTimeLeft);
        }
        if (listeningTimeLeft <= 0) {
          stopSectionTimer('listening');
          playAutoPauseBeep();
          void submitListeningExam(true);
          return;
        }
        if (listeningPlaying) {
          listeningInactivitySec = 0;
        } else {
          listeningInactivitySec++;
          if (listeningInactivitySec === SECTION_CHECKIN_IDLE_SEC && !listeningPauseOfferVisible) {
            listeningPauseOfferVisible = true;
            playCheckInBeep();
            syncSectionOfferDom('listening');
          } else if (listeningInactivitySec >= SECTION_AUTOPAUSE_IDLE_SEC) {
            playAutoPauseBeep();
            pauseSectionExam(
              'listening',
              `Paused automatically after inactivity — clock frozen at ${fmtClock(listeningTimeLeft)}. Click Resume whenever you're ready.`
            );
          }
        }
      } else {
        if (writingTimeLeft > 0) {
          writingTimeLeft--;
          const el = document.getElementById('ws-writing-clock');
          if (el) el.textContent = fmtClock(writingTimeLeft);
        }
        if (writingTimeLeft <= 0) {
          stopSectionTimer('writing');
          playAutoPauseBeep();
          void submitWritingExam(true);
          return;
        }
        writingInactivitySec++;
        if (writingInactivitySec === SECTION_CHECKIN_IDLE_SEC && !writingPauseOfferVisible) {
          writingPauseOfferVisible = true;
          playCheckInBeep();
          syncSectionOfferDom('writing');
        } else if (writingInactivitySec >= SECTION_AUTOPAUSE_IDLE_SEC) {
          playAutoPauseBeep();
          pauseSectionExam(
            'writing',
            `Paused automatically after inactivity — clock frozen at ${fmtClock(writingTimeLeft)}. Click Resume whenever you're ready.`
          );
        }
      }
    }, 1000);

    if (section === 'reading') readingTimerId = id;
    else if (section === 'listening') listeningTimerId = id;
    else writingTimerId = id;
  }

  function startSectionExam(section: TimedSectionKey): void {
    if (getSectionPhase(section) !== 'idle') return;
    playBeep();
    if (section === 'reading') {
      readingPhase = 'active';
      readingPauseReason = '';
      readingPauseOfferVisible = false;
      readingInactivitySec = 0;
      startSectionTimer('reading');
      render();
    } else if (section === 'listening') {
      listeningPhase = 'active';
      listeningPauseReason = '';
      listeningPauseOfferVisible = false;
      listeningInactivitySec = 0;
      startSectionTimer('listening');
      startListeningPlayback(0, true);
    } else {
      writingPhase = 'active';
      writingPauseReason = '';
      writingPauseOfferVisible = false;
      writingInactivitySec = 0;
      startSectionTimer('writing');
      render();
    }
  }

  function resumeSectionExam(section: TimedSectionKey): void {
    if (getSectionPhase(section) !== 'paused') return;
    playBeep();
    if (section === 'reading') {
      readingPhase = 'active';
      readingPauseReason = '';
      readingPauseOfferVisible = false;
      readingInactivitySec = 0;
      startSectionTimer('reading');
      render();
    } else if (section === 'listening') {
      const shouldResumeAudio = listeningWasPlayingOnPause;
      const cueIdx = listeningResumeCueIdx;
      listeningWasPlayingOnPause = false;
      listeningPhase = 'active';
      listeningPauseReason = '';
      listeningPauseOfferVisible = false;
      listeningInactivitySec = 0;
      startSectionTimer('listening');
      if (shouldResumeAudio) {
        startListeningPlayback(cueIdx, true);
      } else {
        render();
      }
    } else {
      writingPhase = 'active';
      writingPauseReason = '';
      writingPauseOfferVisible = false;
      writingInactivitySec = 0;
      startSectionTimer('writing');
      render();
    }
  }

  function renderGlobalPauseBtn(id: string, paused: boolean, label: string): string {
    const actionLabel = paused ? `Resume ${label}` : `Pause ${label}`;
    const iconSvg = paused
      ? `<svg class="ws-pixel-pause-icon" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="0" width="1" height="9" fill="currentColor"/><rect x="2" y="1" width="1" height="7" fill="currentColor"/><rect x="3" y="1" width="1" height="7" fill="currentColor"/><rect x="4" y="2" width="1" height="5" fill="currentColor"/><rect x="5" y="2" width="1" height="5" fill="currentColor"/><rect x="6" y="3" width="1" height="3" fill="currentColor"/><rect x="7" y="4" width="1" height="1" fill="currentColor"/></svg>`
      : `<svg class="ws-pixel-pause-icon" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="1" width="2" height="7" fill="currentColor"/><rect x="5" y="1" width="2" height="7" fill="currentColor"/></svg>`;
    return `<button type="button" class="ws-pixel-pause-btn ws-pause-btn${paused ? ' is-paused' : ''}" id="${id}" aria-pressed="${paused ? 'true' : 'false'}" aria-label="${esc(actionLabel)}" title="${esc(actionLabel)}">${iconSvg}</button>`;
  }

  function renderGlobalStartBtn(id: string, label: string, showText = false): string {
    const actionLabel = `Start ${label}`;
    const playSvg = `<svg class="ws-pixel-pause-icon" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="0" width="1" height="9" fill="currentColor"/><rect x="2" y="1" width="1" height="7" fill="currentColor"/><rect x="3" y="1" width="1" height="7" fill="currentColor"/><rect x="4" y="2" width="1" height="5" fill="currentColor"/><rect x="5" y="2" width="1" height="5" fill="currentColor"/><rect x="6" y="3" width="1" height="3" fill="currentColor"/><rect x="7" y="4" width="1" height="1" fill="currentColor"/></svg>`;
    return `<button type="button" class="ws-pixel-pause-btn${showText ? ' ws-pixel-start-btn t-micro' : ''}" id="${id}" aria-label="${esc(actionLabel)}" title="${esc(actionLabel)}">${playSvg}${showText ? '<span>Start</span>' : ''}</button>`;
  }

  function renderSectionStartGate(opts: {
    section: TimedSectionKey;
    source: string;
    title: string;
    summary?: string;
    meta: string[];
  }): string {
    return `
      <div class="ws-exam-gate">
        <div class="ws-exam-gate-card">
          <p class="t-micro fw-600" style="color:var(--cobalt);">${esc(opts.source)}</p>
          <h2 class="t-h2" style="margin-top:6px;">${esc(opts.title)}</h2>
          ${opts.summary ? `<p class="t-small" style="margin-top:8px;opacity:0.86;">${esc(opts.summary)}</p>` : ''}
          <div class="ws-exam-gate-meta t-micro tnum">
            ${opts.meta.map((m) => `<span>${esc(m)}</span>`).join('<span aria-hidden="true">·</span>')}
          </div>
          <div class="ws-exam-gate-footer" style="justify-content:flex-end;">
            ${renderGlobalStartBtn(`ws-${opts.section}-start-btn-gate`, opts.section, true)}
          </div>
        </div>
      </div>
    `;
  }

  function renderSectionPauseOverlay(section: TimedSectionKey, label: string, _timeLeft: number, _reason: string): string {
    return `
      <div class="ws-pause-overlay" role="dialog" aria-label="${esc(label)} paused">
        <div class="ws-pause-card">
          <p class="t-micro fw-600" style="color:var(--sodium);">TIME FROZEN</p>
          <h3 class="t-h2" style="color:#FFFFFF;margin-top:4px;">${esc(label)} Paused</h3>
          <div style="margin-top:14px;display:flex;gap:8px;justify-content:center;">
            <button type="button" class="btn-primary btn-sm t-small" id="ws-${section}-resume-btn"><span>Resume</span></button>
          </div>
        </div>
      </div>
    `;
  }

  function getActiveCatalogExam(snap: CloudSnapshot): CatalogExam | null {
    if (!activeCatalogExamId) return null;
    return getCatalogExams(snap.testBank).find((e) => e.id === activeCatalogExamId) || null;
  }

  function isCurrentRunnerSubmitted(): boolean {
    if (activeTab === 'reading') return readingPhase === 'submitted';
    if (activeTab === 'listening') return listeningPhase === 'submitted';
    if (activeTab === 'writing') return writingPhase === 'submitted';
    if (activeTab === 'speaking') return speakingPhase === 'complete';
    return false;
  }

  function pauseActiveRunnerIfNeeded(reasonPrefix = 'Paused when switching section'): void {
    satNavOpen = false;
    satRefSheetOpen = false;
    if (activeTab === 'reading' && readingPhase === 'active') {
      stopSectionTimer('reading');
      readingPhase = 'paused';
      readingPauseReason = `${reasonPrefix} — clock frozen at ${fmtClock(readingTimeLeft)}.`;
      readingPauseOfferVisible = false;
      readingInactivitySec = 0;
    } else if (activeTab === 'listening' && listeningPhase === 'active') {
      stopSectionTimer('listening');
      listeningWasPlayingOnPause = listeningPlaying;
      listeningResumeCueIdx = Math.max(0, listeningCueIdx);
      stopListeningPlayback();
      listeningPhase = 'paused';
      listeningPauseReason = `${reasonPrefix} — clock frozen at ${fmtClock(listeningTimeLeft)}.`;
      listeningPauseOfferVisible = false;
      listeningInactivitySec = 0;
    } else if (activeTab === 'writing' && writingPhase === 'active') {
      stopSectionTimer('writing');
      writingPhase = 'paused';
      writingPauseReason = `${reasonPrefix} — clock frozen at ${fmtClock(writingTimeLeft)}.`;
      writingPauseOfferVisible = false;
      writingInactivitySec = 0;
    } else {
      stopListeningPlayback();
    }
    if (activeTab === 'speaking') {
      cancelSpeakingPreload();
      abortActiveSpeakingRun(true);
      examiner3d.unmount();
    }
  }

  function recordFullExamPartResult(
    testId: string,
    payload: {
      scoreText: string;
      headline: string;
      band: number;
      ratio: number;
      durationSec: number;
    }
  ): void {
    if (runnerMode !== 'full' || !activeFullSitting) return;
    const snap = getCloud();
    const exam = getActiveCatalogExam(snap);
    if (!exam || activeFullSitting.examId !== exam.id) return;
    const part =
      exam.parts[activeCatalogPartIndex] && exam.parts[activeCatalogPartIndex].testId === testId
        ? exam.parts[activeCatalogPartIndex]
        : exam.parts.find((p) => p.testId === testId);
    if (!part) return;
    activeFullSitting.results[part.id] = {
      partId: part.id,
      testId: part.testId,
      code: part.code,
      sectionKey: part.sectionKey,
      scoreText: payload.scoreText,
      headline: payload.headline,
      band: payload.band,
      ratio: payload.ratio,
      durationSec: payload.durationSec,
      completedAtMs: Date.now(),
    };
    activeFullSitting.updatedAtMs = Date.now();
    if (snap.user) {
      saveFullExamSitting(snap.user.uid, activeFullSitting);
    }
  }

  function loadCatalogPartIntoPlayer(
    exam: CatalogExam,
    partIndex: number,
    mode: 'single' | 'full',
    sittingOverride?: FullExamSitting | null
  ): void {
    const safeIdx = Math.max(0, Math.min(exam.parts.length - 1, partIndex));
    const part = exam.parts[safeIdx];
    if (!part) return;

    pauseActiveRunnerIfNeeded();
    selectedModalExamId = null;
    runnerMode = mode;
    activeCatalogExamId = exam.id;
    activeCatalogPartIndex = safeIdx;
    showFullSummary = false;

    if (mode === 'full') {
      const snap = getCloud();
      const sitting: FullExamSitting =
        sittingOverride ||
        activeFullSitting || {
          examId: exam.id,
          partIndex: safeIdx,
          startedAtMs: Date.now(),
          updatedAtMs: Date.now(),
          results: {},
        };
      sitting.partIndex = safeIdx;
      sitting.updatedAtMs = Date.now();
      activeFullSitting = sitting;
      if (snap.user) {
        saveFullExamSitting(snap.user.uid, sitting);
      }
    } else {
      activeFullSitting = null;
    }

    progressFocusExam = exam.examId;
    setStoredFocusExam(exam.examId);

    if (part.workspaceTab === 'reading') {
      const idx = READING_TESTS.findIndex((t) => t.id === part.testId);
      stopSectionTimer('reading');
      readingTestIdx = idx >= 0 ? idx : 0;
      readingSectionIdx = 0;
      satQuestionIdx = 0;
      satNavOpen = false;
      satRefSheetOpen = false;
      readingAnswers = {};
      readingFlags = {};
      readingCrossed = {};
      const loadedTest = READING_TESTS[readingTestIdx];
      readingActiveQ = getTestPaletteItems(loadedTest, {}, {})[0]?.num ?? 1;
      readingPhase = 'idle';
      readingPauseReason = '';
      readingPauseOfferVisible = false;
      readingInactivitySec = 0;
      readingSavedCloud = false;
      readingTimeLeft = loadedTest.durationSec;
    } else if (part.workspaceTab === 'listening') {
      const idx = LISTENING_TESTS.findIndex((t) => t.id === part.testId);
      stopSectionTimer('listening');
      stopListeningPlayback();
      listeningTestIdx = idx >= 0 ? idx : 0;
      listeningSectionIdx = 0;
      listeningAnswers = {};
      listeningPhase = 'idle';
      listeningPauseReason = '';
      listeningPauseOfferVisible = false;
      listeningInactivitySec = 0;
      listeningWasPlayingOnPause = false;
      listeningResumeCueIdx = 0;
      listeningCueIdx = -1;
      listeningPlayCount = 0;
      listeningSavedCloud = false;
      listeningTimeLeft = LISTENING_TESTS[listeningTestIdx].durationSec;
    } else if (part.workspaceTab === 'writing') {
      const snap = getCloud();
      const allPrompts = getAllWritingPrompts(snap);
      const match = allPrompts.find((p) => p.id === part.testId) || allPrompts[0];
      stopSectionTimer('writing');
      writingPromptId = match.id;
      writingSectionIdx = 0;
      writingTimeLeft = match.durationSec;
      writingPhase = 'idle';
      writingPauseReason = '';
      writingPauseOfferVisible = false;
      writingInactivitySec = 0;
      writingResult = writingResultsById[match.id] || null;
      transformEval = transformEvalsById[match.id] || null;
      writingSavedCloud = false;
    } else if (part.workspaceTab === 'speaking') {
      const idx = SPEAKING_TESTS.findIndex((s) => s.id === part.testId);
      speakingTestIdx = idx >= 0 ? idx : 0;
      resetSpeakingExamState(false);
    }

    activeTab = part.workspaceTab;
    window.history.replaceState(
      null,
      '',
      `#/workspace/${part.workspaceTab}?exam=${encodeURIComponent(exam.examId)}&test=${encodeURIComponent(part.testId)}`
    );
    render();
    rootEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function launchFullLengthExam(exam: CatalogExam, resumeExisting: boolean): void {
    const snap = getCloud();
    const uid = snap.user?.uid || 'guest';
    let sitting: FullExamSitting | null = resumeExisting ? loadFullExamSitting(uid, exam.id) : null;
    if (!sitting) {
      clearFullExamSitting(uid, exam.id);
      sitting = {
        examId: exam.id,
        partIndex: 0,
        startedAtMs: Date.now(),
        updatedAtMs: Date.now(),
        results: {},
      };
    }
    let startIdx = 0;
    if (resumeExisting) {
      const firstUnfinished = exam.parts.findIndex((p) => !sitting!.results[p.id]);
      startIdx = firstUnfinished >= 0 ? firstUnfinished : Math.min(sitting.partIndex, exam.parts.length - 1);
    }
    loadCatalogPartIntoPlayer(exam, startIdx, 'full', sitting);
  }

  function returnToCatalog(openModalId: string | null = null): void {
    pauseActiveRunnerIfNeeded('Paused when returning to Exam Catalog');
    showFullSummary = false;
    activeTab = 'catalog';
    selectedModalExamId = openModalId;
    window.history.replaceState(null, '', '#/workspace');
    render();
  }

  async function submitReadingExam(autoTriggered = false): Promise<void> {
    const test = READING_TESTS[readingTestIdx] || READING_TESTS[0];
    stopSectionTimer('reading');
    satNavOpen = false;
    satRefSheetOpen = false;
    readingPauseOfferVisible = false;
    readingPauseReason = '';
    readingInactivitySec = 0;
    readingPhase = 'submitted';
    const evalRes = evaluateReadingTest(test, readingAnswers);
    const nativeScore = buildNativeObjectiveScore(test.examId, test.sectionKey, evalRes.correct, evalRes.total);
    const elapsed = Math.max(10, test.durationSec - readingTimeLeft);
    recordFullExamPartResult(test.id, {
      scoreText: nativeScore.scoreText,
      headline: nativeScore.headline,
      band: nativeScore.compatBand,
      ratio: evalRes.total > 0 ? evalRes.correct / evalRes.total : 0,
      durationSec: elapsed,
    });
    if (autoTriggered) {
      setNotice(`Time is up — Reading submitted (${nativeScore.headline}).`, 'ok');
    }
    render();
    readingSavedCloud = await persistAttemptToCloud({
      skill: 'reading',
      testId: test.id,
      testTitle: test.title,
      band: nativeScore.compatBand,
      scoreText: nativeScore.scoreText,
      durationSec: elapsed,
      summary: `${test.source}: ${nativeScore.headline}.`,
    });
    render();
  }

  async function submitListeningExam(autoTriggered = false): Promise<void> {
    const test = LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0];
    stopSectionTimer('listening');
    stopListeningPlayback();
    listeningWasPlayingOnPause = false;
    listeningPauseOfferVisible = false;
    listeningPauseReason = '';
    listeningInactivitySec = 0;
    listeningPhase = 'submitted';
    let correct = 0;
    test.questions.forEach((q) => {
      const u = (listeningAnswers[q.id] || '').trim().toLowerCase();
      if (q.answers.includes(u)) correct++;
    });
    const nativeScore = buildNativeObjectiveScore(test.examId, test.sectionKey, correct, test.questions.length);
    const elapsed = Math.max(10, test.durationSec - listeningTimeLeft);
    recordFullExamPartResult(test.id, {
      scoreText: nativeScore.scoreText,
      headline: nativeScore.headline,
      band: nativeScore.compatBand,
      ratio: test.questions.length > 0 ? correct / test.questions.length : 0,
      durationSec: elapsed,
    });
    if (autoTriggered) {
      setNotice(`Time is up — Listening submitted (${nativeScore.headline}). Transcript unlocked below.`, 'ok');
    }
    render();
    listeningSavedCloud = await persistAttemptToCloud({
      skill: 'listening',
      testId: test.id,
      testTitle: test.title,
      band: nativeScore.compatBand,
      scoreText: nativeScore.scoreText,
      durationSec: elapsed,
      summary: `${test.source}: ${nativeScore.headline} under ${listeningExamLock ? 'single-play exam lock' : 'practice replay'}.`,
    });
    render();
  }

  function getWritingPack(allPrompts: WritingPrompt[], current: WritingPrompt): WritingPrompt[] {
    if (!current.groupId) return [current];
    const pack = allPrompts.filter((p) => p.groupId === current.groupId);
    return pack.length > 1 ? pack : [current];
  }

  function getWritingTaskStorageKey(promptId: string, taskId: string): string {
    return `${promptId}::${taskId}`;
  }

  async function submitWritingExam(autoTriggered = false): Promise<void> {
    const snap = getCloud();
    const allPrompts = getAllWritingPrompts(snap);
    const current = allPrompts.find((p) => p.id === writingPromptId) || allPrompts[0];
    const elapsedBase = Math.max(20, current.durationSec - writingTimeLeft);

    // Case 1: Multi-task prompt (NEC Part D: Summary/Report/Essay or HSG Part IV: Rewrite + Essay)
    if (current.tasks && current.tasks.length > 0) {
      const tasks = current.tasks;
      let anyReady = false;
      for (const t of tasks) {
        const key = getWritingTaskStorageKey(current.id, t.id);
        if (t.transformItems && t.transformItems.length > 0) {
          const evalRes = evaluateTransformationAnswers(t.transformItems, transformAnswers[key] || {});
          if (evalRes.answeredCount > 0) anyReady = true;
        } else {
          const text = (writingDrafts[key] || '').trim();
          const wc = text ? text.split(/\s+/).filter(Boolean).length : 0;
          if (wc >= 20) anyReady = true;
        }
      }

      if (!anyReady) {
        if (autoTriggered) {
          stopSectionTimer('writing');
          writingPauseOfferVisible = false;
          setNotice('Time is up (00:00) — complete at least one part before scoring.', 'err');
          render();
        } else {
          setNotice('Complete at least one part (fill a transformation blank or write 20+ words) before scoring.', 'err');
          render();
        }
        return;
      }

      stopSectionTimer('writing');
      writingPauseOfferVisible = false;
      writingPauseReason = '';
      writingInactivitySec = 0;
      writingPhase = 'submitted';

      let ratioSum = 0;
      let weightSum = 0;
      let totalWords = 0;
      const noteBits: string[] = [];

      for (const t of tasks) {
        const key = getWritingTaskStorageKey(current.id, t.id);
        if (t.transformItems && t.transformItems.length > 0) {
          const evalRes = evaluateTransformationAnswers(t.transformItems, transformAnswers[key] || {});
          transformEvalsById[key] = evalRes;
          transformEval = evalRes;
          ratioSum += evalRes.ratio * 1;
          weightSum += 1;
          noteBits.push(`${t.shortLabel}: ${evalRes.keyedCount > 0 ? `${evalRes.correctCount}/${evalRes.keyedCount}` : `${evalRes.answeredCount}/${evalRes.totalCount}`}`);
        } else {
          const text = (writingDrafts[key] || '').trim();
          const res = evaluateWritingRubric(text, t.minWords, t.task === 'task1');
          writingResultsById[key] = res;
          if (res.words > 0) {
            const w = t.task === 'task2' ? 2 : 1;
            ratioSum += res.qualityRatio * w;
            weightSum += w;
            totalWords += res.words;
            writingResult = res;
          }
          noteBits.push(`${t.shortLabel}: ${res.words}w`);
        }
      }

      const avgRatio = weightSum > 0 ? ratioSum / weightSum : 0.45;
      const nativeScore = buildNativeRubricScore(
        current.examId,
        current.sectionKey,
        avgRatio,
        avgRatio * 9,
        totalWords > 0 ? `${totalWords}w` : `${tasks.length} parts`
      );
      recordFullExamPartResult(current.id, {
        scoreText: nativeScore.scoreText,
        headline: nativeScore.headline,
        band: nativeScore.compatBand,
        ratio: avgRatio,
        durationSec: elapsedBase,
      });
      if (autoTriggered) {
        setNotice(`Time is up — Writing parts scored (${nativeScore.headline}).`, 'ok');
      }
      render();
      writingSavedCloud = await persistAttemptToCloud({
        skill: 'writing',
        testId: current.id,
        testTitle: current.title,
        band: nativeScore.compatBand,
        scoreText: nativeScore.scoreText,
        durationSec: elapsedBase,
        summary: `${nativeScore.headline} · ${noteBits.join(' · ')}.`,
      });
      render();
      return;
    }

    // Case 2: Sibling Pack (e.g., IELTS Mock 01 Task 1 + Task 2, Cambridge 20, Olympic 30/4) or Standalone prompt
    const pack = getWritingPack(allPrompts, current);
    const readyItems = pack.filter((p) => {
      if (p.transformItems && p.transformItems.length > 0) {
        const evalRes = evaluateTransformationAnswers(p.transformItems, transformAnswers[p.id] || {});
        return evalRes.answeredCount > 0;
      }
      const text = (writingDrafts[p.id] || '').trim();
      const wc = text ? text.split(/\s+/).filter(Boolean).length : 0;
      return wc >= 20;
    });

    if (readyItems.length === 0) {
      const currentIsTf = Boolean(current.transformItems && current.transformItems.length > 0);
      if (autoTriggered) {
        stopSectionTimer('writing');
        writingPauseOfferVisible = false;
        setNotice(
          currentIsTf
            ? 'Time is up (00:00) — fill in transformation answers and click Check & Score.'
            : 'Time is up (00:00) — write at least 20 words and click Score with Rubric when ready.',
          'err'
        );
        render();
      } else {
        setNotice(
          currentIsTf
            ? 'Fill in at least one sentence transformation textbox before checking.'
            : 'Write at least 20 words before running the rubric scorer.',
          'err'
        );
        render();
      }
      return;
    }

    stopSectionTimer('writing');
    writingPauseOfferVisible = false;
    writingPauseReason = '';
    writingInactivitySec = 0;
    writingPhase = 'submitted';

    const scoredEntries: Array<{
      prompt: WritingPrompt;
      band: number;
      scoreText: string;
      headline: string;
      summary: string;
    }> = [];

    for (const p of readyItems) {
      const pElapsed = Math.max(20, p.durationSec - Math.min(p.durationSec, writingTimeLeft));
      if (p.transformItems && p.transformItems.length > 0) {
        const evalRes = evaluateTransformationAnswers(p.transformItems, transformAnswers[p.id] || {});
        transformEvalsById[p.id] = evalRes;
        if (p.id === current.id) transformEval = evalRes;
        const nativeScore = buildNativeRubricScore(
          p.examId,
          p.sectionKey,
          evalRes.ratio,
          evalRes.ratio * 9,
          evalRes.keyedCount > 0
            ? `${evalRes.correctCount}/${evalRes.keyedCount}`
            : `${evalRes.answeredCount}/${evalRes.totalCount}`
        );
        recordFullExamPartResult(p.id, {
          scoreText: nativeScore.scoreText,
          headline: nativeScore.headline,
          band: nativeScore.compatBand,
          ratio: evalRes.ratio,
          durationSec: pElapsed,
        });
        scoredEntries.push({
          prompt: p,
          band: nativeScore.compatBand,
          scoreText: nativeScore.scoreText,
          headline: nativeScore.headline,
          summary: `${nativeScore.headline}. ${evalRes.notes[0] || ''}`,
        });
      } else {
        const text = (writingDrafts[p.id] || '').trim();
        const res = evaluateWritingRubric(text, p.minWords, p.task === 'task1');
        writingResultsById[p.id] = res;
        if (p.id === current.id) writingResult = res;
        const nativeWriting = buildNativeRubricScore(
          p.examId,
          p.sectionKey,
          res.qualityRatio,
          res.overall,
          `${res.words}w`
        );
        recordFullExamPartResult(p.id, {
          scoreText: nativeWriting.scoreText,
          headline: nativeWriting.headline,
          band: nativeWriting.compatBand,
          ratio: res.qualityRatio,
          durationSec: pElapsed,
        });
        const summaryLine =
          p.examId === 'ielts'
            ? `TA/TR ${res.ta.toFixed(1)} · CC ${res.cc.toFixed(1)} · LR ${res.lr.toFixed(1)} · GRA ${res.gra.toFixed(1)}. ${res.notes[0] || ''}`
            : `${nativeWriting.headline} (${res.words} words). ${res.notes[0] || ''}`;
        scoredEntries.push({
          prompt: p,
          band: nativeWriting.compatBand,
          scoreText: nativeWriting.scoreText,
          headline: nativeWriting.headline,
          summary: summaryLine,
        });
      }
    }

    const primaryEntry = scoredEntries.find((e) => e.prompt.id === current.id) || scoredEntries[0];
    if (autoTriggered && primaryEntry) {
      setNotice(`Time is up — Writing scored (${primaryEntry.headline}).`, 'ok');
    }
    render();

    let allSaved = true;
    for (const entry of scoredEntries) {
      const ok = await persistAttemptToCloud({
        skill: 'writing',
        testId: entry.prompt.id,
        testTitle: entry.prompt.title,
        band: entry.band,
        scoreText: entry.scoreText,
        durationSec: elapsedBase,
        summary: entry.summary,
      });
      if (!ok) allSaved = false;
    }
    writingSavedCloud = allSaved;
    render();
  }

  function setNotice(msg: string, kind: 'ok' | 'err' = 'ok'): void {
    statusNotice = msg;
    statusKind = kind;
  }

  async function handleGoogleLogin(): Promise<void> {
    if (authBusy) return;
    authBusy = true;
    statusNotice = '';
    render();
    try {
      await signInWithGoogle();
      setNotice('Signed in with Google. Your IELTS attempts and band goals now sync to Firebase.', 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (msg.includes('popup-closed-by-user')) {
        setNotice('Google sign-in popup was closed before completing authentication.', 'err');
      } else if (msg.includes('popup-blocked')) {
        setNotice('Browser blocked the Google sign-in popup. Please allow popups for this site and try again.', 'err');
      } else {
        setNotice(`Google Sign-In error: ${msg}`, 'err');
      }
    } finally {
      authBusy = false;
      render();
    }
  }

  async function handleSignOut(): Promise<void> {
    if (authBusy) return;
    authBusy = true;
    render();
    try {
      await signOutUser();
      setNotice('Signed out cleanly. Sign back in with Google anytime to resume cloud sync.', 'ok');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Sign-out failed.', 'err');
    } finally {
      authBusy = false;
      render();
    }
  }

  async function persistAttemptToCloud(payload: {
    skill: SkillId;
    testId: string;
    testTitle: string;
    band: number;
    scoreText: string;
    durationSec: number;
    summary: string;
  }): Promise<boolean> {
    const snap = getCloud();
    if (!snap.user) {
      setNotice('Scored locally. Sign in with Google above to save this attempt to your Firebase profile.', 'ok');
      return false;
    }
    savingAttempt = true;
    render();
    try {
      await saveAttempt(snap.user.uid, payload);
      setNotice(`Saved ${payload.scoreText} (${payload.testTitle}) to your Firebase attempt history.`, 'ok');
      return true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save attempt to Firestore.', 'err');
      return false;
    } finally {
      savingAttempt = false;
      render();
    }
  }

  function renderAuthBar(snap: CloudSnapshot): string {
    if (!snap.authReady) {
      return `
        <div class="ws-auth-bar">
          <div class="ws-auth-left">
            <span class="t-micro">Checking Firebase Google session…</span>
          </div>
        </div>
      `;
    }
    if (snap.user) {
      const name = snap.profile?.displayName || snap.user.displayName || 'IELTS Learner';
      const photo = snap.user.photoURL || '';
      return `
        <div class="ws-auth-bar is-signed-in">
          <div class="ws-auth-left">
            ${
              photo
                ? `<img class="ws-avatar" src="${esc(photo)}" alt="${esc(name)}" referrerpolicy="no-referrer"/>`
                : `<span class="ws-avatar-fallback t-micro fw-600">${esc(name.slice(0, 2).toUpperCase())}</span>`
            }
            <div>
              <div class="t-small fw-600">${esc(name)}${snap.isAdmin ? ' · Admin' : ''}</div>
            </div>
          </div>
          <div class="ws-auth-right">
            <button type="button" class="chip-toggle t-micro" id="ws-signout-btn" ${authBusy ? 'disabled' : ''}>(Sign out)</button>
          </div>
        </div>
      `;
    }
    return `
      <div class="ws-auth-bar">
        <div class="ws-auth-left">
          <div>
            <div class="t-small fw-600">Google Sign-In Required · Private Mock Exam Sandbox</div>
            <div class="t-micro">Sign in exclusively with Google via Firebase to unlock Reading, Listening, Writing, and 3D Speaking mock exams before uploading official materials.</div>
          </div>
        </div>
        <div class="ws-auth-right">
          <button type="button" class="ws-google-btn t-small" id="ws-google-login-btn" ${authBusy ? 'disabled' : ''}>
            ${googleMarkSvg()}
            <span>${authBusy ? 'Opening Google…' : 'Continue with Google'}</span>
          </button>
        </div>
      </div>
    `;
  }

  function renderTabStrip(snap: CloudSnapshot): string {
    const tabs: Array<{ id: WorkspaceTab; label: string; route: string }> = [
      { id: 'catalog', label: 'Exam Catalog', route: 'app/catalog' },
      { id: 'progress', label: 'Progress & Results', route: 'app/progress' },
      { id: 'admin', label: 'Test Bank Admin', route: 'app/admin' },
    ];
    const inRunner =
      activeTab === 'reading' ||
      activeTab === 'listening' ||
      activeTab === 'writing' ||
      activeTab === 'speaking';
    return `
      <div class="ws-tabs" role="tablist" aria-label="Workspace tools">
        ${tabs
          .map((t) => {
            const active = activeTab === t.id;
            const badge =
              t.id === 'progress' && snap.user ? ` (${snap.attempts.length})` : '';
            return `
              <button type="button" class="ws-tab-btn t-small" role="tab" aria-selected="${active ? 'true' : 'false'}" data-ws-tab="${t.id}">
                ${pixelIcon(t.id)}
                <span>${esc(t.label)}${esc(badge)}</span>
              </button>
            `;
          })
          .join('')}
        ${
          inRunner
            ? `<div class="ws-tab-active-runner t-micro fw-600" aria-live="polite">
                ${pixelIcon(activeTab)}
                <span>Active Runner · ${esc(SKILL_META[activeTab as SkillId]?.label || activeTab)}</span>
              </div>`
            : ''
        }
      </div>
    `;
  }

  // --- TAB 1: READING & LEXICO-GRAMMAR ADAPTIVE PLAYER ---
  function renderReadingTab(snap: CloudSnapshot): string {
    const test = READING_TESTS[readingTestIdx] || READING_TESTS[0];
    const structured = isStructuredExam(test);
    const isSat = isSatPerQuestionExam(test);
    const readingSubmitted = readingPhase === 'submitted';
    const readingPaused = readingPhase === 'paused';
    const readingActive = readingPhase === 'active';

    const evalRes = evaluateReadingTest(test, readingAnswers);
    const totalQ = getTestTotalQuestionCount(test);
    const answeredCount = evalRes.answered;
    const paletteItems = getTestPaletteItems(
      test,
      readingAnswers,
      readingFlags,
      readingSubmitted ? evalRes : undefined
    );
    const flaggedCount = paletteItems.filter((p) => p.flagged).length;

    const nativeReadingScore = readingSubmitted
      ? buildNativeObjectiveScore(test.examId, test.sectionKey, evalRes.correct, evalRes.total)
      : null;

    return `
      <div class="ws-toolbar">
        <div class="ws-toolbar-group">
          <span class="ws-clock t-lead tnum${readingPaused ? ' is-paused' : ''}" id="ws-reading-clock">${fmtClock(readingTimeLeft)}</span>
          ${
            readingPhase === 'idle'
              ? renderGlobalStartBtn('ws-reading-start-btn', 'Reading')
              : !readingSubmitted
                ? renderGlobalPauseBtn('ws-reading-pause-btn', readingPaused, 'Reading')
                : ''
          }
          <button type="button" class="chip-toggle t-micro" id="ws-reading-reset-btn">(Reset)</button>
        </div>
      </div>

      <div class="ws-section-offer-slot" id="ws-reading-offer-slot">${readingActive && readingPauseOfferVisible ? renderSectionOfferBannerHtml('reading') : ''}</div>

      ${
        readingSubmitted && nativeReadingScore
          ? `
        <div class="ws-result-banner">
          <div>
            <p class="t-micro">(Solution Mode Active · ${esc(nativeReadingScore.sectionBadge)})</p>
            <h2 class="t-lead tnum">${esc(nativeReadingScore.headline)}</h2>
            <p class="t-small" style="margin-top:4px;">${structured ? 'Official answer keys and explanations are unlocked below each item.' : 'Evidence paragraphs are pinned below each question.'} ${readingSavedCloud ? 'Saved to Firebase Firestore.' : snap.user ? 'Saving to Firebase…' : 'Sign in with Google to save this attempt.'}</p>
          </div>
          <div class="ws-toolbar-group">
            ${!readingSavedCloud && !snap.user ? `<button type="button" class="ws-google-btn t-micro" id="ws-reading-save-google">${googleMarkSvg()}<span>Sign in with Google to save</span></button>` : ''}
            <button type="button" class="chip-toggle t-micro" id="ws-reading-retry-btn">(Retry paper)</button>
          </div>
        </div>
      `
          : ''
      }

      ${
        readingPhase === 'idle'
          ? renderSectionStartGate({
              section: 'reading',
              source: test.source,
              title: test.title,
              summary: test.subtitle,
              meta: getTestStartGateMeta(test, fmtClock(test.durationSec)),
            })
          : `<div class="ws-pause-host${readingPaused ? ' is-paused' : ''}">
              ${
                structured
                  ? renderStructuredExamBody({
                      test,
                      activeSectionIdx: readingSectionIdx,
                      answers: readingAnswers,
                      flags: readingFlags,
                      crossed: readingCrossed,
                      activeQ: readingActiveQ,
                      satQuestionIdx,
                      satNavOpen,
                      submitted: readingSubmitted,
                      paused: readingPaused,
                      savingAttempt,
                      evalResult: evalRes,
                    })
                  : `<div class="ws-reading-split">
                      <article class="ws-pane ws-passage-pane" id="ws-passage-pane" aria-label="Reading passage">
                        <p class="t-micro">${esc(test.source)}</p>
                        <h2 class="t-h2" style="margin-top:6px;">${esc(test.title)}</h2>
                        <p class="t-micro" style="margin-top:6px;">Select any phrase and right-click to highlight (or press Alt+H) and ask AIEFL.</p>
                        <div class="ws-passage-body" id="ws-passage-body">
                          ${test.paragraphs
                            .map((p) => {
                              const isEvidence =
                                readingSubmitted &&
                                test.questions.some(
                                  (q) => q.num === readingActiveQ && q.evidenceParagraph === p.label
                                );
                              return `
                                <div class="ws-para${isEvidence ? ' is-evidence' : ''}" data-para="${esc(p.label)}">
                                  <span class="ws-para-tag t-micro fw-600">${esc(p.label)}</span>
                                  <p class="t-body">${esc(p.text)}</p>
                                </div>
                              `;
                            })
                            .join('')}
                        </div>
                      </article>

                      <section class="ws-pane ws-questions-pane" aria-label="Reading questions">
                        <div class="ws-q-head">
                          <span class="t-micro tnum">${answeredCount}/${totalQ} answered · ${flaggedCount} flagged · Alt+N / Alt+P to navigate</span>
                          ${
                            !readingSubmitted
                              ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-reading-submit-btn" ${savingAttempt || readingPaused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
                              : ''
                          }
                        </div>

                        <div class="ws-questions-list">
                          ${test.questions
                            .map((q) => {
                              const val = readingAnswers[q.id] || '';
                              const flagged = Boolean(readingFlags[q.id]);
                              const isCurrent = readingActiveQ === q.num;
                              const isCorrect =
                                readingSubmitted && val.trim().toLowerCase() === q.answer.trim().toLowerCase();
                              return `
                                <div class="ws-q-card${isCurrent ? ' is-current' : ''}${readingSubmitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-q-${q.num}" data-q-num="${q.num}">
                                  <div class="ws-q-top">
                                    <span class="t-micro fw-600 tnum">Q${String(q.num).padStart(2, '0')} · ${q.type.toUpperCase()}</span>
                                    <button type="button" class="chip-toggle t-micro" data-flag-q="${esc(q.id)}" aria-pressed="${flagged ? 'true' : 'false'}">
                                      ${flagged ? '(Flagged)' : '(Flag)'}
                                    </button>
                                  </div>
                                  <p class="t-small fw-600" style="margin-top:8px;">${esc(q.prompt)}</p>
                                  ${
                                    q.options
                                      ? `<div class="ws-options">
                                          ${q.options
                                            .map((opt, oi) => {
                                              const crossKey = `${q.id}:${oi}`;
                                              const crossed = Boolean(readingCrossed[crossKey]);
                                              const checked = val === opt;
                                              return `
                                                <div class="ws-opt-row${crossed ? ' is-crossed' : ''}">
                                                  <label class="ws-opt-label t-small">
                                                    <input type="radio" name="rq-${esc(q.id)}" value="${esc(opt)}" ${checked ? 'checked' : ''} ${readingSubmitted || readingPaused ? 'disabled' : ''} data-rq="${esc(q.id)}"/>
                                                    <span>${esc(opt)}</span>
                                                  </label>
                                                  <button type="button" class="ws-strike-btn t-micro" data-cross="${esc(crossKey)}" aria-pressed="${crossed ? 'true' : 'false'}" title="Cross out option">✕</button>
                                                </div>
                                              `;
                                            })
                                            .join('')}
                                        </div>`
                                      : `<div style="margin-top:10px;">
                                          <input type="text" class="text-input t-small" data-rq-text="${esc(q.id)}" value="${esc(val)}" placeholder="Type ONE WORD from passage…" ${readingSubmitted || readingPaused ? 'disabled' : ''}/>
                                        </div>`
                                  }
                                  ${
                                    readingSubmitted
                                      ? `<div class="ws-solution-box t-micro">
                                          <strong>${isCorrect ? 'Correct' : 'Incorrect'}</strong> · Key: <span class="fw-600">${esc(q.answer)}</span> · Evidence: Paragraph ${esc(q.evidenceParagraph)}<br/>
                                          ${esc(q.explanation)}
                                        </div>`
                                      : ''
                                  }
                                </div>
                              `;
                            })
                            .join('')}
                        </div>
                      </section>
                    </div>`
              }

              ${
                !isSat
                  ? `<div class="ws-palette" aria-label="Question Palette">
                      <span class="t-micro fw-600">Question Palette:</span>
                      <div class="ws-palette-nums">
                        ${paletteItems
                          .map((p) => {
                            const isCurrent = readingActiveQ === p.num;
                            return `<button type="button" class="ws-pal-btn t-micro tnum${p.answered ? ' is-answered' : ''}${p.flagged ? ' is-flagged' : ''}${isCurrent ? ' is-current' : ''}${readingSubmitted ? (p.correct ? ' is-correct' : ' is-wrong') : ''}" data-jump-q="${p.num}" data-jump-sec="${p.sectionIdx}" data-pal-id="${esc(p.id)}">${p.num}${p.flagged ? '*' : ''}</button>`;
                          })
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }
              ${readingPaused ? renderSectionPauseOverlay('reading', 'Reading Exam', readingTimeLeft, readingPauseReason) : ''}
            </div>`
      }
    `;
  }

  // --- TAB 2: LISTENING SECTIONED AUDIO PLAYER ---
  function getListeningSectionsMeta(test: ListeningTest, answers: Record<string, string>) {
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

  function syncListeningCountsDom(root: HTMLElement, test: ListeningTest, answers: Record<string, string>): void {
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

    const progText = root.querySelector<HTMLElement>('[data-listen-progress-text]');
    if (progText) progText.textContent = `${totalAnswered}/${totalQ} answered`;
    const progShort = root.querySelector<HTMLElement>('[data-listen-progress-short]');
    if (progShort) progShort.textContent = `${totalAnswered}/${totalQ}`;

    test.questions.forEach((q) => {
      const pal = root.querySelector<HTMLElement>(`[data-listen-pal-id="${q.id}"]`);
      if (pal) pal.classList.toggle('is-answered', (answers[q.id] || '').trim().length > 0);
    });
  }

  function renderListeningTab(snap: CloudSnapshot): string {
    const test = LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0];
    const totalQ = test.questions.length;
    const totalAnswered = test.questions.filter((q) => (listeningAnswers[q.id] || '').trim().length > 0).length;
    const listeningSubmitted = listeningPhase === 'submitted';
    const listeningPaused = listeningPhase === 'paused';
    const listeningActive = listeningPhase === 'active';

    const secMeta = getListeningSectionsMeta(test, listeningAnswers);
    const hasSections = secMeta.length > 0;
    const showAll = !hasSections || listeningSectionIdx < 0;
    const safeSecIdx = hasSections
      ? Math.max(0, Math.min(secMeta.length - 1, listeningSectionIdx < 0 ? 0 : listeningSectionIdx))
      : 0;
    const visibleMeta = hasSections
      ? showAll
        ? secMeta
        : [secMeta[safeSecIdx]]
      : [];

    const activeCuePart = hasSections && listeningCueIdx >= 0
      ? secMeta.find((m) => listeningCueIdx >= m.cueStart && listeningCueIdx < m.cueEnd)
      : undefined;

    let correctCount = 0;
    if (listeningSubmitted) {
      test.questions.forEach((q) => {
        const u = (listeningAnswers[q.id] || '').trim().toLowerCase();
        if (q.answers.includes(u)) correctCount++;
      });
    }
    const nativeListeningScore = listeningSubmitted
      ? buildNativeObjectiveScore(test.examId, test.sectionKey, correctCount, totalQ)
      : null;
    const progressPct =
      listeningCueIdx < 0
        ? 0
        : Math.min(100, Math.round(((listeningCueIdx + 1) / test.cues.length) * 100));

    const gateMeta = hasSections
      ? [
          `${totalQ} Questions`,
          `${secMeta.length} Parts (${secMeta.map((m) => m.sec.shortLabel).join(' · ')})`,
          `${test.cues.length} Audio Segments`,
          listeningExamLock ? 'Exam Lock: 1 Play Only' : 'Practice Mode: Unlimited Replay',
          `Time Limit: ${fmtClock(test.durationSec)}`,
        ]
      : [
          `${totalQ} Questions`,
          `${test.cues.length} Audio Segments`,
          listeningExamLock ? 'Exam Lock: 1 Play Only' : 'Practice Mode: Unlimited Replay',
          `Time Limit: ${fmtClock(test.durationSec)}`,
        ];

    const renderListeningQuestionCard = (q: ListeningTest['questions'][number]) => {
      const val = listeningAnswers[q.id] || '';
      const isCorrect =
        listeningSubmitted && q.answers.includes(val.trim().toLowerCase());
      return `
        <div class="ws-q-card${listeningSubmitted ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}" id="ws-lq-${q.num}">
          <div class="ws-q-top">
            <span class="t-micro fw-600 tnum">Q${String(q.num).padStart(2, '0')} · ${q.type === 'completion' ? `COMPLETION (${esc(q.wordLimit || 'ONE WORD')})` : 'MULTIPLE CHOICE'}</span>
          </div>
          <p class="t-small fw-600" style="margin-top:6px;">${esc(q.prompt)}</p>
          ${
            q.options
              ? `<div class="ws-options">
                  ${q.options
                    .map(
                      (opt) => `
                    <label class="ws-opt-label t-small">
                      <input type="radio" name="lq-${esc(q.id)}" value="${esc(opt)}" ${val === opt ? 'checked' : ''} ${listeningSubmitted || listeningPaused ? 'disabled' : ''} data-lq="${esc(q.id)}"/>
                      <span>${esc(opt)}</span>
                    </label>
                  `
                    )
                    .join('')}
                </div>`
              : `<div style="margin-top:8px;">
                  <input type="text" class="text-input t-small" data-lq-text="${esc(q.id)}" value="${esc(val)}" placeholder="Enter answer (${esc(q.wordLimit || 'ONE WORD')})…" ${listeningSubmitted || listeningPaused ? 'disabled' : ''}/>
                </div>`
          }
          ${
            listeningSubmitted
              ? `<div class="ws-solution-box t-micro">
                  <strong>${isCorrect ? 'Correct' : 'Check spelling / distractor'}</strong> · Accepted key: <span class="fw-600">${esc(q.answers[0])}</span><br/>
                  ${esc(q.explanation)}
                </div>`
              : ''
          }
        </div>
      `;
    };

    const sectionTabsHtml =
      secMeta.length > 1
        ? `
          <div class="ws-sec-bar" role="tablist" aria-label="Listening parts">
            <div class="ws-sec-tabs">
              ${secMeta
                .map((m) => {
                  const isActive = !showAll && m.idx === safeSecIdx;
                  return `
                    <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="ws-sec-tab t-micro${isActive ? ' is-active' : ''}${m.answered === m.total ? ' is-complete' : ''}" data-listening-sec="${m.idx}">
                      <span class="fw-600">${esc(m.sec.shortLabel)}</span>
                      <span class="tnum ws-sec-tab-count" data-listen-tab-count="${m.idx}">${m.answered}/${m.total}</span>
                    </button>
                  `;
                })
                .join('')}
              <button type="button" role="tab" aria-selected="${showAll ? 'true' : 'false'}" class="ws-sec-tab t-micro${showAll ? ' is-active' : ''}" data-listening-sec="-1">
                <span class="fw-600">All Parts</span>
                <span class="tnum ws-sec-tab-count" data-listen-progress-short>${totalAnswered}/${totalQ}</span>
              </button>
            </div>
            <div class="ws-sec-bar-right">
              <span class="t-micro tnum" data-listen-progress-text>${totalAnswered}/${totalQ} answered</span>
              ${
                !listeningSubmitted
                  ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-listen-submit-top" ${savingAttempt || listeningPaused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
                  : ''
              }
            </div>
          </div>
        `
        : '';

    const partPagerHtml =
      secMeta.length > 1 && !showAll
        ? `
          <div class="ws-sec-pager">
            <div>
              ${
                safeSecIdx > 0
                  ? `<button type="button" class="chip-toggle t-micro" data-listening-sec="${safeSecIdx - 1}">← Previous: ${esc(secMeta[safeSecIdx - 1].sec.shortLabel)}</button>`
                  : ''
              }
            </div>
            <div>
              ${
                safeSecIdx < secMeta.length - 1
                  ? `<button type="button" class="btn-primary btn-sm t-micro" data-listening-sec="${safeSecIdx + 1}"><span>Next: ${esc(secMeta[safeSecIdx + 1].sec.shortLabel)} →</span></button>`
                  : !listeningSubmitted
                    ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-listen-submit-bottom" ${savingAttempt || listeningPaused ? 'disabled' : ''}><span>Submit &amp; Score Full Paper</span></button>`
                    : ''
              }
            </div>
          </div>
        `
        : '';

    const qSecById = new Map<string, number>();
    secMeta.forEach((m) => {
      m.sec.questions.forEach((q) => qSecById.set(q.id, m.idx));
    });

    return `
      <div class="ws-toolbar">
        <div class="ws-toolbar-group">
          <select id="ws-listening-select" aria-label="Listening Section" class="text-input ws-select t-small" ${listeningActive || listeningPaused ? 'disabled' : ''}>
            ${LISTENING_TESTS.map((t, i) => `<option value="${i}" ${i === listeningTestIdx ? 'selected' : ''}>${esc(t.source)} — ${esc(t.title)}</option>`).join('')}
          </select>
        </div>
        <div class="ws-toolbar-group">
          <span class="ws-clock t-lead tnum${listeningPaused ? ' is-paused' : ''}" id="ws-listening-clock">${fmtClock(listeningTimeLeft)}</span>
          ${
            listeningPhase === 'idle'
              ? renderGlobalStartBtn('ws-listening-start-btn', 'Listening')
              : !listeningSubmitted
                ? renderGlobalPauseBtn('ws-listening-pause-btn', listeningPaused, 'Listening')
                : ''
          }
          <button type="button" class="chip-toggle ws-icon-btn t-micro" id="ws-listen-reset-btn" aria-label="Reset Listening section" title="Reset Listening section">
            <svg class="ws-ctrl-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">
              <path d="M13 8a5 5 0 1 1-1.5-3.5L13 6"/>
              <path d="M13 2.5V6H9.5"/>
            </svg>
          </button>
        </div>
      </div>

      <div class="ws-section-offer-slot" id="ws-listening-offer-slot">${listeningActive && listeningPauseOfferVisible ? renderSectionOfferBannerHtml('listening') : ''}</div>

      ${
        listeningPhase === 'idle'
          ? renderSectionStartGate({
              section: 'listening',
              source: `${test.partLabel} · ${test.source}`,
              title: test.title,
              meta: gateMeta,
            })
          : `<div class="ws-pause-host${listeningPaused ? ' is-paused' : ''}">
              <div class="ws-audio-deck">
                <div class="ws-audio-top">
                  <div>
                    <p class="t-micro">${esc(test.partLabel)} · ${esc(test.source)}</p>
                    <h2 class="t-lead" style="margin-top:4px;">${esc(test.title)}</h2>
                    <p class="t-micro" style="margin-top:4px;">${esc(test.instructions)}</p>
                  </div>
                  <div class="ws-toolbar-group">
                    ${
                      !listeningSubmitted
                        ? `<button type="button" class="chip-toggle ws-icon-btn ws-icon-btn-sq t-small" id="ws-listen-submit-btn" aria-label="Submit &amp; Unlock Transcript" title="Submit &amp; Unlock Transcript" ${savingAttempt || listeningPaused ? 'disabled' : ''}>
                            <svg class="ws-ctrl-icon ws-ctrl-icon-lg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true">
                              <path d="M3 8.5l3.5 3.5L13 4.5"/>
                            </svg>
                          </button>`
                        : `<button type="button" class="chip-toggle t-small" id="ws-listen-retry-btn">(Retry Section)</button>`
                    }
                  </div>
                </div>
                <div class="ws-audio-bar-wrap">
                  <div class="ws-audio-bar"><div class="ws-audio-fill" style="transform:scaleX(${(progressPct / 100).toFixed(3)})"></div></div>
                  <div class="ws-audio-meta t-micro tnum">
                    <span>${listeningPlaying && listeningCueIdx >= 0 ? `Speaking: ${esc(test.cues[listeningCueIdx].speaker)} (Segment ${listeningCueIdx + 1}/${test.cues.length}${activeCuePart ? ` · ${esc(activeCuePart.sec.shortLabel)}` : ''})` : listeningPlayCount > 0 ? `Completed ${listeningPlayCount} playback${listeningPlayCount === 1 ? '' : 's'}` : 'Ready · Auto-plays when timer starts'}</span>
                    <span>${progressPct}%</span>
                  </div>
                </div>
              </div>

              ${
                listeningSubmitted && nativeListeningScore
                  ? `
                <div class="ws-result-banner">
                  <div>
                    <p class="t-micro">(Solution Review · ${esc(nativeListeningScore.sectionBadge)})</p>
                    <h2 class="t-lead tnum">${esc(nativeListeningScore.headline)}</h2>
                    <p class="t-small" style="margin-top:4px;">Full audio transcript is now unlocked below with highlighted answer cues. ${listeningSavedCloud ? 'Saved to Firebase Firestore.' : snap.user ? 'Saving…' : 'Sign in with Google to save.'}</p>
                  </div>
                </div>
              `
                  : ''
              }

              <div class="ws-structured-paper" style="margin-top:16px;">
                ${sectionTabsHtml}
                <div class="ws-listening-grid" style="${secMeta.length > 1 ? 'margin-top:16px;' : ''}">
                  <div class="ws-pane">
                    ${
                      hasSections
                        ? `<div class="ws-listening-parts-stack">
                            ${visibleMeta
                              .map(
                                (m) => `
                              <div class="ws-listening-part-block">
                                <div class="ws-tpl-head">
                                  <div class="ws-tpl-head-copy">
                                    <div class="ws-tpl-eyebrow t-micro fw-600">
                                      <span>${esc(m.sec.shortLabel)}</span>
                                      <span aria-hidden="true">·</span>
                                      <span class="tnum" data-listen-sec-header-count="${esc(m.sec.id)}">${m.answered}/${m.total} answered</span>
                                    </div>
                                    <h3 class="t-lead" style="margin-top:4px;">${esc(m.sec.title)}</h3>
                                    <p class="t-small ws-tpl-inst">${esc(m.sec.instructions)}</p>
                                  </div>
                                </div>
                                <div class="ws-questions-list" style="margin-top:12px;">
                                  ${m.sec.questions.map((q) => renderListeningQuestionCard(q)).join('')}
                                </div>
                              </div>
                            `
                              )
                              .join('')}
                          </div>`
                        : `<p class="t-micro fw-600">Questions 1–${totalQ}</p>
                           <div class="ws-questions-list" style="margin-top:12px;">
                             ${test.questions.map((q) => renderListeningQuestionCard(q)).join('')}
                           </div>`
                    }
                  </div>

                  <div class="ws-pane">
                    <p class="t-micro fw-600">Audio Transcript Verification${!showAll && hasSections ? ` · ${esc(secMeta[safeSecIdx].sec.shortLabel)}` : ''}</p>
                    ${
                      listeningSubmitted
                        ? hasSections
                          ? `<div class="ws-transcript-list">
                              ${visibleMeta
                                .map(
                                  (m) => `
                                <div class="ws-listening-part-transcript">
                                  ${showAll ? `<div class="t-micro fw-600" style="color:var(--cobalt);margin-bottom:6px;">${esc(m.sec.title)}</div>` : ''}
                                  ${m.sec.cues
                                    .map((c, localIdx) => {
                                      const globalIdx = m.cueStart + localIdx;
                                      let htmlText = esc(c.text);
                                      if (c.highlightPhrase) {
                                        const re = new RegExp(`(${c.highlightPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i');
                                        htmlText = htmlText.replace(re, '<mark class="ws-hl-mint">$1</mark>');
                                      }
                                      return `<div class="ws-cue-row${listeningCueIdx === globalIdx && listeningPlaying ? ' is-live' : ''}">
                                        <span class="t-micro fw-600">${esc(c.speaker)}:</span>
                                        <span class="t-small">${htmlText}</span>
                                      </div>`;
                                    })
                                    .join('')}
                                </div>
                              `
                                )
                                .join('')}
                            </div>`
                          : `<div class="ws-transcript-list">
                              ${test.cues
                                .map((c, idx) => {
                                  let htmlText = esc(c.text);
                                  if (c.highlightPhrase) {
                                    const re = new RegExp(`(${c.highlightPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i');
                                    htmlText = htmlText.replace(re, '<mark class="ws-hl-mint">$1</mark>');
                                  }
                                  return `<div class="ws-cue-row${listeningCueIdx === idx && listeningPlaying ? ' is-live' : ''}">
                                    <span class="t-micro fw-600">${esc(c.speaker)}:</span>
                                    <span class="t-small">${htmlText}</span>
                                  </div>`;
                                })
                                .join('')}
                            </div>`
                        : `<div class="ws-locked-transcript">
                            <p class="t-small fw-600">Transcript hidden during active Listening attempt.</p>
                            <p class="t-micro" style="margin-top:6px;">Submit your answers to unlock the full synchronized transcript with highlighted distractor corrections and replay controls.</p>
                          </div>`
                    }
                  </div>
                </div>
                ${partPagerHtml}
              </div>

              <div class="ws-palette" aria-label="Listening Question Palette">
                <span class="t-micro fw-600">Question Palette:</span>
                <div class="ws-palette-nums">
                  ${test.questions
                    .map((q) => {
                      const answered = (listeningAnswers[q.id] || '').trim().length > 0;
                      const ok = listeningSubmitted && q.answers.includes((listeningAnswers[q.id] || '').trim().toLowerCase());
                      const secIdx = qSecById.get(q.id) ?? 0;
                      return `<button type="button" class="ws-pal-btn t-micro tnum${answered ? ' is-answered' : ''}${listeningSubmitted ? (ok ? ' is-correct' : ' is-wrong') : ''}" data-listen-jump-q="${q.num}" data-listen-jump-sec="${secIdx}" data-listen-pal-id="${esc(q.id)}">${q.num}</button>`;
                    })
                    .join('')}
                </div>
              </div>
              ${listeningPaused ? renderSectionPauseOverlay('listening', 'Listening Section', listeningTimeLeft, listeningPauseReason) : ''}
            </div>`
      }
    `;
  }

  // --- TAB 3: WRITING STUDIO + SENTENCE TRANSFORMATION + CUSTOM FORM RECEPTION ---
  function getAllWritingPrompts(snap: CloudSnapshot): WritingPrompt[] {
    const localTransforms: WritingPrompt[] = customTransformSets.map((set) => ({
      id: set.id,
      examId: 'olympic304',
      sectionKey: 'transform',
      task: 'task1',
      source: set.source,
      title: set.title,
      durationSec: set.durationSec,
      minWords: Math.max(20, set.items.length * 5),
      prompt: 'Complete the second sentence so that it has a similar meaning to the first sentence, using the word given in brackets without changing it.',
      transformItems: set.items,
      isCustomLocal: true,
    }));

    const customWriting: WritingPrompt[] = snap.testBank
      .filter((item) => item.skill === 'writing' && (item.published || snap.isAdmin))
      .map((item) => {
        const isTransform = looksLikeTransformationPrompt(item.prompt);
        const srcLower = `${item.source} ${item.title}`.toLowerCase();
        const examId: ExamId = isTransform || /olympic/.test(srcLower)
          ? 'olympic304'
          : /\bhsg\b/.test(srcLower)
            ? 'hsg'
            : /\bnec\b|hsgqg/.test(srcLower)
              ? 'nec'
              : 'ielts';
        const sectionKey = isTransform || examId === 'olympic304' ? 'transform' : 'writing';
        const parsedItems = isTransform ? parseTransformationWorksheet(item.prompt) : undefined;
        return {
          id: item.id,
          examId,
          sectionKey,
          task: (isTransform ? 'task1' : 'task2') as 'task1' | 'task2',
          source: `${item.source} (Custom Bank)`,
          title: item.title,
          durationSec: isTransform ? 1200 : 2400,
          minWords: isTransform ? Math.max(20, (parsedItems?.length || 4) * 5) : 250,
          prompt: isTransform
            ? 'Complete the second sentence so that it has a similar meaning to the first sentence, using the starter or keyword given without changing it.'
            : item.prompt,
          transformItems: parsedItems && parsedItems.length > 0 ? parsedItems : undefined,
        };
      });
    return [...WRITING_PROMPTS, ...localTransforms, ...customWriting];
  }

  interface WritingUnitDescriptor {
    storageKey: string;
    promptObj: WritingPrompt;
    taskBlock?: WritingTaskBlock;
    title: string;
    source: string;
    shortLabel: string;
    taskType: 'task1' | 'task2';
    minWords: number;
    promptText: string;
    sourcePassage?: string;
    chartSpec?: WritingPrompt['chartSpec'];
    tableData?: WritingPrompt['tableData'];
    transformItems?: WritingPrompt['transformItems'];
    isCustomLocal?: boolean;
  }

  function buildWritingUnitDescriptors(
    current: WritingPrompt,
    allPrompts: WritingPrompt[]
  ): { mode: 'tasks' | 'pack' | 'single'; units: WritingUnitDescriptor[]; packPrompts: WritingPrompt[] } {
    if (current.tasks && current.tasks.length > 0) {
      return {
        mode: 'tasks',
        packPrompts: [current],
        units: current.tasks.map((t) => ({
          storageKey: getWritingTaskStorageKey(current.id, t.id),
          promptObj: current,
          taskBlock: t,
          title: t.title,
          source: current.source,
          shortLabel: t.shortLabel,
          taskType: t.task,
          minWords: t.minWords,
          promptText: t.prompt,
          sourcePassage: t.sourcePassage,
          chartSpec: t.chartSpec,
          tableData: t.tableData,
          transformItems: t.transformItems,
        })),
      };
    }
    const pack = getWritingPack(allPrompts, current);
    if (pack.length > 1) {
      return {
        mode: 'pack',
        packPrompts: pack,
        units: pack.map((p) => ({
          storageKey: p.id,
          promptObj: p,
          title: p.title,
          source: p.source,
          shortLabel: p.shortLabel || p.title,
          taskType: p.task,
          minWords: p.minWords,
          promptText: p.prompt,
          sourcePassage: p.sourcePassage,
          chartSpec: p.chartSpec,
          tableData: p.tableData,
          transformItems: p.transformItems,
          isCustomLocal: p.isCustomLocal,
        })),
      };
    }
    return {
      mode: 'single',
      packPrompts: [current],
      units: [
        {
          storageKey: current.id,
          promptObj: current,
          title: current.title,
          source: current.source,
          shortLabel: current.shortLabel || current.title,
          taskType: current.task,
          minWords: current.minWords,
          promptText: current.prompt,
          sourcePassage: current.sourcePassage,
          chartSpec: current.chartSpec,
          tableData: current.tableData,
          transformItems: current.transformItems,
          isCustomLocal: current.isCustomLocal,
        },
      ],
    };
  }

  function getWritingUnitShortCount(unit: WritingUnitDescriptor): { text: string; done: boolean } {
    if (unit.transformItems && unit.transformItems.length > 0) {
      const map = transformAnswers[unit.storageKey] || {};
      const filled = unit.transformItems.filter((it) => (map[it.id] || '').trim().length > 0).length;
      return {
        text: `${filled}/${unit.transformItems.length}`,
        done: filled === unit.transformItems.length && unit.transformItems.length > 0,
      };
    }
    const draft = writingDrafts[unit.storageKey] || '';
    const words = draft.trim() ? draft.trim().split(/\s+/).filter(Boolean).length : 0;
    return {
      text: `${words}w`,
      done: words >= unit.minWords,
    };
  }

  function renderWritingTab(snap: CloudSnapshot): string {
    const allPrompts = getAllWritingPrompts(snap);
    const current = allPrompts.find((p) => p.id === writingPromptId) || allPrompts[0];
    const { mode, units } = buildWritingUnitDescriptors(current, allPrompts);

    const hasTabs = units.length > 1;
    const showAll = hasTabs && writingSectionIdx < 0;
    let activeUnitIdx = 0;
    if (mode === 'pack') {
      const idxByPrompt = units.findIndex((u) => u.promptObj.id === current.id);
      activeUnitIdx = idxByPrompt >= 0 ? idxByPrompt : 0;
    } else if (mode === 'tasks') {
      activeUnitIdx = Math.max(0, Math.min(units.length - 1, writingSectionIdx < 0 ? 0 : writingSectionIdx));
    }

    const visibleUnits = hasTabs ? (showAll ? units : [units[activeUnitIdx]]) : units;

    const writingSubmitted = writingPhase === 'submitted';
    const writingPaused = writingPhase === 'paused';
    const writingActive = writingPhase === 'active';

    const gateSummary =
      mode === 'tasks'
        ? `${units.length} integrated writing parts (${units.map((u) => u.shortLabel).join(', ')}). Click Start to unlock all parts and begin.`
        : mode === 'pack'
          ? `${units.length} linked tasks (${units.map((u) => u.shortLabel).join(', ')}). Switch freely between tasks or view All Tasks.`
          : current.transformItems && current.transformItems.length > 0
            ? `${current.transformItems.length} inline-textbox sentence transformation items. Click Start to reveal the items and start the countdown clock.`
            : `${current.task === 'task1' ? 'Task 1 Visual Data Report' : 'Task 2 Academic Essay'} (minimum ${current.minWords} words). Click Start to reveal the prompt and begin writing.`;

    const gateMeta =
      mode === 'tasks'
        ? [`${units.length} Parts (${units.map((u) => u.shortLabel).join(' · ')})`, `Time Limit: ${fmtClock(current.durationSec)}`]
        : mode === 'pack'
          ? [`${units.length} Tasks (${units.map((u) => u.shortLabel).join(' · ')})`, `Time Limit: ${fmtClock(current.durationSec)}`]
          : current.transformItems && current.transformItems.length > 0
            ? [`${current.transformItems.length} Transformation Items`, `Time Limit: ${fmtClock(current.durationSec)}`]
            : [`${current.task === 'task1' ? '1/3 Weight' : '2/3 Weight'}`, `Target: ${current.minWords}+ words`, `Time Limit: ${fmtClock(current.durationSec)}`];

    const completedUnits = units.filter((u) => getWritingUnitShortCount(u).done).length;

    const tabsHtml =
      hasTabs
        ? `
          <div class="ws-sec-bar" role="tablist" aria-label="Writing tasks">
            <div class="ws-sec-tabs">
              ${units
                .map((u, idx) => {
                  const isActive = !showAll && idx === activeUnitIdx;
                  const stat = getWritingUnitShortCount(u);
                  const dataAttr =
                    mode === 'pack'
                      ? `data-writing-group-id="${esc(u.promptObj.id)}"`
                      : `data-writing-sec="${idx}"`;
                  return `
                    <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="ws-sec-tab t-micro${isActive ? ' is-active' : ''}${stat.done ? ' is-complete' : ''}" ${dataAttr}>
                      <span class="fw-600">${esc(u.shortLabel)}</span>
                      <span class="tnum ws-sec-tab-count" data-writing-tab-count="${esc(u.storageKey)}">${esc(stat.text)}</span>
                    </button>
                  `;
                })
                .join('')}
              <button type="button" role="tab" aria-selected="${showAll ? 'true' : 'false'}" class="ws-sec-tab t-micro${showAll ? ' is-active' : ''}" ${mode === 'pack' ? 'data-writing-all="1"' : 'data-writing-sec="-1"'}>
                <span class="fw-600">${mode === 'pack' ? 'All Tasks' : 'All Parts'}</span>
                <span class="tnum ws-sec-tab-count" data-writing-pack-count>${completedUnits}/${units.length}</span>
              </button>
            </div>
            <div class="ws-sec-bar-right">
              <span class="t-micro tnum">${completedUnits}/${units.length} ready</span>
              ${
                !writingSubmitted
                  ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-writing-submit-top" ${savingAttempt || writingPaused ? 'disabled' : ''}><span>${mode === 'pack' ? 'Submit All Tasks' : 'Submit &amp; Score All Parts'}</span></button>`
                  : `<button type="button" class="chip-toggle t-micro" id="ws-writing-retry-btn">(Retry Writing)</button>`
              }
            </div>
          </div>
        `
        : '';

    const pagerHtml =
      hasTabs && !showAll
        ? `
          <div class="ws-sec-pager">
            <div>
              ${
                activeUnitIdx > 0
                  ? `<button type="button" class="chip-toggle t-micro" ${mode === 'pack' ? `data-writing-group-id="${esc(units[activeUnitIdx - 1].promptObj.id)}"` : `data-writing-sec="${activeUnitIdx - 1}"`}>← Previous: ${esc(units[activeUnitIdx - 1].shortLabel)}</button>`
                  : ''
              }
            </div>
            <div>
              ${
                activeUnitIdx < units.length - 1
                  ? `<button type="button" class="btn-primary btn-sm t-micro" ${mode === 'pack' ? `data-writing-group-id="${esc(units[activeUnitIdx + 1].promptObj.id)}"` : `data-writing-sec="${activeUnitIdx + 1}"`}><span>Next: ${esc(units[activeUnitIdx + 1].shortLabel)} →</span></button>`
                  : !writingSubmitted
                    ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-writing-submit-bottom" ${savingAttempt || writingPaused ? 'disabled' : ''}><span>Score All ${mode === 'pack' ? 'Tasks' : 'Parts'}</span></button>`
                    : ''
              }
            </div>
          </div>
        `
        : '';

    const renderSingleWritingUnit = (u: WritingUnitDescriptor, showUnitSubmitBtn: boolean): string => {
      const tfItems = u.transformItems || [];
      if (tfItems.length > 0) {
        const tfMap = transformAnswers[u.storageKey] || {};
        const tfFilledCount = tfItems.filter((it) => (tfMap[it.id] || '').trim().length > 0).length;
        const unitEval =
          transformEvalsById[u.storageKey] ||
          (u.storageKey === current.id ? transformEval : null);
        const evalById = new Map((unitEval?.itemResults || []).map((r) => [r.itemId, r]));
        const nativeTransformScore = unitEval
          ? buildNativeRubricScore(
              u.promptObj.examId,
              u.promptObj.sectionKey,
              unitEval.ratio,
              unitEval.ratio * 9,
              `${unitEval.keyedCount > 0 ? `${unitEval.correctCount}/${unitEval.keyedCount}` : `${unitEval.answeredCount}/${unitEval.totalCount}`}`
            )
          : null;
        return `
          <section class="ws-tf-sheet">
            <div class="ws-tf-sheet-head">
              <div>
                <p class="t-micro">${esc(u.source)} · ${tfItems.length} item${tfItems.length === 1 ? '' : 's'}</p>
                <h2 class="t-h2" style="margin-top:6px;">${esc(u.title)}</h2>
                <p class="t-body" style="margin-top:8px;">${esc(u.promptText)}</p>
              </div>
              <div class="ws-toolbar-group">
                <span class="t-micro tnum" data-tf-stats-key="${esc(u.storageKey)}" id="ws-tf-filled-stats">${tfFilledCount} / ${tfItems.length} blanks filled</span>
                ${
                  u.isCustomLocal
                    ? `<button type="button" class="btn-text t-micro u-anim" id="ws-tf-delete-local-btn">(Delete Custom Set)</button>`
                    : ''
                }
                ${
                  showUnitSubmitBtn
                    ? !writingSubmitted
                      ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-tf-submit-btn" ${savingAttempt || writingPaused ? 'disabled' : ''}><span>Check &amp; Score Transformations</span></button>`
                      : `<button type="button" class="chip-toggle t-small" id="ws-writing-retry-btn">(Retry Drill)</button>`
                    : ''
                }
              </div>
            </div>

            <ol class="ws-tf-list">
              ${tfItems
                .map((item) => {
                  const userVal = tfMap[item.id] || '';
                  const res = evalById.get(item.id);
                  const inputCls = res
                    ? res.isCorrect === true
                      ? ' is-correct'
                      : res.isCorrect === false
                        ? ' is-wrong'
                        : ''
                    : '';
                  return `
                    <li class="ws-tf-item">
                      <div class="ws-tf-prompt-line t-body">
                        <span class="ws-tf-num tnum">${item.num}.</span>
                        <span>${esc(item.original)}</span>
                        ${item.keyword ? `<strong class="ws-tf-kw">(${esc(item.keyword)})</strong>` : ''}
                      </div>
                      <div class="ws-tf-blank-row t-body">
                        ${item.prefix ? `<span>${esc(item.prefix)}</span>` : ''}
                        <input
                          type="text"
                          class="ws-tf-input t-body${inputCls}"
                          data-tf-item="${esc(item.id)}"
                          data-tf-group="${esc(u.storageKey)}"
                          value="${esc(userVal)}"
                          placeholder="Type answer..."
                          autocomplete="off"
                          spellcheck="false"
                          aria-label="Item ${item.num} transformation textbox"
                          ${writingPaused ? 'disabled' : ''}
                        />
                        ${item.suffix ? `<span>${esc(item.suffix)}</span>` : ''}
                      </div>
                      ${
                        res
                          ? `<div class="ws-tf-feedback t-small">
                              ${
                                res.isCorrect === true
                                  ? `<strong style="color:#1A7A54;">Correct</strong>`
                                  : res.isCorrect === false
                                    ? `<strong style="color:#B42318;">Review</strong> · Suggested key: <strong>${esc(res.acceptedAnswers[0] || '')}</strong>${res.acceptedAnswers.length > 1 ? ` (or ${res.acceptedAnswers.slice(1, 3).map((a) => esc(a)).join(' / ')})` : ''}`
                                    : `<strong>Recorded</strong>${res.filled ? '' : ' (left blank)'}`
                              }
                              ${res.note ? ` · <span style="opacity:0.82;">${esc(res.note)}</span>` : ''}
                            </div>`
                          : ''
                      }
                    </li>
                  `;
                })
                .join('')}
            </ol>

            ${
              unitEval && nativeTransformScore
                ? `
              <div class="ws-rubric-panel">
                <div class="ws-rubric-head">
                  <div>
                    <p class="t-micro">(${esc(nativeTransformScore.sectionBadge)} Score Breakdown)</p>
                    <h3 class="t-lead tnum">${esc(nativeTransformScore.headline)}</h3>
                  </div>
                  <span class="t-micro">${writingSavedCloud ? 'Saved to Firebase' : snap.user ? 'Syncing…' : 'Local score only'}</span>
                </div>
                <ul class="access-list t-small" style="margin-top:10px;">
                  ${unitEval.notes.map((n) => `<li>${esc(n)}</li>`).join('')}
                </ul>
              </div>
            `
                : ''
            }
          </section>
        `;
      }

      const draft = writingDrafts[u.storageKey] || '';
      const words = draft.trim() ? draft.trim().split(/\s+/).filter(Boolean).length : 0;
      const paragraphs = draft.trim() ? draft.trim().split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
      const meetsFloor = words >= u.minWords;
      const chartSvg = u.chartSpec
        ? renderChartModule(u.chartSpec)
        : u.tableData
          ? renderChartModule(tableDataToBarSpec(u.tableData))
          : '';
      const unitResult =
        writingResultsById[u.storageKey] ||
        (u.storageKey === current.id ? writingResult : null);

      return `
        <div class="ws-reading-split">
          <article class="ws-pane">
            <p class="t-micro">${esc(u.source)} · ${u.taskType === 'task1' ? 'Task 1' : 'Task 2'} · Target ${u.minWords}+ words</p>
            <h2 class="t-h2" style="margin-top:6px;">${esc(u.title)}</h2>
            ${
              u.sourcePassage
                ? `<div class="ws-writing-source-box">
                    <div class="t-micro fw-600" style="color:var(--cobalt);margin-bottom:6px;">SOURCE EXTRACT TO SUMMARISE</div>
                    <p class="t-body" style="line-height:1.7;">${esc(u.sourcePassage)}</p>
                  </div>`
                : ''
            }
            <p class="t-body" style="margin-top:12px;">${esc(u.promptText)}</p>
            ${chartSvg}
            ${
              u.tableData
                ? `
              <table class="data-table" style="margin-top:16px;">
                <caption class="t-micro">${esc(u.tableData.caption)}</caption>
                <thead><tr>${u.tableData.headers.map((h) => `<th class="t-micro">${esc(h)}</th>`).join('')}</tr></thead>
                <tbody>
                  ${u.tableData.rows.map((row) => `<tr>${row.map((cell) => `<td class="t-small tnum">${esc(String(cell))}</td>`).join('')}</tr>`).join('')}
                </tbody>
              </table>
            `
                : ''
            }
          </article>

          <section class="ws-pane">
            <div class="ws-q-head">
              <span class="t-micro tnum" data-writing-stats-key="${esc(u.storageKey)}" data-min-words="${u.minWords}">
                <strong style="color:${meetsFloor ? '#1A7A54' : '#0A0A0A'}">${words} / ${u.minWords}+ words</strong> · ${paragraphs} paragraph${paragraphs === 1 ? '' : 's'}
              </span>
              ${
                showUnitSubmitBtn
                  ? !writingSubmitted
                    ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-writing-submit-btn" ${savingAttempt || writingPaused ? 'disabled' : ''}><span>Score with Rubric</span></button>`
                    : `<button type="button" class="chip-toggle t-small" id="ws-writing-retry-btn">(Retry Task)</button>`
                  : ''
              }
            </div>
            <textarea class="ws-textarea t-body" rows="15" data-writing-editor-key="${esc(u.storageKey)}" data-min-words="${u.minWords}" placeholder="Write your response here. Separate paragraphs with a blank line..." ${writingPaused ? 'disabled' : ''}>${esc(draft)}</textarea>

            ${
              unitResult
                ? (() => {
                    const nativeWriting = buildNativeRubricScore(
                      u.promptObj.examId,
                      u.promptObj.sectionKey,
                      unitResult.qualityRatio,
                      unitResult.overall,
                      `${unitResult.words}w`
                    );
                    const isIeltsW = u.promptObj.examId === 'ielts';
                    const fmtCrit = (bandVal: number) =>
                      isIeltsW ? bandVal.toFixed(1) : `${Math.round((bandVal / 9) * 100)}%`;
                    return `
              <div class="ws-rubric-panel">
                <div class="ws-rubric-head">
                  <div>
                    <p class="t-micro">(${esc(nativeWriting.sectionBadge)} Rubric Evaluation)</p>
                    <h3 class="t-lead tnum">${esc(nativeWriting.headline)}</h3>
                  </div>
                  <span class="t-micro">${writingSavedCloud ? 'Saved to Firebase' : snap.user ? 'Syncing…' : 'Local score only'}</span>
                </div>
                <div class="ws-rubric-grid tnum">
                  <div class="ws-rubric-cell"><span class="t-micro">${u.taskType === 'task1' ? 'Task Fulfillment' : 'Task Response'}</span><strong class="t-lead">${fmtCrit(unitResult.ta)}</strong></div>
                  <div class="ws-rubric-cell"><span class="t-micro">Coherence &amp; Cohesion</span><strong class="t-lead">${fmtCrit(unitResult.cc)}</strong></div>
                  <div class="ws-rubric-cell"><span class="t-micro">Lexical Resource</span><strong class="t-lead">${fmtCrit(unitResult.lr)}</strong></div>
                  <div class="ws-rubric-cell"><span class="t-micro">Grammatical Precision</span><strong class="t-lead">${fmtCrit(unitResult.gra)}</strong></div>
                </div>
                <ul class="access-list t-small" style="margin-top:12px;">
                  ${unitResult.notes.map((n) => `<li>${esc(n)}</li>`).join('')}
                </ul>
              </div>
            `;
                  })()
                : ''
            }
          </section>
        </div>
      `;
    };

    return `
      <div class="ws-toolbar">
        <div class="ws-toolbar-group">
          <select id="ws-writing-select" aria-label="Writing Task" class="text-input ws-select t-small" ${writingActive || writingPaused ? 'disabled' : ''}>
            ${allPrompts.map((p) => `<option value="${esc(p.id)}" ${p.id === current.id ? 'selected' : ''}>${esc(p.source)} — ${esc(p.title)}</option>`).join('')}
          </select>
        </div>
        <div class="ws-toolbar-group">
          <span class="ws-clock t-lead tnum${writingPaused ? ' is-paused' : ''}" id="ws-writing-clock">${fmtClock(writingTimeLeft)}</span>
          ${
            writingPhase === 'idle'
              ? renderGlobalStartBtn('ws-writing-start-btn', 'Writing')
              : !writingSubmitted
                ? renderGlobalPauseBtn('ws-writing-pause-btn', writingPaused, 'Writing')
                : ''
          }
          <button type="button" class="chip-toggle t-micro" id="ws-writing-reset-btn">(Reset)</button>
        </div>
      </div>

      <div class="ws-section-offer-slot" id="ws-writing-offer-slot">${writingActive && writingPauseOfferVisible ? renderSectionOfferBannerHtml('writing') : ''}</div>

      ${
        writingPhase === 'idle'
          ? renderSectionStartGate({
              section: 'writing',
              source: current.source,
              title: current.title,
              summary: gateSummary,
              meta: gateMeta,
            })
          : `<div class="ws-pause-host${writingPaused ? ' is-paused' : ''}">
              <div class="ws-structured-paper">
                ${
                  hasTabs
                    ? `<div class="ws-paper-banner">
                        <div>
                          <p class="t-micro fw-600" style="color:var(--cobalt);">${esc(current.source)}</p>
                          <h2 class="t-h2" style="margin-top:4px;">${esc(current.title)}</h2>
                        </div>
                      </div>`
                    : ''
                }
                ${tabsHtml}
                <div class="ws-writing-tasks-stack">
                  ${visibleUnits.map((u) => renderSingleWritingUnit(u, !hasTabs)).join('')}
                </div>
                ${pagerHtml}
              </div>
              ${writingPaused ? renderSectionPauseOverlay('writing', 'Writing Exam', writingTimeLeft, writingPauseReason) : ''}
            </div>`
      }
    `;
  }

  // --- TAB 4: 3D-STAGE-FIRST SPEAKING STUDIO (GAME-LEVEL STAGES + GEMINI 3.8 TTS + UNINTERRUPTED AUTO-ADVANCE) ---
  function renderSpeakingTab(snap: CloudSnapshot): string {
    const activeTest = getActiveSpeakingTest();
    const turns = activeTest.turns;
    const turn = turns[speakingTurnIdx] || turns[0];
    const nextTurn = turns[speakingTurnIdx + 1] || null;
    const prefs = getExaminerSettings();
    const stageNum = String(speakingTurnIdx + 1).padStart(2, '0');
    const totalStages = String(turns.length).padStart(2, '0');

    const phaseMeta: Record<SpeakingStagePhase, { tag: string; cls: string }> = {
      idle: { tag: `STAGE ${stageNum} / ${totalStages} · READY`, cls: 'is-idle' },
      examiner_speaking: { tag: `STAGE ${stageNum} / ${totalStages} · EXAMINER SPEAKING`, cls: 'is-examiner' },
      prep: { tag: `STAGE ${stageNum} / ${totalStages} · 1:00 CUE CARD PREP`, cls: 'is-prep' },
      candidate_speaking: {
        tag: speakingMicMuted
          ? `STAGE ${stageNum} / ${totalStages} · MIC MUTED`
          : `STAGE ${stageNum} / ${totalStages} · YOUR TURN (UNINTERRUPTED)`,
        cls: speakingMicMuted ? 'is-muted' : 'is-listening',
      },
      stage_clear: { tag: `STAGE ${stageNum} CLEARED`, cls: 'is-clear' },
      scoring: { tag: 'FINALIZING TRANSCRIPTS & BAND SCORE…', cls: 'is-prep' },
      complete: { tag: 'ALL STAGES CLEARED · EXAM COMPLETE', cls: 'is-clear' },
    };

    const currentBadge = speakingPaused
      ? { tag: `STAGE ${stageNum} / ${totalStages} · PAUSED (TIME FROZEN)`, cls: 'is-paused' }
      : phaseMeta[speakingPhase];
    const isRunning = speakingPhase !== 'idle' && speakingPhase !== 'complete';
    const canPause =
      speakingPhase === 'examiner_speaking' ||
      speakingPhase === 'prep' ||
      speakingPhase === 'candidate_speaking' ||
      speakingPhase === 'stage_clear';
    const showCueCard =
      Boolean(turn.cueCardBullets) &&
      (speakingPhase === 'prep' ||
        speakingPhase === 'candidate_speaking' ||
        speakingPhase === 'examiner_speaking');

    const modelDone = avatarStatus.state !== 'loading';
    const modelPct =
      avatarStatus.state === 'ready' || avatarStatus.state === 'error'
        ? 100
        : Math.max(5, Math.min(99, avatarStatus.progress ?? 10));
    const audioTotal = Math.max(1, speakingPreloadAudioTotal || getSpeakingPreloadClips().length);
    const audioDone = speakingPreloadState === 'ready';
    const audioPct = audioDone
      ? 100
      : Math.round((speakingPreloadAudioDone / audioTotal) * 100);
    const preloadAllReady = modelDone && audioDone;

    return `
      <div class="ws-toolbar ws-sp-toolbar">
        <div class="ws-toolbar-group">
          <select id="ws-speaking-select" aria-label="Speaking Exam" class="text-input ws-select t-small" ${isRunning ? 'disabled' : ''}>
            ${SPEAKING_TESTS.map((t, i) => `<option value="${i}" ${i === speakingTestIdx ? 'selected' : ''}>${esc(t.source)} — ${esc(t.title)}</option>`).join('')}
          </select>
        </div>
        <div class="ws-toolbar-group">
          ${
            isRunning || speakingPhase === 'complete'
              ? `<button type="button" class="chip-toggle t-micro" id="ws-speak-restart-btn">(Restart Exam)</button>`
              : ''
          }
          <a class="chip-toggle t-micro" href="#/profile" id="ws-speak-profile-settings-link">(Examiner &amp; Voice Settings)</a>
        </div>
      </div>

      <div class="ws-stage-rail" role="list" aria-label="Speaking exam stages">
        ${turns
          .map((t, idx) => {
            const st: StageProgressState =
              speakingStageStates[idx] ||
              (idx === speakingTurnIdx && speakingPhase !== 'idle'
                ? 'active'
                : 'locked');
            const isCurrent = idx === speakingTurnIdx;
            const statusGlyph =
              st === 'cleared'
                ? '✓'
                : st === 'transcribing'
                  ? '…'
                  : isCurrent && speakingPhase !== 'idle'
                    ? '●'
                    : String(idx + 1).padStart(2, '0');
            return `
              <button
                type="button"
                class="ws-stage-cell ${isCurrent ? 'is-current' : ''} is-${st}"
                data-speak-jump="${idx}"
                ${speakingPhase === 'scoring' || (speakingPhase === 'idle' && !preloadAllReady) ? 'disabled' : ''}
              >
                <span class="ws-stage-num t-micro tnum">${statusGlyph}</span>
                <span class="ws-stage-meta">
                  <span class="t-micro fw-600">STAGE ${String(idx + 1).padStart(2, '0')} · P${t.part}</span>
                  <span class="ws-stage-sub t-micro">${esc(t.label.replace(/^Part\s*\d+\s*·\s*/i, ''))}</span>
                </span>
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="ws-3d-viewport ws-3d-viewport-cinema" id="ws-3d-viewport" aria-label="3D Speaking Examiner Stage">
        <div class="ws-3d-stage-slot" id="ws-3d-stage-slot"></div>

        <div class="ws-3d-hud-top">
          <div class="ws-3d-badge ${currentBadge.cls} t-micro fw-600" id="ws-3d-badge-text">${esc(currentBadge.tag)}</div>
          <div class="ws-3d-clock-cluster">
            ${
              speakingPhase === 'candidate_speaking'
                ? speakingMicUnavailableReason
                  ? `<div class="ws-mic-meter" aria-label="Microphone unavailable — timer mode">
                      <span class="ws-mic-dot is-muted"></span>
                      <span class="t-micro" style="padding:0 6px;white-space:nowrap;">Timer Mode</span>
                    </div>`
                  : `<div class="ws-mic-meter" aria-label="Microphone voice level">
                      <span class="ws-mic-dot${speakingMicMuted || speakingPaused ? ' is-muted' : ''}"></span>
                      <div class="ws-mic-meter-track"><div class="ws-mic-meter-fill" id="ws-mic-meter-fill"></div></div>
                    </div>`
                : ''
            }
            <div class="ws-3d-clock t-lead tnum ${speakingPaused ? 'is-paused' : speakingPhase === 'prep' ? 'is-prep' : speakingPhase === 'candidate_speaking' ? 'is-live' : ''}" id="ws-speaking-clock">${fmtClock(speakingTimeLeft)}</div>
          </div>
        </div>

        ${
          speakingPhase === 'idle'
            ? `<div class="ws-3d-preload-overlay" id="ws-3d-preload-overlay" role="status" aria-live="polite">
                <div class="ws-preload-card">
                  <div class="ws-preload-head">
                    <div>
                      <p class="t-micro fw-600" style="color:var(--cobalt);">${esc(activeTest.source)} · ${turns.length} STAGES</p>
                      <h3 class="t-lead" id="ws-preload-title" style="margin-top:4px;">${preloadAllReady ? 'Speaking Room Ready' : 'Preparing Speaking Room…'}</h3>
                      <p class="t-micro" id="ws-preload-sub" style="margin-top:4px;opacity:0.8;">
                        ${
                          preloadAllReady
                            ? '3D examiner and all voice prompts are cached for zero-delay transitions.'
                            : 'Loading 3D examiner model and pre-generating examiner voices behind the scenes.'
                        }
                      </p>
                    </div>
                  </div>

                  <div class="ws-preload-steps">
                    <div class="ws-preload-step">
                      <div class="ws-preload-step-row t-micro">
                        <span class="fw-600">01 · 3D Examiner Model</span>
                        <span class="tnum" id="ws-preload-model-state">
                          ${
                            avatarStatus.state === 'ready'
                              ? `Ready · ${esc(avatarStatus.label)} (${esc(avatarStatus.format)})`
                              : avatarStatus.state === 'error'
                                ? esc(avatarStatus.error || 'Avatar fallback active')
                                : `Loading ${esc(avatarStatus.label)}… ${modelPct}%`
                          }
                        </span>
                      </div>
                      <div class="ws-preload-bar-track">
                        <div class="ws-preload-bar-fill${modelDone ? ' is-done' : ''}" id="ws-preload-model-fill" style="width:${modelPct}%;"></div>
                      </div>
                    </div>

                    <div class="ws-preload-step">
                      <div class="ws-preload-step-row t-micro">
                        <span class="fw-600">02 · Pre-Generating Examiner Audio</span>
                        <span class="tnum" id="ws-preload-audio-state">
                          ${
                            audioDone
                              ? speakingPreloadAudioFailed > 0
                                ? `${speakingPreloadAudioDone}/${audioTotal} clips cached (${speakingPreloadAudioFailed} fallback)`
                                : `All ${audioTotal} audio clips ready · ${esc(prefs.voiceName)}`
                              : `${speakingPreloadAudioDone}/${audioTotal} · ${esc(speakingPreloadAudioLabel || 'Synthesizing voice…')}`
                          }
                        </span>
                      </div>
                      <div class="ws-preload-bar-track">
                        <div class="ws-preload-bar-fill${audioDone ? ' is-done' : ''}" id="ws-preload-audio-fill" style="width:${audioPct}%;"></div>
                      </div>
                    </div>
                  </div>

                  <div class="ws-preload-footer" id="ws-preload-start-wrap" style="display:${preloadAllReady ? 'flex' : 'none'};">
                    <span class="t-micro" style="opacity:0.75;">${prefs.autoAdvance ? `${prefs.silenceDelaySec.toFixed(0)}s silence auto-advance` : 'Manual advance'} · ${esc(prefs.voiceName)}</span>
                    ${renderGlobalStartBtn('ws-speak-start-exam-btn', 'Speaking', true)}
                  </div>
                </div>
              </div>`
            : ''
        }

        ${
          showCueCard && turn.cueCardBullets
            ? `<aside class="ws-3d-cue-overlay" aria-label="Part 2 Cue Card">
                <div class="ws-3d-cue-head">
                  <span class="t-micro fw-600">PART 2 CUE CARD</span>
                  <span class="t-micro tnum">${speakingPhase === 'prep' ? '1-MIN PREP' : 'SPEAK 1–2 MIN'}</span>
                </div>
                <ul class="ws-3d-cue-list t-small">
                  ${turn.cueCardBullets.map((b) => `<li>${esc(b)}</li>`).join('')}
                </ul>
                ${
                  speakingPhase === 'prep'
                    ? `<textarea id="ws-speak-notes" class="ws-3d-cue-notes t-micro" rows="3" placeholder="Quick prep notes (optional)..." ${speakingPaused ? 'disabled' : ''}>${esc(speakingNotes)}</textarea>`
                    : speakingNotes.trim()
                      ? `<div class="ws-3d-cue-notes-read t-micro"><strong>Notes:</strong> ${esc(speakingNotes)}</div>`
                      : ''
                }
              </aside>`
            : ''
        }

        ${
          speakingPhase === 'stage_clear'
            ? `<div class="ws-stage-transition-overlay" role="status" aria-live="polite">
                <div class="ws-stage-transition-card">
                  <p class="t-micro fw-600" style="color:var(--sodium);">STAGE ${stageNum} CLEARED ✓</p>
                  <h3 class="t-h2" style="color:#FFFFFF;margin-top:6px;">
                    ${nextTurn ? `Next: Stage ${String(speakingTurnIdx + 2).padStart(2, '0')} · ${esc(nextTurn.label)}` : 'Finalizing Your Band Score'}
                  </h3>
                  <div class="ws-transition-bar-track"><div class="ws-transition-bar-fill${speakingPaused ? ' is-paused' : ''}"></div></div>
                  <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn-primary btn-sm t-micro" id="ws-speak-continue-now-btn" ${speakingPaused ? 'disabled' : ''}><span>Continue Now →</span></button>
                  </div>
                </div>
              </div>`
            : ''
        }

        ${
          speakingPaused
            ? `<div class="ws-pause-overlay" role="dialog" aria-label="Exam paused">
                <div class="ws-pause-card">
                  <p class="t-micro fw-600" style="color:var(--sodium);">TIME FROZEN</p>
                  <h3 class="t-h2" style="color:#FFFFFF;margin-top:4px;">Speaking Exam Paused</h3>
                  <div style="margin-top:14px;display:flex;gap:8px;justify-content:center;">
                    <button type="button" class="btn-primary btn-sm t-small" id="ws-speak-resume-overlay-btn"><span>Resume</span></button>
                  </div>
                </div>
              </div>`
            : ''
        }

        ${
          speakingPhase === 'scoring'
            ? `<div class="ws-stage-transition-overlay" role="status" aria-live="polite">
                <div class="ws-stage-transition-card">
                  <p class="t-micro fw-600" style="color:var(--sodium);">ALL ${totalStages} STAGES RECORDED</p>
                  <h3 class="t-h2" style="color:#FFFFFF;margin-top:6px;">Transcribing &amp; Scoring Interview…</h3>
                </div>
              </div>`
            : ''
        }

        ${
          speakingPhase !== 'idle' && speakingPhase !== 'scoring'
            ? `<div class="ws-3d-bottom-hud">
                ${
                  speakingPauseOfferVisible && !speakingPaused && speakingPhase === 'candidate_speaking'
                    ? `<div class="ws-pause-offer-card" id="ws-pause-offer-card" role="status" aria-live="polite">
                        <div class="ws-pause-offer-copy">
                          <span class="t-micro fw-600" style="color:var(--cobalt);">EXAMINER CHECK-IN</span>
                          <span class="t-small">No speech detected yet — would you like to pause the exam?</span>
                        </div>
                        <div class="ws-pause-offer-actions">
                          <button type="button" class="btn-primary btn-sm t-micro" id="ws-pause-offer-accept-btn"><span>Pause Exam</span></button>
                          <button type="button" class="chip-toggle t-micro" id="ws-pause-offer-dismiss-btn">(I'm Here)</button>
                        </div>
                      </div>`
                    : ''
                }
                <div class="ws-silence-strip" id="ws-silence-strip" style="display:none;">
                  <span class="t-micro fw-600" id="ws-silence-label">Quiet pause · advancing soon…</span>
                  <div class="ws-silence-track"><div class="ws-silence-fill" id="ws-silence-fill"></div></div>
                </div>
                <div class="ws-3d-action-bar">
                  ${
                    canPause
                      ? renderGlobalPauseBtn('ws-speak-pause-btn', speakingPaused, 'Speaking')
                      : ''
                  }
                  ${
                    speakingPhase === 'prep' && !speakingPaused
                      ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-speak-skip-prep-btn"><span>Speak Now →</span></button>`
                      : ''
                  }
                  ${
                    speakingPhase === 'candidate_speaking' && !speakingPaused
                      ? `${
                          speakingMicUnavailableReason
                            ? `<button type="button" class="chip-toggle t-micro" id="ws-speak-retry-mic-btn">(Enable Mic)</button>`
                            : `<button type="button" class="chip-toggle t-micro" id="ws-speak-mute-btn" aria-pressed="${speakingMicMuted ? 'true' : 'false'}">(${speakingMicMuted ? 'Unmute Mic' : 'Mute Mic'})</button>`
                        }
                         <button type="button" class="btn-primary btn-sm t-micro" id="ws-speak-finish-stage-btn"><span>${nextTurn ? 'Finish Stage →' : 'Finish &amp; Score →'}</span></button>`
                      : ''
                  }
                  ${
                    speakingPhase === 'complete'
                      ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-speak-restart-btn-2"><span>Run Mock Again</span></button>`
                      : ''
                  }
                </div>
              </div>`
            : ''
        }
      </div>

      ${
        speakingPhase === 'complete' && speakingResult
          ? (() => {
              const hasSpeech =
                speakingResult.hasSpeech &&
                speakingResult.overall !== null &&
                speakingResult.qualityRatio !== null;
              const isIeltsS = activeTest.examId === 'ielts';
              const examCfg = EXAM_CONFIGS[activeTest.examId];
              const nativeSpeak = hasSpeech
                ? buildNativeRubricScore(
                    activeTest.examId,
                    activeTest.sectionKey,
                    speakingResult.qualityRatio as number,
                    speakingResult.overall as number,
                    `${speakingResult.turnsAnswered}/${turns.length} stages`
                  )
                : null;
              const sectionBadge = nativeSpeak
                ? nativeSpeak.sectionBadge
                : `${examCfg.short} · Speaking`;
              const headlineText = nativeSpeak
                ? nativeSpeak.headline
                : isIeltsS
                  ? 'Overall Speaking Band N/A'
                  : 'Speaking Score: N/A';
              const fmtCrit = (bandVal: number | null) => {
                if (bandVal === null) return 'N/A';
                return isIeltsS ? bandVal.toFixed(1) : `${Math.round((bandVal / 9) * 100)}%`;
              };
              const uniqueStageErrs = Array.from(
                new Set(Object.values(speakingStageErrors).map((e) => e.trim()).filter(Boolean))
              );
              const reportNotes = [...speakingResult.notes];
              if (!hasSpeech && speakingMicUnavailableReason) {
                reportNotes.unshift(`Microphone issue: ${speakingMicUnavailableReason}`);
              } else if (!hasSpeech && uniqueStageErrs.length > 0) {
                reportNotes.unshift(`Transcription error: ${uniqueStageErrs[0]}`);
              }
              const cloudStatusText = !hasSpeech
                ? 'Not saved (no speech captured)'
                : speakingSavedCloud
                  ? 'Saved to Firebase'
                  : snap.user
                    ? 'Syncing…'
                    : 'Local score only';
              return `<div class="ws-rubric-panel" style="margin-top:16px;">
              <div class="ws-rubric-head">
                <div>
                  <p class="t-micro">(${esc(sectionBadge)} Report · ${speakingResult.turnsAnswered}/${turns.length} Stages Captured)</p>
                  <h3 class="t-lead tnum">${esc(headlineText)}</h3>
                </div>
                <div class="ws-toolbar-group">
                  <span class="t-micro">${esc(cloudStatusText)}</span>
                  <button type="button" class="chip-toggle t-micro" id="ws-speak-toggle-transcripts-btn">
                    (${speakingTranscriptOpen ? 'Hide Stage Transcripts' : 'View Captured Transcripts'})
                  </button>
                </div>
              </div>
              <div class="ws-rubric-grid tnum">
                <div class="ws-rubric-cell"><span class="t-micro">Fluency &amp; Coherence</span><strong class="t-lead">${fmtCrit(speakingResult.fc)}</strong></div>
                <div class="ws-rubric-cell"><span class="t-micro">Lexical Resource</span><strong class="t-lead">${fmtCrit(speakingResult.lr)}</strong></div>
                <div class="ws-rubric-cell"><span class="t-micro">Grammar Range</span><strong class="t-lead">${fmtCrit(speakingResult.gra)}</strong></div>
                <div class="ws-rubric-cell"><span class="t-micro">Pronunciation</span><strong class="t-lead">${fmtCrit(speakingResult.pron)}</strong></div>
              </div>
              <ul class="access-list t-small" style="margin-top:12px;">
                ${reportNotes.map((n) => `<li>${esc(n)}</li>`).join('')}
              </ul>
              ${
                speakingTranscriptOpen
                  ? `<div class="ws-stage-transcripts">
                      ${turns
                        .map((t, idx) => {
                          const txt = (speakingResponses[idx] || '').trim();
                          const stageErr = (speakingStageErrors[idx] || '').trim();
                          return `<div class="ws-stage-transcript-item">
                            <p class="t-micro fw-600">STAGE ${String(idx + 1).padStart(2, '0')} · ${esc(t.label)}</p>
                            <p class="t-small" style="margin-top:4px;">${
                              txt
                                ? esc(txt)
                                : stageErr
                                  ? `<em style="opacity:0.75;">(Transcription error: ${esc(stageErr)})</em>`
                                  : '<em style="opacity:0.65;">(No speech captured in this stage)</em>'
                            }</p>
                          </div>`;
                        })
                        .join('')}
                    </div>`
                  : ''
              }
            </div>`;
            })()
          : ''
      }
    `;
  }

  // --- TAB 5: PROGRESS & RESULTS DASHBOARD (PER-EXAM NATIVE SCORING) ---
  function renderProgressTab(snap: CloudSnapshot): string {
    if (!snap.user) {
      return `
        <div class="ws-gate-card">
          <p class="t-micro">(app/progress &amp; app/results · Google Sign-In Required)</p>
          <h2 class="t-h2" style="margin-top:8px;">Sign in with Google to track each exam on its native scale.</h2>
          <p class="t-body" style="margin-top:10px;max-width:60ch;">Your exam-specific score goals, section-level readiness breakdowns, and attempt history across IELTS, NEC (HSGQG), Digital SAT, HSG Tiếng Anh, and Olympic 30/4 are stored privately under your Google account.</p>
          <div style="margin-top:20px;">
            <button type="button" class="ws-google-btn t-small" id="ws-gate-google-btn" ${authBusy ? 'disabled' : ''}>
              ${googleMarkSvg()}
              <span>${authBusy ? 'Opening Google…' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>
      `;
    }

    const profile = snap.profile;
    const roadmapCount = profile?.completedRoadmapSteps.length ?? 0;
    const fc = computeExamForecast(progressFocusExam, snap.attempts, profile, roadmapCount);
    const cfg = fc.config;
    const allClassified = snap.attempts.map(classifyAttempt);
    const displayedAttempts = progressShowAllExams ? allClassified : fc.examAttempts;

    return `
      <div class="ws-toolbar" style="margin-bottom:16px;">
        <div class="ws-toolbar-group" role="group" aria-label="Select standardized exam">
          <span class="t-micro fw-600">Exam Track:</span>
          ${EXAM_ORDER.map((eid) => {
            const ex = EXAM_CONFIGS[eid];
            return `<button type="button" class="chip-toggle t-micro" data-progress-exam="${eid}" aria-pressed="${progressFocusExam === eid ? 'true' : 'false'}">${esc(ex.short)}</button>`;
          }).join('')}
        </div>
        <span class="t-micro tnum">${esc(cfg.fullName)} · Native Scale: <strong>${esc(cfg.scaleRangeLabel)}</strong></span>
      </div>

      <div class="ws-progress-top">
        <div class="ws-kpi-card">
          <span class="t-micro">${esc(cfg.short)} Current Baseline</span>
          <strong class="t-h1 tnum" style="margin-top:6px;">${fc.currentScore !== null ? esc(cfg.formatShort(fc.currentScore)) : '—'}</strong>
          <span class="t-micro tnum" style="margin-top:4px;">${fc.currentScore !== null ? esc(cfg.formatScore(fc.currentScore)) : `No ${esc(cfg.short)} mocks yet`} · Goal ${esc(cfg.formatScore(fc.target))}</span>
        </div>
        <div class="ws-kpi-card">
          <span class="t-micro">${esc(cfg.short)} Attempts</span>
          <strong class="t-h1 tnum" style="margin-top:6px;">${fc.totalExamAttempts}</strong>
          <span class="t-micro" style="margin-top:4px;">${fc.sectionsLoggedCount}/${cfg.sections.length} native sections logged</span>
        </div>
        <div class="ws-kpi-card">
          <span class="t-micro">Study Roadmap</span>
          <strong class="t-h1 tnum" style="margin-top:6px;">${roadmapCount}/24</strong>
          <span class="t-micro" style="margin-top:4px;"><a class="u-anim" href="#/schedule">(Open 12-week roadmap)</a></span>
        </div>
        <div class="ws-kpi-card">
          <span class="t-micro">${esc(cfg.short)} Exam Date</span>
          <strong class="t-lead tnum" style="margin-top:10px;">${esc(fc.examDate)}</strong>
          <span class="t-micro tnum" style="margin-top:6px;">${fc.daysLeft}d remaining</span>
        </div>
      </div>

      <div class="ws-reading-split" style="margin-top:20px;">
        <div class="ws-pane">
          <p class="t-micro fw-600">${esc(cfg.short)} · Section Readiness Breakdown (${esc(cfg.scaleRangeLabel)})</p>
          ${cfg.noSpeakingNote ? `<p class="t-micro" style="margin-top:6px;opacity:0.78;">${esc(cfg.noSpeakingNote)}</p>` : ''}
          <div class="ws-skill-bars">
            ${fc.sectionRows
              .map((row) => {
                return `
                  <div class="ws-skill-bar-row">
                    <div class="ws-skill-bar-head t-small">
                      <span class="fw-600">${esc(row.section.label)}</span>
                      <span class="tnum">${esc(row.bestDisplayValue)} · <a class="u-anim" href="${esc(row.practiceHref)}">Practice</a></span>
                    </div>
                    <div class="ws-bar-track"><div class="ws-bar-fill" style="width:${row.fillPct}%;background:${row.section.color}"></div></div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <form class="ws-pane" id="ws-goals-form">
          <p class="t-micro fw-600">Update ${esc(cfg.short)} Goal &amp; Exam Date</p>
          <div class="ws-form-grid" style="margin-top:12px;">
            <div class="field-group">
              <label class="t-micro" for="ws-goal-name">Display Name</label>
              <input id="ws-goal-name" class="text-input t-small" type="text" maxlength="120" required value="${esc(profile?.displayName || snap.user.displayName || '')}"/>
            </div>
            <div class="field-group">
              <label class="t-micro" for="ws-goal-target">Target ${esc(cfg.scaleName)} (${esc(cfg.scaleRangeLabel)})</label>
              <select id="ws-goal-target" class="text-input t-small tnum">
                ${cfg.targetOptions
                  .map(
                    (opt) =>
                      `<option value="${opt}" ${Math.abs(fc.target - opt) < 0.01 ? 'selected' : ''}>${esc(cfg.formatScore(opt))}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field-group">
              <label class="t-micro" for="ws-goal-date">${esc(cfg.short)} Exam Date (YYYY-MM-DD)</label>
              <input id="ws-goal-date" class="text-input t-small tnum" type="date" required value="${esc(fc.examDate)}"/>
            </div>
          </div>
          <div style="margin-top:14px;">
            <button type="submit" class="btn-primary btn-sm t-small" ${savingGoals ? 'disabled' : ''}><span>${savingGoals ? 'Saving…' : `Save ${esc(cfg.short)} Target`}</span></button>
          </div>
        </form>
      </div>

      <div class="ws-pane" style="margin-top:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <p class="t-micro fw-600">${progressShowAllExams ? `All Standardized Exam Attempts (${allClassified.length})` : `${esc(cfg.short)} Attempt History (${fc.examAttempts.length})`}</p>
          <button type="button" class="chip-toggle t-micro" id="ws-progress-toggle-all" aria-pressed="${progressShowAllExams ? 'true' : 'false'}">
            (${progressShowAllExams ? `Filter to ${esc(cfg.short)} Only` : `Show All Exams (${allClassified.length})`})
          </button>
        </div>
        ${
          displayedAttempts.length === 0
            ? `<p class="t-small" style="margin-top:12px;">No ${progressShowAllExams ? '' : `${esc(cfg.short)} `}attempts logged yet. Select any ${esc(cfg.short)} section above and click Practice to record your first native ${esc(cfg.scaleName)} result.</p>`
            : `
          <table class="data-table responsive-table" style="margin-top:12px;">
            <thead>
              <tr>
                <th class="t-micro">Date</th>
                <th class="t-micro">Exam &amp; Section</th>
                <th class="t-micro">Practice Set</th>
                <th class="t-micro">Section Score</th>
                <th class="t-micro">Exam Scale</th>
                <th class="t-micro">Summary</th>
                <th class="t-micro">Action</th>
              </tr>
            </thead>
            <tbody>
              ${displayedAttempts
                .map((c) => {
                  const a = c.attempt;
                  const exCfg = EXAM_CONFIGS[c.examId];
                  return `
                <tr>
                  <td data-label="Date" class="t-micro tnum">${esc(fmtDateShort(a.createdAtMs))}</td>
                  <td data-label="Exam & Section" class="t-small"><span class="track-chip track-chip-${esc(a.skill)}">${esc(exCfg.short)} · ${esc(c.sectionLabel)}</span></td>
                  <td data-label="Practice Set" class="t-small fw-600">${esc(a.testTitle)}</td>
                  <td data-label="Section Score" class="t-small fw-600 tnum">${esc(c.nativeSectionLabel)}</td>
                  <td data-label="Exam Scale" class="t-micro tnum">${esc(c.nativeScoreLabel)}</td>
                  <td data-label="Summary" class="t-micro">${esc(a.summary)}</td>
                  <td data-label="Action" class="t-micro">
                    <button type="button" class="btn-text t-micro u-anim" data-del-attempt="${esc(a.id)}">(Delete)</button>
                  </td>
                </tr>
              `;
                })
                .join('')}
            </tbody>
          </table>
        `
        }
      </div>
    `;
  }

  // --- TAB 6: TEST BANK ADMIN STUDIO ---
  function renderAdminTab(snap: CloudSnapshot): string {
    if (!snap.user) {
      return `
        <div class="ws-gate-card">
          <p class="t-micro">(app/admin · Verified Google Sign-In Required)</p>
          <h2 class="t-h2" style="margin-top:8px;">Sign in with Google to access the Test Bank Studio.</h2>
          <p class="t-body" style="margin-top:10px;">Verified learners can browse published custom Cambridge-style drills; verified administrators can ingest, publish, and manage bank items directly in Firestore.</p>
          <div style="margin-top:20px;">
            <button type="button" class="ws-google-btn t-small" id="ws-gate-google-btn" ${authBusy ? 'disabled' : ''}>
              ${googleMarkSvg()}
              <span>${authBusy ? 'Opening Google…' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="ws-reading-split">
        <div class="ws-pane">
          <p class="t-micro fw-600">Ingest New Cambridge-Style Test Item</p>
          ${
            snap.isAdmin
              ? `
            <form id="ws-admin-form" style="margin-top:12px;display:flex;flex-direction:column;gap:12px;">
              <div class="field-group">
                <label class="t-micro" for="adm-skill">Skill</label>
                <select id="adm-skill" class="text-input t-small">
                  <option value="writing">Writing (appears live in Writing Studio)</option>
                  <option value="reading">Reading</option>
                  <option value="listening">Listening</option>
                  <option value="speaking">Speaking</option>
                </select>
              </div>
              <div class="field-group">
                <label class="t-micro" for="adm-source">Source Bank</label>
                <input id="adm-source" class="text-input t-small" type="text" maxlength="80" required placeholder="e.g. Cambridge IELTS 20 · Test 3"/>
              </div>
              <div class="field-group">
                <label class="t-micro" for="adm-title">Title</label>
                <input id="adm-title" class="text-input t-small" type="text" maxlength="160" required placeholder="e.g. Urban Transit vs. Green Spaces"/>
              </div>
              <div class="field-group">
                <div class="ws-q-head">
                  <label class="t-micro" for="adm-prompt">Prompt / Passage / Transformation Content</label>
                  <button type="button" class="chip-toggle t-micro" id="adm-insert-tf-btn">(Insert Transformation Template)</button>
                </div>
                <textarea id="adm-prompt" class="ws-textarea t-small" rows="5" maxlength="4000" required placeholder="Paste the full IELTS prompt, passage, or numbered Sentence Transformation lines using ____ for inline textboxes..."></textarea>
              </div>
              <label class="ws-opt-label t-small">
                <input id="adm-pub" type="checkbox" checked/>
                <span>Publish immediately to signed-in learners</span>
              </label>
              <div>
                <button type="submit" class="btn-primary btn-sm t-small" ${adminBusy ? 'disabled' : ''}><span>${adminBusy ? 'Publishing…' : 'Add to Firestore Test Bank'}</span></button>
              </div>
            </form>
          `
              : `
            <p class="t-small" style="margin-top:10px;">You are signed in as a verified learner (${esc(snap.user.email || '')}). Only verified platform administrators can create or modify Test Bank records in Firestore; published items remain visible on the right.</p>
          `
          }
        </div>

        <div class="ws-pane">
          <p class="t-micro fw-600">Firestore Test Bank (${snap.testBank.length} item${snap.testBank.length === 1 ? '' : 's'})</p>
          ${
            snap.testBank.length === 0
              ? `<p class="t-small" style="margin-top:12px;">No custom test bank items stored yet.${snap.isAdmin ? ' Use the form on the left to publish a custom Cambridge prompt.' : ''}</p>`
              : `
            <div class="ws-questions-list" style="margin-top:12px;">
              ${snap.testBank
                .map(
                  (item) => `
                <article class="ws-q-card">
                  <div class="ws-q-top">
                    <span class="t-micro fw-600">${esc(item.source)} · ${esc(SKILL_META[item.skill].label)}</span>
                    <span class="t-micro">${item.published ? 'Published' : 'Draft'}</span>
                  </div>
                  <h3 class="t-small fw-600" style="margin-top:6px;">${esc(item.title)}</h3>
                  <p class="t-micro" style="margin-top:6px;">${esc(item.prompt.slice(0, 220))}${item.prompt.length > 220 ? '…' : ''}</p>
                  ${
                    snap.isAdmin
                      ? `<div class="ws-toolbar-group" style="margin-top:10px;">
                          <button type="button" class="chip-toggle t-micro" data-adm-toggle="${esc(item.id)}" data-adm-next="${item.published ? 'false' : 'true'}">(${item.published ? 'Unpublish' : 'Publish'})</button>
                          <button type="button" class="btn-text t-micro u-anim" data-adm-del="${esc(item.id)}">(Delete)</button>
                        </div>`
                      : ''
                  }
                </article>
              `
                )
                .join('')}
            </div>
          `
          }
        </div>
      </div>
    `;
  }

  function renderWorkspaceLoginGate(snap: CloudSnapshot): string {
    if (!snap.authReady) {
      return `
        <div class="ws-gate-card">
          <p class="t-micro">(Firebase Authentication Check)</p>
          <h2 class="t-h2" style="margin-top:8px;">Verifying your Google session…</h2>
          <p class="t-small" style="margin-top:8px;">Mock exams are unlocked automatically once your verified account is confirmed.</p>
        </div>
      `;
    }
    return `
      <div class="ws-gate-card">
        <p class="t-micro">(Login-Only Mock Exam Sandbox · Firebase Google Auth)</p>
        <h2 class="t-h2" style="margin-top:8px;">Sign in with Google to unlock all 4 Mock Exams.</h2>
        <p class="t-body" style="margin-top:10px;max-width:64ch;">Mock exams for Reading, Listening, Writing, and the 3D Live Speaking Examiner are private to signed-in accounts so you can test timers, rubrics, audio, and live voice before uploading your official exam bank.</p>
        <div class="ws-lock-grid">
          <div class="ws-lock-tile">
            <span class="ws-mock-badge t-micro">LOCKED</span><span class="t-micro fw-600">Reading Mocks (2 Sets)</span>
            <p class="t-micro" style="margin-top:6px;">IELTS Academic + NEC/SAT mixed drill with highlighter, timers &amp; evidence keys.</p>
          </div>
          <div class="ws-lock-tile">
            <span class="ws-mock-badge t-micro">LOCKED</span><span class="t-micro fw-600">Listening Mocks (2 Sets)</span>
            <p class="t-micro" style="margin-top:6px;">Part 2/3 distractor dialogue &amp; Part 4 lecture with exam lock &amp; unlocked transcript.</p>
          </div>
          <div class="ws-lock-tile">
            <span class="ws-mock-badge t-micro">LOCKED</span><span class="t-micro fw-600">Writing Mocks (2 Sets)</span>
            <p class="t-micro" style="margin-top:6px;">Task 1 interactive chart + Task 2 essay with live word floor &amp; rubric scorer.</p>
          </div>
          <div class="ws-lock-tile">
            <span class="ws-mock-badge t-micro">LOCKED</span><span class="t-micro fw-600">3D Speaking Mocks (2 Sets)</span>
            <p class="t-micro" style="margin-top:6px;">IELTS Parts 1–3 &amp; NEC Day 2 C1–C2 debate with 3D examiner &amp; Gemini 3.8 Live voice.</p>
          </div>
        </div>
        <div style="margin-top:20px;">
          <button type="button" class="ws-google-btn t-small" id="ws-gate-google-btn" ${authBusy ? 'disabled' : ''}>
            ${googleMarkSvg()}
            <span>${authBusy ? 'Opening Google…' : 'Sign in with Google to Test Mock Exams'}</span>
          </button>
        </div>
      </div>
    `;
  }

  function render(): void {
    if (!rootEl) return;
    const snap = getCloud();
    const isAuthenticated = Boolean(snap.authReady && snap.user);
    const catalogExams = getCatalogExams(snap.testBank);
    const allCompletions = catalogExams.map((ex) => computeExamCompletion(ex, snap.attempts));
    const uid = snap.user?.uid || 'guest';

    let bodyHtml = '';
    let modalHtml = '';
    const isRunnerTab =
      activeTab === 'reading' ||
      activeTab === 'listening' ||
      activeTab === 'writing' ||
      activeTab === 'speaking';

    if (!isAuthenticated) {
      selectedModalExamId = null;
      bodyHtml = renderWorkspaceLoginGate(snap);
    } else if (activeTab === 'catalog') {
      const filtered = filterCatalogExams(allCompletions, catalogFilter);
      const activeSittings: Record<string, FullExamSitting | null> = {};
      for (const ex of catalogExams) {
        activeSittings[ex.id] = loadFullExamSitting(uid, ex.id);
      }
      bodyHtml = renderCatalogView({
        allItems: allCompletions,
        filteredItems: filtered,
        filter: catalogFilter,
        activeSittings,
      });
    } else if (activeTab === 'progress') {
      bodyHtml = renderProgressTab(snap);
    } else if (activeTab === 'admin') {
      bodyHtml = renderAdminTab(snap);
    } else {
      const activeExam = getActiveCatalogExam(snap);
      const activePart = activeExam ? activeExam.parts[activeCatalogPartIndex] || null : null;
      const runnerHeader = renderRunnerContextBar({
        mode: activeExam ? runnerMode : 'standalone',
        exam: activeExam,
        activePart,
        partIndex: activeCatalogPartIndex,
        sitting: activeFullSitting,
        showFullSummary,
        currentPartSubmitted: isCurrentRunnerSubmitted(),
        currentTabLabel: SKILL_META[activeTab as SkillId]?.label || activeTab,
      });

      if (runnerMode === 'full' && showFullSummary && activeExam && activeFullSitting) {
        const composite = computeFullExamComposite(activeExam, activeFullSitting, snap.attempts);
        bodyHtml = runnerHeader + renderFullExamSummaryView({ exam: activeExam, summary: composite });
      } else if (activeTab === 'reading') {
        bodyHtml = runnerHeader + renderReadingTab(snap);
      } else if (activeTab === 'listening') {
        bodyHtml = runnerHeader + renderListeningTab(snap);
      } else if (activeTab === 'writing') {
        bodyHtml = runnerHeader + renderWritingTab(snap);
      } else {
        bodyHtml = runnerHeader + renderSpeakingTab(snap);
      }
    }

    if (isAuthenticated && selectedModalExamId && (activeTab === 'catalog' || isRunnerTab)) {
      const modalItem = allCompletions.find((c) => c.exam.id === selectedModalExamId);
      if (modalItem) {
        modalHtml = renderExamDetailModal({
          item: modalItem,
          activeSitting: loadFullExamSitting(uid, modalItem.exam.id),
        });
      } else {
        selectedModalExamId = null;
      }
    } else if (
      isAuthenticated &&
      satRefSheetOpen &&
      activeTab === 'reading' &&
      readingPhase !== 'idle' &&
      !(runnerMode === 'full' && showFullSummary)
    ) {
      modalHtml = renderSatReferenceModal();
    }

    document.documentElement.classList.toggle('ws-modal-open', Boolean(modalHtml));

    rootEl.innerHTML = `
      <section class="sub-sec ws-shell" data-surface="paper" data-pager="Workspace">
        <div class="grid">
          <div class="col-full">
            <div class="ws-top-head">
              <div>
                <h1 class="t-h1" tabindex="-1" style="margin-top:6px;">Practice Studio</h1>
              </div>
            </div>
            ${renderAuthBar(snap)}
            ${
              statusNotice || snap.authError
                ? `<div class="ws-notice ${statusKind === 'err' || snap.authError ? 'is-err' : 'is-ok'} t-small" role="status" aria-live="polite">
                    <span>${esc(statusNotice || snap.authError || '')}</span>
                    <button type="button" class="btn-text t-micro" id="ws-notice-dismiss">(Dismiss)</button>
                  </div>`
                : ''
            }
            ${isAuthenticated ? renderTabStrip(snap) : ''}
            <div class="ws-body" id="ws-active-body">${bodyHtml}</div>
          </div>
        </div>
      </section>
      ${modalHtml}
    `;

    const speakingStageVisible =
      isAuthenticated && activeTab === 'speaking' && !(runnerMode === 'full' && showFullSummary);
    if (speakingStageVisible) {
      const slot = rootEl.querySelector('#ws-3d-stage-slot');
      if (slot) {
        slot.appendChild(examiner3dHost);
        examiner3d.mount(examiner3dHost);
      }
      if (speakingPhase === 'idle') {
        ensureSpeakingPreload(false);
      }
    } else {
      if (!isAuthenticated) {
        cancelSpeakingPreload();
        abortActiveSpeakingRun(true);
      }
      examiner3d.unmount();
    }

    bindEvents();
    enhanceIeaflSelects(rootEl);
  }

  function applyReadingHighlight(): void {
    const bodies = Array.from((rootEl || document).querySelectorAll<HTMLElement>('#ws-passage-body'));
    const sel = window.getSelection();
    if (bodies.length === 0 || !sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setNotice('Select text inside the Reading passage first, then right-click or press Alt+H to highlight.', 'ok');
      render();
      return;
    }
    const range = sel.getRangeAt(0);
    if (!bodies.some((b) => b.contains(range.commonAncestorContainer))) {
      setNotice('Selection must be inside the Reading passage text.', 'ok');
      render();
      return;
    }
    const mark = document.createElement('mark');
    mark.className = `ws-hl-${readingHighlightColor}`;
    try {
      range.surroundContents(mark);
      sel.removeAllRanges();
    } catch {
      const text = range.toString();
      if (text) {
        range.deleteContents();
        mark.textContent = text;
        range.insertNode(mark);
        sel.removeAllRanges();
      }
    }
  }

  function startListeningPlayback(startIdx = 0, skipBeep = false): void {
    const test = LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0];
    const listeningSubmitted = listeningPhase === 'submitted';
    if (!skipBeep && listeningExamLock && !listeningSubmitted && listeningPlayCount >= 1) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setNotice('Browser speech synthesis is unavailable here. Submit to view the full Listening transcript.', 'err');
      render();
      return;
    }
    stopListeningPlayback();
    if (!skipBeep) playBeep();
    listeningPlaying = true;
    const safeStart = Math.max(0, Math.min(test.cues.length - 1, startIdx));
    listeningCueIdx = safeStart;
    listeningInactivitySec = 0;

    const speakNext = (idx: number) => {
      if (!listeningPlaying || listeningPhase === 'paused') return;
      if (idx >= test.cues.length) {
        listeningPlaying = false;
        listeningPlayCount++;
        listeningInactivitySec = 0;
        render();
        return;
      }
      listeningCueIdx = idx;
      render();
      const cue = test.cues[idx];
      const u = new SpeechSynthesisUtterance(cue.text);
      u.lang = 'en-GB';
      u.rate = listeningRate;
      u.pitch = cue.voiceRole === 'guest' ? 1.12 : cue.voiceRole === 'lecturer' ? 0.92 : 1.0;
      u.onend = () => {
        if (listeningPlaying && listeningPhase !== 'paused') speakNext(idx + 1);
      };
      u.onerror = () => {
        if (listeningPhase === 'paused') return;
        listeningPlaying = false;
        render();
      };
      window.speechSynthesis.speak(u);
    };

    speakNext(safeStart);
  }

  // --- Game-Level Speaking Stage Runner (Pre-Generated TTS + Uninterrupted Recording + Time-Freeze Pause) ---
  function startCountdownClock(initialSec: number, token: number, onZero: () => void): void {
    stopSpeakingClock(false);
    speakingTimeLeft = Math.max(0, Math.floor(initialSec));
    speakingClockToken = token;
    speakingClockOnZero = onZero;
    const initialEl = document.getElementById('ws-speaking-clock');
    if (initialEl) initialEl.textContent = fmtClock(speakingTimeLeft);

    if (speakingPaused) return;

    speakingTimerId = window.setInterval(() => {
      if (token !== speakingSessionToken) {
        stopSpeakingClock(true);
        return;
      }
      if (speakingPaused) return;
      if (speakingTimeLeft > 0) {
        speakingTimeLeft--;
        const el = document.getElementById('ws-speaking-clock');
        if (el) el.textContent = fmtClock(speakingTimeLeft);
        if (speakingTimeLeft === 0) {
          const cb = speakingClockOnZero;
          stopSpeakingClock(true);
          cb?.();
        }
      } else {
        const cb = speakingClockOnZero;
        stopSpeakingClock(true);
        cb?.();
      }
    }, 1000);
  }

  function scheduleStageTransition(delayMs: number, token: number, onDone: () => void): void {
    if (speakingTransitionTimerId !== null) {
      window.clearTimeout(speakingTransitionTimerId);
      speakingTransitionTimerId = null;
    }
    speakingTransitionRemainingMs = Math.max(120, delayMs);
    speakingTransitionCallback = onDone;
    speakingTransitionStartedAt = performance.now();
    if (speakingPaused) return;
    speakingTransitionTimerId = window.setTimeout(() => {
      speakingTransitionTimerId = null;
      speakingTransitionCallback = null;
      speakingTransitionRemainingMs = 0;
      if (token !== speakingSessionToken || speakingPaused) return;
      onDone();
    }, speakingTransitionRemainingMs);
  }

  function toggleSpeakingPause(forcePause?: boolean, customReason = ''): void {
    const canPause =
      speakingPhase === 'examiner_speaking' ||
      speakingPhase === 'prep' ||
      speakingPhase === 'candidate_speaking' ||
      speakingPhase === 'stage_clear';
    if (!canPause) return;

    const nextPaused = typeof forcePause === 'boolean' ? forcePause : !speakingPaused;
    if (nextPaused === speakingPaused) return;
    speakingPaused = nextPaused;

    if (speakingPaused) {
      speakingPauseReason = customReason;
      speakingPauseOfferVisible = false;
      // If a check-in line was mid-playback, stop it cleanly so Resume returns directly to listening
      if (speakingCheckInBusy) {
        speakingCheckInBusy = false;
        speakingEngine.stopExaminerPlayback();
        examiner3d.setAudioLevels(0, 0);
        examiner3d.setMood('listening');
      }
      // Freeze countdown clock without losing remaining seconds or callback
      if (speakingTimerId !== null) {
        window.clearInterval(speakingTimerId);
        speakingTimerId = null;
      }
      // Freeze stage transition countdown with exact remaining duration
      if (speakingTransitionTimerId !== null) {
        window.clearTimeout(speakingTransitionTimerId);
        speakingTransitionTimerId = null;
        const elapsed = performance.now() - speakingTransitionStartedAt;
        speakingTransitionRemainingMs = Math.max(150, speakingTransitionRemainingMs - elapsed);
      }
      liveReactionMonitor.setActive(false);
      liveReactionMonitor.resetWindow();
      examiner3d.clearConfusion();
      speakingEngine.setExaminerPaused(true);
      activeStageRecorder?.setPaused(true);
      examiner3d.setPaused(true);
    } else {
      speakingPauseReason = '';
      speakingCheckInCount = 0;
      examiner3d.clearConfusion();
      examiner3d.setPaused(false);
      speakingEngine.setExaminerPaused(false);
      activeStageRecorder?.resetNoSpeechTimer();
      activeStageRecorder?.setPaused(false);
      if (
        speakingPhase === 'candidate_speaking' &&
        !speakingMicMuted &&
        getExaminerSettings().liveReactionCues
      ) {
        if (liveReactionMonitor.isRunning()) {
          liveReactionMonitor.setActive(true);
        } else {
          const activeTest = getActiveSpeakingTest();
          const turn = activeTest.turns[speakingTurnIdx];
          if (turn) {
            startLiveReactionStreamForStage(
              turn,
              activeTest.examMode || 'ielts',
              speakingSessionToken
            );
          }
        }
      }
      if (
        (speakingPhase === 'prep' || speakingPhase === 'candidate_speaking') &&
        speakingClockOnZero &&
        speakingClockToken === speakingSessionToken
      ) {
        startCountdownClock(speakingTimeLeft, speakingClockToken, speakingClockOnZero);
      }
      if (speakingPhase === 'stage_clear' && speakingTransitionCallback) {
        scheduleStageTransition(
          speakingTransitionRemainingMs || 800,
          speakingSessionToken,
          speakingTransitionCallback
        );
      }
    }
    render();
  }

  async function handleNoSpeechCheckIn(token: number): Promise<void> {
    if (
      token !== speakingSessionToken ||
      speakingPhase !== 'candidate_speaking' ||
      speakingPaused ||
      speakingSpeechHeard ||
      speakingCheckInBusy
    ) {
      return;
    }

    speakingCheckInCount++;
    const activeTest = getActiveSpeakingTest();
    const prefs = getExaminerSettings();
    const examMode = activeTest.examMode || 'ielts';

    // Second quiet window with still zero speech -> auto-freeze cleanly so exam time isn't wasted
    if (speakingCheckInCount >= 2) {
      toggleSpeakingPause(
        true,
        `Paused automatically after no speech was detected — clock frozen at ${fmtClock(speakingTimeLeft)}. Click Resume whenever you're ready.`
      );
      return;
    }

    // First quiet threshold -> examiner plays a pre-generated check-in line & offers to pause
    speakingCheckInBusy = true;
    speakingPauseOfferVisible = true;
    // Briefly pause mic capture & live-STT while examiner speaks so speaker audio never leaks in
    liveReactionMonitor.setActive(false);
    liveReactionMonitor.resetWindow();
    activeStageRecorder?.setPaused(true);
    if (prefs.liveReactionCues) {
      examiner3d.setConfusion(0.52, { source: 'absence' });
    }
    examiner3d.setMood('speaking');
    examiner3d.setAudioLevels(0, 0);
    render();

    const line = pickExaminerCheckInLine();
    await speakingEngine.speakExaminerPrompt(
      line,
      prefs.voiceName,
      examMode,
      (rms) => {
        if (token === speakingSessionToken && !speakingPaused) {
          examiner3d.setAudioLevels(rms, 0);
        }
      },
      prefs.audioDeliveryMode
    );

    if (token !== speakingSessionToken) return;
    speakingCheckInBusy = false;

    if (!speakingPaused && speakingPhase === 'candidate_speaking') {
      examiner3d.setAudioLevels(0, 0);
      examiner3d.setMood('listening');
      if (getExaminerSettings().liveReactionCues) {
        examiner3d.setConfusion(0.18, { source: 'absence' });
      }
      activeStageRecorder?.resetNoSpeechTimer();
      activeStageRecorder?.setPaused(false);
      if (!speakingMicMuted && getExaminerSettings().liveReactionCues) {
        liveReactionMonitor.setActive(true);
      }
    }
  }

  function updateSilenceHud(remainingSec: number | null, totalSec: number): void {
    const strip = document.getElementById('ws-silence-strip');
    const label = document.getElementById('ws-silence-label');
    const fill = document.getElementById('ws-silence-fill');
    if (!strip || !label || !fill) return;
    if (remainingSec === null || speakingPaused) {
      strip.style.display = 'none';
      return;
    }
    strip.style.display = 'flex';
    const pct = Math.min(100, Math.max(0, ((totalSec - remainingSec) / Math.max(0.1, totalSec)) * 100));
    fill.style.width = `${pct.toFixed(1)}%`;
    label.textContent = `Quiet pause · next stage in ${Math.ceil(remainingSec)}s (keep speaking to continue)`;
  }

  async function finalizeSpeakingExam(token: number): Promise<void> {
    if (token !== speakingSessionToken) return;
    const activeTest = getActiveSpeakingTest();
    speakingPaused = false;
    examiner3d.setPaused(false);
    speakingPhase = 'scoring';
    examiner3d.setMood('thinking');
    examiner3d.setAudioLevels(0, 0);
    render();

    // Wait for every background per-stage transcription so Parts 1, 2, 3, 4, 5 are all included
    const pending = Object.values(speakingStagePromises);
    if (pending.length > 0) {
      await Promise.allSettled(pending);
    }
    if (token !== speakingSessionToken) return;

    speakingEngine.releaseMicrophone();
    speakingResult = evaluateSpeakingRubric(speakingResponses, activeTest.turns.length);
    speakingPhase = 'complete';
    examiner3d.setMood('idle');
    playStageClearChime();

    if (
      !speakingResult.hasSpeech ||
      speakingResult.overall === null ||
      speakingResult.qualityRatio === null ||
      speakingResult.fc === null ||
      speakingResult.lr === null ||
      speakingResult.gra === null ||
      speakingResult.pron === null
    ) {
      speakingSavedCloud = false;
      const firstErr = Object.values(speakingStageErrors).find((e) => e.trim());
      if (firstErr) {
        setNotice(`No speech was registered (${firstErr}). Score left as N/A and not saved.`, 'err');
      } else if (speakingMicUnavailableReason) {
        setNotice(`No speech was captured (${speakingMicUnavailableReason}). Score left as N/A and not saved.`, 'err');
      } else {
        setNotice('No speech was captured in this session. Score left as N/A and not saved to history.', 'err');
      }
      render();
      return;
    }

    render();

    const totalSec = activeTest.turns.reduce((acc, t) => acc + t.speakSec, 0);
    const nativeSpeak = buildNativeRubricScore(
      activeTest.examId,
      activeTest.sectionKey,
      speakingResult.qualityRatio,
      speakingResult.overall,
      `${speakingResult.turnsAnswered}/${activeTest.turns.length} stages`
    );
    recordFullExamPartResult(activeTest.id, {
      scoreText: nativeSpeak.scoreText,
      headline: nativeSpeak.headline,
      band: nativeSpeak.compatBand,
      ratio: speakingResult.qualityRatio,
      durationSec: totalSec,
    });
    const summaryDetail =
      activeTest.examId === 'ielts'
        ? `FC ${speakingResult.fc.toFixed(1)} · LR ${speakingResult.lr.toFixed(1)} · GRA ${speakingResult.gra.toFixed(1)} · Pron ${speakingResult.pron.toFixed(1)}.`
        : `${nativeSpeak.sectionBadge}: ${speakingResult.turnsAnswered}/${activeTest.turns.length} stages (${speakingResult.totalWords} words captured).`;
    speakingSavedCloud = await persistAttemptToCloud({
      skill: 'speaking',
      testId: activeTest.id,
      testTitle: activeTest.title,
      band: nativeSpeak.compatBand,
      scoreText: nativeSpeak.scoreText,
      durationSec: totalSec,
      summary: summaryDetail,
    });
    if (token === speakingSessionToken) render();
  }

  async function completeActiveStageAndTransition(token: number): Promise<void> {
    if (token !== speakingSessionToken) return;
    stopSpeakingClock(true);
    const activeTest = getActiveSpeakingTest();
    const capturedIdx = speakingTurnIdx;
    const capturedTurn = activeTest.turns[capturedIdx];

    // Stop active stage recorder & hidden live-STT reaction monitor cleanly
    liveReactionMonitor.stop();
    let recordedBlob: Blob | null = null;
    if (activeStageRecorder) {
      const rec = activeStageRecorder;
      activeStageRecorder = null;
      recordedBlob = await rec.stop();
    }
    if (token !== speakingSessionToken) return;

    examiner3d.clearConfusion();
    examiner3d.setAudioLevels(0, 0);
    examiner3d.setMood('idle');
    speakingMicMuted = false;

    // Kick off reliable background Gemini 3.5 Transcribe bound strictly to capturedIdx
    if (recordedBlob && recordedBlob.size >= 400) {
      speakingStageStates[capturedIdx] = 'transcribing';
      delete speakingStageErrors[capturedIdx];
      const transcribeTask = speakingEngine
        .transcribeStageBlob(recordedBlob, capturedTurn?.label || `Stage ${capturedIdx + 1}`)
        .then((text) => {
          const clean = text.trim();
          if (clean) {
            const prev = (speakingResponses[capturedIdx] || '').trim();
            speakingResponses[capturedIdx] = prev ? `${prev} ${clean}` : clean;
          }
          speakingStageStates[capturedIdx] = 'cleared';
          if (activeTab === 'speaking' && speakingPhase !== 'candidate_speaking') {
            render();
          }
        })
        .catch((err: unknown) => {
          const errMsg = err instanceof Error ? err.message : 'Transcription request failed.';
          speakingStageErrors[capturedIdx] = errMsg;
          speakingStageStates[capturedIdx] = 'cleared';
          if (activeTab === 'speaking' && speakingPhase !== 'candidate_speaking') {
            render();
          }
        });
      speakingStagePromises[capturedIdx] = transcribeTask;
    } else {
      speakingStageStates[capturedIdx] = 'cleared';
    }

    const hasNextStage = capturedIdx + 1 < activeTest.turns.length;
    if (!hasNextStage) {
      await finalizeSpeakingExam(token);
      return;
    }

    // Show game-level STAGE CLEARED transition overlay, then auto-launch next stage prompt out loud
    speakingPhase = 'stage_clear';
    playStageClearChime();
    render();

    scheduleStageTransition(1850, token, () => {
      if (token !== speakingSessionToken) return;
      speakingTurnIdx = capturedIdx + 1;
      void runSpeakingStage(speakingTurnIdx, token);
    });
  }

  async function beginCandidateRecordingPhase(stageIdx: number, token: number): Promise<void> {
    if (token !== speakingSessionToken) return;
    const activeTest = getActiveSpeakingTest();
    const turn = activeTest.turns[stageIdx];
    if (!turn) return;

    const prefs = getExaminerSettings();
    const isLongTurn = Boolean(turn.prepSec);
    // Respect the configured 7-second (default) silence auto-advance delay cleanly
    const silenceDelay = prefs.silenceDelaySec;
    const minGraceSec = isLongTurn ? 8.0 : 2.4;
    // Play an examiner check-in & offer to pause if zero speech is heard for 9s (or 11s on Part 2)
    const noSpeechCheckInSec = isLongTurn ? 11.0 : 9.0;

    speakingPhase = 'candidate_speaking';
    speakingTimeLeft = turn.speakSec;
    speakingSpeechHeard = false;
    speakingPauseOfferVisible = false;
    speakingCheckInBusy = false;
    speakingCheckInCount = 0;
    speakingMicMuted = false;
    speakingStageStates[stageIdx] = 'active';
    examiner3d.clearConfusion();
    examiner3d.setMood('listening');
    examiner3d.setAudioLevels(0, 0);
    render();

    // Start the stage countdown clock immediately so it always ticks reliably to 00:00
    startCountdownClock(turn.speakSec, token, () => {
      if (token !== speakingSessionToken) return;
      playBeep();
      void completeActiveStageAndTransition(token);
    });

    if (!speakingMicUnavailableReason) {
      try {
        activeStageRecorder = await speakingEngine.startStageRecording({
          silenceDelaySec: silenceDelay,
          autoAdvance: prefs.autoAdvance,
          minSpeakGraceSec: minGraceSec,
          noSpeechCheckInSec,
          onLevel(rms) {
            if (token !== speakingSessionToken || speakingPaused || speakingCheckInBusy) return;
            examiner3d.setAudioLevels(0, rms);
            const fill = document.getElementById('ws-mic-meter-fill');
            if (fill) {
              fill.style.width = `${Math.min(100, Math.round(rms * 140))}%`;
            }
          },
          onSpeechDetected() {
            if (token !== speakingSessionToken) return;
            speakingSpeechHeard = true;
            speakingCheckInCount = 0;
            examiner3d.setConfusion(0, { source: 'absence' });
            if (speakingPauseOfferVisible) {
              speakingPauseOfferVisible = false;
              const offerEl = document.getElementById('ws-pause-offer-card');
              if (offerEl) offerEl.style.display = 'none';
            }
          },
          onNoSpeechProgress(elapsedSec, checkInTotalSec) {
            applyNoSpeechConfusionProgress(elapsedSec, checkInTotalSec, token);
          },
          onNoSpeechCheckIn() {
            if (token !== speakingSessionToken || speakingPaused) return;
            void handleNoSpeechCheckIn(token);
          },
          onSilenceCountdown(remainingSec, totalSec) {
            if (token !== speakingSessionToken) return;
            updateSilenceHud(remainingSec, totalSec);
          },
          onAutoSilenceComplete() {
            if (token !== speakingSessionToken || speakingPaused) return;
            void completeActiveStageAndTransition(token);
          },
        });
        if (speakingPaused && activeStageRecorder) {
          activeStageRecorder.setPaused(true);
        }
        startLiveReactionStreamForStage(turn, activeTest.examMode || 'ielts', token);
      } catch (err) {
        if (token !== speakingSessionToken) return;
        speakingMicUnavailableReason =
          err instanceof Error ? err.message : 'Microphone access was blocked by the browser.';
        setNotice(
          `${speakingMicUnavailableReason} Running in 3D Timer Mode — enable Microphone in browser settings anytime or click Finish Stage →.`,
          'err'
        );
        render();
      }
    }
  }

  async function beginPart2PrepPhase(stageIdx: number, token: number): Promise<void> {
    if (token !== speakingSessionToken) return;
    const activeTest = getActiveSpeakingTest();
    const turn = activeTest.turns[stageIdx];
    if (!turn || !turn.prepSec) {
      await beginCandidateRecordingPhase(stageIdx, token);
      return;
    }

    speakingPhase = 'prep';
    speakingTimeLeft = turn.prepSec;
    examiner3d.setMood('idle');
    examiner3d.setAudioLevels(0, 0);
    render();

    startCountdownClock(turn.prepSec, token, () => {
      if (token !== speakingSessionToken) return;
      void launchPart2SpeechAfterPrep(stageIdx, token);
    });
  }

  async function launchPart2SpeechAfterPrep(stageIdx: number, token: number): Promise<void> {
    if (token !== speakingSessionToken) return;
    stopSpeakingClock(true);
    playBeep();
    const activeTest = getActiveSpeakingTest();
    const prefs = getExaminerSettings();
    const examMode = activeTest.examMode || 'ielts';

    speakingPhase = 'examiner_speaking';
    examiner3d.setMood('speaking');
    render();

    await speakingEngine.speakExaminerPrompt(
      PART2_START_CUE,
      prefs.voiceName,
      examMode,
      (rms) => {
        if (token === speakingSessionToken && !speakingPaused) examiner3d.setAudioLevels(rms, 0);
      },
      prefs.audioDeliveryMode
    );
    if (token !== speakingSessionToken) return;
    await beginCandidateRecordingPhase(stageIdx, token);
  }

  async function runSpeakingStage(stageIdx: number, token: number): Promise<void> {
    if (token !== speakingSessionToken) return;
    const activeTest = getActiveSpeakingTest();
    const turn = activeTest.turns[stageIdx];
    if (!turn) return;

    const prefs = getExaminerSettings();
    const examMode = activeTest.examMode || 'ielts';

    speakingTurnIdx = stageIdx;
    speakingPhase = 'examiner_speaking';
    speakingTimeLeft = turn.prepSec || turn.speakSec;
    speakingStageStates[stageIdx] = 'active';
    examiner3d.setMood('speaking');
    examiner3d.setAudioLevels(0, 0);
    render();

    // Play pre-generated server audio or on-demand Gemini 3.8 TTS audio
    const ttsRes = await speakingEngine.speakExaminerPrompt(
      turn.prompt,
      prefs.voiceName,
      examMode,
      (rms) => {
        if (token === speakingSessionToken && !speakingPaused) examiner3d.setAudioLevels(rms, 0);
      },
      prefs.audioDeliveryMode
    );
    if (token !== speakingSessionToken) return;
    if (ttsRes.usedFallback && ttsRes.error) {
      setNotice(`Gemini TTS fallback active (${ttsRes.error}). Stage flow continues normally.`, 'err');
    }

    if (turn.prepSec) {
      await beginPart2PrepPhase(stageIdx, token);
    } else {
      await beginCandidateRecordingPhase(stageIdx, token);
    }
  }

  async function startFullSpeakingExam(startIdx = 0): Promise<void> {
    if (speakingPhase === 'idle' && !isSpeakingPreloadComplete()) {
      return;
    }

    abortActiveSpeakingRun(false);
    const token = speakingSessionToken;

    if (startIdx === 0) {
      speakingResponses = {};
      speakingStageErrors = {};
      speakingStageStates = {};
      speakingStagePromises = {};
      speakingNotes = '';
      speakingResult = null;
      speakingSavedCloud = false;
      speakingTranscriptOpen = false;
    }

    // Request mic permission ONCE up front; if blocked by browser/iframe, proceed gracefully in 3D Timer Mode
    try {
      await speakingEngine.ensureMicrophone();
      speakingMicUnavailableReason = '';
      if (/microphone|permission denied/i.test(statusNotice)) {
        statusNotice = '';
        statusKind = '';
      }
    } catch (err) {
      speakingMicUnavailableReason =
        err instanceof Error ? err.message : 'Microphone permission was denied.';
      setNotice(
        `${speakingMicUnavailableReason} Starting 3D Speaking stages in Timer Mode — enable Microphone in browser site settings and click (Enable Mic) anytime, or use Finish Stage →.`,
        'err'
      );
    }
    if (token !== speakingSessionToken) return;

    await runSpeakingStage(startIdx, token);
  }

  async function retryAttachMicrophoneDuringStage(): Promise<void> {
    const token = speakingSessionToken;
    try {
      await speakingEngine.ensureMicrophone();
      speakingMicUnavailableReason = '';
      setNotice('Microphone connected — voice recording and auto-advance active.', 'ok');
      if (speakingPhase === 'candidate_speaking' && !activeStageRecorder) {
        const activeTest = getActiveSpeakingTest();
        const turn = activeTest.turns[speakingTurnIdx];
        const prefs = getExaminerSettings();
        const isLongTurn = Boolean(turn?.prepSec);
        activeStageRecorder = await speakingEngine.startStageRecording({
          silenceDelaySec: prefs.silenceDelaySec,
          autoAdvance: prefs.autoAdvance,
          minSpeakGraceSec: isLongTurn ? 8.0 : 2.4,
          noSpeechCheckInSec: isLongTurn ? 11.0 : 9.0,
          onLevel(rms) {
            if (token !== speakingSessionToken || speakingPaused || speakingCheckInBusy) return;
            examiner3d.setAudioLevels(0, rms);
            const fill = document.getElementById('ws-mic-meter-fill');
            if (fill) fill.style.width = `${Math.min(100, Math.round(rms * 140))}%`;
          },
          onSpeechDetected() {
            if (token !== speakingSessionToken) return;
            speakingSpeechHeard = true;
            speakingCheckInCount = 0;
            examiner3d.setConfusion(0, { source: 'absence' });
          },
          onNoSpeechProgress(elapsedSec, checkInTotalSec) {
            applyNoSpeechConfusionProgress(elapsedSec, checkInTotalSec, token);
          },
          onNoSpeechCheckIn() {
            if (token !== speakingSessionToken || speakingPaused) return;
            void handleNoSpeechCheckIn(token);
          },
          onSilenceCountdown(remainingSec, totalSec) {
            if (token !== speakingSessionToken) return;
            updateSilenceHud(remainingSec, totalSec);
          },
          onAutoSilenceComplete() {
            if (token !== speakingSessionToken || speakingPaused) return;
            void completeActiveStageAndTransition(token);
          },
        });
        if (turn) {
          startLiveReactionStreamForStage(turn, activeTest.examMode || 'ielts', token);
        }
      }
      render();
    } catch (err) {
      speakingMicUnavailableReason =
        err instanceof Error ? err.message : 'Microphone access is still blocked by the browser.';
      setNotice(
        `${speakingMicUnavailableReason} Allow Microphone permission in your browser address bar, or continue practicing in Timer Mode.`,
        'err'
      );
      render();
    }
  }

  function bindEvents(): void {
    if (!rootEl) return;

    rootEl.querySelector('#ws-google-login-btn')?.addEventListener('click', () => void handleGoogleLogin());
    rootEl.querySelector('#ws-gate-google-btn')?.addEventListener('click', () => void handleGoogleLogin());
    rootEl.querySelector('#ws-reading-save-google')?.addEventListener('click', () => void handleGoogleLogin());
    rootEl.querySelector('#ws-signout-btn')?.addEventListener('click', () => void handleSignOut());
    rootEl.querySelector('#ws-notice-dismiss')?.addEventListener('click', () => {
      statusNotice = '';
      statusKind = '';
      render();
    });

    rootEl.querySelectorAll<HTMLButtonElement>('[data-ws-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.wsTab as WorkspaceTab;
        if (!next || next === activeTab) return;
        pauseActiveRunnerIfNeeded();
        selectedModalExamId = null;
        showFullSummary = false;
        activeTab = next;
        window.history.replaceState(null, '', next === 'catalog' ? '#/workspace' : `#/workspace/${next}`);
        render();
      });
    });

    // --- Catalog Filter & Card Events ---
    if (activeTab === 'catalog') {
      const examSel = rootEl.querySelector<HTMLSelectElement>('#ws-cat-exam-select');
      examSel?.addEventListener('change', () => {
        const val = examSel.value;
        catalogFilter = {
          ...catalogFilter,
          examId: val === 'all' ? 'all' : (val as ExamId),
        };
        render();
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-section]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.catSection as PartCode;
          if (!code) return;
          const exists = catalogFilter.sectionCodes.includes(code);
          catalogFilter = {
            ...catalogFilter,
            sectionCodes: exists
              ? catalogFilter.sectionCodes.filter((c) => c !== code)
              : [...catalogFilter.sectionCodes, code],
          };
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const st = btn.dataset.catStatus as CompletionStatusFilter;
          if (!st) return;
          catalogFilter = { ...catalogFilter, status: st };
          render();
        });
      });

      const resetFilters = () => {
        catalogFilter = { examId: 'all', sectionCodes: [], status: 'all' };
        render();
      };
      rootEl.querySelector('#ws-cat-reset-btn')?.addEventListener('click', resetFilters);
      rootEl.querySelector('#ws-cat-empty-reset')?.addEventListener('click', resetFilters);

      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-open-exam]').forEach((card) => {
        card.addEventListener('click', () => {
          const id = card.dataset.catOpenExam || null;
          if (!id) return;
          selectedModalExamId = id;
          render();
        });
      });
    }

    // --- Exam Detail Modal Events ---
    const modalBackdrop = rootEl.querySelector('#ws-exam-modal-backdrop');
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) {
          selectedModalExamId = null;
          render();
        }
      });
      rootEl.querySelector('#ws-exam-modal-close')?.addEventListener('click', () => {
        selectedModalExamId = null;
        render();
      });

      const snap = getCloud();
      const exams = getCatalogExams(snap.testBank);

      rootEl.querySelectorAll<HTMLButtonElement>('[data-modal-start-full]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ex = exams.find((x) => x.id === btn.dataset.modalStartFull);
          if (!ex) return;
          if (ex.parts.length <= 1) {
            loadCatalogPartIntoPlayer(ex, 0, 'single');
          } else {
            launchFullLengthExam(ex, false);
          }
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-modal-resume-full]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ex = exams.find((x) => x.id === btn.dataset.modalResumeFull);
          if (!ex) return;
          launchFullLengthExam(ex, true);
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-modal-start-part]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ex = exams.find((x) => x.id === btn.dataset.modalExamId);
          if (!ex) return;
          const idx = ex.parts.findIndex((p) => p.id === btn.dataset.modalStartPart);
          if (idx < 0) return;
          loadCatalogPartIntoPlayer(ex, idx, 'single');
        });
      });
    }

    // --- Runner Context Bar, Guided Stepper & Composite Summary Events ---
    rootEl.querySelector('#ws-back-to-catalog')?.addEventListener('click', () => returnToCatalog(null));
    rootEl.querySelector('#ws-single-done-catalog')?.addEventListener('click', () => returnToCatalog(null));
    rootEl.querySelectorAll<HTMLButtonElement>('[data-runner-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.runnerOpenModal || null;
        if (!id) return;
        selectedModalExamId = id;
        render();
      });
    });

    const activeExam = getActiveCatalogExam(getCloud());
    if (activeExam && runnerMode === 'full') {
      rootEl.querySelectorAll<HTMLButtonElement>('[data-stepper-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.stepperIdx);
          if (!Number.isFinite(idx)) return;
          if (showFullSummary || idx !== activeCatalogPartIndex) {
            loadCatalogPartIntoPlayer(activeExam, idx, 'full', activeFullSitting);
          }
        });
      });

      rootEl.querySelector('#ws-full-next-part')?.addEventListener('click', () => {
        const nextIdx = activeCatalogPartIndex + 1;
        if (nextIdx < activeExam.parts.length) {
          loadCatalogPartIntoPlayer(activeExam, nextIdx, 'full', activeFullSitting);
        }
      });

      const openSummary = () => {
        pauseActiveRunnerIfNeeded();
        showFullSummary = true;
        render();
      };
      rootEl.querySelector('#ws-full-finish-summary')?.addEventListener('click', openSummary);
      rootEl.querySelector('#ws-open-full-summary')?.addEventListener('click', openSummary);

      rootEl.querySelectorAll<HTMLButtonElement>('[data-summary-open-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.summaryOpenIdx);
          if (!Number.isFinite(idx)) return;
          loadCatalogPartIntoPlayer(activeExam, idx, 'full', activeFullSitting);
        });
      });

      rootEl.querySelector('#ws-summary-back-catalog')?.addEventListener('click', () => returnToCatalog(null));
      rootEl.querySelector('#ws-summary-open-progress')?.addEventListener('click', () => {
        showFullSummary = false;
        progressFocusExam = activeExam.examId;
        setStoredFocusExam(activeExam.examId);
        activeTab = 'progress';
        window.history.replaceState(null, '', '#/workspace/progress');
        render();
      });
      rootEl.querySelector('#ws-summary-retake-full')?.addEventListener('click', () => {
        launchFullLengthExam(activeExam, false);
      });
    }

    // --- Reading events ---
    if (activeTab === 'reading') {
      const currentTest = READING_TESTS[readingTestIdx] || READING_TESTS[0];
      const offerSlot = rootEl.querySelector('#ws-reading-offer-slot');
      if (offerSlot) bindSectionOfferBannerEvents(offerSlot, 'reading');

      rootEl.querySelector('#ws-reading-start-btn')?.addEventListener('click', () => startSectionExam('reading'));
      rootEl.querySelector('#ws-reading-start-btn-gate')?.addEventListener('click', () => startSectionExam('reading'));
      rootEl.querySelector('#ws-reading-pause-btn')?.addEventListener('click', () => {
        if (readingPhase === 'active') pauseSectionExam('reading');
        else if (readingPhase === 'paused') resumeSectionExam('reading');
      });
      rootEl.querySelector('#ws-reading-resume-btn')?.addEventListener('click', () => resumeSectionExam('reading'));

      const resetReading = () => {
        stopSectionTimer('reading');
        readingSectionIdx = 0;
        satQuestionIdx = 0;
        satNavOpen = false;
        satRefSheetOpen = false;
        readingAnswers = {};
        readingFlags = {};
        readingCrossed = {};
        readingPhase = 'idle';
        readingPauseReason = '';
        readingPauseOfferVisible = false;
        readingInactivitySec = 0;
        readingSavedCloud = false;
        readingActiveQ = getTestPaletteItems(currentTest, {}, {})[0]?.num ?? 1;
        readingTimeLeft = currentTest.durationSec;
        render();
      };
      rootEl.querySelector('#ws-reading-reset-btn')?.addEventListener('click', resetReading);
      rootEl.querySelector('#ws-reading-retry-btn')?.addEventListener('click', resetReading);

      rootEl.querySelectorAll<HTMLButtonElement>('[data-reading-sec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextIdx = Number(btn.dataset.readingSec);
          if (Number.isNaN(nextIdx)) return;
          readingSectionIdx = nextIdx;
          if (nextIdx >= 0) {
            const firstInSec = getTestPaletteItems(currentTest, readingAnswers, readingFlags).find(
              (p) => p.sectionIdx === nextIdx
            );
            if (firstInSec) readingActiveQ = firstInSec.num;
          }
          render();
          rootEl?.querySelector('.ws-structured-paper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      // Digital SAT per-question navigation, module tabs, navigator popover & reference sheet modal
      rootEl.querySelectorAll<HTMLButtonElement>('[data-sat-mod]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const modIdx = Number(btn.dataset.satMod);
          if (Number.isNaN(modIdx)) return;
          readingSectionIdx = Math.max(0, modIdx);
          satQuestionIdx = 0;
          satNavOpen = false;
          const firstInMod = getTestPaletteItems(currentTest, readingAnswers, readingFlags).find(
            (p) => p.sectionIdx === readingSectionIdx
          );
          if (firstInMod) readingActiveQ = firstInMod.num;
          render();
          rootEl?.querySelector('.ws-sat-paper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-sat-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const delta = Number(btn.dataset.satStep) || 0;
          const modSecs = (currentTest.sections || []).filter((s) => s.template === 'sat-module');
          const mod = modSecs[readingSectionIdx] || modSecs[0];
          const maxIdx = Math.max(0, (mod?.items.length || 1) - 1);
          satQuestionIdx = Math.max(0, Math.min(maxIdx, satQuestionIdx + delta));
          if (mod && mod.items[satQuestionIdx]) readingActiveQ = mod.items[satQuestionIdx].num;
          satNavOpen = false;
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-sat-jump-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qIdx = Number(btn.dataset.satJumpQ);
          if (Number.isNaN(qIdx)) return;
          const modSecs = (currentTest.sections || []).filter((s) => s.template === 'sat-module');
          const mod = modSecs[readingSectionIdx] || modSecs[0];
          const maxIdx = Math.max(0, (mod?.items.length || 1) - 1);
          satQuestionIdx = Math.max(0, Math.min(maxIdx, qIdx));
          if (mod && mod.items[satQuestionIdx]) readingActiveQ = mod.items[satQuestionIdx].num;
          satNavOpen = false;
          render();
        });
      });

      rootEl.querySelector('#ws-sat-nav-toggle')?.addEventListener('click', () => {
        satNavOpen = !satNavOpen;
        render();
      });
      rootEl.querySelector('#ws-sat-nav-close')?.addEventListener('click', () => {
        satNavOpen = false;
        render();
      });
      rootEl.querySelector('#ws-sat-ref-btn')?.addEventListener('click', () => {
        satRefSheetOpen = true;
        satNavOpen = false;
        render();
      });
      document.getElementById('ws-sat-ref-close')?.addEventListener('click', () => {
        satRefSheetOpen = false;
        render();
      });
      document.getElementById('ws-sat-ref-backdrop')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) {
          satRefSheetOpen = false;
          render();
        }
      });

      rootEl.querySelectorAll<HTMLInputElement>('[data-rq]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const qid = inp.dataset.rq;
          if (qid) readingAnswers[qid] = inp.value;
          const card = inp.closest<HTMLElement>('[data-q-num]');
          if (card) readingActiveQ = Number(card.dataset.qNum) || readingActiveQ;
          render();
        });
      });

      rootEl.querySelectorAll<HTMLInputElement>('[data-rq-text]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const qid = inp.dataset.rqText;
          if (qid) readingAnswers[qid] = inp.value;
        });
        inp.addEventListener('blur', () => render());
      });

      // Live inline inputs for Word Formation, Open Cloze, and Reading Split completion (zero focus loss)
      rootEl.querySelectorAll<HTMLInputElement>('[data-rq-inline]').forEach((inp) => {
        inp.addEventListener('focus', () => {
          const qn = Number(inp.dataset.qNum);
          if (qn) readingActiveQ = qn;
          const railTarget = inp.dataset.wfRailTarget;
          if (railTarget && rootEl) {
            rootEl.querySelectorAll<HTMLElement>('[data-wf-rail-btn]').forEach((rb) => {
              rb.classList.toggle('is-current', rb.dataset.wfRailBtn === railTarget);
            });
          }
        });
        inp.addEventListener('input', () => {
          const qid = inp.dataset.rqInline;
          if (qid) readingAnswers[qid] = inp.value;
          if (rootEl) syncInlineExamDom(rootEl, currentTest, readingAnswers, readingFlags);
        });
      });

      // Word-form right rail quick jump -> focuses corresponding inline blank
      rootEl.querySelectorAll<HTMLButtonElement>('[data-wf-rail-btn]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetId = btn.dataset.wfRailBtn;
          const qn = Number(btn.dataset.qNum);
          if (qn) readingActiveQ = qn;
          const inp = rootEl?.querySelector<HTMLInputElement>(`[data-rq-inline="${targetId}"]`);
          if (inp) {
            inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
            inp.focus();
          }
        });
      });

      // Guided cloze inline slot -> jumps to choice card
      rootEl.querySelectorAll<HTMLButtonElement>('[data-guided-focus]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qn = Number(btn.dataset.guidedFocus);
          if (!qn) return;
          readingActiveQ = qn;
          render();
          document.getElementById(`ws-q-${qn}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      });

      // Error correction line-click helper -> drops line number into next empty row and focuses mistake field
      rootEl.querySelectorAll<HTMLButtonElement>('[data-err-line-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lineNum = btn.dataset.errLinePick;
          if (!lineNum || !rootEl) return;
          const lineInputs = Array.from(rootEl.querySelectorAll<HTMLInputElement>('[data-err-field="line"]'));
          const targetInput =
            lineInputs.find((i) => !i.value.trim()) ||
            lineInputs.find((i) => Number(i.dataset.qNum) === readingActiveQ) ||
            lineInputs[0];
          if (!targetInput) return;
          const rowId = targetInput.dataset.errRow;
          if (!rowId) return;
          targetInput.value = lineNum;
          readingAnswers[`${rowId}:line`] = lineNum;
          readingActiveQ = Number(targetInput.dataset.qNum) || readingActiveQ;
          syncInlineExamDom(rootEl, currentTest, readingAnswers, readingFlags);
          const mistakeInp = rootEl.querySelector<HTMLInputElement>(
            `[data-err-row="${rowId}"][data-err-field="mistake"]`
          );
          mistakeInp?.focus();
        });
      });

      // Error correction 3-column inputs (live sync without full re-render)
      rootEl.querySelectorAll<HTMLInputElement>('[data-err-field]').forEach((inp) => {
        inp.addEventListener('focus', () => {
          const qn = Number(inp.dataset.qNum);
          if (qn) readingActiveQ = qn;
        });
        inp.addEventListener('input', () => {
          const rowId = inp.dataset.errRow;
          const field = inp.dataset.errField;
          if (rowId && field) {
            readingAnswers[`${rowId}:${field}`] = inp.value;
            if (rootEl) syncInlineExamDom(rootEl, currentTest, readingAnswers, readingFlags);
          }
        });
      });

      // Gapped Text: select active target gap slot
      rootEl.querySelectorAll<HTMLElement>('[data-gap-select-slot]').forEach((card) => {
        card.addEventListener('click', (e) => {
          if ((e.target as HTMLElement)?.closest('button')) return;
          const qn = Number(card.dataset.gapSelectSlot);
          if (qn && qn !== readingActiveQ) {
            readingActiveQ = qn;
            render();
          }
        });
      });

      // Gapped Text: assign paragraph letter to slot (ensures each letter is used at most once)
      rootEl.querySelectorAll<HTMLButtonElement>('[data-gap-assign]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const raw = btn.dataset.gapAssign || '';
          const [slotId, letter] = raw.split(':');
          if (!slotId || !letter) return;
          const sec = (currentTest.sections || []).find(
            (s) => s.template === 'gapped-text' && s.slots.some((sl) => sl.id === slotId)
          );
          if (sec && sec.template === 'gapped-text') {
            sec.slots.forEach((sl) => {
              if (sl.id !== slotId && (readingAnswers[sl.id] || '').trim().toUpperCase() === letter) {
                readingAnswers[sl.id] = '';
              }
            });
            readingAnswers[slotId] = letter;
            const nextEmpty = sec.slots.find((sl) => !(readingAnswers[sl.id] || '').trim());
            if (nextEmpty) {
              readingActiveQ = nextEmpty.num;
            } else {
              const qn = Number(btn.dataset.qNum);
              if (qn) readingActiveQ = qn;
            }
          } else {
            readingAnswers[slotId] = letter;
          }
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-gap-clear]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slotId = btn.dataset.gapClear;
          if (slotId) readingAnswers[slotId] = '';
          render();
        });
      });

      // Multiple Matching quick letter selection
      rootEl.querySelectorAll<HTMLButtonElement>('[data-mm-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const raw = btn.dataset.mmPick || '';
          const [stmtId, letter] = raw.split(':');
          if (!stmtId || !letter) return;
          readingAnswers[stmtId] = readingAnswers[stmtId] === letter ? '' : letter;
          const qn = Number(btn.dataset.qNum);
          if (qn) readingActiveQ = qn;
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-flag-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qid = btn.dataset.flagQ;
          if (qid) readingFlags[qid] = !readingFlags[qid];
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-cross]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.cross;
          if (key) readingCrossed[key] = !readingCrossed[key];
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-jump-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qn = Number(btn.dataset.jumpQ) || 1;
          readingActiveQ = qn;
          const secAttr = btn.dataset.jumpSec;
          if (secAttr !== undefined && readingSectionIdx >= 0) {
            const targetSec = Number(secAttr);
            if (!Number.isNaN(targetSec) && targetSec !== readingSectionIdx) {
              readingSectionIdx = targetSec;
            }
          }
          render();
          const targetEl = document.getElementById(`ws-q-${qn}`);
          targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const inlineInp = targetEl?.querySelector<HTMLInputElement>('input:not([type="radio"]):not(:disabled)');
          if (inlineInp) inlineInp.focus();
        });
      });

      rootEl.querySelector('#ws-reading-submit-btn')?.addEventListener('click', () => {
        void submitReadingExam(false);
      });
      rootEl.querySelector('#ws-reading-submit-top')?.addEventListener('click', () => {
        void submitReadingExam(false);
      });
    }

    // --- Listening events ---
    if (activeTab === 'listening') {
      const currentListenTest = LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0];
      const offerSlot = rootEl.querySelector('#ws-listening-offer-slot');
      if (offerSlot) bindSectionOfferBannerEvents(offerSlot, 'listening');

      const selEl = rootEl.querySelector<HTMLSelectElement>('#ws-listening-select');
      selEl?.addEventListener('change', () => {
        stopSectionTimer('listening');
        stopListeningPlayback();
        listeningTestIdx = Number(selEl.value) || 0;
        listeningSectionIdx = 0;
        listeningAnswers = {};
        listeningPhase = 'idle';
        listeningPauseReason = '';
        listeningPauseOfferVisible = false;
        listeningInactivitySec = 0;
        listeningWasPlayingOnPause = false;
        listeningResumeCueIdx = 0;
        listeningCueIdx = -1;
        listeningPlayCount = 0;
        listeningSavedCloud = false;
        listeningTimeLeft = LISTENING_TESTS[listeningTestIdx].durationSec;
        render();
      });

      rootEl.querySelector('#ws-listening-start-btn')?.addEventListener('click', () => startSectionExam('listening'));
      rootEl.querySelector('#ws-listening-start-btn-gate')?.addEventListener('click', () => startSectionExam('listening'));
      rootEl.querySelector('#ws-listening-pause-btn')?.addEventListener('click', () => {
        if (listeningPhase === 'active') pauseSectionExam('listening');
        else if (listeningPhase === 'paused') resumeSectionExam('listening');
      });
      rootEl.querySelector('#ws-listening-resume-btn')?.addEventListener('click', () => resumeSectionExam('listening'));

      rootEl.querySelectorAll<HTMLButtonElement>('[data-listening-sec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextIdx = Number(btn.dataset.listeningSec);
          if (Number.isNaN(nextIdx)) return;
          listeningSectionIdx = nextIdx;
          render();
          rootEl?.querySelector('.ws-structured-paper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-listen-jump-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qn = Number(btn.dataset.listenJumpQ) || 1;
          const secAttr = btn.dataset.listenJumpSec;
          if (secAttr !== undefined && listeningSectionIdx >= 0) {
            const targetSec = Number(secAttr);
            if (!Number.isNaN(targetSec) && targetSec !== listeningSectionIdx) {
              listeningSectionIdx = targetSec;
              render();
            }
          }
          const targetEl = document.getElementById(`ws-lq-${qn}`);
          targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const inp = targetEl?.querySelector<HTMLInputElement>('input:not([type="radio"]):not(:disabled)');
          if (inp) inp.focus();
        });
      });

      rootEl.querySelectorAll<HTMLInputElement>('[data-lq]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const qid = inp.dataset.lq;
          if (qid) listeningAnswers[qid] = inp.value;
          if (rootEl) syncListeningCountsDom(rootEl, currentListenTest, listeningAnswers);
        });
      });

      rootEl.querySelectorAll<HTMLInputElement>('[data-lq-text]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const qid = inp.dataset.lqText;
          if (qid) listeningAnswers[qid] = inp.value;
          if (rootEl) syncListeningCountsDom(rootEl, currentListenTest, listeningAnswers);
        });
      });

      const resetListening = () => {
        stopSectionTimer('listening');
        stopListeningPlayback();
        listeningSectionIdx = 0;
        listeningAnswers = {};
        listeningPhase = 'idle';
        listeningPauseReason = '';
        listeningPauseOfferVisible = false;
        listeningInactivitySec = 0;
        listeningWasPlayingOnPause = false;
        listeningResumeCueIdx = 0;
        listeningCueIdx = -1;
        listeningPlayCount = 0;
        listeningSavedCloud = false;
        listeningTimeLeft = LISTENING_TESTS[listeningTestIdx].durationSec;
        render();
      };
      rootEl.querySelector('#ws-listen-reset-btn')?.addEventListener('click', resetListening);
      rootEl.querySelector('#ws-listen-retry-btn')?.addEventListener('click', resetListening);

      rootEl.querySelector('#ws-listen-submit-btn')?.addEventListener('click', () => {
        void submitListeningExam(false);
      });
      rootEl.querySelector('#ws-listen-submit-top')?.addEventListener('click', () => {
        void submitListeningExam(false);
      });
      rootEl.querySelector('#ws-listen-submit-bottom')?.addEventListener('click', () => {
        void submitListeningExam(false);
      });
    }

    // --- Writing & Sentence Transformation events ---
    if (activeTab === 'writing') {
      const offerSlot = rootEl.querySelector('#ws-writing-offer-slot');
      if (offerSlot) bindSectionOfferBannerEvents(offerSlot, 'writing');

      const snap = getCloud();
      const allPrompts = getAllWritingPrompts(snap);
      const current = allPrompts.find((p) => p.id === writingPromptId) || allPrompts[0];

      const selEl = rootEl.querySelector<HTMLSelectElement>('#ws-writing-select');
      selEl?.addEventListener('change', () => {
        stopSectionTimer('writing');
        writingPromptId = selEl.value;
        writingSectionIdx = 0;
        const nextP = allPrompts.find((p) => p.id === writingPromptId) || allPrompts[0];
        writingTimeLeft = nextP.durationSec;
        writingPhase = 'idle';
        writingPauseReason = '';
        writingPauseOfferVisible = false;
        writingInactivitySec = 0;
        writingResult = writingResultsById[nextP.id] || null;
        transformEval = transformEvalsById[nextP.id] || null;
        writingSavedCloud = false;
        render();
      });

      rootEl.querySelector('#ws-writing-start-btn')?.addEventListener('click', () => startSectionExam('writing'));
      rootEl.querySelector('#ws-writing-start-btn-gate')?.addEventListener('click', () => startSectionExam('writing'));
      rootEl.querySelector('#ws-writing-pause-btn')?.addEventListener('click', () => {
        if (writingPhase === 'active') pauseSectionExam('writing');
        else if (writingPhase === 'paused') resumeSectionExam('writing');
      });
      rootEl.querySelector('#ws-writing-resume-btn')?.addEventListener('click', () => resumeSectionExam('writing'));

      rootEl.querySelectorAll<HTMLButtonElement>('[data-writing-sec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextIdx = Number(btn.dataset.writingSec);
          if (Number.isNaN(nextIdx)) return;
          writingSectionIdx = nextIdx;
          render();
          rootEl?.querySelector('.ws-structured-paper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-writing-group-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetId = btn.dataset.writingGroupId;
          if (!targetId) return;
          writingPromptId = targetId;
          writingSectionIdx = 0;
          writingResult = writingResultsById[targetId] || null;
          transformEval = transformEvalsById[targetId] || null;
          render();
          rootEl?.querySelector('.ws-structured-paper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-writing-all]').forEach((btn) => {
        btn.addEventListener('click', () => {
          writingSectionIdx = -1;
          render();
          rootEl?.querySelector('.ws-structured-paper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      const resetWriting = () => {
        stopSectionTimer('writing');
        const { units } = buildWritingUnitDescriptors(current, allPrompts);
        units.forEach((u) => {
          writingDrafts[u.storageKey] = '';
          transformAnswers[u.storageKey] = {};
          delete writingResultsById[u.storageKey];
          delete transformEvalsById[u.storageKey];
        });
        writingSectionIdx = 0;
        writingTimeLeft = current.durationSec;
        writingPhase = 'idle';
        writingPauseReason = '';
        writingPauseOfferVisible = false;
        writingInactivitySec = 0;
        writingResult = null;
        transformEval = null;
        writingSavedCloud = false;
        render();
      };
      rootEl.querySelector('#ws-writing-reset-btn')?.addEventListener('click', resetWriting);
      rootEl.querySelector('#ws-writing-retry-btn')?.addEventListener('click', resetWriting);

      // Inline sentence transformation textbox handlers (supports both single sets and multi-part tasks)
      const tfInputs = Array.from(rootEl.querySelectorAll<HTMLInputElement>('[data-tf-item]'));
      tfInputs.forEach((inp, idx) => {
        inp.addEventListener('input', () => {
          const itemId = inp.dataset.tfItem;
          const groupKey = inp.dataset.tfGroup || current.id;
          if (!itemId) return;
          if (!transformAnswers[groupKey]) transformAnswers[groupKey] = {};
          transformAnswers[groupKey][itemId] = inp.value;

          const { units } = buildWritingUnitDescriptors(current, allPrompts);
          const matchingUnit = units.find((u) => u.storageKey === groupKey);
          const items = matchingUnit?.transformItems || current.transformItems || [];
          const filled = items.filter((it) => (transformAnswers[groupKey][it.id] || '').trim().length > 0).length;

          const statsEl = rootEl?.querySelector<HTMLElement>(`[data-tf-stats-key="${groupKey}"]`) || document.getElementById('ws-tf-filled-stats');
          if (statsEl) {
            statsEl.textContent = `${filled} / ${items.length} blanks filled`;
          }
          const tabCount = rootEl?.querySelector<HTMLElement>(`[data-writing-tab-count="${groupKey}"]`);
          if (tabCount) {
            tabCount.textContent = `${filled}/${items.length}`;
            tabCount.closest('.ws-sec-tab')?.classList.toggle('is-complete', filled === items.length && items.length > 0);
          }
          const packCountEl = rootEl?.querySelector<HTMLElement>('[data-writing-pack-count]');
          if (packCountEl) {
            const ready = units.filter((u) => getWritingUnitShortCount(u).done).length;
            packCountEl.textContent = `${ready}/${units.length}`;
          }
        });
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const nextInp = tfInputs[idx + 1];
            if (nextInp) nextInp.focus();
          }
        });
      });

      rootEl.querySelector('#ws-tf-delete-local-btn')?.addEventListener('click', () => {
        if (!current.isCustomLocal) return;
        stopSectionTimer('writing');
        customTransformSets = deleteCustomTransformSet(current.id);
        delete transformAnswers[current.id];
        delete transformEvalsById[current.id];
        writingPromptId = WRITING_PROMPTS[0].id;
        writingSectionIdx = 0;
        writingTimeLeft = WRITING_PROMPTS[0].durationSec;
        writingPhase = 'idle';
        writingPauseReason = '';
        writingPauseOfferVisible = false;
        writingInactivitySec = 0;
        transformEval = null;
        writingResult = null;
        setNotice(`Removed custom transformation set "${current.title}".`, 'ok');
        render();
      });

      rootEl.querySelector('#ws-tf-submit-btn')?.addEventListener('click', () => {
        void submitWritingExam(false);
      });

      rootEl.querySelectorAll<HTMLTextAreaElement>('[data-writing-editor-key]').forEach((editor) => {
        editor.addEventListener('input', () => {
          const storageKey = editor.dataset.writingEditorKey || current.id;
          const minW = Number(editor.dataset.minWords) || current.minWords;
          writingDrafts[storageKey] = editor.value;
          const w = editor.value.trim() ? editor.value.trim().split(/\s+/).filter(Boolean).length : 0;
          const p = editor.value.trim() ? editor.value.trim().split(/\n\s*\n/).filter((x) => x.trim()).length : 0;
          const statsEl = rootEl?.querySelector<HTMLElement>(`[data-writing-stats-key="${storageKey}"]`);
          if (statsEl) {
            statsEl.innerHTML = `<strong style="color:${w >= minW ? '#1A7A54' : '#0A0A0A'}">${w} / ${minW}+ words</strong> · ${p} paragraph${p === 1 ? '' : 's'}`;
          }
          const tabCount = rootEl?.querySelector<HTMLElement>(`[data-writing-tab-count="${storageKey}"]`);
          if (tabCount) {
            tabCount.textContent = `${w}w`;
            tabCount.closest('.ws-sec-tab')?.classList.toggle('is-complete', w >= minW);
          }
          const { units } = buildWritingUnitDescriptors(current, allPrompts);
          const packCountEl = rootEl?.querySelector<HTMLElement>('[data-writing-pack-count]');
          if (packCountEl) {
            const ready = units.filter((u) => getWritingUnitShortCount(u).done).length;
            packCountEl.textContent = `${ready}/${units.length}`;
          }
        });
      });

      rootEl.querySelector('#ws-writing-submit-btn')?.addEventListener('click', () => {
        void submitWritingExam(false);
      });
      rootEl.querySelector('#ws-writing-submit-top')?.addEventListener('click', () => {
        void submitWritingExam(false);
      });
      rootEl.querySelector('#ws-writing-submit-bottom')?.addEventListener('click', () => {
        void submitWritingExam(false);
      });
    }

    // --- Speaking events (Game-Level Stage Controls + Time-Freeze Pause) ---
    if (activeTab === 'speaking') {
      rootEl.querySelector<HTMLSelectElement>('#ws-speaking-select')?.addEventListener('change', (e) => {
        speakingTestIdx = Number((e.target as HTMLSelectElement).value) || 0;
        resetSpeakingExamState(false);
        render();
      });

      rootEl.querySelector('#ws-speak-start-exam-btn')?.addEventListener('click', () => {
        void startFullSpeakingExam(0);
      });

      const handleRestart = () => {
        resetSpeakingExamState(false);
        render();
      };
      rootEl.querySelector('#ws-speak-restart-btn')?.addEventListener('click', handleRestart);
      rootEl.querySelector('#ws-speak-restart-btn-2')?.addEventListener('click', handleRestart);

      rootEl.querySelectorAll<HTMLButtonElement>('[data-speak-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetIdx = Number(btn.dataset.speakJump);
          if (!Number.isFinite(targetIdx)) return;
          void startFullSpeakingExam(targetIdx);
        });
      });

      rootEl.querySelector('#ws-speak-pause-btn')?.addEventListener('click', () => {
        toggleSpeakingPause();
      });

      rootEl.querySelector('#ws-speak-resume-overlay-btn')?.addEventListener('click', () => {
        toggleSpeakingPause(false);
      });

      rootEl.querySelector('#ws-pause-offer-accept-btn')?.addEventListener('click', () => {
        toggleSpeakingPause(true);
      });

      rootEl.querySelector('#ws-pause-offer-dismiss-btn')?.addEventListener('click', () => {
        speakingPauseOfferVisible = false;
        speakingCheckInCount = 0;
        examiner3d.setConfusion(0, { source: 'absence' });
        if (speakingCheckInBusy) {
          speakingCheckInBusy = false;
          speakingEngine.stopExaminerPlayback();
          examiner3d.setAudioLevels(0, 0);
          examiner3d.setMood('listening');
        }
        activeStageRecorder?.resetNoSpeechTimer();
        activeStageRecorder?.setPaused(false);
        if (!speakingMicMuted && getExaminerSettings().liveReactionCues) {
          liveReactionMonitor.setActive(true);
        }
        render();
      });

      rootEl.querySelector('#ws-speak-skip-prep-btn')?.addEventListener('click', () => {
        if (speakingPaused) return;
        const token = speakingSessionToken;
        void launchPart2SpeechAfterPrep(speakingTurnIdx, token);
      });

      rootEl.querySelector('#ws-speak-mute-btn')?.addEventListener('click', () => {
        if (!activeStageRecorder || speakingPaused) return;
        speakingMicMuted = !speakingMicMuted;
        activeStageRecorder.setMuted(speakingMicMuted);
        if (speakingMicMuted) {
          liveReactionMonitor.setActive(false);
          liveReactionMonitor.resetWindow();
          examiner3d.clearConfusion();
        } else if (getExaminerSettings().liveReactionCues) {
          liveReactionMonitor.setActive(true);
        }
        render();
      });

      rootEl.querySelector('#ws-speak-retry-mic-btn')?.addEventListener('click', () => {
        if (speakingPaused) return;
        void retryAttachMicrophoneDuringStage();
      });

      rootEl.querySelector('#ws-speak-finish-stage-btn')?.addEventListener('click', () => {
        if (speakingPaused) return;
        const token = speakingSessionToken;
        void completeActiveStageAndTransition(token);
      });

      rootEl.querySelector('#ws-speak-continue-now-btn')?.addEventListener('click', () => {
        if (speakingPhase !== 'stage_clear' || speakingPaused) return;
        stopSpeakingClock(true);
        const token = speakingSessionToken;
        const nextIdx = speakingTurnIdx + 1;
        if (nextIdx < getActiveSpeakingTest().turns.length) {
          speakingTurnIdx = nextIdx;
          void runSpeakingStage(nextIdx, token);
        } else {
          void finalizeSpeakingExam(token);
        }
      });

      rootEl.querySelector<HTMLTextAreaElement>('#ws-speak-notes')?.addEventListener('input', (e) => {
        speakingNotes = (e.target as HTMLTextAreaElement).value;
      });

      rootEl.querySelector('#ws-speak-toggle-transcripts-btn')?.addEventListener('click', () => {
        speakingTranscriptOpen = !speakingTranscriptOpen;
        render();
      });
    }

    // --- Progress events ---
    if (activeTab === 'progress') {
      const snap = getCloud();
      rootEl.querySelectorAll<HTMLButtonElement>('[data-progress-exam]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const eid = btn.dataset.progressExam;
          if (isValidExamId(eid)) {
            progressFocusExam = eid;
            setStoredFocusExam(eid);
            render();
          }
        });
      });

      rootEl.querySelector('#ws-progress-toggle-all')?.addEventListener('click', () => {
        progressShowAllExams = !progressShowAllExams;
        render();
      });

      rootEl.querySelector<HTMLFormElement>('#ws-goals-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!snap.user) return;
        const cfg = EXAM_CONFIGS[progressFocusExam];
        const nameEl = rootEl?.querySelector<HTMLInputElement>('#ws-goal-name');
        const targetEl = rootEl?.querySelector<HTMLSelectElement>('#ws-goal-target');
        const dateEl = rootEl?.querySelector<HTMLInputElement>('#ws-goal-date');
        const displayName = nameEl?.value.trim() || snap.user.displayName || 'Learner';
        const targetVal = Number(targetEl?.value || cfg.defaultTarget);
        const examDate = dateEl?.value || '2026-12-20';
        savingGoals = true;
        render();
        try {
          const savedGoal = saveExamGoalLocal(progressFocusExam, targetVal, examDate);
          const ieltsBandForCloud =
            progressFocusExam === 'ielts'
              ? savedGoal.target
              : snap.profile?.targetBand ?? 7.5;
          const cloudExamDate =
            progressFocusExam === 'ielts'
              ? savedGoal.examDate
              : snap.profile?.examDate || savedGoal.examDate;
          await updateUserGoals(snap.user.uid, {
            displayName,
            targetBand: ieltsBandForCloud,
            examDate: cloudExamDate,
          });
          if (snap.profile) {
            onSyncGoalsSuccess({
              ...snap.profile,
              displayName,
              targetBand: ieltsBandForCloud,
              examDate: cloudExamDate,
            });
          }
          setNotice(
            `Saved ${cfg.short} target ${cfg.formatScore(savedGoal.target)} (exam date ${savedGoal.examDate}).`,
            'ok'
          );
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Failed to update goals.', 'err');
        } finally {
          savingGoals = false;
          render();
        }
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-del-attempt]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const aid = btn.dataset.delAttempt;
          if (!aid || !snap.user) return;
          try {
            await deleteAttempt(snap.user.uid, aid);
            setNotice('Deleted attempt record from Firebase.', 'ok');
            render();
          } catch (err) {
            setNotice(err instanceof Error ? err.message : 'Could not delete attempt.', 'err');
            render();
          }
        });
      });
    }

    // --- Admin events ---
    if (activeTab === 'admin') {
      const snap = getCloud();
      rootEl.querySelector('#adm-insert-tf-btn')?.addEventListener('click', () => {
        const skillEl = rootEl?.querySelector<HTMLSelectElement>('#adm-skill');
        const srcEl = rootEl?.querySelector<HTMLInputElement>('#adm-source');
        const titleEl = rootEl?.querySelector<HTMLInputElement>('#adm-title');
        const promptEl = rootEl?.querySelector<HTMLTextAreaElement>('#adm-prompt');
        if (skillEl) skillEl.value = 'writing';
        if (srcEl && !srcEl.value.trim()) srcEl.value = 'Olympic 30/4 · Key-Word Sentence Transformation';
        if (titleEl && !titleEl.value.trim()) titleEl.value = 'Part IV Sentence Transformation Set';
        if (promptEl) promptEl.value = SAMPLE_WORKSHEET_TEMPLATE;
      });
      rootEl.querySelector<HTMLFormElement>('#ws-admin-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!snap.user || !snap.isAdmin) return;
        const skill = (rootEl?.querySelector<HTMLSelectElement>('#adm-skill')?.value || 'writing') as SkillId;
        const source = rootEl?.querySelector<HTMLInputElement>('#adm-source')?.value || 'Cambridge IELTS 20';
        const title = rootEl?.querySelector<HTMLInputElement>('#adm-title')?.value || '';
        const prompt = rootEl?.querySelector<HTMLTextAreaElement>('#adm-prompt')?.value || '';
        const published = Boolean(rootEl?.querySelector<HTMLInputElement>('#adm-pub')?.checked);
        adminBusy = true;
        render();
        try {
          await createCustomTest(snap.user.uid, { skill, source, title, prompt, published });
          setNotice(`Published "${title}" into Firestore /testBank.`, 'ok');
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Failed to create test item.', 'err');
        } finally {
          adminBusy = false;
          render();
        }
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-adm-toggle]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const tid = btn.dataset.admToggle;
          const nextPub = btn.dataset.admNext === 'true';
          if (!tid || !snap.isAdmin) return;
          try {
            await toggleCustomTestPublish(tid, nextPub);
            setNotice(`Updated publish visibility for ${tid}.`, 'ok');
            render();
          } catch (err) {
            setNotice(err instanceof Error ? err.message : 'Failed to toggle visibility.', 'err');
            render();
          }
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-adm-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const tid = btn.dataset.admDel;
          if (!tid || !snap.isAdmin) return;
          try {
            await deleteCustomTest(tid);
            setNotice(`Removed ${tid} from Test Bank.`, 'ok');
            render();
          } catch (err) {
            setNotice(err instanceof Error ? err.message : 'Failed to delete test item.', 'err');
            render();
          }
        });
      });
    }
  }

  function onSectionUserActivity(e: Event): void {
    if (!rootEl) return;
    if (activeTab !== 'reading' && activeTab !== 'listening' && activeTab !== 'writing') return;
    const section = activeTab as TimedSectionKey;
    if (getSectionPhase(section) !== 'active') return;
    const target = e.target as Element | null;
    if (
      target?.closest(
        '[data-sec-offer-pause], [data-sec-offer-here], .ws-pause-btn, #ws-reading-pause-btn, #ws-listening-pause-btn, #ws-writing-pause-btn'
      )
    ) {
      return;
    }
    resetSectionInactivity(section, e.type !== 'scroll');
  }

  function onGlobalKeyDown(e: KeyboardEvent): void {
    if (!rootEl) return;
    if (e.key === 'Escape' && satRefSheetOpen) {
      e.preventDefault();
      satRefSheetOpen = false;
      render();
      return;
    }
    if (e.key === 'Escape' && satNavOpen) {
      e.preventDefault();
      satNavOpen = false;
      render();
      return;
    }
    if (e.key === 'Escape' && selectedModalExamId) {
      e.preventDefault();
      selectedModalExamId = null;
      render();
      return;
    }
    if (activeTab !== 'reading') return;
    if (readingPhase !== 'active' && readingPhase !== 'submitted') return;
    if (!e.altKey) return;
    const test = READING_TESTS[readingTestIdx];
    const keyLower = e.key.toLowerCase();
    if (isSatPerQuestionExam(test)) {
      const modSecs = (test.sections || []).filter((s) => s.template === 'sat-module');
      const curMod = modSecs[readingSectionIdx] || modSecs[0];
      if (keyLower === 'n' && curMod) {
        e.preventDefault();
        resetSectionInactivity('reading', true);
        if (satQuestionIdx < curMod.items.length - 1) {
          satQuestionIdx++;
        } else if (readingSectionIdx < modSecs.length - 1) {
          readingSectionIdx++;
          satQuestionIdx = 0;
        }
        const activeMod = modSecs[readingSectionIdx];
        if (activeMod?.items[satQuestionIdx]) readingActiveQ = activeMod.items[satQuestionIdx].num;
        satNavOpen = false;
        render();
        return;
      } else if (keyLower === 'p' && curMod) {
        e.preventDefault();
        resetSectionInactivity('reading', true);
        if (satQuestionIdx > 0) {
          satQuestionIdx--;
        } else if (readingSectionIdx > 0) {
          readingSectionIdx--;
          const prevMod = modSecs[readingSectionIdx];
          satQuestionIdx = Math.max(0, (prevMod?.items.length || 1) - 1);
        }
        const activeMod = modSecs[readingSectionIdx];
        if (activeMod?.items[satQuestionIdx]) readingActiveQ = activeMod.items[satQuestionIdx].num;
        satNavOpen = false;
        render();
        return;
      } else if (keyLower === 'h' && activeViewHasHighlighter(test, readingSectionIdx)) {
        e.preventDefault();
        resetSectionInactivity('reading', true);
        applyReadingHighlight();
        return;
      }
      return;
    }
    const palette = getTestPaletteItems(test, readingAnswers, readingFlags);
    const curIdx = Math.max(0, palette.findIndex((p) => p.num === readingActiveQ));
    if (keyLower === 'n' && palette.length > 0) {
      e.preventDefault();
      resetSectionInactivity('reading', true);
      const nextItem = palette[Math.min(palette.length - 1, curIdx + 1)];
      readingActiveQ = nextItem.num;
      if (readingSectionIdx >= 0 && nextItem.sectionIdx !== readingSectionIdx) {
        readingSectionIdx = nextItem.sectionIdx;
      }
      render();
      document.getElementById(`ws-q-${readingActiveQ}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (keyLower === 'p' && palette.length > 0) {
      e.preventDefault();
      resetSectionInactivity('reading', true);
      const prevItem = palette[Math.max(0, curIdx - 1)];
      readingActiveQ = prevItem.num;
      if (readingSectionIdx >= 0 && prevItem.sectionIdx !== readingSectionIdx) {
        readingSectionIdx = prevItem.sectionIdx;
      }
      render();
      document.getElementById(`ws-q-${readingActiveQ}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (keyLower === 'h' && activeViewHasHighlighter(test, readingSectionIdx)) {
      e.preventDefault();
      resetSectionInactivity('reading', true);
      applyReadingHighlight();
    }
  }

  function onHighlightColorChange(e: Event): void {
    const color = (e as CustomEvent<'yellow' | 'pink' | 'mint'>).detail;
    if (color === 'yellow' || color === 'pink' || color === 'mint') {
      readingHighlightColor = color;
    }
  }

  return {
    mount(container: HTMLElement, initialTab?: string, opts?: WorkspaceMountOptions) {
      rootEl = container;
      const validTabs: WorkspaceTab[] = ['catalog', 'reading', 'listening', 'writing', 'speaking', 'progress', 'admin'];
      if (initialTab && validTabs.includes(initialTab as WorkspaceTab)) {
        activeTab = initialTab as WorkspaceTab;
      } else {
        activeTab = 'catalog';
      }
      selectedModalExamId = null;
      showFullSummary = false;
      if (activeTab === 'reading' || activeTab === 'listening' || activeTab === 'writing' || activeTab === 'speaking') {
        if (runnerMode !== 'full') {
          runnerMode = 'standalone';
          activeCatalogExamId = null;
        }
      }

      // Sync exam focus & auto-select matching exam/section test when deep-linked from Profile or Progress
      if (opts?.exam && isValidExamId(opts.exam)) {
        progressFocusExam = opts.exam;
        setStoredFocusExam(opts.exam);
        if (activeTab === 'catalog') {
          catalogFilter = { ...catalogFilter, examId: opts.exam };
        }
      } else {
        progressFocusExam = getStoredFocusExam();
      }

      if (opts && (opts.test || opts.exam || opts.section)) {
        if (activeTab === 'reading') {
          const idx = READING_TESTS.findIndex(
            (t) =>
              (opts.test && t.id === opts.test) ||
              (opts.exam && t.examId === opts.exam && (!opts.section || t.sectionKey === opts.section))
          );
          if (idx >= 0 && idx !== readingTestIdx) {
            stopSectionTimer('reading');
            readingTestIdx = idx;
            readingSectionIdx = 0;
            satQuestionIdx = 0;
            satNavOpen = false;
            satRefSheetOpen = false;
            readingAnswers = {};
            readingFlags = {};
            readingCrossed = {};
            const targetTest = READING_TESTS[idx];
            readingActiveQ = getTestPaletteItems(targetTest, {}, {})[0]?.num ?? 1;
            readingPhase = 'idle';
            readingPauseReason = '';
            readingPauseOfferVisible = false;
            readingInactivitySec = 0;
            readingSavedCloud = false;
            readingTimeLeft = targetTest.durationSec;
          }
        } else if (activeTab === 'listening') {
          const idx = LISTENING_TESTS.findIndex(
            (t) =>
              (opts.test && t.id === opts.test) ||
              (opts.exam && t.examId === opts.exam)
          );
          if (idx >= 0 && idx !== listeningTestIdx) {
            stopSectionTimer('listening');
            stopListeningPlayback();
            listeningTestIdx = idx;
            listeningSectionIdx = 0;
            listeningAnswers = {};
            listeningPhase = 'idle';
            listeningPauseReason = '';
            listeningPauseOfferVisible = false;
            listeningInactivitySec = 0;
            listeningWasPlayingOnPause = false;
            listeningResumeCueIdx = 0;
            listeningCueIdx = -1;
            listeningPlayCount = 0;
            listeningSavedCloud = false;
            listeningTimeLeft = LISTENING_TESTS[idx].durationSec;
          }
        } else if (activeTab === 'writing') {
          const match = WRITING_PROMPTS.find(
            (p) =>
              (opts.test && p.id === opts.test) ||
              (opts.exam && p.examId === opts.exam)
          );
          if (match && match.id !== writingPromptId) {
            stopSectionTimer('writing');
            writingPromptId = match.id;
            writingSectionIdx = 0;
            writingTimeLeft = match.durationSec;
            writingPhase = 'idle';
            writingPauseReason = '';
            writingPauseOfferVisible = false;
            writingInactivitySec = 0;
            writingResult = writingResultsById[match.id] || null;
            transformEval = transformEvalsById[match.id] || null;
            writingSavedCloud = false;
          }
        } else if (activeTab === 'speaking') {
          const idx = SPEAKING_TESTS.findIndex(
            (s) =>
              (opts.test && s.id === opts.test) ||
              (opts.exam && s.examId === opts.exam)
          );
          if (idx >= 0 && idx !== speakingTestIdx) {
            speakingTestIdx = idx;
            resetSpeakingExamState(false);
          }
        }
      }

      rootEl.addEventListener('pointerdown', onSectionUserActivity);
      rootEl.addEventListener('keydown', onSectionUserActivity);
      rootEl.addEventListener('input', onSectionUserActivity);
      rootEl.addEventListener('change', onSectionUserActivity);
      rootEl.addEventListener('scroll', onSectionUserActivity, true);
      window.addEventListener('keydown', onGlobalKeyDown);
      window.addEventListener(EXAMINER_SETTINGS_EVENT, onExaminerSettingsUpdated);
      window.addEventListener('ieafl:hl-color', onHighlightColorChange);
      render();
    },
    unmount() {
      closeAllIeaflDropdowns(false);
      document.documentElement.classList.remove('ws-modal-open');
      if (rootEl) {
        rootEl.removeEventListener('pointerdown', onSectionUserActivity);
        rootEl.removeEventListener('keydown', onSectionUserActivity);
        rootEl.removeEventListener('input', onSectionUserActivity);
        rootEl.removeEventListener('change', onSectionUserActivity);
        rootEl.removeEventListener('scroll', onSectionUserActivity, true);
      }
      window.removeEventListener('keydown', onGlobalKeyDown);
      window.removeEventListener(EXAMINER_SETTINGS_EVENT, onExaminerSettingsUpdated);
      window.removeEventListener('ieafl:hl-color', onHighlightColorChange);
      clearAllTimers();
      rootEl = null;
    },
    notifyCloudUpdate() {
      if (rootEl) render();
    },
    getTab() {
      return activeTab;
    },
  };
}
