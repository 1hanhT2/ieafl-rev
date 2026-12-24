import type { User } from 'firebase/auth';
import { escHtml, tokenizeErrorLine } from './ui/questionPrimitives';
import { drawMicWave, drawNecTest, mountNecExam, updateNecClock, type NecScreen } from './ui/necSpeaking';
import { collection, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  signInWithGoogle,
  db,
  saveAttempt,
  deleteAttempt,
  updateUserGoals,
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
  loadPracticeTest,
  type ListeningTest,
  type ReadingQuestion,
  type WritingPrompt,
  type WritingTaskBlock,
  type WritingRubricResult,
  type SpeakingRubricResult,
  type SpeakingTest,
} from './workspaceData';
import { renderChartModule } from './charts';
import { progressTrack } from './progressTrack';
import { renderAttemptHeatmap, renderBaselineChart } from './progressCharts';
import { bindExamCalendar, dateLabel, monthLayout, weekdays } from './examCalendar';
import { renderPaperPages } from './paperPages';
import {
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
  getStoredFocusExam,
  type ExamForecast,
  isValidExamId,
  normalizeExamId,
  saveExamGoalLocal,
  setStoredFocusExam,
  type ExamId,
} from './examScoring';
import type {
  Examiner3DController,
  AvatarStatus,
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
  computeExamCompletion,
  computeFullExamComposite,
  filterCatalogExams,
  getCatalogExams,
  loadFullExamSitting,
  saveFullExamSitting,
  type CatalogExam,
  type CatalogFilterState,
  type CompletionStatusFilter,
  type ExamBranchFilter,
  type ExamTierFilter,
  type FullExamSitting,
  type PartCode,
} from './examCatalog';
import {
  renderCatalogView,
  renderExamDetailModal,
  renderFullExamSummaryView,
  renderRunnerContextBar,
} from './catalogView';
import { bindListeningMatchControls, renderTextNativeListeningPart } from './textNativeListening';
import {
  esc,
  fmtClock,
  fmtDateShort,
  googleMarkSvg,
  iconForward5Svg,
  iconPauseSvg,
  iconPlaySvg,
  iconRewind5Svg,
  iconRetrySvg,
  paragraphLabel,
  pixelIcon,
  playAutoPauseBeep,
  playBeep,
  playCheckInBeep,
  playStageClearChime,
  renderReviewExplanation,
  simplifyGateSource,
} from './workspace/helpers';
import { draftKey as buildDraftKey, readDraft as readStoredDraft, readPreference, writePreference } from './workspace/drafts';
import {
  findListeningEvidence as locateListeningEvidence,
  getListeningSectionsMeta,
  isSubstantiveListeningPassage,
  resolveListeningAudioUrl,
  syncListeningCountsDom,
  synthesizeListeningTextNative,
} from './workspace/listeningHelpers';
import {
  CLOCK_STYLES,
  CLOCK_STYLE_STORAGE_KEY,
  renderClockButton as renderClockBtnView,
  renderClockMarkup as renderClockMarkupView,
  renderExamToolsMenu as renderExamToolsMenuView,
  renderGlobalPauseBtn,
  renderGlobalStartBtn,
  renderHighlightSwatches as renderHighlightSwatchesView,
  renderSectionPauseOverlay,
  renderSectionStartGate,
  type ClockStyle,
} from './workspace/uiChrome';
import {
  formatGoalCarouselValue,
  renderLoginScreenView,
  renderProgressTabView,
  themeSwitch,
} from './workspace/progressView';
import {
  buildWritingUnitDescriptors as buildWritingUnitDescriptorsPure,
  getAllWritingPrompts as getAllWritingPromptsPure,
  getWritingPack,
  getWritingTaskStorageKey,
  getWritingUnitShortCount as getWritingUnitShortCountPure,
  gradeSpeakingWithAi,
  gradeWritingWithAi,
  type WritingUnitDescriptor,
} from './workspace/writingHelpers';
import type {
  CloudSnapshot,
  DraftKind,
  TimedSectionKey,
  TimedSectionPhase,
  WorkspaceController,
  WorkspaceMountOptions,
  WorkspaceTab,
} from './workspace/types';
import {
  activeViewHasHighlighter,
  evaluateReadingTest,
  getTestPaletteItems,
  getTestStartGateMeta,
  getTestTotalQuestionCount,
  gradeListeningTest,
  isSatPerQuestionExam,
  isStructuredExam,
  matchesListeningAnswer,
  matchesObjectiveAnswer,
  groupSharedReadingQuestions,
  detectMultiSelectGroups,
  type RenderStructuredExamArgs,
  type SharedReadingQuestionGroup,
  renderSatReferenceModal,
  renderStructuredExamBody,
  renderUnifiedListeningQuestion,
  renderUnifiedReadingBank,
  renderUnifiedReadingQuestion,
  syncInlineExamDom,
} from './examTemplates';

export type { WorkspaceTab, WorkspaceMountOptions, CloudSnapshot, WorkspaceController };

const SECTION_CHECKIN_IDLE_SEC = 45;
const SECTION_AUTOPAUSE_IDLE_SEC = 75;
const explainWhyCache = new Map<string, string>();

export function createWorkspaceController(
  getCloud: () => CloudSnapshot,
  onSyncGoalsSuccess: (profile: UserProfile) => void
): WorkspaceController {
  let rootEl: HTMLElement | null = null;
  let workspaceMountVersion = 0;
  let catalogLaunchVersion = 0;
  let savedHeaderNavHtml: string | null = null;
  let activeTab: WorkspaceTab = 'catalog';
  let progressFocusExam: ExamId = getStoredFocusExam();
  let progressVariant = 'all';
  let progressShowAllExams = false;
  const PROGRESS_HISTORY_PAGE_SIZE = 25;
  let progressHistoryLimit = PROGRESS_HISTORY_PAGE_SIZE;
  let statusNotice = '';
  let statusKind: 'ok' | 'err' | '' = '';
  let noticeTimerId: number | null = null;
  let noticeRemoveTimerId: number | null = null;
  let authBusy = false;
  let loginError = '';

  // Exam Catalog & Full-Length Runner State
  let catalogFilter: CatalogFilterState = {
    examId: 'all',
    branch: 'all',
    tier: 'all',
    sectionCodes: [],
    status: 'all',
    searchQuery: '',
  };
  let catalogFiltersOpen = false;
  let catalogVisibleLimit = 12;
  let examToolsOpen = false;
  let catalogModalTrigger: HTMLElement | null = null;
  let selectedModalExamId: string | null = null;
  let catalogCascadeNextRender = false;
  let closingModalTimerId: number | null = null;

  let clockStyle: ClockStyle = (() => {
    try {
      const saved = localStorage.getItem(CLOCK_STYLE_STORAGE_KEY) as ClockStyle | null;
      return saved && (CLOCK_STYLES as readonly string[]).includes(saved) ? saved : 'digital';
    } catch {
      return 'digital';
    }
  })();

  function getActiveClockTotalSec(): number {
    if (activeTab === 'reading') return (READING_TESTS[readingTestIdx] || READING_TESTS[0]).durationSec;
    if (activeTab === 'listening') return (LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0]).durationSec;
    const allPrompts = getAllWritingPrompts(getCloud());
    const cur = allPrompts.find((p) => p.id === writingPromptId) || allPrompts[0];
    return cur ? cur.durationSec : 3600;
  }

  function renderClockMarkup(seconds: number, totalSeconds: number): string {
    return renderClockMarkupView(seconds, totalSeconds, clockStyle);
  }

  function renderClockButton(id: string, seconds: number, totalSeconds: number, paused: boolean): string {
    return renderClockBtnView(id, seconds, totalSeconds, paused, clockStyle);
  }

  function updateClockDom(id: string, seconds: number): void {
    const el = document.getElementById(id);
    if (!el) return;
    const total = Number(el.dataset.clockTotal) || getActiveClockTotalSec();
    const formatted = fmtClock(seconds);
    el.title = `${formatted} · Click to switch clock form (${clockStyle})`;
    el.setAttribute('aria-label', `Timer ${formatted} — click to switch clock form`);
    el.classList.toggle('is-empty', seconds <= 0);
    if (clockStyle === 'digital') {
      el.textContent = formatted;
    } else {
      el.innerHTML = renderClockMarkup(seconds, total);
    }
  }

  let runnerMode: 'single' | 'full' | 'standalone' = 'standalone';
  let activeCatalogExamId: string | null = null;
  let activeCatalogPartIndex = 0;
  let activeFullSitting: FullExamSitting | null = null;
  let showFullSummary = false;

  // Reading Player State
  let readingTestIdx = 0;
  let readingReviewFilter: 'all' | 'wrong' | 'flagged' = 'all';
  let readingSectionIdx = 0;
  let lastErrPickRowId: string | null = null;
  let satQuestionIdx = 0;
  let satModule2Unlocked = false;
  type ReadingMobilePane = 'passage' | 'questions';
  let readingMobilePane: ReadingMobilePane = 'passage';
  let mobilePaneScroll = { passage: 0, questions: 0 };
  let inactivityAutoPauseEnabled = readPreference('ieafl_idle_autopause') === 'true';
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
  type HighlightColor = 'yellow' | 'mint' | 'blue' | 'pink';
  type ReadingHighlight = { paraKey: string; start: number; end: number; color: HighlightColor };
  const highlightColors = ['yellow', 'mint', 'blue'] as const;
  let readingHighlightColor: HighlightColor = 'yellow';
  let highlightStorageKey = '';
  let readingHighlights: ReadingHighlight[] = [];
  const sizes = ['sm', 'md', 'lg'] as const;
  const savedSize = readPreference('ieafl_text_size');
  let readingTextSize = sizes.find((size) => size === savedSize) ?? 'md';
  let readingSplitPct = Math.max(32, Math.min(68, Number(readPreference('ieafl_split_pct')) || 52));
  let readingSavedCloud = false;

  // Listening Player State
  let listeningTestIdx = 0;
  let listeningSectionIdx = 0;
  let listeningAnswers: Record<string, string> = {};
  let listeningFlags: Record<string, boolean> = {};
  let listeningCrossed: Record<string, boolean> = {};
  let listeningActiveQ = 0;
  let listeningPhase: TimedSectionPhase = 'idle';
  let listeningTimeLeft = LISTENING_TESTS[0].durationSec;
  let listeningTimerId: number | null = null;
  let listeningPauseReason = '';
  let listeningInactivitySec = 0;
  let listeningPauseOfferVisible = false;
  let listeningPlaying = false;
  let listeningWasPlayingOnPause = false;
  let listeningPlayCount = 0;
  let listeningMode: 'exam' | 'practice' = readPreference('ieafl_listen_mode') === 'practice' ? 'practice' : 'exam';
  let listeningRate = [0.85, 1, 1.15, 1.25].includes(Number(readPreference('ieafl_listen_rate'))) ? Number(readPreference('ieafl_listen_rate')) : 1.0;
  let listeningSavedCloud = false;
  let listeningAudioEl: HTMLAudioElement | null = null;
  let listeningAudioCurrentSec = 0;
  let listeningAudioDurationSec = 0;
  let listeningAudioResumeSec = 0;
  let listeningAudioError = '';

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
  let writingAiGrading = false;
  let writingGradingSession: {
    prompt: WritingPrompt;
    timeLeft: number;
    uid: string | undefined;
    attempts: Map<string, string>;
  } | null = null;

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
  let necTest: SpeakingTest | null = null;
  let necScreen: NecScreen = 'login';
  let necUsername = 'IEAFL';
  let necPeaks: number[] = [];
  const necRoot = () => rootEl?.querySelector('#nec-exam > div')?.shadowRoot;
  let necClip: Blob | null = null;
  let necUrl = '';
  let necError = '';
  function setNecClip(blob: Blob | null) {
    if (necUrl) URL.revokeObjectURL(necUrl);
    necClip = blob;
    necUrl = blob ? URL.createObjectURL(blob) : '';
  }
  function getActiveSpeakingTest() {
    return necTest || SPEAKING_TESTS[speakingTestIdx] || SPEAKING_TESTS[0];
  }
  let speakingPhase: SpeakingStagePhase = 'idle';
  let speakingPaused = false;
  let speakingPauseReason = '';
  let speakingPauseOfferVisible = false;
  let speakingCheckInBusy = false;
  let speakingCheckInCount = 0;
  let speakingEncouragingFired = false;
  let speakingCoherentStreak = 0;
  let speakingLastImpressedAt = 0;
  let speakingLastCheckInIdx = -1;
  let speakingTimeLeft = SPEAKING_TESTS[0].turns[0].speakSec;
  let speakingTimerId: number | null = null;
  let speakingClockToken = 0;
  let speakingClockOnZero: (() => void) | null = null;
  let speakingTransitionTimerId: number | null = null;
  let speakingTransitionRemainingMs = 0;
  let speakingTransitionStartedAt = 0;
  let speakingTransitionCallback: (() => void) | null = null;
  let speakingRunToken = 0;
  let speakingResponses: Record<number, string> = {};
  let speakingStageStates: Record<number, StageProgressState> = {};
  let speakingStagePromises: Record<number, Promise<void>> = {};
  const failedSpeakingClips = new Map<number, { blob: Blob; url: string; error: string }>();
  let speakingNotes = '';
  let speakingResult: SpeakingRubricResult | null = null;
  let speakingSavedCloud = false;
  let speakingAiGrading = false;
  let speakingAttemptIds = new Map<string, string>();
  let speakingTranscriptOpen = false;
  let speakingSpeechHeard = false;
  let activeStageRecorder: StageRecorderController | null = null;
  let speakingMicMuted = false;
  let speakingMicUnavailableReason = '';

  // Behind-the-scenes Preload State (3D model + pre-generated Gemini TTS clips)
  let speakingPreloadState: SpeakingPreloadState = 'idle';
  let speakingPreloadKey = '';
  let speakingPreloadAudioFailed = 0;
  let speakingPreloadAbort: AbortController | null = null;

  const speakingEngine = createSpeakingStageEngine();
  let examiner3d: Examiner3DController | null = null;
  let examinerLoading = false;
  const examiner3dHost = document.createElement('div');
  examiner3dHost.className = 'ws-3d-canvas-host';
  let avatarStatus: AvatarStatus = { state: 'loading', label: 'Examiner', format: 'Loading', presetId: 'examiner-a' };
  let reactionMonitorToken = 0;
  const liveReactionMonitor = createLiveReactionMonitor({
    onReaction(state, level) {
      if (
        reactionMonitorToken !== speakingRunToken ||
        speakingPhase !== 'candidate_speaking' ||
        speakingPaused ||
        speakingMicMuted ||
        speakingCheckInBusy ||
        !getExaminerSettings().liveReactionCues
      ) {
        return;
      }
      if (state === 'coherent') {
        examiner3d?.setConfusion(0, { source: 'speech' });
        speakingCoherentStreak++;
        if (speakingCoherentStreak >= 2 && performance.now() - speakingLastImpressedAt >= 14000) {
          speakingLastImpressedAt = performance.now();
          speakingCoherentStreak = 0;
          examiner3d?.triggerReaction('impressed', { intensity: 0.9, durationSec: 2.6 });
        }
      } else if (state === 'mild_confusion') {
        speakingCoherentStreak = 0;
        examiner3d?.setConfusion(Math.max(0.52, Math.min(0.68, level)), {
          source: 'speech',
          holdSec: 3.6,
        });
      } else {
        speakingCoherentStreak = 0;
        examiner3d?.setConfusion(Math.max(0.84, Math.min(1.0, level)), {
          source: 'speech',
          holdSec: 4.4,
        });
      }
    },
  });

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

    const allReady = isSpeakingPreloadComplete();
    const titleEl = document.getElementById('ws-preload-title');
    const subEl = document.getElementById('ws-preload-sub');
    const startWrapEl = document.getElementById('ws-preload-start-wrap');

    if (titleEl) {
      titleEl.textContent = allReady ? 'Ready to speak' : 'Preparing Speaking…';
    }
    if (subEl) {
      subEl.textContent = allReady
        ? speakingPreloadAudioFailed
          ? 'Some prompts may use your browser’s voice.'
          : avatarStatus.state === 'error' ? 'You can continue without the avatar.' : ''
        : 'The Start button will appear when the room is ready.';
      subEl.hidden = !subEl.textContent;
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
    if (getActiveSpeakingTest().examMode === 'nec') return;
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
    speakingPreloadAudioFailed = 0;
    updatePreloadOverlayDom();

    void speakingEngine
      .pregenerateAllClips(
        clips,
        prefs.voiceName,
        examMode,
        (info) => {
          if (abortCtrl.signal.aborted) return;
          speakingPreloadAudioFailed = info.failedCount;
          updatePreloadOverlayDom();
        },
        abortCtrl.signal,
        prefs.audioDeliveryMode
      )
      .then((res) => {
        if (abortCtrl.signal.aborted) return;
        speakingPreloadAudioFailed = res.failedCount;
        speakingPreloadState = 'ready';
        if (speakingPreloadAbort === abortCtrl) {
          speakingPreloadAbort = null;
        }
        updatePreloadOverlayDom();
      });
  }

  function mountSpeakingExaminer(slot: Element): void {
    slot.appendChild(examiner3dHost);
    if (examiner3d) {
      examiner3d.mount(examiner3dHost);
      return;
    }
    if (examinerLoading || avatarStatus.state === 'error') return;
    examinerLoading = true;
    void import('./examiner3d').then(({ createExaminer3DController }) => {
      const controller = createExaminer3DController();
      examiner3d = controller;
      controller.setDemeanor(getExaminerSettings().demeanor);
      controller.onStatusChange((next) => {
        avatarStatus = next;
        updatePreloadOverlayDom();
      });
      if (rootEl?.contains(examiner3dHost)) controller.mount(examiner3dHost);
    }).catch(() => {
      avatarStatus = { ...avatarStatus, state: 'error' };
      updatePreloadOverlayDom();
    }).finally(() => { examinerLoading = false; });
  }

  function onExaminerSettingsUpdated(): void {
    const prefs = getExaminerSettings();
    examiner3d?.setDemeanor(prefs.demeanor);
    if (!prefs.liveReactionCues) {
      liveReactionMonitor.stop();
      examiner3d?.clearConfusion();
    }
    if (activeTab === 'speaking' && getActiveSpeakingTest().examMode !== 'nec') {
      void examiner3d?.applySavedSettings();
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
      token !== speakingRunToken ||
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
      if (elapsedNoSpeechSec >= 2.6 && elapsedNoSpeechSec < startSec && !speakingEncouragingFired) {
        speakingEncouragingFired = true;
        examiner3d?.triggerReaction('encouraging', { intensity: 0.85, durationSec: 2.4 });
      }
      if (elapsedNoSpeechSec < startSec) {
        examiner3d?.setConfusion(0, { source: 'absence' });
        return;
      }
      const p = Math.min(1, (elapsedNoSpeechSec - startSec) / Math.max(1, checkInSec - startSec));
      examiner3d?.setConfusion(0.52 + p * 0.28, { source: 'absence' });
    } else {
      // Second quiet window before auto-pause: show clearer '?' / '?!' confusion
      const startSec = Math.max(3.0, checkInSec * 0.36);
      if (elapsedNoSpeechSec < startSec) {
        examiner3d?.setConfusion(0.18, { source: 'absence' });
        return;
      }
      const p = Math.min(1, (elapsedNoSpeechSec - startSec) / Math.max(1, checkInSec - startSec));
      examiner3d?.setConfusion(0.62 + p * 0.34, { source: 'absence' });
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

  // Progress form status (tracked per skill+testId so one pending save never blocks another exam)
  const pendingCloudSaves = new Map<string, number>();
  function saveTargetKey(skill: SkillId, testId: string): string {
    return `${skill}:${testId}`;
  }
  function isSavingTarget(skill: SkillId, testId: string): boolean {
    return (pendingCloudSaves.get(saveTargetKey(skill, testId)) ?? 0) > 0;
  }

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
    if (necTest || necScreen !== 'login' || necUrl || failedSpeakingClips.size > 0) {
      setNecClip(null);
      necTest = null;
      necError = '';
      necScreen = 'login';
      necPeaks = [];
      speakingPhase = 'idle';
      speakingTurnIdx = 0;
      clearSpeakingResponses();
      releaseMic = true;
    }
    speakingRunToken++;
    speakingAiGrading = false;
    speakingPaused = false;
    speakingPauseReason = '';
    speakingPauseOfferVisible = false;
    speakingCheckInBusy = false;
    speakingCheckInCount = 0;
    speakingEncouragingFired = false;
    speakingCoherentStreak = 0;
    speakingLastImpressedAt = 0;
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
    examiner3d?.clearConfusion();
    examiner3d?.setPaused(false);
    examiner3d?.setAudioLevels(0, 0);
    examiner3d?.setMood('idle');
  }

  function resetSpeakingExamState(releaseMic = false): void {
    abortActiveSpeakingRun(releaseMic);
    const activeTest = getActiveSpeakingTest();
    speakingTurnIdx = 0;
    speakingPhase = 'idle';
    speakingTimeLeft = activeTest.turns[0]?.speakSec ?? 45;
    clearSpeakingResponses();
    speakingMicUnavailableReason = '';
  }

  function clearSpeakingResponses() {
    for (const { url } of failedSpeakingClips.values()) URL.revokeObjectURL(url);
    failedSpeakingClips.clear();
    speakingResponses = {};
    speakingStageStates = {};
    speakingStagePromises = {};
    speakingNotes = '';
    speakingResult = null;
    speakingAttemptIds = new Map();
    speakingSavedCloud = false;
    speakingTranscriptOpen = false;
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
    examiner3d?.unmount();
  }

  function syncListeningAudioDom(): void {
    const pct =
      listeningAudioDurationSec > 0
        ? Math.min(100, Math.round((listeningAudioCurrentSec / listeningAudioDurationSec) * 100))
        : 0;
    rootEl?.querySelector('.ws-audio-bar[role="slider"]')?.setAttribute('aria-valuenow', String(pct));
    const fillEl = rootEl?.querySelector<HTMLElement>('.ws-audio-fill');
    if (fillEl) fillEl.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
    const pctEl = rootEl?.querySelector<HTMLElement>('#ws-audio-pct-text');
    if (pctEl) pctEl.textContent = `${pct}%`;
    const statusEl = rootEl?.querySelector<HTMLElement>('#ws-audio-status-text');
    if (statusEl && listeningAudioEl && listeningAudioDurationSec > 0) {
      const curLabel = fmtClock(Math.floor(listeningAudioCurrentSec));
      const durLabel =
        listeningAudioDurationSec > 0 ? fmtClock(Math.floor(listeningAudioDurationSec)) : '--:--';
      statusEl.textContent = `${listeningPlaying ? 'Playing Authentic Audio' : 'Authentic Audio'} · ${curLabel} / ${durLabel}`;
    }
  }

  function syncListeningControls(): void {
    if (activeTab !== 'listening' || !rootEl) return;
    const error = rootEl.querySelector<HTMLElement>('[data-listen-error]');
    if (error) {
      error.hidden = !listeningAudioError;
      error.textContent = listeningAudioError;
    }
    const toggle = rootEl.querySelector<HTMLButtonElement>('#ws-listen-toggle');
    if (toggle) {
      toggle.innerHTML = listeningPlaying ? iconPauseSvg() : iconPlaySvg();
      toggle.setAttribute('aria-label', listeningPlaying ? 'Pause audio' : 'Play audio');
      toggle.setAttribute('title', listeningPlaying ? 'Pause audio' : 'Play audio');
    }
    const start = rootEl.querySelector<HTMLButtonElement>('#ws-listen-play-btn');
    if (start) start.style.display = listeningPlaying || listeningPlayCount > 0 ? 'none' : '';
    syncListeningAudioDom();
  }

  function canControlListening(): boolean {
    return listeningPhase === 'submitted' || (listeningPhase === 'active' && listeningMode === 'practice');
  }

  function seekListening(amount: number, relative: boolean): void {
    if (!canControlListening()) return;
    const audio = listeningAudioEl;
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.max(0, Math.min(audio.duration, relative ? audio.currentTime + amount : audio.duration * amount));
      listeningAudioCurrentSec = audio.currentTime;
      listeningAudioResumeSec = audio.currentTime;
      syncListeningAudioDom();
    }
  }

  function toggleListeningPlayback(): void {
    if (!canControlListening()) return;
    const audio = listeningAudioEl;
    if (listeningPlaying) {
      if (audio) audio.pause();
      listeningPlaying = false;
      syncListeningControls();
    } else if (audio) {
      if (audio.ended) audio.currentTime = 0;
      listeningPlaying = true;
      syncListeningControls();
      void audio.play().catch(() => {
        if (listeningAudioEl !== audio) return;
        listeningPlaying = false;
        syncListeningControls();
      });
    } else {
      startListeningPlayback(true, listeningAudioResumeSec);
    }
  }

  function stopListeningPlayback(): void {
    listeningPlaying = false;
    if (listeningAudioEl) {
      try {
        listeningAudioEl.onloadedmetadata = null;
        listeningAudioEl.ontimeupdate = null;
        listeningAudioEl.onended = null;
        listeningAudioEl.onerror = null;
        listeningAudioEl.pause();
        listeningAudioEl.removeAttribute('src');
        listeningAudioEl.load();
      } catch {
        // ignore
      }
      listeningAudioEl = null;
    }
  }

  function resetListeningPlaybackState(): void {
    listeningAudioError = '';
    listeningInactivitySec = 0;
    listeningWasPlayingOnPause = false;
    listeningPlayCount = 0;
    listeningAudioCurrentSec = 0;
    listeningAudioDurationSec = 0;
    listeningAudioResumeSec = 0;
  }

  function gradeListening(test: ListeningTest) {
    return gradeListeningTest(test, listeningAnswers);
  }

  function findListeningEvidence(
    test: ListeningTest, question: ListeningTest['questions'][number], answer: string
  ): number {
    return locateListeningEvidence(test, listeningAnswers, question, answer);
  }

  const pendingDrafts = new Map<string, { timer: number; value: string }>();
  let draftNoticeTimer: number | null = null;
  let loadedDraftUid: string | null = null;

  function restoreIdleDrafts() {
    if (readingPhase === 'idle') restoreReadingDraft(READING_TESTS[readingTestIdx].id);
    if (listeningPhase === 'idle') restoreListeningDraft(LISTENING_TESTS[listeningTestIdx].id);
    if (writingPhase === 'idle') {
      const prompts = getAllWritingPrompts(getCloud());
      restoreWritingDrafts(prompts.find((prompt) => prompt.id === writingPromptId) ?? prompts[0], prompts);
    }
  }

  function draftKey(kind: DraftKind, id: string): string {
    return buildDraftKey(getCloud().user?.uid, kind, id);
  }

  function readDraft<T>(kind: DraftKind, id: string): T | null {
    return readStoredDraft<T>(getCloud().user?.uid, kind, id);
  }

  function showDraftNotice(): void {
    let notice = document.getElementById('ws-draft-notice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'ws-draft-notice';
      notice.className = 'ws-notice ws-draft-notice is-ok t-small';
      notice.setAttribute('role', 'status');
      notice.textContent = 'Draft saved';
      document.body.appendChild(notice);
    }
    if (draftNoticeTimer !== null) window.clearTimeout(draftNoticeTimer);
    draftNoticeTimer = window.setTimeout(() => {
      notice?.remove();
      draftNoticeTimer = null;
    }, 2500);
  }

  function flushDraft(key: string): void {
    const pending = pendingDrafts.get(key);
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pendingDrafts.delete(key);
    try {
      localStorage.setItem(key, pending.value);
    } catch {
      return;
    }
    if (activeTab === 'writing') {
      const current = getAllWritingPrompts(getCloud()).find((prompt) => prompt.id === writingPromptId);
      if (current && getWritingPack(getAllWritingPrompts(getCloud()), current).some((prompt) => key === draftKey('w', prompt.id))) {
        const badge = rootEl?.querySelector<HTMLElement>('[data-writing-draft-badge]');
        if (badge) badge.style.removeProperty('display');
      }
    }
    if (activeTab === 'reading' && key === draftKey('r', READING_TESTS[readingTestIdx].id) && readingPhase !== 'submitted') {
      showDraftNotice();
    }
  }

  function queueDraft(kind: DraftKind, id: string, draft: object): void {
    const key = draftKey(kind, id);
    window.clearTimeout(pendingDrafts.get(key)?.timer);
    pendingDrafts.set(key, {
      value: JSON.stringify(draft),
      timer: window.setTimeout(() => flushDraft(key), 400),
    });
  }

  function flushPendingDrafts(): void {
    pendingDrafts.forEach((_, key) => flushDraft(key));
  }

  function clearDraft(kind: DraftKind, id: string): void {
    const key = draftKey(kind, id);
    window.clearTimeout(pendingDrafts.get(key)?.timer);
    pendingDrafts.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage may be unavailable.
    }
  }

  function saveReadingDraft(): void {
    if (readingPhase === 'submitted') return;
    queueDraft('r', READING_TESTS[readingTestIdx].id, { answers: readingAnswers, flags: readingFlags, crossed: readingCrossed });
  }

  function restoreReadingDraft(id: string): void {
    const draft = readDraft<{ answers: typeof readingAnswers; flags: typeof readingFlags; crossed?: typeof readingCrossed }>('r', id);
    readingAnswers = draft?.answers ?? {};
    readingFlags = draft?.flags ?? {};
    readingCrossed = draft?.crossed ?? {};
    readingReviewFilter = 'all';
  }

  function restoreListeningDraft(id: string): void {
    const draft = readDraft<Record<string, string> | {
      answers: typeof listeningAnswers; flags: typeof listeningFlags; crossed: typeof listeningCrossed;
    }>('l', id);
    const saved = draft && typeof draft.answers === 'object' ? draft as {
      answers: typeof listeningAnswers; flags: typeof listeningFlags; crossed: typeof listeningCrossed;
    } : null;
    listeningAnswers = saved?.answers ?? (draft as Record<string, string> | null) ?? {};
    listeningFlags = saved?.flags ?? {};
    listeningCrossed = saved?.crossed ?? {};
    listeningActiveQ = 0;
  }

  function saveListeningDraft(id: string): void {
    if (listeningPhase !== 'submitted') {
      queueDraft('l', id, { answers: listeningAnswers, flags: listeningFlags, crossed: listeningCrossed });
    }
  }

  function saveWritingDraft(storageKey: string): void {
    if (writingPhase === 'submitted') return;
    const promptId = storageKey.split('::')[0];
    const ownsKey = (key: string) => key === promptId || key.startsWith(`${promptId}::`);
    queueDraft('w', promptId, {
      text: Object.fromEntries(Object.entries(writingDrafts).filter(([key]) => ownsKey(key))),
      transformations: Object.fromEntries(Object.entries(transformAnswers).filter(([key]) => ownsKey(key))),
    });
  }

  function persistWritingDraftNow(promptId: string): void {
    const key = draftKey('w', promptId);
    window.clearTimeout(pendingDrafts.get(key)?.timer);
    pendingDrafts.delete(key);
    const ownsKey = (k: string) => k === promptId || k.startsWith(`${promptId}::`);
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          text: Object.fromEntries(Object.entries(writingDrafts).filter(([k]) => ownsKey(k))),
          transformations: Object.fromEntries(Object.entries(transformAnswers).filter(([k]) => ownsKey(k))),
        })
      );
    } catch {
      // Storage may be unavailable.
    }
  }

  function restoreWritingDrafts(current: WritingPrompt, allPrompts: WritingPrompt[]): void {
    for (const prompt of getWritingPack(allPrompts, current)) {
      const draft = readDraft<{ text: typeof writingDrafts; transformations: typeof transformAnswers }>('w', prompt.id);
      const keys = prompt.tasks?.length
        ? prompt.tasks.map((task) => getWritingTaskStorageKey(prompt.id, task.id))
        : [prompt.id];
      for (const key of keys) {
        writingDrafts[key] = draft?.text?.[key] ?? '';
        transformAnswers[key] = draft?.transformations?.[key] ?? {};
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
      listeningAudioResumeSec =
        listeningAudioEl && Number.isFinite(listeningAudioEl.currentTime)
          ? listeningAudioEl.currentTime
          : listeningAudioCurrentSec;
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

  function renderHighlightSwatches(selectionPopover: boolean): string {
    return renderHighlightSwatchesView(selectionPopover, readingHighlightColor, highlightColors);
  }

  function renderExamToolsMenu(includeReadingTools: boolean): string {
    return renderExamToolsMenuView({
      includeReadingTools,
      examToolsOpen,
      readingTextSize,
      readingHighlightColor,
      inactivityAutoPauseEnabled,
      sizes,
    });
  }

  function setExamToolsOpen(open: boolean): void {
    examToolsOpen = open;
    const toggle = rootEl?.querySelector('[data-exam-tools-toggle]');
    toggle?.classList.toggle('is-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    const popover = rootEl?.querySelector<HTMLElement>('#ws-exam-tools');
    if (popover) {
      popover.classList.toggle('is-open', open);
      if (open) popover.removeAttribute('inert');
      else popover.setAttribute('inert', '');
    }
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
          updateClockDom('ws-reading-clock', readingTimeLeft);
        }
        if (readingTimeLeft <= 0) {
          stopSectionTimer('reading');
          playAutoPauseBeep();
          void submitReadingExam(true);
          return;
        }
        if (inactivityAutoPauseEnabled) {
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
        }
      } else if (section === 'listening') {
        if (listeningTimeLeft > 0) {
          listeningTimeLeft--;
          updateClockDom('ws-listening-clock', listeningTimeLeft);
        }
        if (listeningTimeLeft <= 0) {
          stopSectionTimer('listening');
          playAutoPauseBeep();
          void submitListeningExam(true);
          return;
        }
        if (inactivityAutoPauseEnabled) {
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
        }
      } else {
        if (writingTimeLeft > 0) {
          writingTimeLeft--;
          updateClockDom('ws-writing-clock', writingTimeLeft);
        }
        if (writingTimeLeft <= 0) {
          stopSectionTimer('writing');
          playAutoPauseBeep();
          void submitWritingExam(true);
          return;
        }
        if (inactivityAutoPauseEnabled) {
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
      satModule2Unlocked = false;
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
      render();
      startListeningPlayback(true);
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
      const resumeSec = listeningAudioResumeSec;
      listeningWasPlayingOnPause = false;
      listeningPhase = 'active';
      listeningPauseReason = '';
      listeningPauseOfferVisible = false;
      listeningInactivitySec = 0;
      startSectionTimer('listening');
      render();
      if (shouldResumeAudio) startListeningPlayback(true, resumeSec);
    } else {
      writingPhase = 'active';
      writingPauseReason = '';
      writingPauseOfferVisible = false;
      writingInactivitySec = 0;
      startSectionTimer('writing');
      render();
    }
  }

  function findRouteTestIndex<T extends { id: string }>(
    tests: readonly T[],
    testId: string | undefined,
    matchesExam: (test: T) => boolean
  ): number {
    const explicit = testId ? tests.findIndex((test) => test.id === testId) : -1;
    return explicit >= 0 ? explicit : tests.findIndex(matchesExam);
  }

  function getActiveCatalogExam(snap: CloudSnapshot): CatalogExam | null {
    if (!activeCatalogExamId) return null;
    return getCatalogExams(snap.testBank).find((e) => e.id === activeCatalogExamId) || null;
  }

  function isCurrentRunnerSubmitted(): boolean {
    if (activeTab === 'reading') return readingPhase === 'submitted';
    if (activeTab === 'listening') return listeningPhase === 'submitted';
    if (activeTab === 'writing') {
      return writingPhase === 'submitted' && !writingAiGrading && !isSavingTarget('writing', writingPromptId);
    }
    if (activeTab === 'speaking') {
      const activeSpeakingId = getActiveSpeakingTest()?.id || '';
      return speakingPhase === 'complete' && !failedSpeakingClips.size && !speakingAiGrading && !isSavingTarget('speaking', activeSpeakingId);
    }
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
      listeningAudioResumeSec =
        listeningAudioEl && Number.isFinite(listeningAudioEl.currentTime)
          ? listeningAudioEl.currentTime
          : listeningAudioCurrentSec;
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
      examiner3d?.unmount();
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

  async function loadCatalogPartIntoPlayer(
    exam: CatalogExam,
    partIndex: number,
    mode: 'single' | 'full',
    sittingOverride?: FullExamSitting | null
  ): Promise<void> {
    const safeIdx = Math.max(0, Math.min(exam.parts.length - 1, partIndex));
    const part = exam.parts[safeIdx];
    if (!part) return;
    const launchVersion = ++catalogLaunchVersion;
    const pending = loadPracticeTest(part.testId);
    if (pending) {
      const route = window.location.hash;
      const mounted = rootEl;
      const uid = getCloud().user?.uid;
      const modalId = selectedModalExamId;
      const stillSelected = () => launchVersion === catalogLaunchVersion && mounted === rootEl &&
        route === window.location.hash && uid === getCloud().user?.uid && modalId === selectedModalExamId;
      const progress = mounted?.querySelector<HTMLElement>('[data-practice-load-status]');
      if (progress) {
        progress.hidden = false;
        progress.textContent = 'Loading section…';
      }
      try {
        await pending;
      } catch {
        if (stillSelected()) {
          const currentProgress = rootEl?.querySelector<HTMLElement>('[data-practice-load-status]');
          if (currentProgress) {
            currentProgress.hidden = false;
            currentProgress.textContent = 'Could not load the section. Select it again to retry.';
          } else {
            setNotice('Could not load the section. Try again.', 'err');
          }
        }
        return;
      }
      if (!stillSelected()) return;
    }

    pauseActiveRunnerIfNeeded();
    selectedModalExamId = null;
    catalogModalTrigger = null;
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
    progressVariant = exam.tier ?? exam.branch ?? 'all';
    progressShowAllExams = false;
    setStoredFocusExam(exam.examId);

    if (part.workspaceTab === 'reading') {
      const idx = READING_TESTS.findIndex((t) => t.id === part.testId);
      stopSectionTimer('reading');
      readingTestIdx = idx >= 0 ? idx : 0;
      readingSectionIdx = 0;
      lastErrPickRowId = null;
      satQuestionIdx = 0;
      satModule2Unlocked = false;
      readingMobilePane = 'passage';
      mobilePaneScroll = { passage: 0, questions: 0 };
      satNavOpen = false;
      satRefSheetOpen = false;
      readingCrossed = {};
      const loadedTest = READING_TESTS[readingTestIdx];
      restoreReadingDraft(loadedTest.id);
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
      restoreListeningDraft(LISTENING_TESTS[listeningTestIdx].id);
      listeningPhase = 'idle';
      listeningPauseReason = '';
      listeningPauseOfferVisible = false;
      resetListeningPlaybackState();
      listeningSavedCloud = false;
      listeningTimeLeft = LISTENING_TESTS[listeningTestIdx].durationSec;
    } else if (part.workspaceTab === 'writing') {
      const snap = getCloud();
      const allPrompts = getAllWritingPrompts(snap);
      const match = allPrompts.find((p) => p.id === part.testId) || allPrompts[0];
      stopSectionTimer('writing');
      writingPromptId = match.id;
      restoreWritingDrafts(match, allPrompts);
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

    examToolsOpen = false;
    activeTab = part.workspaceTab;
    window.history.replaceState(
      null,
      '',
      `#/workspace/${part.workspaceTab}?exam=${encodeURIComponent(exam.examId)}&test=${encodeURIComponent(part.testId)}`
    );
    withRouteWipe(() => {
      render();
      window.scrollTo(0, 0);
    });
  }

  function launchFullLengthExam(exam: CatalogExam, resumeExisting: boolean): void {
    const snap = getCloud();
    const uid = snap.user?.uid || 'guest';
    let sitting: FullExamSitting | null = resumeExisting ? loadFullExamSitting(uid, exam.id) : null;
    if (!sitting) {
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
    withRouteWipe(() => {
      pauseActiveRunnerIfNeeded('Paused when returning to Exams');
      showFullSummary = false;
      examToolsOpen = false;
      activeTab = 'catalog';
      selectedModalExamId = openModalId;
      window.history.replaceState(null, '', '#/workspace');
      render();
      window.scrollTo(0, 0);
    });
  }

  async function submitReadingExam(autoTriggered = false): Promise<void> {
    const test = READING_TESTS[readingTestIdx] || READING_TESTS[0];
    stopSectionTimer('reading');
    satNavOpen = false;
    satRefSheetOpen = false;
    readingPauseOfferVisible = false;
    readingPauseReason = '';
    readingInactivitySec = 0;
    flushPendingDrafts();
    readingPhase = 'submitted';
    readingSavedCloud = false;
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
    const saved = await persistAttemptToCloud({
      skill: 'reading',
      testId: test.id,
      testTitle: test.title,
      band: nativeScore.compatBand,
      scoreText: nativeScore.scoreText,
      durationSec: elapsed,
      summary: `${test.source}: ${nativeScore.headline}.`,
    });
    if (saved) clearDraft('r', test.id);
    if (READING_TESTS[readingTestIdx]?.id === test.id) readingSavedCloud = saved;
    render();
  }

  async function submitListeningExam(autoTriggered = false): Promise<void> {
    const test = LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0];
    stopSectionTimer('listening');
    if (listeningAudioEl && Boolean(resolveListeningAudioUrl(test))) {
      listeningAudioEl.pause();
      listeningPlaying = false;
      listeningAudioResumeSec = 0;
    } else {
      stopListeningPlayback();
    }
    listeningWasPlayingOnPause = false;
    listeningPauseOfferVisible = false;
    listeningPauseReason = '';
    listeningInactivitySec = 0;
    flushPendingDrafts();
    listeningPhase = 'submitted';
    listeningSavedCloud = false;
    const correct = gradeListening(test).correct.size;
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
    const saved = await persistAttemptToCloud({
      skill: 'listening',
      testId: test.id,
      testTitle: test.title,
      band: nativeScore.compatBand,
      scoreText: nativeScore.scoreText,
      durationSec: elapsed,
      summary: `${test.source}: ${nativeScore.headline} under ${listeningMode === 'exam' ? 'single-play exam lock' : 'practice replay'}.`,
    });
    if (saved) clearDraft('l', test.id);
    if (LISTENING_TESTS[listeningTestIdx]?.id === test.id) listeningSavedCloud = saved;
    render();
  }

  function renderGradePending(skill: 'writing' | 'speaking'): string {
    return `<div class="ws-grade-pending" role="status"><span>AI Examiner grading your ${skill === 'writing' ? 'writing' : 'speaking responses'} with Gemini…</span></div>`;
  }

  function renderGradeBadge(
    result: WritingRubricResult | SpeakingRubricResult,
    skill: 'writing' | 'speaking',
    canRetry: boolean,
    isSaving = false,
  ): string {
    if (result.gradedBy === 'ai') return '<span class="ws-grade-badge is-ai">AI Graded · Gemini</span>';
    return `<span class="ws-grade-badge is-heuristic">Quick Estimate</span>
      ${result.aiError ? `<p class="t-micro">${esc(result.aiError)}</p>` : ''}
      ${canRetry ? `<button type="button" class="ws-grade-retry-btn" data-retry-ai-${skill} ${isSaving ? 'disabled' : ''}>Retry AI Grading</button>` : ''}`;
  }

  async function submitWritingExam(autoTriggered = false, retry = false): Promise<void> {
    if (writingAiGrading || (retry ? writingPhase !== 'submitted' : writingPhase === 'submitted')) return;
    const snap = getCloud();
    const allPrompts = getAllWritingPrompts(snap);
    const current = retry ? writingGradingSession?.prompt : (allPrompts.find((p) => p.id === writingPromptId) || allPrompts[0]);
    if (!current || isSavingTarget('writing', current.id)) return;
    const session = retry ? writingGradingSession : {
      prompt: current, timeLeft: writingTimeLeft, uid: snap.user?.uid, attempts: new Map<string, string>(),
    };
    if (!session || session.uid !== snap.user?.uid) return;
    const elapsedBase = Math.max(20, current.durationSec - session.timeLeft);
    const pack = getWritingPack(allPrompts, current);
    const proseUnits = current.tasks?.length
      ? current.tasks.map((task) => ({ task, key: getWritingTaskStorageKey(current.id, task.id) }))
      : pack.map((task) => ({ task, key: task.id }));
    const proseToGrade = proseUnits.filter(({ task, key }) =>
      !task.transformItems?.length && writingDrafts[key]?.trim() &&
      (!retry || (writingResultsById[key]?.gradedBy === 'heuristic' && writingResultsById[key].words >= 15))
    );
    const gradeProse = async () => {
      writingGradingSession = session;
      writingAiGrading = proseToGrade.length > 0;
      if (writingAiGrading) {
        render();
        if (activeTab === 'writing') {
          rootEl?.querySelector('.ws-grade-pending')?.scrollIntoView({ block: 'center', behavior: 'instant' });
        }
      }
      const grades = await Promise.all(proseToGrade.map(async ({ task, key }) => ({
        key,
        result: await gradeWritingWithAi({ ...task, examId: current.examId }, writingDrafts[key].trim()),
      })));
      if (writingGradingSession !== session || getCloud().user?.uid !== session.uid) return null;
      writingAiGrading = false;
      return new Map(grades.map(({ key, result }) => [key, result]));
    };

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
      flushPendingDrafts();
      persistWritingDraftNow(current.id);
      writingPhase = 'submitted';
      const grades = await gradeProse();
      if (!grades) return;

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
          const res = grades.get(key) ?? (retry ? writingResultsById[key] : undefined) ??
            evaluateWritingRubric(text, t.minWords, t.task === 'task1');
          const w = t.task === 'task2' ? 2 : 1;
          weightSum += w;
          if (res.words > 0) {
            writingResultsById[key] = res;
            ratioSum += res.qualityRatio * w;
            totalWords += res.words;
          } else if (!retry) {
            delete writingResultsById[key];
          }
          noteBits.push(`${t.shortLabel}: ${res.words}w`);
        }
      }

      if (retry && !Array.from(grades.values()).some((grade) => grade.gradedBy === 'ai')) {
        render();
        return;
      }
      writingSavedCloud = false;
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
      const saved = await persistAttemptToCloud({
        skill: 'writing',
        testId: current.id,
        testTitle: current.title,
        band: nativeScore.compatBand,
        scoreText: nativeScore.scoreText,
        durationSec: elapsedBase,
        summary: `${nativeScore.headline} · ${noteBits.join(' · ')}.`,
      }, session.attempts);
      if (saved) clearDraft('w', current.id);
      if (writingGradingSession === session) writingSavedCloud = saved;
      render();
      return;
    }

    // Case 2: Sibling Pack (e.g., IELTS Mock 01 Task 1 + Task 2, Cambridge 20, Olympic 30/4) or Standalone prompt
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
    flushPendingDrafts();
    pack.forEach((prompt) => persistWritingDraftNow(prompt.id));
    writingPhase = 'submitted';
    const grades = await gradeProse();
    if (!grades) return;

    const scoredEntries: Array<{
      prompt: WritingPrompt;
      band: number;
      scoreText: string;
      headline: string;
      summary: string;
    }> = [];

    for (const p of pack) {
      const attempted = readyItems.includes(p) || grades.has(p.id);
      if (retry && !grades.has(p.id)) continue;
      // Do not record zero-score completions for untouched standalone prompts in a visual/multi-prompt pack;
      // multi-task exams (e.g. NEC Summary + Essay) use prompt.tasks inside a single WritingPrompt.
      if (!attempted && (p.transformItems?.length || pack.length === 1 || p.id !== current.id)) continue;
      const pElapsed = Math.max(20, p.durationSec - Math.min(p.durationSec, session.timeLeft));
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
        const rubric = grades.get(p.id) ?? evaluateWritingRubric(text, p.minWords, p.task === 'task1');
        const res = attempted ? rubric : {
          ...rubric, overall: 0, qualityRatio: 0, ta: 0, cc: 0, lr: 0, gra: 0,
          notes: [rubric.words ? 'Response below the 20-word scoring minimum.' : 'No response submitted.'],
        };
        writingResultsById[p.id] = res;
        if (p.id === writingPromptId) writingResult = res;
        if (retry && res.gradedBy !== 'ai') continue;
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

    if (scoredEntries.length === 0) {
      render();
      return;
    }
    writingSavedCloud = false;
    const primaryEntry = scoredEntries.find((e) => e.prompt.id === current.id) || scoredEntries[0];
    if (autoTriggered && primaryEntry) {
      setNotice(`Time is up — Writing scored (${primaryEntry.headline}).`, 'ok');
    }
    render();

    let allSaved = true;
    for (const entry of scoredEntries) {
      if (getCloud().user?.uid !== session.uid) return;
      const ok = await persistAttemptToCloud({
        skill: 'writing',
        testId: entry.prompt.id,
        testTitle: entry.prompt.title,
        band: entry.band,
        scoreText: entry.scoreText,
        durationSec: elapsedBase,
        summary: entry.summary,
      }, session.attempts);
      if (ok) clearDraft('w', entry.prompt.id);
      else allSaved = false;
    }
    if (allSaved) pack.forEach((prompt) => clearDraft('w', prompt.id));
    if (writingGradingSession === session) writingSavedCloud = allSaved;
    render();
  }

  function clearNoticeTimers(): void {
    if (noticeTimerId !== null) {
      window.clearTimeout(noticeTimerId);
      noticeTimerId = null;
    }
    if (noticeRemoveTimerId !== null) {
      window.clearTimeout(noticeRemoveTimerId);
      noticeRemoveTimerId = null;
    }
  }

  function removeNoticeToast(immediate = false): void {
    clearNoticeTimers();
    const el = document.getElementById('ws-notice-toast');
    if (!el) return;
    if (immediate) {
      el.remove();
      return;
    }
    el.classList.add('is-leaving');
    noticeRemoveTimerId = window.setTimeout(() => {
      noticeRemoveTimerId = null;
      document.getElementById('ws-notice-toast')?.remove();
    }, 260);
  }

  function syncNoticeToast(msg: string, kind: 'ok' | 'err'): void {
    clearNoticeTimers();
    document.getElementById('ws-notice-toast')?.remove();
    if (!msg) return;
    const toast = document.createElement('div');
    toast.id = 'ws-notice-toast';
    toast.className = `ws-notice ${kind === 'err' ? 'is-err' : 'is-ok'} t-small`;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.innerHTML = `<span>${esc(msg)}</span><button type="button" class="btn-text t-micro" id="ws-notice-dismiss">Dismiss</button>`;
    toast.querySelector('#ws-notice-dismiss')?.addEventListener('click', () => {
      statusNotice = '';
      statusKind = '';
      removeNoticeToast();
    });
    document.body.appendChild(toast);
    noticeTimerId = window.setTimeout(() => {
      noticeTimerId = null;
      statusNotice = '';
      statusKind = '';
      removeNoticeToast();
    }, 3500);
  }

  function setNotice(msg: string, kind: 'ok' | 'err' = 'ok'): void {
    statusNotice = msg;
    statusKind = kind;
    syncNoticeToast(msg, kind);
  }

  async function handleGoogleLogin(): Promise<void> {
    if (authBusy) return;
    authBusy = true;
    loginError = '';
    updateLoginButton();
    try {
      await signInWithGoogle('workspace_gate');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (msg.includes('popup-closed-by-user')) {
        loginError = 'Google sign-in was cancelled. You can try again.';
      } else if (msg.includes('popup-blocked')) {
        loginError = 'Allow popups for this site and try again.';
      } else {
        loginError = `Google Sign-In error: ${msg}`;
      }
    } finally {
      authBusy = false;
      updateLoginButton();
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
  }, attemptIds?: Map<string, string>): Promise<boolean> {
    const snap = getCloud();
    if (!snap.user) {
      setNotice('Scored locally. Sign in with Google above to save this attempt to your Firebase profile.', 'ok');
      return false;
    }
    const targetKey = saveTargetKey(payload.skill, payload.testId);
    pendingCloudSaves.set(targetKey, (pendingCloudSaves.get(targetKey) ?? 0) + 1);
    render();
    try {
      const uid = snap.user.uid;
      const previousId = attemptIds?.get(payload.testId);
      if (previousId) {
        // Attempt documents are immutable. Replace the original score in one batch.
        const attempts = collection(db, 'users', uid, 'attempts');
        const previousRef = doc(attempts, previousId);
        const previous = (await getDoc(previousRef)).data();
        if (previous) {
          const replacement = doc(attempts);
          const batch = writeBatch(db);
          batch.set(replacement, {
            ...previous,
            band: Math.min(9, Math.max(0, Math.round(payload.band * 2) / 2)),
            scoreText: payload.scoreText.trim().slice(0, 64) || 'Completed',
            summary: payload.summary.trim().slice(0, 1000) || 'Attempt submitted.',
            createdAt: serverTimestamp(),
          });
          batch.delete(previousRef);
          await batch.commit();
          attemptIds?.set(payload.testId, replacement.id);
        } else {
          attemptIds?.set(payload.testId, await saveAttempt(uid, payload));
        }
      } else {
        const id = await saveAttempt(uid, payload);
        attemptIds?.set(payload.testId, id);
      }
      return true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save attempt to Firestore.', 'err');
      return false;
    } finally {
      const remaining = (pendingCloudSaves.get(targetKey) ?? 1) - 1;
      if (remaining > 0) pendingCloudSaves.set(targetKey, remaining);
      else pendingCloudSaves.delete(targetKey);
      render();
    }
  }

  function withRouteWipe(cb: () => void): void {
    const play = (window as unknown as { IEAFL_PLAY_WIPE?: (fn: () => void) => void }).IEAFL_PLAY_WIPE;
    if (typeof play === 'function') play(cb);
    else cb();
  }

  function switchWorkspaceTab(next: WorkspaceTab): void {
    if (!next || next === activeTab) return;
    withRouteWipe(() => {
      pauseActiveRunnerIfNeeded();
      selectedModalExamId = null;
      catalogModalTrigger = null;
      showFullSummary = false;
      examToolsOpen = false;
      activeTab = next;
      window.history.replaceState(null, '', next === 'catalog' ? '#/workspace' : `#/workspace/${next}`);
      render();
      window.scrollTo(0, 0);
    });
  }

  function renderTabButtonsHtml(): string {
    const tabs: Array<{ id: WorkspaceTab; label: string }> = [
      { id: 'catalog', label: 'Exams' },
      { id: 'progress', label: 'Progress' },
    ];
    const inRunner =
      activeTab === 'reading' ||
      activeTab === 'listening' ||
      activeTab === 'writing' ||
      activeTab === 'speaking';
    return `
      ${tabs
        .map((t) => {
          const active = activeTab === t.id;
          return `
            <button type="button" class="ws-tab-btn t-small" role="tab" aria-selected="${active ? 'true' : 'false'}" data-ws-tab="${t.id}">
              ${pixelIcon(t.id)}
              <span>${esc(t.label)}</span>
            </button>
          `;
        })
        .join('')}
      ${
        inRunner
          ? `<div class="ws-tab-active-runner t-micro fw-600" aria-live="polite">
              ${pixelIcon(activeTab)}
              <span>Active</span>
            </div>`
          : ''
      }
    `;
  }

  function renderTabStrip(): string {
    return `
      <div class="ws-tabs ws-tabs-mobile" role="tablist" aria-label="Workspace tools">
        ${renderTabButtonsHtml()}
      </div>
    `;
  }

  function syncHeaderTabs(): void {
    const headerNav = document.getElementById('header-nav');
    if (!headerNav) return;
    if (savedHeaderNavHtml === null) {
      savedHeaderNavHtml = headerNav.innerHTML;
    }
    headerNav.classList.add('ws-nav-active');
    headerNav.innerHTML = `<div class="ws-header-tabs" role="tablist" aria-label="Workspace tools">${renderTabButtonsHtml()}</div>`;
    headerNav.querySelectorAll<HTMLButtonElement>('[data-ws-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchWorkspaceTab(btn.dataset.wsTab as WorkspaceTab);
      });
    });
  }

  function restoreHeaderNav(): void {
    const headerNav = document.getElementById('header-nav');
    if (!headerNav) return;
    headerNav.classList.remove('ws-nav-active');
    if (savedHeaderNavHtml !== null) {
      headerNav.innerHTML = savedHeaderNavHtml;
      savedHeaderNavHtml = null;
    }
  }

  // --- TAB 1: READING & LEXICO-GRAMMAR ADAPTIVE PLAYER ---
  function renderReadingBank(group: SharedReadingQuestionGroup, locked: boolean): string {
    return renderUnifiedReadingBank({
      group,
      answers: readingAnswers,
      crossed: readingCrossed,
      locked,
    });
  }

  function renderQuestionDockActions(
    skill: 'reading' | 'listening',
    answered: number,
    total: number,
    submitted: boolean,
    paused: boolean,
    correct: number,
    isSaving = false
  ): string {
    return `<div class="ws-bottom-dock-actions">
      <button type="button" class="chip-toggle t-micro" data-dock-step="-1">← Prev</button>
      <button type="button" class="chip-toggle t-micro" data-dock-step="1">Next →</button>
      <span class="t-micro tnum" ${skill === 'listening' ? 'data-listen-total-count' : 'data-reading-dock-count'}>${answered}/${total} answered</span>
      ${submitted ? `<button type="button" class="chip-toggle t-micro" ${skill === 'reading' ? 'data-review-next-wrong' : 'data-listen-next-wrong'} ${correct === total ? 'disabled' : ''}>Next Mistake →</button>`
        : `<button type="button" class="btn-primary btn-sm t-small" data-dock-submit ${isSaving || paused ? 'disabled' : ''}><span>Submit</span></button>`}
    </div>`;
  }

  function renderReadingTab(snap: CloudSnapshot, hasRunnerBar: boolean, toolbarCrumbHtml = ''): string {
    const test = READING_TESTS[readingTestIdx] || READING_TESTS[0];
    const readingSaving = isSavingTarget('reading', test.id);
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

    const matchesReviewFilter = (id: string) =>
      !readingSubmitted || readingReviewFilter === 'all' ||
      (readingReviewFilter === 'wrong' ? !evalRes.itemCorrectMap[id] : Boolean(readingFlags[id]));
    const groups = structured ? [] : groupSharedReadingQuestions(test.questions);
    const multiById = new Map<string, { keys: ReadingQuestion[]; duplicate: boolean }>();
    if (!structured) {
      for (const group of detectMultiSelectGroups(test.questions)) {
        const { duplicateIds } = group.grade(readingAnswers);
        for (const q of group.questions) multiById.set(q.id, { keys: group.questions, duplicate: duplicateIds.has(q.id) });
      }
    }
    const locked = readingSubmitted || readingPaused;
    const completionPrefix = (q?: ReadingQuestion) => q?.type === 'completion'
      ? q.prompt.match(/^([^:\n]*(?:WORDS?|NUMBERS?)[^:\n]*):\s*/i)?.[0] ?? ''
      : '';
    const reviewFilters = [
      { key: 'all', label: 'All', count: totalQ },
      { key: 'wrong', label: 'Missed', count: totalQ - evalRes.correct },
      { key: 'flagged', label: 'Flagged', count: flaggedCount },
    ];

    const nativeReadingScore = readingSubmitted
      ? buildNativeObjectiveScore(test.examId, test.sectionKey, evalRes.correct, evalRes.total)
      : null;

    return `
      <div class="ws-reading-crumb"${hasRunnerBar ? ' hidden style="display:none"' : ''}>
        ${!hasRunnerBar ? `<button type="button" class="ws-reading-crumb-back" data-reading-back>← Catalog</button>
        <span class="ws-reading-crumb-title">${esc(test.title)}</span>` : ''}
      </div>


      <div class="ws-section-offer-slot" id="ws-reading-offer-slot">${readingActive && readingPauseOfferVisible ? renderSectionOfferBannerHtml('reading') : ''}</div>

      ${
        readingSubmitted && nativeReadingScore
          ? `
        <div class="ws-result-banner">
          <div>
            <h2 class="t-lead tnum">${esc(nativeReadingScore.headline)}</h2>
            <p class="t-small" style="margin-top:4px;">${structured ? 'Official answer keys and explanations are unlocked below each item.' : 'Evidence paragraphs are pinned below each question.'} ${readingSavedCloud ? 'Saved to Firebase Firestore.' : snap.user ? 'Saving to Firebase…' : 'Sign in with Google to save this attempt.'}</p>
          </div>
          <div class="ws-toolbar-group">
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
              meta: getTestStartGateMeta(test, fmtClock(test.durationSec)),
            })
          : `<div class="ws-pause-host${readingPaused ? ' is-paused' : ''}">
              ${
                !structured && !isSat
                  ? `<div class="ws-sec-bar ws-reading-controls" aria-label="Reading navigation">
                      <div class="ws-mobile-pane-tabs" role="tablist" aria-label="Switch reading view">
                        <button type="button" class="ws-mobile-pane-btn${readingMobilePane === 'passage' ? ' is-active' : ''}" data-mobile-pane="passage" role="tab" aria-selected="${readingMobilePane === 'passage'}">Passage</button>
                        <button type="button" class="ws-mobile-pane-btn${readingMobilePane === 'questions' ? ' is-active' : ''}" data-mobile-pane="questions" role="tab" aria-selected="${readingMobilePane === 'questions'}">Questions</button>
                      </div>
                      <div class="ws-sec-tabs">
                        <div class="ws-sec-tab-wrap">
                          <button type="button" class="ws-sec-tab is-active t-micro">
                            <span class="fw-600">Jump to question</span>
                            <span class="tnum ws-sec-tab-count" data-reading-dock-count>${answeredCount}/${totalQ}</span>
                          </button>
                          <div class="ws-sec-popover" role="region" aria-label="All questions">
                            <div class="ws-sec-pop-head">
                              <span>Questions 1–${totalQ}</span>
                              <span>${answeredCount}/${totalQ}</span>
                            </div>
                            <div class="ws-sec-pop-grid">
                              ${paletteItems
                                .filter((item) => matchesReviewFilter(item.id))
                                .map((p) => {
                                  const isCurrent = readingActiveQ === p.num;
                                  return `<button type="button" class="ws-pal-btn t-micro tnum${p.answered ? ' is-answered' : ''}${p.flagged ? ' is-flagged' : ''}${isCurrent ? ' is-current' : ''}${readingSubmitted ? (p.correct ? ' is-correct' : ' is-wrong') : ''}" data-jump-q="${p.num}" data-jump-sec="${p.sectionIdx}" data-pal-id="${esc(p.id)}">${p.num}</button>`;
                                })
                                .join('')}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div class="ws-sec-bar-right">
                        ${
                          readingSubmitted
                            ? `<button type="button" class="chip-toggle t-micro" data-review-next-wrong ${evalRes.correct === totalQ ? 'disabled' : ''}>Next Mistake →</button>`
                            : `<button type="button" class="btn-primary btn-sm t-micro" id="ws-reading-submit-top" ${readingSaving || readingPaused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
                        }
                      </div>
                    </div>`
                  : ''
              }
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
                      satModule2Unlocked,
                      mobilePane: readingMobilePane,
                      satNavOpen,
                      submitted: readingSubmitted,
                      paused: readingPaused,
                      savingAttempt: readingSaving,
                      evalResult: evalRes,
                      reviewFilter: readingReviewFilter,
                    } satisfies RenderStructuredExamArgs)
                  : `<div class="ws-reading-split ws-split-resizable" data-reading-split data-mobile-active="${readingMobilePane}">
                      <article class="ws-pane ws-passage-pane" id="ws-passage-pane" aria-label="Reading passage">
                        <p class="t-micro">${esc(test.source)}</p>
                        <h2 class="t-h2" style="margin-top:6px;">${esc(test.title)}</h2>
                        <div class="ws-passage-body" id="ws-passage-body">
                          ${test.paragraphs
                            .map((p) => {
                              const isEvidence =
                                readingSubmitted &&
                                test.questions.some(
                                  (q) => q.num === readingActiveQ && q.evidenceParagraph === p.label
                                );
                              const headingGroup = groups.find((group) => group.kind === 'heading-bank' &&
                                group.questions.some((q) => paragraphLabel(q.evidenceParagraph) === paragraphLabel(p.label)));
                              const heading = headingGroup?.questions.find((q) =>
                                paragraphLabel(q.evidenceParagraph) === paragraphLabel(p.label));
                              const selected = heading && readingAnswers[heading.id];
                              return `
                                <div class="ws-para${isEvidence ? ' is-evidence' : ''}" data-para="${esc(p.label)}" data-para-letter="${esc(p.label)}">
                                  <span class="ws-para-tag t-micro fw-600">${esc(p.label)}</span>
                                  <div class="ws-para-content">
                                    ${heading && headingGroup ? `<button type="button" class="ws-para-heading-slot${selected ? ' is-filled' : ''}" data-drop-qid="${esc(heading.id)}" data-bank-group="${esc(headingGroup.id)}" data-jump-q="${heading.num}">${selected ? `Q${heading.num}: ${esc(selected)}` : `Drop or select heading for Q${heading.num}`}</button>` : ''}
                                    <p class="t-body">${esc(p.text)}</p>
                                  </div>
                                </div>
                              `;
                            })
                            .join('')}
                        </div>
                      </article>

                      <section class="ws-pane ws-questions-pane" aria-label="Reading questions">

                        <div class="ws-questions-list">
                          ${groups.some((group) => group.questions.some((q) => matchesReviewFilter(q.id)))
                            ? groups.map((group) => {
                              const shown = group.questions.filter((q) => matchesReviewFilter(q.id));
                              if (!shown.length) return '';
                              const bank = group.kind === 'heading-bank' || group.kind === 'shared-bank';
                              return `${bank ? renderReadingBank(group, locked) : ''}${shown.map((q) => {
                                const correct = Boolean(evalRes.itemCorrectMap[q.id]);
                                const multi = multiById.get(q.id);
                                const index = test.questions.indexOf(q);
                                const prefix = completionPrefix(q);
                                const samePrefix = (other?: ReadingQuestion) => Boolean(prefix) &&
                                  prefix.trim().toUpperCase() === completionPrefix(other).trim().toUpperCase();
                                const previous = test.questions[index - 1];
                                const repeated = samePrefix(test.questions[index + 1]) || samePrefix(previous);
                                const showBanner = repeated && (!samePrefix(previous) || !matchesReviewFilter(previous.id));
                                const prompt = repeated ? q.prompt.slice(prefix.length) : q.prompt;
                                return renderUnifiedReadingQuestion({
                                  question: q,
                                  group,
                                  answers: readingAnswers,
                                  flags: readingFlags,
                                  crossed: readingCrossed,
                                  activeQ: readingActiveQ,
                                  submitted: readingSubmitted,
                                  paused: readingPaused,
                                  correct,
                                  multi: multi ? { questions: multi.keys, duplicateIds: multi.duplicate ? new Set([q.id]) : new Set() } : undefined,
                                  promptOverride: prompt,
                                  bannerHtml: showBanner ? `<div class="ws-group-instr-banner">${esc(prefix.trim())}</div>` : '',
                                  useHeadingJumpEvidence: true,
                                });
                              }).join('')}`;
                            }).join('') : '<p class="ws-review-empty" role="status">No questions match this filter.</p>'}
                        </div>
                      </section>
                    </div>`
              }


              ${readingPaused ? renderSectionPauseOverlay('reading', 'Reading Exam', readingTimeLeft, readingPauseReason) : ''}
            </div>`
      }
    `;
  }

  // --- TAB 2: LISTENING SECTIONED AUDIO PLAYER ---
  function renderListeningTab(snap: CloudSnapshot, toolbarCrumbHtml = ''): string {
    if (listeningPhase === 'idle') {
      listeningMode = readPreference('ieafl_listen_mode') === 'practice' ? 'practice' : 'exam';
      const savedRate = Number(readPreference('ieafl_listen_rate'));
      listeningRate = [0.85, 1, 1.15, 1.25].includes(savedRate) ? savedRate : 1.0;
    }
    const test = LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0];
    const totalQ = test.questions.length;
    const totalAnswered = test.questions.filter((q) => (listeningAnswers[q.id] || '').trim().length > 0).length;
    const listeningSubmitted = listeningPhase === 'submitted';
    const isIelts = test.examId === 'ielts';
    const listeningPaused = listeningPhase === 'paused';
    const listeningActive = listeningPhase === 'active';

    const secMeta = getListeningSectionsMeta(test, listeningAnswers);
    const hasSections = secMeta.length > 0;
    const showAll = !hasSections;
    const safeSecIdx = hasSections
      ? Math.max(0, Math.min(secMeta.length - 1, listeningSectionIdx < 0 ? 0 : listeningSectionIdx))
      : 0;
    const visibleMeta = (hasSections
      ? showAll
        ? secMeta
        : [secMeta[safeSecIdx]]
      : []
    ).map((m) => ({
      ...m,
      resolvedNative: synthesizeListeningTextNative(m.sec),
    }));

    const grading = gradeListening(test);
    const correctCount = grading.correct.size;
    const canControl = listeningMode === 'practice' || listeningSubmitted;
    const nativeListeningScore = listeningSubmitted
      ? buildNativeObjectiveScore(test.examId, test.sectionKey, correctCount, totalQ)
      : null;
    const progressPct =
      listeningAudioDurationSec > 0
        ? Math.min(100, Math.round((listeningAudioCurrentSec / listeningAudioDurationSec) * 100))
        : 0;

    const gateMeta = [
      `${totalQ} Questions`,
      listeningMode === 'exam' ? 'Exam: audio plays once' : 'Practice: unlimited replay',
      `Time Limit: ${fmtClock(test.durationSec)}`,
    ];

    const instructionPool = [test.instructions, ...(test.sections || []).map((s) => s.instructions)].join(' ').toUpperCase();
    const renderListeningQuestionCard = (q: ListeningTest['questions'][number]) => {
      const limitLabel = q.type === 'completion' && q.wordLimit && !instructionPool.includes(q.wordLimit.toUpperCase()) ? q.wordLimit : '';
      const val = listeningAnswers[q.id] || '';
      const isCorrect = listeningSubmitted && grading.correct.has(q.id);
      const keys = grading.keys.get(q.id) ?? q.answers;
      const evidenceQuestion = isCorrect && grading.keys.has(q.id)
        ? test.questions.find((item) => grading.keys.get(item.id) === keys && matchesListeningAnswer(item, val)) ?? q
        : q;
      const cue = listeningSubmitted ? findListeningEvidence(test, evidenceQuestion, evidenceQuestion.answers[0] ?? '') : -1;
      return renderUnifiedListeningQuestion({
        question: q,
        value: val,
        keys,
        flagged: Boolean(listeningFlags[q.id]),
        crossed: listeningCrossed,
        submitted: listeningSubmitted,
        paused: listeningPaused,
        correct: isCorrect,
        duplicate: grading.duplicates.has(q.id),
        isIelts,
        evidenceCueIndex: cue,
        limitLabel,
      });
    };

    const sectionTabsHtml =
      secMeta.length > 1
        ? `
          <div class="ws-sec-bar" role="tablist" aria-label="Listening parts">
            <div class="ws-sec-tabs">
              ${secMeta
                .map((m) => {
                  const isActive = m.idx === safeSecIdx;
                  const firstQ = m.sec.questions[0]?.num ?? 1;
                  const lastQ = m.sec.questions[m.sec.questions.length - 1]?.num ?? firstQ;
                  const popGrid = m.sec.questions
                    .map((q) => {
                      const answered = (listeningAnswers[q.id] || '').trim().length > 0;
                      const ok = listeningSubmitted && grading.correct.has(q.id);
                      return `<button type="button" class="ws-pal-btn t-micro tnum${answered ? ' is-answered' : ''}${listeningFlags[q.id] ? ' is-flagged' : ''}${listeningActiveQ === q.num ? ' is-current' : ''}${listeningSubmitted ? (ok ? ' is-correct' : ' is-wrong') : ''}" data-listen-jump-q="${q.num}" data-listen-jump-sec="${m.idx}" data-listen-pal-id="${esc(q.id)}">${q.num}</button>`;
                    })
                    .join('');
                  return `
                    <div class="ws-sec-tab-wrap">
                      <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="ws-sec-tab t-micro${isActive ? ' is-active' : ''}${m.answered === m.total ? ' is-complete' : ''}" data-listening-sec="${m.idx}">
                        <span class="fw-600">${esc(m.sec.shortLabel)}</span>
                        <span class="tnum ws-sec-tab-count" data-listen-tab-count="${m.idx}">${m.answered}/${m.total}</span>
                      </button>
                      <div class="ws-sec-popover" role="region" aria-label="${esc(m.sec.shortLabel)} questions">
                        <div class="ws-sec-pop-head">
                          <span>${esc(m.sec.shortLabel)} · Q${firstQ}–${lastQ}</span>
                          <span>${m.answered}/${m.total}</span>
                        </div>
                        <div class="ws-sec-pop-grid">${popGrid}</div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
            <div class="ws-sec-bar-right">
              <span class="t-micro tnum" data-listen-total-count>${totalAnswered}/${totalQ}</span>
              ${
                listeningSubmitted
                  ? `<button type="button" class="chip-toggle t-micro" data-listen-next-wrong ${correctCount === totalQ ? 'disabled' : ''}>Next Mistake →</button>`
                  : `<button type="button" class="btn-primary btn-sm t-micro" id="ws-listen-submit-top" ${isSavingTarget('listening', test.id) || listeningPaused ? 'disabled' : ''}><span>Submit &amp; Score</span></button>`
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
                    ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-listen-submit-bottom" ${isSavingTarget('listening', test.id) || listeningPaused ? 'disabled' : ''}><span>Submit &amp; Score Full Paper</span></button>`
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
                    <h2 class="t-lead">${esc(test.title)}</h2>
                  </div>
                  <div class="ws-toolbar-group">
                    ${
                      canControl
                        ? `<button type="button" class="ws-audio-skip-btn" data-listen-skip="-5" aria-label="Back 5 seconds" title="Back 5s" ${listeningPaused ? 'disabled' : ''}>${iconRewind5Svg()}</button>
                           <button type="button" class="ws-audio-skip-btn" id="ws-listen-toggle" aria-label="${listeningPlaying ? 'Pause audio' : 'Play audio'}" title="${listeningPlaying ? 'Pause audio' : 'Play audio'}" ${listeningPaused ? 'disabled' : ''}>${listeningPlaying ? iconPauseSvg() : iconPlaySvg()}</button>
                           <button type="button" class="ws-audio-skip-btn" data-listen-skip="5" aria-label="Forward 5 seconds" title="Forward 5s" ${listeningPaused ? 'disabled' : ''}>${iconForward5Svg()}</button>`
                        : `<button type="button" class="ws-audio-skip-btn" id="ws-listen-play-btn" aria-label="Play audio" title="Play audio" ${listeningPlaying || listeningPlayCount > 0 ? 'style="display:none"' : ''} ${listeningPaused ? 'disabled' : ''}>${iconPlaySvg()}</button>`
                    }
                    ${
                      listeningSubmitted
                        ? `<button type="button" class="ws-audio-skip-btn ws-audio-icon-btn" id="ws-listen-retry-btn" aria-label="Retry section" title="Retry section">${iconRetrySvg()}</button>`
                        : ''
                    }
                  </div>
                </div>
                <p role="status" class="t-small" data-listen-error ${listeningAudioError ? '' : 'hidden'}>${esc(listeningAudioError)}</p>
                <div class="ws-audio-bar-wrap">
                  <div class="ws-audio-bar${canControl ? ' is-seekable' : ''}" ${canControl ? `role="slider" tabindex="0" aria-label="Audio position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progressPct}"` : ''}><div class="ws-audio-fill" style="transform:scaleX(${(progressPct / 100).toFixed(3)})"></div></div>
                  <div class="ws-audio-meta ws-audio-meta-end t-micro tnum">
                    <span id="ws-audio-pct-text">${progressPct}%</span>
                  </div>
                </div>
              </div>

              ${
                listeningSubmitted && nativeListeningScore
                  ? `
                <div class="ws-result-banner">
                  <div>
                    <h2 class="t-lead tnum">${esc(nativeListeningScore.headline)}</h2>
                  </div>
                </div>
              `
                  : ''
              }

              <div class="ws-structured-paper" style="margin-top:16px;">
                ${sectionTabsHtml}
                <div class="ws-listening-grid is-one-page-booklet${hasSections && visibleMeta.some((m) => !m.resolvedNative && (m.sec.paperPages?.length || isSubstantiveListeningPassage(m.sec.passage))) ? ' has-paper-split' : ''}${listeningSubmitted && (test.transcriptPages?.length || test.cues.length) ? ' has-inline-transcript' : ' is-single-col'}" style="${secMeta.length > 1 ? 'margin-top:16px;' : ''}">
                  <div class="ws-pane">
                    ${
                      hasSections
                        ? `<div class="ws-listening-parts-stack">
                            ${visibleMeta
                              .map(
                                (m) => `
                              <div class="ws-listening-part-block">
                                ${
                                  m.resolvedNative
                                    ? renderTextNativeListeningPart({
                                        part: m.resolvedNative,
                                        questions: m.sec.questions,
                                        answers: listeningAnswers,
                                        flags: listeningFlags,
                                        crossed: listeningCrossed,
                                        submitted: listeningSubmitted,
                                        paused: listeningPaused,
                                        correctIds: grading.correct,
                                        keysByQid: grading.keys,
                                      })
                                    : `<div class="ws-tpl-head">
                                        <div class="ws-tpl-head-copy">
                                          <h3 class="t-lead">${esc(m.sec.title)}</h3>
                                          <p class="t-small ws-tpl-inst">${esc(m.sec.instructions)}</p>
                                        </div>
                                      </div>
                                      <div class="${m.sec.paperPages?.length || isSubstantiveListeningPassage(m.sec.passage) ? 'ws-paper-split' : ''}">
                                        ${isSubstantiveListeningPassage(m.sec.passage) ? `<div class="t-body ws-paper-passage">${esc(m.sec.passage || '')}</div>` : ''}
                                        ${m.sec.paperPages ? `<div class="ws-paper-scans">${renderPaperPages(m.sec.paperPages, m.sec.title)}</div>` : ''}
                                        <div class="ws-questions-list">
                                          ${m.sec.questions.map((q) => renderListeningQuestionCard(q)).join('')}
                                        </div>
                                      </div>`
                                }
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

                  ${listeningSubmitted && test.transcriptPages?.length ? `<div class="ws-pane ws-transcript-pane" data-peel-key="${esc(test.id)}:pages">
                    <div class="ws-transcript-head"><h3 class="t-small">Transcript</h3><button type="button" class="ws-peel-toggle-btn" data-peel-toggle aria-pressed="false">Reveal</button></div><div class="ws-transcript-peel-body"><div class="ws-transcript-pages-scroll">${renderPaperPages(test.transcriptPages, 'Audio transcript')}</div><div class="ws-peel-cover" aria-hidden="false"><div><span class="t-micro fw-600">Transcript Locked</span><p class="ws-peel-cover-title">Drag left to peel back the audio transcript</p><p class="ws-peel-cover-sub">Flick across this sheet or press Reveal above when you are ready to verify answers.</p></div><span class="ws-peel-cover-hint">← DRAG TO PEEL</span></div><canvas class="ws-peel-fx-canvas" aria-hidden="true"></canvas></div>
                  </div>` : listeningSubmitted && test.cues.length ? `<div class="ws-pane ws-transcript-pane" data-peel-key="${esc(test.id)}:cues">
                    <div class="ws-transcript-head"><p class="t-micro fw-600">Transcript</p><button type="button" class="ws-peel-toggle-btn" data-peel-toggle aria-pressed="false">Reveal</button></div><div class="ws-transcript-peel-body">
                    ${
                      hasSections && visibleMeta.some((m) => m.sec.cues.length > 0)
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
                                      return `<div class="ws-cue-row" data-listen-cue="${globalIdx}">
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
                                  return `<div class="ws-cue-row" data-listen-cue="${idx}">
                                    <span class="t-micro fw-600">${esc(c.speaker)}:</span>
                                    <span class="t-small">${htmlText}</span>
                                  </div>`;
                                })
                                .join('')}
                            </div>`
                    }
                      <div class="ws-peel-cover" aria-hidden="false"><div><span class="t-micro fw-600">Transcript Locked</span><p class="ws-peel-cover-title">Drag left to peel back the audio transcript</p><p class="ws-peel-cover-sub">Flick across this sheet or press Reveal above when you are ready to verify answers.</p></div><span class="ws-peel-cover-hint">← DRAG TO PEEL</span></div><canvas class="ws-peel-fx-canvas" aria-hidden="true"></canvas></div></div>` : ''}
                </div>
              </div>
              ${listeningPaused ? renderSectionPauseOverlay('listening', 'Listening Section', listeningTimeLeft, listeningPauseReason) : ''}
            </div>`
      }
    `;
  }

  // --- TAB 3: WRITING STUDIO + SENTENCE TRANSFORMATION + CUSTOM FORM RECEPTION ---
  function getAllWritingPrompts(snap: CloudSnapshot): WritingPrompt[] {
    return getAllWritingPromptsPure(snap, customTransformSets);
  }

  function buildWritingUnitDescriptors(current: WritingPrompt, allPrompts: WritingPrompt[]) {
    return buildWritingUnitDescriptorsPure(current, allPrompts);
  }

  function getWritingUnitShortCount(unit: WritingUnitDescriptor): { text: string; done: boolean } {
    return getWritingUnitShortCountPure(unit, writingDrafts, transformAnswers);
  }

  function renderWritingTab(snap: CloudSnapshot, toolbarCrumbHtml = ''): string {
    const allPrompts = getAllWritingPrompts(snap);
    const current = allPrompts.find((p) => p.id === writingPromptId) || allPrompts[0];
    const { mode, units } = buildWritingUnitDescriptors(current, allPrompts);
    const writingSaving = isSavingTarget('writing', current.id) || units.some((u) => isSavingTarget('writing', u.promptObj.id));

    const hasTabs = units.length > 1;
    const showAll = false;
    let activeUnitIdx = 0;
    if (mode === 'pack') {
      const idxByPrompt = units.findIndex((u) => u.promptObj.id === current.id);
      activeUnitIdx = idxByPrompt >= 0 ? idxByPrompt : 0;
    } else if (mode === 'tasks') {
      activeUnitIdx = Math.max(0, Math.min(units.length - 1, writingSectionIdx < 0 ? 0 : writingSectionIdx));
    }

    const visibleUnits = hasTabs ? [units[activeUnitIdx]] : units;

    const writingSubmitted = writingPhase === 'submitted';
    const writingPaused = writingPhase === 'paused';
    const writingActive = writingPhase === 'active';

    const gateSummary =
      mode === 'tasks'
        ? 'Complete all parts once you start.'
        : mode === 'pack'
          ? 'Switch freely between tasks.'
          : current.transformItems && current.transformItems.length > 0
            ? ''
            : `Minimum ${current.minWords} words.`;

    const gateMeta =
      mode === 'tasks'
        ? [`${units.length} Parts`, `Time Limit: ${fmtClock(current.durationSec)}`]
        : mode === 'pack'
          ? [`${units.length} Tasks`, `Time Limit: ${fmtClock(current.durationSec)}`]
          : current.transformItems && current.transformItems.length > 0
            ? [`${current.transformItems.length} Items`, `Time Limit: ${fmtClock(current.durationSec)}`]
            : [`${current.task === 'task1' ? '1/3 Weight' : '2/3 Weight'}`, `Time Limit: ${fmtClock(current.durationSec)}`];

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
            </div>
            <div class="ws-sec-bar-right">
              <span class="t-micro tnum">${completedUnits}/${units.length} ready</span>
              ${
                !writingSubmitted
                  ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-writing-submit-top" ${writingSaving || writingPaused ? 'disabled' : ''}><span>${mode === 'pack' ? 'Submit All Tasks' : 'Submit &amp; Score All Parts'}</span></button>`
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
                    ? `<button type="button" class="btn-primary btn-sm t-micro" id="ws-writing-submit-bottom" ${writingSaving || writingPaused ? 'disabled' : ''}><span>Score All ${mode === 'pack' ? 'Tasks' : 'Parts'}</span></button>`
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
                      ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-tf-submit-btn" ${writingSaving || writingPaused ? 'disabled' : ''}><span>Check &amp; Score Transformations</span></button>`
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
      const chartSpecs = u.charts?.length ? u.charts : u.chartSpec ? [u.chartSpec] : [];
      const tableSpecs = u.tables?.length
        ? u.tables
        : u.tableData
          ? [{ title: u.tableData.caption, headers: u.tableData.headers, rows: u.tableData.rows }]
          : [];
      const visualsHtml =
        chartSpecs.length || tableSpecs.length
          ? `<div class="ws-writing-visuals-stack">
              ${chartSpecs.map((spec) => renderChartModule(spec)).join('')}
              ${tableSpecs
                .map((tbl) => {
                  const caption = 'title' in tbl && tbl.title ? tbl.title : 'caption' in tbl && tbl.caption ? String(tbl.caption) : '';
                  const note = 'note' in tbl && tbl.note ? String(tbl.note) : '';
                  return `<table class="data-table">
                    ${caption ? `<caption class="t-micro">${esc(caption)}</caption>` : ''}
                    <thead><tr>${tbl.headers.map((h) => `<th class="t-micro">${esc(h)}</th>`).join('')}</tr></thead>
                    <tbody>
                      ${tbl.rows.map((row) => `<tr>${row.map((cell) => `<td class="t-small tnum">${esc(String(cell))}</td>`).join('')}</tr>`).join('')}
                    </tbody>
                  </table>${note ? `<p class="t-micro ws-writing-visual-note">${esc(note)}</p>` : ''}`;
                })
                .join('')}
            </div>`
          : '';
      const hideRedundantSummaryPrompt =
        Boolean(u.sourcePassage) &&
        /\bsummari[sz]e\b/i.test(u.promptText) &&
        u.promptText.trim().length <= 420;
      const unitResult =
        writingResultsById[u.storageKey] ||
        (u.storageKey === current.id ? writingResult : null);

      return `
        <div class="ws-reading-split ws-writing-split">
          <article class="ws-pane ws-writing-prompt-sticky">
            <p class="t-micro">${u.taskType === 'task1' ? 'Task 1' : 'Task 2'} · Target ${u.minWords}+ words</p>
            <h2 class="t-h2" style="margin-top:6px;">${esc(u.title)}</h2>
            ${
              u.sourcePassage
                ? `<div class="ws-writing-source-box">
                    <div class="t-micro fw-600" style="color:var(--cobalt);margin-bottom:6px;">SOURCE EXTRACT TO SUMMARISE</div>
                    <p class="t-body" style="line-height:1.7;">${esc(u.sourcePassage)}</p>
                  </div>`
                : ''
            }
            ${
              hideRedundantSummaryPrompt
                ? ''
                : `<p class="t-body" style="margin-top:12px;">${esc(u.promptText)}</p>`
            }
            ${renderPaperPages(u.taskBlock?.paperPages, u.title)}
            ${visualsHtml}
          </article>

          <section class="ws-pane ws-writing-editor-pane">
            <div class="ws-q-head">
              <span class="t-micro tnum" data-writing-stats-key="${esc(u.storageKey)}" data-min-words="${u.minWords}">
                <strong style="color:${meetsFloor ? 'var(--mint)' : 'var(--ink)'}">${words} / ${u.minWords}+ words</strong> · ${paragraphs} paragraph${paragraphs === 1 ? '' : 's'}
              </span>
              ${
                showUnitSubmitBtn
                  ? !writingSubmitted
                    ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-writing-submit-btn" ${writingSaving || writingPaused ? 'disabled' : ''}><span>Score with Rubric</span></button>`
                    : `<button type="button" class="chip-toggle t-small" id="ws-writing-retry-btn">(Retry Task)</button>`
                  : ''
              }
            </div>
            <div class="ws-word-meter" role="progressbar" aria-label="Minimum word count" aria-valuemin="0" aria-valuemax="${u.minWords}" aria-valuenow="${Math.min(words, u.minWords)}">
              <div class="ws-word-meter-fill${meetsFloor ? ' is-met' : ''}" style="width:${Math.min(100, 100 * words / u.minWords)}%"></div>
            </div>
            <textarea class="ws-textarea t-body" rows="15" data-writing-editor-key="${esc(u.storageKey)}" data-min-words="${u.minWords}" placeholder="Write your response here. Separate paragraphs with a blank line..." ${writingSubmitted ? 'readonly' : ''} ${writingPaused ? 'disabled' : ''}>${esc(draft)}</textarea>

            ${
              unitResult && writingSubmitted && !writingAiGrading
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
                    ${renderGradeBadge(unitResult, 'writing', words >= 15 && Boolean(writingGradingSession), writingSaving)}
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


      ${writingAiGrading ? renderGradePending('writing') : ''}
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
                          <h2 class="t-h2">${esc(current.title)}</h2>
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
    if (activeTest.examMode === 'nec') {
      if (speakingPhase !== 'complete') {
        return renderSpeakingReport(snap) || '<p role="status">Đang xử lý bài thi nói…</p>';
      }
      return `${renderSpeakingReport(snap)}
        <div class="ws-speaking-report-actions">
          <button type="button" id="ws-speak-restart-btn" class="chip-toggle">Làm lại</button>
        </div>`;
    }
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

    const preloadAllReady = isSpeakingPreloadComplete();

    const stagePickerOpen = rootEl?.querySelector<HTMLDetailsElement>('.ws-speaking-stages')?.open;
    const stagePicker = `
      <details class="ws-speaking-stages" ${stagePickerOpen ? 'open' : ''}>
        <summary class="t-small">Speaking stages <span class="tnum">(${turns.length})</span></summary>
        <div class="ws-stage-rail" aria-label="Speaking exam stages">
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
      </details>`;

    return `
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
            ? `<div class="ws-3d-preload-overlay" id="ws-3d-preload-overlay">
                <div class="ws-preload-card">
                  <h3 class="t-lead">${esc(activeTest.title)}</h3>
                  <p class="t-small" id="ws-preload-title" role="status">${preloadAllReady ? 'Ready to speak' : 'Preparing Speaking…'}</p>
                  <p class="t-small" id="ws-preload-sub" hidden></p>
                  <div class="ws-preload-footer" id="ws-preload-start-wrap" style="display:${preloadAllReady ? 'flex' : 'none'};">
                    ${renderGlobalStartBtn('ws-speak-start-exam-btn', 'Speaking', true)}
                    <span class="t-small">${prefs.autoAdvance ? `Advances after ${prefs.silenceDelaySec.toFixed(0)}s of silence` : 'Advance manually'}</span>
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
                    <button type="button" class="chip-toggle t-small" id="ws-speak-restart-btn">Restart</button>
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

      ${renderSpeakingReport(snap)}
      ${stagePicker}`;
  }

  function renderSpeakingReport(snap: CloudSnapshot): string {
    const activeTest = getActiveSpeakingTest();
    const turns = activeTest.turns;
    if (speakingPhase === 'complete' && failedSpeakingClips.size) {
      return `<section class="ws-rubric-panel" aria-labelledby="ws-speaking-recovery-title">
        <div class="ws-rubric-head">
          <div>
            <h3 class="t-lead" id="ws-speaking-recovery-title">Transcription failed</h3>
            <p class="t-small">Listen to your recording or retry without recording again.</p>
          </div>
          <button type="button" class="btn-primary btn-sm t-small" data-retry-transcription>
            <span>Retry transcription</span>
          </button>
        </div>
        <div class="ws-stage-transcripts">
          ${Array.from(failedSpeakingClips, ([idx, clip]) => `<div class="ws-stage-transcript-item">
            <p class="t-small fw-600">${esc(turns[idx].label)}</p>
            <audio controls preload="metadata" aria-label="${esc(`Play recording: ${turns[idx].label}`)}" src="${esc(clip.url)}" style="max-width:100%"></audio>
            <p class="t-micro">${esc(clip.error)}</p>
          </div>`).join('')}
        </div>
      </section>`;
    }
    return `${
        speakingAiGrading ? renderGradePending('speaking') : speakingPhase === 'complete' && speakingResult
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
              const reportNotes = [...speakingResult.notes];
              if (!hasSpeech && speakingMicUnavailableReason) {
                reportNotes.unshift(`Microphone issue: ${speakingMicUnavailableReason}`);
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
                  ${hasSpeech ? renderGradeBadge(speakingResult, 'speaking', speakingResult.totalWords >= 10, isSavingTarget('speaking', getActiveSpeakingTest().id)) : ''}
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
                          return `<div class="ws-stage-transcript-item">
                            <p class="t-micro fw-600">STAGE ${String(idx + 1).padStart(2, '0')} · ${esc(t.label)}</p>
                            <p class="t-small" style="margin-top:4px;">${
                              txt
                                ? esc(txt)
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
    return renderProgressTabView({ snap, progressFocusExam, progressVariant, progressShowAllExams, progressHistoryLimit });
  }

  function openCatalogModal(id: string, trigger: HTMLElement): void {
    if (closingModalTimerId !== null) {
      window.clearTimeout(closingModalTimerId);
      closingModalTimerId = null;
    }
    catalogModalTrigger = trigger;
    selectedModalExamId = id;
    render();
  }

  function closeCatalogModal(): void {
    if (closingModalTimerId !== null) return;
    const finishClose = () => {
      closingModalTimerId = null;
      const id = selectedModalExamId;
      const trigger = catalogModalTrigger;
      catalogModalTrigger = null;
      selectedModalExamId = null;
      render();
      const replacement = trigger?.isConnected ? trigger : Array.from(
        rootEl?.querySelectorAll<HTMLElement>('[data-cat-open-exam], [data-runner-open-modal]') ?? []
      ).find((button) => button.dataset.catOpenExam === id || button.dataset.runnerOpenModal === id);
      (replacement ?? rootEl?.querySelector<HTMLElement>('.ws-top-head h1'))?.focus({ preventScroll: true });
    };
    const backdrop = rootEl?.querySelector<HTMLElement>('#ws-exam-modal-backdrop');
    const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!backdrop || reduced || !document.documentElement.classList.contains('motion-on')) {
      finishClose();
      return;
    }
    backdrop.classList.add('is-closing');
    closingModalTimerId = window.setTimeout(finishClose, 115);
  }

  function updateLoginButton(): void {
    const button = document.querySelector<HTMLButtonElement>('#ws-gate-google-btn');
    if (!button) return;
    const snap = getCloud();
    button.disabled = authBusy || !snap.authReady;
    button.querySelector('span')!.textContent = !snap.authReady
      ? 'Checking your session…' : authBusy ? 'Opening Google…' : 'Sign in with Google';
    const error = document.getElementById('login-error')!;
    error.textContent = authBusy ? '' : loginError || snap.authError || '';
    error.hidden = !error.textContent;
  }

  function renderLoginScreen(container: HTMLElement): void {
    renderLoginScreenView({
      container,
      onUpdateLoginButton: updateLoginButton,
      onGoogleLogin: handleGoogleLogin,
    });
  }

  function render(): void {
    if (!rootEl) return;
    const snap = getCloud();
    if (writingGradingSession && (writingPhase === 'idle' || writingGradingSession.uid !== snap.user?.uid)) {
      writingGradingSession = null;
      writingAiGrading = false;
    }
    if (!snap.authReady || !snap.user) {
      loadedDraftUid = null;
      selectedModalExamId = null;
      document.documentElement.classList.remove('ws-modal-open', 'ws-practice-hide-agent');
      cancelSpeakingPreload();
      abortActiveSpeakingRun(true);
      examiner3d?.unmount();
      renderLoginScreen(rootEl);
      return;
    }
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

    const isDistractionFree = isRunnerTab && !(runnerMode === 'full' && showFullSummary) && (
      (activeTab === 'reading' && (readingPhase === 'active' || readingPhase === 'paused')) ||
      (activeTab === 'listening' && (listeningPhase === 'active' || listeningPhase === 'paused')) ||
      (activeTab === 'writing' && (writingPhase === 'active' || writingPhase === 'paused')) ||
      (activeTab === 'speaking' && speakingPhase !== 'idle' && speakingPhase !== 'complete')
    );
    const isPracticeUnsubmitted = isRunnerTab && !(runnerMode === 'full' && showFullSummary) && (
      (activeTab === 'reading' && readingPhase !== 'submitted') ||
      (activeTab === 'listening' && listeningPhase !== 'submitted') ||
      (activeTab === 'writing' && writingPhase !== 'submitted') ||
      (activeTab === 'speaking' && speakingPhase !== 'complete')
    );
    const disableAiDuringTest = readPreference('ieafl_disable_ai_during_test') !== 'false';
    const shouldHideAgent = isPracticeUnsubmitted && disableAiDuringTest;
    document.documentElement.classList.toggle('ws-practice-hide-agent', shouldHideAgent);
    if (shouldHideAgent) {
      const openDrawer = document.getElementById('ieafl-agent-drawer');
      if (openDrawer?.classList.contains('is-open')) {
        document.getElementById('agent-close-btn')?.click();
      }
      const selFab = document.getElementById('ieafl-selection-fab');
      if (selFab) selFab.hidden = true;
      const selMenu = document.getElementById('ieafl-selection-menu');
      if (selMenu) selMenu.hidden = true;
    }

    // Keep the fullscreen element connected across every exam phase.
    if (activeTab === 'speaking' && getActiveSpeakingTest().examMode === 'nec' &&
        necScreen !== 'submitted' && !(runnerMode === 'full' && showFullSummary)) {
      let frame = rootEl.querySelector<HTMLElement>('#nec-exam');
      if (!frame) {
        cancelSpeakingPreload();
        examiner3d?.unmount();
        document.documentElement.classList.remove('ws-modal-open');
        restoreHeaderNav();
        rootEl.innerHTML = '<section id="nec-exam" lang="vi" aria-label="Thi nói HSGQG" data-surface="paper"><div></div></section>';
        frame = rootEl.querySelector<HTMLElement>('#nec-exam')!;
      }
      mountNecExam(frame, {
        test: getActiveSpeakingTest(), index: speakingTurnIdx, screen: necScreen,
        name: snap.profile?.displayName || snap.user.displayName || 'Thí sinh',
        username: necUsername, seconds: speakingTimeLeft, clipUrl: necUrl,
        error: necError, peaks: necPeaks, act: handleNecAction,
      });
      return;
    }
    if (loadedDraftUid !== snap.user.uid) {
      restoreIdleDrafts();
      loadedDraftUid = snap.user.uid;
    }

    if (activeTab === 'catalog') {
      const filtered = filterCatalogExams(allCompletions, catalogFilter);
      const activeSittings: Record<string, FullExamSitting | null> = {};
      for (const ex of catalogExams) {
        activeSittings[ex.id] = loadFullExamSitting(uid, ex.id);
      }
      const animateCascade = catalogCascadeNextRender;
      catalogCascadeNextRender = false;
      bodyHtml = renderCatalogView({
        allItems: allCompletions,
        filteredItems: filtered,
        filter: catalogFilter,
        filtersOpen: catalogFiltersOpen,
        visibleLimit: catalogVisibleLimit,
        activeSittings,
        hideContinueBanner: dismissedContinueUsers.has(uid) || readPreference(`ieafl_hide_continue_banner_${uid}`) === '1',
        animateCascade,
      });
    } else if (activeTab === 'progress') {
      bodyHtml = renderProgressTab(snap);
    } else {
      const activeExam = getActiveCatalogExam(snap);
      const activePart = activeExam ? activeExam.parts[activeCatalogPartIndex] || null : null;
      const activeMode = activeExam ? runnerMode : 'standalone';
      const hasStickyToolbar =
        !(runnerMode === 'full' && showFullSummary) &&
        ((activeTab === 'reading' && readingPhase !== 'idle') ||
          (activeTab === 'listening' && listeningPhase !== 'idle') ||
          (activeTab === 'writing' && writingPhase !== 'idle'));
      const toolbarCrumbHtml = '';
      const runnerHeader = renderRunnerContextBar({
        mode: activeMode,
        exam: activeExam,
        activePart,
        partIndex: activeCatalogPartIndex,
        sitting: activeFullSitting,
        showFullSummary,
        currentPartSubmitted: isCurrentRunnerSubmitted(),
        stepperOpen: rootEl.querySelector<HTMLDetailsElement>('.ws-stepper-disclosure')?.open ??
          window.matchMedia('(min-width: 768px)').matches,
      });

      if (runnerMode === 'full' && showFullSummary && activeExam && activeFullSitting) {
        const composite = computeFullExamComposite(activeExam, activeFullSitting, snap.attempts);
        bodyHtml = runnerHeader + renderFullExamSummaryView({ exam: activeExam, summary: composite });
      } else if (activeTab === 'reading') {
        bodyHtml = runnerHeader + renderReadingTab(snap, true, toolbarCrumbHtml);
      } else if (activeTab === 'listening') {
        bodyHtml = runnerHeader + renderListeningTab(snap, toolbarCrumbHtml);
      } else if (activeTab === 'writing') {
        bodyHtml = runnerHeader + renderWritingTab(snap, toolbarCrumbHtml);
      } else {
        bodyHtml = runnerHeader + renderSpeakingTab(snap);
      }
    }

    if (selectedModalExamId && (activeTab === 'catalog' || isRunnerTab)) {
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
      satRefSheetOpen &&
      activeTab === 'reading' &&
      readingPhase !== 'idle' &&
      !(runnerMode === 'full' && showFullSummary)
    ) {
      modalHtml = renderSatReferenceModal();
    }

    document.documentElement.classList.toggle('ws-modal-open', Boolean(modalHtml));

    const scrollSelector = '.ws-passage-pane, .ws-questions-pane, .ws-pane, .ws-bottom-dock-nums, .ws-nec-guided-layout .ws-guided-grid';
    const mobileScrollContext = activeTab === 'reading' && window.innerWidth < 1024 ? readingMobilePane : '';
    const nextScrollContext = `${activeTab}:${readingTestIdx}:${readingSectionIdx}:${listeningTestIdx}:${writingPromptId}:${writingSectionIdx}:${mobileScrollContext}`;
    const preserveInnerScroll = nextScrollContext === lastRenderedScrollContext;
    const scrollPositions = preserveInnerScroll
      ? Array.from(rootEl.querySelectorAll<HTMLElement>(scrollSelector),
        (pane) => ({ top: pane.scrollTop, left: pane.scrollLeft }))
      : [];
    const viewportTop = window.scrollY;
    const pickerScroll = rootEl.querySelector('.ws-exam-picker .ws-modal-dialog')?.scrollTop ?? 0;
    lastRenderedScrollContext = nextScrollContext;
    const isOverviewTab = !isDistractionFree && (activeTab === 'catalog' || activeTab === 'progress');
    rootEl.innerHTML = `
      <section class="sub-sec ws-shell${isDistractionFree ? ' is-distraction-free' : ''}${isOverviewTab ? ' is-workspace-overview' : ''}" data-surface="paper" data-pager="Workspace">
        <div class="grid">
          <div class="col-full">
            ${renderTabStrip()}
            ${(() => {
              if (runnerMode === 'full' && showFullSummary) return '';
              if (activeTab === 'reading' && readingPhase !== 'idle') {
                const paused = readingPhase === 'paused';
                return `<div class="ws-top-timer-bar">
                  ${renderClockButton('ws-reading-clock', readingTimeLeft, getActiveClockTotalSec(), paused)}
                  ${readingPhase === 'submitted' ? '' : renderGlobalPauseBtn('ws-reading-pause-btn', paused, 'Reading')}
                  <button type="button" class="chip-toggle ws-icon-btn t-micro" id="ws-reading-reset-btn" aria-label="Reset Reading section" title="Reset Reading section">${iconRetrySvg()}</button>
                  ${renderExamToolsMenu(activeViewHasHighlighter(READING_TESTS[readingTestIdx], readingSectionIdx))}
                </div>`;
              }
              if (activeTab === 'listening' && listeningPhase !== 'idle') {
                const paused = listeningPhase === 'paused';
                return `<div class="ws-top-timer-bar">
                  ${renderClockButton('ws-listening-clock', listeningTimeLeft, getActiveClockTotalSec(), paused)}
                  ${listeningPhase === 'submitted' ? '' : renderGlobalPauseBtn('ws-listening-pause-btn', paused, 'Listening')}
                  <button type="button" class="chip-toggle ws-icon-btn t-micro" id="ws-listen-reset-btn" aria-label="Reset Listening section" title="Reset Listening section">${iconRetrySvg()}</button>
                  ${renderExamToolsMenu(false)}
                </div>`;
              }
              if (activeTab === 'writing' && writingPhase !== 'idle') {
                const paused = writingPhase === 'paused';
                return `<div class="ws-top-timer-bar">
                  ${renderClockButton('ws-writing-clock', writingTimeLeft, getActiveClockTotalSec(), paused)}
                  ${writingPhase === 'submitted' ? '' : renderGlobalPauseBtn('ws-writing-pause-btn', paused, 'Writing')}
                  <button type="button" class="chip-toggle ws-icon-btn t-micro" id="ws-writing-reset-btn" aria-label="Reset Writing section" title="Reset Writing section">${iconRetrySvg()}</button>
                  ${renderExamToolsMenu(false)}
                </div>`;
              }
              return '';
            })()}

            <div class="ws-body" id="ws-active-body">${bodyHtml}</div>
          </div>
        </div>
      </section>
      ${modalHtml}
    `;

    const speakingStageVisible =
      activeTab === 'speaking' && !(runnerMode === 'full' && showFullSummary);
    if (speakingStageVisible && getActiveSpeakingTest().examMode !== 'nec') {
      const slot = rootEl.querySelector('#ws-3d-stage-slot');
      if (slot) {
        mountSpeakingExaminer(slot);
      }
      if (speakingPhase === 'idle') {
        ensureSpeakingPreload(false);
      }
    } else {
      examiner3d?.unmount();
    }

    if (snap.authError && !statusNotice) {
      syncNoticeToast(snap.authError, 'err');
    }
    syncHeaderTabs();
    if (activeTab === 'reading') prepareReadingDom(rootEl);
    bindEvents();
    enhanceIeaflSelects(rootEl);
    if (activeTab === 'reading') paintReadingHighlights();
    rootEl.querySelectorAll<HTMLElement>(scrollSelector).forEach((pane, index) => {
      const position = scrollPositions[index];
      if (position) {
        pane.scrollTop = position.top;
        pane.scrollLeft = position.left;
      }
    });
    if (scrollPositions.length && window.scrollY !== viewportTop) window.scrollTo({ top: viewportTop, behavior: 'instant' });
    const examPicker = rootEl.querySelector<HTMLDialogElement>('#ws-exam-modal-backdrop');
    if (examPicker) {
      examPicker.showModal();
      const panel = examPicker.querySelector<HTMLElement>('.ws-modal-dialog');
      if (panel) panel.scrollTop = pickerScroll;
    }
  }

  function prepareReadingDom(root: HTMLElement): void {
    const test = READING_TESTS[readingTestIdx];
    const key = `ieafl_hl_${getCloud().user?.uid ?? 'guest'}_${test.id}`;
    if (highlightStorageKey !== key) {
      highlightStorageKey = key;
      readingHighlights = [];
      try {
        const saved: unknown = JSON.parse(readPreference(key) ?? '[]');
        if (Array.isArray(saved)) {
          readingHighlights = saved.filter((item) => item && typeof item.paraKey === 'string' &&
            Number.isInteger(item.start) && Number.isInteger(item.end) && item.start >= 0 &&
            item.end > item.start && (item.color === 'pink' || highlightColors.some((color) => color === item.color)));
        }
      } catch { /* ignore invalid saved data */ }
    }

    const host = root.querySelector<HTMLElement>('.ws-pause-host');
    if (!host) return;
    // Keep the compact matching selects native and keyboard-operable.
    host.querySelectorAll<HTMLSelectElement>('select[data-rq-select]').forEach((select) => {
      select.dataset.ieaflEnhanced = '1';
    });
    host.classList.add(`ws-text-${readingTextSize}`);
    host.querySelectorAll<HTMLElement>('.ws-passage-body .t-body, .ws-questions-list .ws-opt-label, .ws-questions-list p.t-small')
      .forEach((text) => { text.style.fontSize = 'inherit'; });
    const splitPanes = Array.from(host.querySelectorAll<HTMLElement>('.ws-reading-split, .ws-gapped-split'))
      .filter((split) =>
        Boolean(
          split.querySelector(':scope > .ws-passage-pane + .ws-questions-pane') ||
          split.querySelector(':scope > .ws-gapped-article + .ws-gap-bank')
        )
      );
    for (const split of splitPanes) {
      split.classList.add('ws-split-resizable');
      split.style.setProperty('--ws-split-left', `${readingSplitPct}%`);
      const rightPane =
        split.querySelector(':scope > .ws-questions-pane') ||
        split.querySelector(':scope > .ws-gap-bank');
      if (rightPane && !split.querySelector(':scope > .ws-split-resizer')) {
        rightPane.insertAdjacentHTML('beforebegin',
          '<div class="ws-split-resizer" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize panes" title="Drag to resize (double-click to reset)" aria-valuemin="32" aria-valuemax="68"></div>');
      }
    }

    if (!activeViewHasHighlighter(test, readingSectionIdx)) return;

    const bodies = host.querySelectorAll<HTMLElement>('.ws-passage-body, #ws-passage-body');
    const passageBodies = Array.from(bodies).filter(
      (body) => !body.querySelector('.ws-passage-body') && !body.closest('[data-err-passage]')
    );
    if (!passageBodies.length) return;
    for (const [bodyIndex, body] of passageBodies.entries()) {
      const section = body.closest('[data-reading-split]')?.getAttribute('aria-label');
      const sectionIndex = section ? test.sections?.findIndex((item) => item.title === section) : undefined;
      const scope = sectionIndex !== undefined && sectionIndex >= 0 ? sectionIndex
        : test.sections?.length ? `${readingSectionIdx}:${bodyIndex}${isSatPerQuestionExam(test) ? `:${satQuestionIdx}` : ''}` : bodyIndex;
      const paragraphs = Array.from(body.querySelectorAll<HTMLElement>('[data-para-letter]'));
      if (paragraphs.length) {
        paragraphs.forEach((paragraph, index) => {
          const text = paragraph.querySelector<HTMLElement>('p') ?? paragraph;
          text.dataset.highlightPara = `${scope}:${paragraph.dataset.paraLetter || index}`;
        });
      } else {
        body.dataset.highlightPara = `${scope}:body`;
      }
    }

    host.insertAdjacentHTML('afterbegin', `<div class="ws-hl-popover" role="group" aria-label="Highlight selection" hidden>${renderHighlightSwatches(true)}<button type="button" class="ws-hl-remove-btn" data-hl-remove aria-label="Remove highlight" title="Remove highlight" hidden>✕ Remove</button></div>`);
  }

  function paintReadingHighlights(): void {
    rootEl?.querySelectorAll<HTMLElement>('[data-reading-highlight]').forEach((mark) => {
      const parent = mark.parentNode;
      mark.replaceWith(...mark.childNodes);
      parent?.normalize();
    });
    rootEl?.querySelectorAll<HTMLElement>('[data-highlight-para]').forEach((paragraph) => {
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      const ranges = readingHighlights.map((range, index) => ({ range, index }))
        .filter(({ range }) => range.paraKey === paragraph.dataset.highlightPara);
      const textNodes: Text[] = [];
      while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
      let start = 0;
      for (const node of textNodes) {
        const end = start + node.length;
        const overlaps = ranges.filter(({ range }) => range.start < end && range.end > start)
          .sort((a, b) => b.range.start - a.range.start);
        for (const { range, index } of overlaps) {
          const from = Math.max(start, range.start) - start;
          const to = Math.min(end, range.end) - start;
          const mark = document.createElement('mark');
          mark.className = `ws-hl-${range.color}`;
          mark.dataset.readingHighlight = String(index);
          mark.title = 'Click to recolor or remove highlight';
          node.splitText(to);
          const selected = node.splitText(from);
          selected.replaceWith(mark);
          mark.append(selected);
        }
        start = end;
      }
    });
    const clear = rootEl?.querySelector<HTMLButtonElement>('[data-hl-clear]');
    if (clear) {
      clear.textContent = `Clear Highlights${readingHighlights.length ? ` (${readingHighlights.length})` : ''}`;
      clear.disabled = readingHighlights.length === 0;
    }
  }

  function getReadingSelection(): Range | undefined {
    if (!activeViewHasHighlighter(READING_TESTS[readingTestIdx], readingSectionIdx)) return;
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed || !selection.toString().trim()) return;
    const range = selection.getRangeAt(0);
    const bodies = rootEl?.querySelectorAll('.ws-passage-body, #ws-passage-body');
    if (
      Array.from(bodies ?? []).some(
        (body) =>
          !body.closest('[data-err-passage]') &&
          body.contains(range.startContainer) &&
          body.contains(range.endContainer)
      )
    ) {
      return range;
    }
  }

  function saveReadingHighlights(): void {
    writePreference(highlightStorageKey, JSON.stringify(readingHighlights));
    paintReadingHighlights();
  }

  let lastRenderedScrollContext = '';
  const dismissedContinueUsers = new Set<string>();

  function getReadingRangeSlices(selection: Range): Array<{ paraKey: string; start: number; end: number }> {
    const slices: Array<{ paraKey: string; start: number; end: number }> = [];
    rootEl?.querySelectorAll<HTMLElement>('[data-highlight-para]').forEach((paragraph) => {
      if (!selection.intersectsNode(paragraph)) return;
      const bounds = document.createRange();
      bounds.selectNodeContents(paragraph);
      const length = bounds.toString().length;
      const offset = (node: Node, position: number, outside: number) => {
        if (!paragraph.contains(node)) return outside;
        bounds.setEnd(node, position);
        return bounds.toString().length;
      };
      const start = offset(selection.startContainer, selection.startOffset, 0);
      const end = offset(selection.endContainer, selection.endOffset, length);
      const paraKey = paragraph.dataset.highlightPara;
      if (!paraKey || start >= end || !paragraph.textContent?.slice(start, end).trim()) return;
      slices.push({ paraKey, start, end });
    });
    return slices;
  }

  function selectionOverlapsHighlight(selection: Range): boolean {
    const slices = getReadingRangeSlices(selection);
    return slices.some((s) =>
      readingHighlights.some((r) => r.paraKey === s.paraKey && r.end > s.start && r.start < s.end)
    );
  }

  function removeReadingHighlightInRange(selection: Range): boolean {
    const slices = getReadingRangeSlices(selection);
    if (!slices.length) return false;
    let changed = false;
    for (const { paraKey, start, end } of slices) {
      readingHighlights = readingHighlights.flatMap((range) => {
        if (range.paraKey !== paraKey || range.end <= start || range.start >= end) return [range];
        changed = true;
        const remaining: ReadingHighlight[] = [];
        if (range.start < start) remaining.push({ ...range, end: start });
        if (range.end > end) remaining.push({ ...range, start: end });
        return remaining;
      });
    }
    if (!changed) return false;
    window.getSelection()?.removeAllRanges();
    const popover = rootEl?.querySelector<HTMLElement>('.ws-hl-popover');
    if (popover) popover.hidden = true;
    saveReadingHighlights();
    return true;
  }

  function applyReadingHighlight(customRange?: Range, customColor?: HighlightColor): boolean {
    if (!activeViewHasHighlighter(READING_TESTS[readingTestIdx], readingSectionIdx)) return false;
    const selection = customRange ?? getReadingSelection();
    if (!selection) return false;
    const bodies = rootEl?.querySelectorAll('.ws-passage-body, #ws-passage-body');
    const inPassage = Array.from(bodies ?? []).some(
      (body) =>
        !body.closest('[data-err-passage]') &&
        body.contains(selection.startContainer) &&
        body.contains(selection.endContainer)
    );
    if (!inPassage) return false;
    const color = customColor ?? readingHighlightColor;
    const slices = getReadingRangeSlices(selection);
    if (!slices.length) return false;
    for (const { paraKey, start, end } of slices) {
      readingHighlights = readingHighlights.flatMap((range) => {
        if (range.paraKey !== paraKey || range.end <= start || range.start >= end) return [range];
        const remaining: ReadingHighlight[] = [];
        if (range.start < start) remaining.push({ ...range, end: start });
        if (range.end > end) remaining.push({ ...range, start: end });
        return remaining;
      });
      readingHighlights.push({ paraKey, start, end, color });
    }
    window.getSelection()?.removeAllRanges();
    const popover = rootEl?.querySelector<HTMLElement>('.ws-hl-popover');
    if (popover) popover.hidden = true;
    saveReadingHighlights();
    return true;
  }

  function setReadingAnswer(id: string, value: string, num: number): void {
    if (readingPhase !== 'active') return;
    readingAnswers[id] = value;
    if (num) readingActiveQ = num;
    saveReadingDraft();
    render();
  }

  function setReadingMobilePane(pane: ReadingMobilePane): void {
    if (pane === readingMobilePane) return;
    mobilePaneScroll[readingMobilePane] = window.scrollY;
    readingMobilePane = pane;
  }

  function canNavigateSatModule(modIdx: number): boolean {
    return readingPhase === 'submitted' || (satModule2Unlocked ? modIdx > 0 : modIdx === 0);
  }

  function bindReadingSplitControls(root: HTMLElement, test: RenderStructuredExamArgs['test']): void {
    const questions = isStructuredExam(test)
      ? test.sections!.flatMap((section) => section.template === 'reading-split' ? section.questions : [])
      : test.questions;
    root.querySelectorAll<HTMLButtonElement>('[data-rq-tile]').forEach((tile) => {
      const question = questions.find((q) => q.id === tile.dataset.rqTile);
      const value = tile.dataset.val;
      if (!question || value === undefined) return;
      tile.addEventListener('click', (event) => {
        event.stopPropagation();
        if (tile.disabled) return;
        const restoreFocus = document.activeElement === tile;
        setReadingAnswer(question.id, value, question.num);
        if (restoreFocus) rootEl?.querySelector<HTMLButtonElement>(
          `[data-rq-tile="${CSS.escape(question.id)}"][data-val="${CSS.escape(value)}"]`
        )?.focus({ preventScroll: true });
      });
      tile.addEventListener('contextmenu', (event) => {
        if (tile.disabled || readingPhase !== 'active') return;
        const index = question.options?.indexOf(value) ?? -1;
        if (index < 0) return;
        event.preventDefault();
        event.stopPropagation();
        const key = `${question.id}:${index}`;
        readingCrossed[key] = !readingCrossed[key];
        saveReadingDraft();
        render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-jump-para], [data-locate-evidence]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const label = button.dataset.jumpPara ?? button.dataset.locateEvidence ?? '';
        const splits = Array.from(root.querySelectorAll('[data-reading-split]'));
        const splitIndex = splits.findIndex((split) => split.contains(button));
        if (window.innerWidth < 1024 && readingMobilePane !== 'passage') {
          setReadingMobilePane('passage');
          render();
        }
        const scope = root.querySelectorAll('[data-reading-split]')[splitIndex] ?? root;
        const paragraph = Array.from(scope.querySelectorAll<HTMLElement>('[data-para-letter]'))
          .find((item) => paragraphLabel(item.dataset.paraLetter ?? '') === paragraphLabel(label));
        if (!paragraph) return;
        paragraph.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const pulse = String(performance.now());
        paragraph.dataset.evidencePulse = pulse;
        paragraph.classList.add('is-evidence-pulse');
        window.setTimeout(() => {
          if (paragraph.dataset.evidencePulse === pulse) paragraph.classList.remove('is-evidence-pulse');
        }, 2200);
      });
    });

    const dragType = 'application/x-ws-reading-bank';
    let dragged: HTMLElement | null = null;
    root.querySelectorAll<HTMLElement>('.ws-bank-item[draggable="true"]').forEach((item) => {
      item.addEventListener('dragstart', (event) => {
        if (!event.dataTransfer) return;
        dragged = item;
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(dragType, JSON.stringify([item.dataset.bankGroup, item.dataset.bankValue]));
      });
      item.addEventListener('dragend', () => {
        dragged = null;
        root.querySelectorAll('.is-dragover').forEach((zone) => zone.classList.remove('is-dragover'));
      });
    });
    root.querySelectorAll<HTMLElement>('[data-drop-qid]').forEach((zone) => {
      const isValidDrop = (event: DragEvent) => readingPhase === 'active' && dragged &&
        dragged.dataset.bankGroup === zone.dataset.bankGroup && event.dataTransfer?.types.includes(dragType);
      zone.addEventListener('dragover', (event) => {
        if (!isValidDrop(event)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer!.dropEffect = 'copy';
        zone.classList.add('is-dragover');
      });
      zone.addEventListener('dragleave', (event) => {
        if (!(event.relatedTarget instanceof Node) || !zone.contains(event.relatedTarget)) {
          zone.classList.remove('is-dragover');
        }
      });
      zone.addEventListener('drop', (event) => {
        zone.classList.remove('is-dragover');
        if (!isValidDrop(event)) return;
        event.preventDefault();
        event.stopPropagation();
        const question = questions.find((q) => q.id === zone.dataset.dropQid);
        const value = dragged?.dataset.bankValue;
        dragged = null;
        if (question && value !== undefined) setReadingAnswer(question.id, value, question.num);
      });
    });
  }

  function bindReadingComfort(root: HTMLElement): void {
    const host = root.querySelector<HTMLElement>('.ws-pause-host');
    const hasHighlighter = activeViewHasHighlighter(READING_TESTS[readingTestIdx], readingSectionIdx);
    const popover = root.querySelector<HTMLElement>('.ws-hl-popover');
    if (hasHighlighter) {
      let activeMarkIndex: number | null = null;
      const removeBtn = popover?.querySelector<HTMLButtonElement>('[data-hl-remove]') ?? null;
      const hideHlPopover = () => {
        if (popover) popover.hidden = true;
        activeMarkIndex = null;
        popover?.querySelectorAll<HTMLButtonElement>('[data-hl-swatch]').forEach((s) => s.classList.remove('is-active'));
      };
      const positionPopoverAtRect = (rect: DOMRect) => {
        if (!popover) return;
        popover.hidden = false;
        popover.style.left = `${Math.max(8, Math.min(window.innerWidth - popover.offsetWidth - 8, rect.left))}px`;
        popover.style.top = `${Math.max(8, rect.top - popover.offsetHeight - 8)}px`;
      };

      host?.addEventListener('mouseup', (event) => {
        if (!popover || (event.target as Element).closest('.ws-hl-popover')) return;
        const selection = getReadingSelection();
        if (selection) {
          activeMarkIndex = null;
          popover.querySelectorAll<HTMLButtonElement>('[data-hl-swatch]').forEach((s) => s.classList.remove('is-active'));
          if (removeBtn) removeBtn.hidden = !selectionOverlapsHighlight(selection);
          positionPopoverAtRect(selection.getBoundingClientRect());
        } else if (!(event.target as Element).closest('[data-reading-highlight]')) {
          hideHlPopover();
        }
      });
      const swatches = root.querySelectorAll<HTMLButtonElement>('[data-hl-swatch]');
      swatches.forEach((button) => {
        button.addEventListener('mousedown', (event) => event.preventDefault());
        button.addEventListener('click', () => {
          const color = highlightColors.find((item) => item === button.dataset.hlSwatch);
          if (!color) return;
          if (popover?.contains(button) && activeMarkIndex !== null && readingHighlights[activeMarkIndex]) {
            readingHighlights[activeMarkIndex].color = color;
            hideHlPopover();
            saveReadingHighlights();
            return;
          }
          readingHighlightColor = color;
          swatches.forEach((swatch) => {
            if (popover?.contains(swatch)) return;
            const active = swatch.dataset.hlSwatch === color;
            swatch.classList.toggle('is-active', active);
            swatch.setAttribute('aria-pressed', String(active));
          });
          applyReadingHighlight();
        });
      });
      removeBtn?.addEventListener('mousedown', (event) => event.preventDefault());
      removeBtn?.addEventListener('click', () => {
        if (activeMarkIndex !== null && activeMarkIndex >= 0 && activeMarkIndex < readingHighlights.length) {
          readingHighlights.splice(activeMarkIndex, 1);
          hideHlPopover();
          saveReadingHighlights();
          return;
        }
        const selection = getReadingSelection();
        if (selection) {
          removeReadingHighlightInRange(selection);
        }
      });
      root.querySelector('[data-hl-clear]')?.addEventListener('click', () => {
        readingHighlights = [];
        hideHlPopover();
        saveReadingHighlights();
      });
      host?.addEventListener('click', (event) => {
        if ((event.target as Element).closest('.ws-hl-popover')) return;
        const mark = (event.target as Element).closest<HTMLElement>('[data-reading-highlight]');
        if (mark && !getReadingSelection()) {
          const idx = Number(mark.dataset.readingHighlight);
          if (Number.isInteger(idx) && idx >= 0 && idx < readingHighlights.length && popover) {
            activeMarkIndex = idx;
            const markColor = readingHighlights[idx].color;
            popover.querySelectorAll<HTMLButtonElement>('[data-hl-swatch]').forEach((s) => {
              s.classList.toggle('is-active', s.dataset.hlSwatch === markColor);
            });
            if (removeBtn) removeBtn.hidden = false;
            positionPopoverAtRect(mark.getBoundingClientRect());
          }
          return;
        }
        if (!getReadingSelection()) {
          hideHlPopover();
        }
      });
    }
    root.querySelectorAll<HTMLButtonElement>('[data-reading-text-size]').forEach((button, _, buttons) => {
      button.addEventListener('click', () => {
        const size = sizes.find((item) => item === button.dataset.readingTextSize);
        if (!size) return;
        host?.classList.replace(`ws-text-${readingTextSize}`, `ws-text-${size}`);
        readingTextSize = size;
        writePreference('ieafl_text_size', size);
        buttons.forEach((item) => {
          item.classList.toggle('is-active', item === button);
          item.setAttribute('aria-pressed', String(item === button));
        });
      });
    });
    const handles = root.querySelectorAll<HTMLElement>('.ws-split-resizer');
    const resize = (value: number) => {
      readingSplitPct = Math.round(Math.max(32, Math.min(68, value)));
      handles.forEach((handle) => {
        handle.parentElement?.style.setProperty('--ws-split-left', `${readingSplitPct}%`);
        handle.setAttribute('aria-valuenow', String(readingSplitPct));
      });
    };
    const saveSplit = () => writePreference('ieafl_split_pct', String(readingSplitPct));
    resize(readingSplitPct);
    handles.forEach((handle) => {
      const split = handle.parentElement;
      handle.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        handle.setPointerCapture(event.pointerId);
        handle.classList.add('is-dragging');
      });
      handle.addEventListener('pointermove', (event) => {
        if (!split || !handle.hasPointerCapture(event.pointerId)) return;
        const bounds = split.getBoundingClientRect();
        if (bounds.width) resize(100 * (event.clientX - bounds.left) / bounds.width);
      });
      handle.addEventListener('lostpointercapture', () => {
        handle.classList.remove('is-dragging');
        saveSplit();
      });
      handle.addEventListener('dblclick', () => { resize(52); saveSplit(); });
      handle.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Enter'].includes(event.key)) return;
        event.preventDefault();
        resize(event.key === 'Enter' ? 52 : readingSplitPct + (event.key === 'ArrowLeft' ? -2 : 2));
        saveSplit();
      });
    });
  }

  function startListeningPlayback(skipBeep = false, resumeSec = 0): void {
    const test = LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0];
    const listeningSubmitted = listeningPhase === 'submitted';
    if (!skipBeep && listeningMode === 'exam' && !listeningSubmitted && listeningPlayCount >= 1) return;

    const audioUrl = resolveListeningAudioUrl(test);
    if (!audioUrl) {
      listeningAudioError = 'No recording is available for this test.';
      syncListeningControls();
      return;
    }

    listeningAudioError = '';
    stopListeningPlayback();
    if (!skipBeep) playBeep();
    listeningPlaying = true;
    listeningInactivitySec = 0;

    const audio = new Audio(audioUrl);
    audio.preload = 'metadata';
    audio.playbackRate = listeningRate;
    listeningAudioEl = audio;

    const handleAudioError = () => {
      if (listeningAudioEl !== audio) return;
      listeningAudioResumeSec = listeningAudioCurrentSec;
      stopListeningPlayback();
      listeningAudioError = 'The recording could not load. Check your connection and press Play to retry.';
      syncListeningControls();
    };

    audio.onloadedmetadata = () => {
      if (listeningAudioEl !== audio) return;
      listeningAudioDurationSec = Number.isFinite(audio.duration) ? audio.duration : 0;
      if (resumeSec > 0 && (listeningAudioDurationSec === 0 || resumeSec < listeningAudioDurationSec)) {
        try {
          audio.currentTime = resumeSec;
          listeningAudioCurrentSec = resumeSec;
        } catch {
          // ignore seek errors before buffered
        }
      }
      syncListeningAudioDom();
    };

    audio.ontimeupdate = () => {
      if (listeningAudioEl !== audio) return;
      listeningAudioCurrentSec = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        listeningAudioDurationSec = audio.duration;
      }
      listeningInactivitySec = 0;
      syncListeningAudioDom();
    };

    audio.onended = () => {
      if (listeningAudioEl !== audio) return;
      listeningPlaying = false;
      listeningAudioCurrentSec = listeningAudioDurationSec;
      listeningAudioResumeSec = 0;
      listeningPlayCount++;
      listeningInactivitySec = 0;
      syncListeningControls();
    };

    audio.onerror = () => {
      handleAudioError();
    };

    syncListeningControls();
    void audio.play().catch((err: unknown) => {
      if (listeningAudioEl !== audio) return;
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
      if (name === 'NotAllowedError') {
        listeningPlaying = false;
        syncListeningControls();
        return;
      }
      handleAudioError();
    });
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
      if (token !== speakingRunToken) {
        stopSpeakingClock(true);
        return;
      }
      if (speakingPaused) return;
      if (speakingTimeLeft > 0) {
        speakingTimeLeft--;
        const kiosk = necRoot();
        if (kiosk) updateNecClock(kiosk, necScreen, speakingTimeLeft);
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
      if (token !== speakingRunToken || speakingPaused) return;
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
        examiner3d?.setAudioLevels(0, 0);
        examiner3d?.setMood('listening');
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
      examiner3d?.clearConfusion();
      speakingEngine.setExaminerPaused(true);
      activeStageRecorder?.setPaused(true);
      examiner3d?.setPaused(true);
    } else {
      speakingPauseReason = '';
      speakingCheckInCount = 0;
      examiner3d?.clearConfusion();
      examiner3d?.setPaused(false);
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
              speakingRunToken
            );
          }
        }
      }
      if (
        (speakingPhase === 'prep' || speakingPhase === 'candidate_speaking') &&
        speakingClockOnZero &&
        speakingClockToken === speakingRunToken
      ) {
        startCountdownClock(speakingTimeLeft, speakingClockToken, speakingClockOnZero);
      }
      if (speakingPhase === 'stage_clear' && speakingTransitionCallback) {
        scheduleStageTransition(
          speakingTransitionRemainingMs || 800,
          speakingRunToken,
          speakingTransitionCallback
        );
      }
    }
    render();
  }

  async function handleNoSpeechCheckIn(token: number): Promise<void> {
    if (
      token !== speakingRunToken ||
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
      examiner3d?.setConfusion(0.52, { source: 'absence' });
    }
    examiner3d?.setMood('speaking');
    examiner3d?.setAudioLevels(0, 0);
    render();

    const line = pickExaminerCheckInLine();
    examiner3d?.setSpeechToneFromText(line);
    examiner3d?.triggerReaction('encouraging', { durationSec: 2.8 });
    await speakingEngine.speakExaminerPrompt(
      line,
      prefs.voiceName,
      examMode,
      (rms) => {
        if (token === speakingRunToken && !speakingPaused) {
          examiner3d?.setAudioLevels(rms, 0);
        }
      },
      prefs.audioDeliveryMode
    );

    if (token !== speakingRunToken) return;
    speakingCheckInBusy = false;

    if (!speakingPaused && speakingPhase === 'candidate_speaking') {
      examiner3d?.setAudioLevels(0, 0);
      examiner3d?.setMood('listening');
      if (getExaminerSettings().liveReactionCues) {
        examiner3d?.setConfusion(0.18, { source: 'absence' });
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
    if (token !== speakingRunToken || speakingPhase === 'scoring' || speakingPhase === 'complete') return;
    speakingPaused = false;
    examiner3d?.setPaused(false);
    speakingPhase = 'scoring';
    examiner3d?.setMood('thinking');
    examiner3d?.setAudioLevels(0, 0);
    render();

    // Wait for every background per-stage transcription so Parts 1, 2, 3, 4, 5 are all included
    const pending = Object.values(speakingStagePromises);
    if (pending.length > 0) {
      await Promise.allSettled(pending);
    }
    if (token !== speakingRunToken) return;

    speakingEngine.releaseMicrophone();
    await finishSpeakingTranscription(token);
  }

  async function finishSpeakingTranscription(token: number) {
    if (token !== speakingRunToken) return;
    if (failedSpeakingClips.size) {
      speakingPhase = 'complete';
      examiner3d?.setMood('idle');
      render();
      return;
    }
    await scoreSpeakingExam(token);
  }

  async function retrySpeakingTranscription() {
    if (speakingPhase !== 'complete' || !failedSpeakingClips.size) return;
    const token = speakingRunToken;
    speakingPhase = 'scoring';
    render();
    await Promise.all(Array.from(failedSpeakingClips, ([idx, clip]) =>
      transcribeSpeakingClip(token, idx, clip.blob)));
    await finishSpeakingTranscription(token);
  }

  async function scoreSpeakingExam(token: number, retry = false): Promise<void> {
    const activeTest = getActiveSpeakingTest();
    if (token !== speakingRunToken || speakingAiGrading || (retry && isSavingTarget('speaking', activeTest.id))) return;
    const attempts = speakingAttemptIds;
    const uid = getCloud().user?.uid;
    const local = evaluateSpeakingRubric(speakingResponses, activeTest.turns);
    let result = local;
    if (local.totalWords >= 10) {
      speakingAiGrading = true;
      render();
      if (activeTab === 'speaking') {
        rootEl?.querySelector('.ws-grade-pending')?.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      result = await gradeSpeakingWithAi(activeTest, speakingResponses);
      if (token !== speakingRunToken) return;
      speakingAiGrading = false;
      if (getCloud().user?.uid !== uid) return;
    } else if (local.hasSpeech) {
      result.aiError = 'Gemini requires at least 10 transcribed words.';
    }
    speakingResult = result;
    speakingPhase = 'complete';
    examiner3d?.setMood('idle');
    examiner3d?.triggerReaction('closing', { durationSec: 3.6 });
    if (!retry) playStageClearChime();
    if (retry && result.gradedBy !== 'ai') {
      render();
      return;
    }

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
      if (speakingMicUnavailableReason) {
        setNotice(`No speech was captured (${speakingMicUnavailableReason}). Score left as N/A and not saved.`, 'err');
      } else {
        setNotice('No speech was captured in this session. Score left as N/A and not saved to history.', 'err');
      }
      render();
      return;
    }

    speakingSavedCloud = false;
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
    const saved = await persistAttemptToCloud({
      skill: 'speaking',
      testId: activeTest.id,
      testTitle: activeTest.title,
      band: nativeSpeak.compatBand,
      scoreText: nativeSpeak.scoreText,
      durationSec: totalSec,
      summary: summaryDetail,
    }, attempts);
    if (token !== speakingRunToken) return;
    speakingSavedCloud = saved;
    render();
  }

  async function startNecRecording(testing: boolean) {
    const token = speakingRunToken;
    necPeaks = [];
    stopSpeakingClock();
    setNecClip(null);
    necError = '';
    necScreen = testing ? 'opening' : 'starting';
    speakingPhase = 'candidate_speaking';
    render();
    try {
      const recorder = await speakingEngine.startStageRecording({
        autoAdvance: false, silenceDelaySec: 0, minSpeakGraceSec: 0,
        onSilenceCountdown() {}, onAutoSilenceComplete() {},
        onLevel(value) {
          if (token !== speakingRunToken) return;
          if (!testing || necScreen !== 'testing') return;
          necPeaks.push(value);
          if (necPeaks.length > 360) necPeaks.shift();
          const kiosk = necRoot();
          if (kiosk) drawMicWave(kiosk, necPeaks);
        },
      });
      if (token !== speakingRunToken) {
        void recorder.stop();
        if (!activeStageRecorder && !['starting', 'opening'].includes(necScreen)) speakingEngine.releaseMicrophone();
        return;
      }
      activeStageRecorder = recorder;
      necScreen = testing ? 'testing' : 'recording';
      speakingTimeLeft = testing ? 10 : getActiveSpeakingTest().turns[speakingTurnIdx].speakSec;
      render();
      startCountdownClock(speakingTimeLeft, token, () => void stopNecRecording());
    } catch {
      if (token !== speakingRunToken) return;
      speakingEngine.releaseMicrophone();
      necError = 'Không thể ghi âm. Kiểm tra microphone và cho phép trình duyệt truy cập rồi thử lại.';
      necScreen = testing ? 'mic' : 'error';
      if (testing) speakingPhase = 'idle';
      render();
    }
  }

  async function stopNecRecording() {
    const recorder = activeStageRecorder;
    if (!recorder) return;
    const token = speakingRunToken;
    const testing = necScreen === 'testing';
    activeStageRecorder = null;
    stopSpeakingClock();
    necScreen = testing ? 'saving-test' : 'stopping';
    render();
    const blob = await recorder.stop().catch(() => null);
    if (token !== speakingRunToken) return;
    speakingEngine.releaseMicrophone();
    if (blob && blob.size >= 400) {
      setNecClip(blob);
      necScreen = testing ? 'mic' : 'review';
    } else {
      necError = 'Không có bản ghi. Vui lòng thử lại.';
      necScreen = testing ? 'mic' : 'error';
    }
    if (testing) speakingPhase = 'idle';
    render();
  }

  function enterNecTurn() {
    stopSpeakingClock();
    const turn = getActiveSpeakingTest().turns[speakingTurnIdx];
    speakingNotes = '';
    if (!turn.prepSec) {
      void startNecRecording(false);
      return;
    }
    necScreen = 'prep';
    speakingPhase = 'prep';
    speakingTimeLeft = turn.prepSec;
    render();
    startCountdownClock(turn.prepSec, speakingRunToken, () => {
      playBeep();
      void startNecRecording(false);
    });
  }

  function handleNecAction(action: string, value = '') {
    switch (action) {
      case 'login':
        necUsername = value;
        necScreen = 'mic';
        break;
      case 'logout':
        resetSpeakingExamState(true);
        break;
      case 'exit':
        resetSpeakingExamState(true);
        return returnToCatalog();
      case 'test': return void startNecRecording(true);
      case 'stop': return void stopNecRecording();
      case 'checked':
        setNecClip(null);
        speakingPhase = 'prep';
        necScreen = 'draw';
        break;
      case 'draw':
        necTest = drawNecTest(getActiveSpeakingTest());
        necScreen = 'ready';
        startCountdownClock(55, speakingRunToken, enterNecTurn);
        break;
      case 'enter': return enterNecTurn();
      case 'record': return void startNecRecording(false);
      case 'submit': {
        if (!necClip) return;
        const clip = necClip;
        setNecClip(null);
        necScreen = 'submitted';
        return void processSpeakingClip(speakingRunToken, clip);
      }
    }
    render();
  }

  async function completeActiveStageAndTransition(token: number): Promise<void> {
    if (token !== speakingRunToken) return;
    stopSpeakingClock(true);
    // Stop active stage recorder & hidden live-STT reaction monitor cleanly
    liveReactionMonitor.stop();
    let recordedBlob: Blob | null = null;
    if (activeStageRecorder) {
      const rec = activeStageRecorder;
      activeStageRecorder = null;
      recordedBlob = await rec.stop();
    }
    if (token !== speakingRunToken) return;

    examiner3d?.clearConfusion();
    examiner3d?.setAudioLevels(0, 0);
    examiner3d?.setMood('idle');
    speakingMicMuted = false;

    await processSpeakingClip(token, recordedBlob);
  }

  async function transcribeSpeakingClip(token: number, idx: number, blob: Blob) {
    const test = getActiveSpeakingTest();
    const retained = failedSpeakingClips.get(idx);
    speakingStageStates[idx] = 'transcribing';
    try {
      const text = await speakingEngine.transcribeStageBlob(blob, test.turns[idx].label);
      if (token !== speakingRunToken) return;
      if (text.trim()) {
        const previous = (speakingResponses[idx] || '').trim();
        speakingResponses[idx] = previous ? `${previous} ${text.trim()}` : text.trim();
      }
      if (retained) URL.revokeObjectURL(retained.url);
      failedSpeakingClips.delete(idx);
    } catch (err) {
      if (token !== speakingRunToken) return;
      failedSpeakingClips.set(idx, {
        blob,
        url: retained?.url ?? URL.createObjectURL(blob),
        error: err instanceof Error ? err.message : 'Transcription request failed.',
      });
    }
    speakingStageStates[idx] = 'cleared';
    if (activeTab === 'speaking' && speakingPhase !== 'candidate_speaking' &&
        speakingPhase !== 'scoring' && test.examMode !== 'nec') {
      render();
    }
  }

  async function processSpeakingClip(token: number, recordedBlob: Blob | null) {
    const activeTest = getActiveSpeakingTest();
    const capturedIdx = speakingTurnIdx;
    if (recordedBlob && recordedBlob.size >= 400) {
      speakingStagePromises[capturedIdx] = transcribeSpeakingClip(token, capturedIdx, recordedBlob);
    } else {
      speakingStageStates[capturedIdx] = 'cleared';
    }

    const hasNextStage = capturedIdx + 1 < activeTest.turns.length;
    if (!hasNextStage) {
      await finalizeSpeakingExam(token);
      return;
    }

    if (activeTest.examMode === 'nec') {
      speakingTurnIdx++;
      enterNecTurn();
      return;
    }

    // Show game-level STAGE CLEARED transition overlay, then auto-launch next stage prompt out loud
    speakingPhase = 'stage_clear';
    examiner3d?.triggerReaction('stage_reset', { durationSec: 1.6 });
    playStageClearChime();
    render();

    scheduleStageTransition(1850, token, () => {
      if (token !== speakingRunToken) return;
      speakingTurnIdx = capturedIdx + 1;
      void runSpeakingStage(speakingTurnIdx, token);
    });
  }

  async function beginCandidateRecordingPhase(stageIdx: number, token: number): Promise<void> {
    if (token !== speakingRunToken) return;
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
    speakingEncouragingFired = false;
    speakingCoherentStreak = 0;
    speakingLastImpressedAt = 0;
    speakingMicMuted = false;
    speakingStageStates[stageIdx] = 'active';
    examiner3d?.clearConfusion();
    examiner3d?.setMood('listening');
    examiner3d?.setAudioLevels(0, 0);
    render();

    // Start the stage countdown clock immediately so it always ticks reliably to 00:00
    startCountdownClock(turn.speakSec, token, () => {
      if (token !== speakingRunToken) return;
      playBeep();
      examiner3d?.triggerReaction('wrap_up', { durationSec: 2.2 });
      void completeActiveStageAndTransition(token);
    });

    if (!speakingMicUnavailableReason) {
      try {
        const recorder = await speakingEngine.startStageRecording({
          silenceDelaySec: silenceDelay,
          autoAdvance: prefs.autoAdvance,
          minSpeakGraceSec: minGraceSec,
          noSpeechCheckInSec,
          onLevel(rms) {
            if (token !== speakingRunToken || speakingPaused || speakingCheckInBusy) return;
            examiner3d?.setAudioLevels(0, rms);
            const fill = document.getElementById('ws-mic-meter-fill');
            if (fill) {
              fill.style.width = `${Math.min(100, Math.round(rms * 140))}%`;
            }
          },
          onSpeechDetected() {
            if (token !== speakingRunToken) return;
            speakingSpeechHeard = true;
            speakingCheckInCount = 0;
            speakingEncouragingFired = false;
            examiner3d?.setConfusion(0, { source: 'absence' });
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
            if (token !== speakingRunToken || speakingPaused) return;
            void handleNoSpeechCheckIn(token);
          },
          onSilenceCountdown(remainingSec, totalSec) {
            if (token !== speakingRunToken) return;
            updateSilenceHud(remainingSec, totalSec);
          },
          onAutoSilenceComplete() {
            if (token !== speakingRunToken || speakingPaused) return;
            void completeActiveStageAndTransition(token);
          },
        });
        if (token !== speakingRunToken || speakingPhase !== 'candidate_speaking') {
          void recorder.stop();
          return;
        }
        activeStageRecorder = recorder;
        if (speakingPaused && activeStageRecorder) {
          activeStageRecorder.setPaused(true);
        }
        startLiveReactionStreamForStage(turn, activeTest.examMode || 'ielts', token);
      } catch (err) {
        if (token !== speakingRunToken) return;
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
    if (token !== speakingRunToken) return;
    const activeTest = getActiveSpeakingTest();
    const turn = activeTest.turns[stageIdx];
    if (!turn || !turn.prepSec) {
      await beginCandidateRecordingPhase(stageIdx, token);
      return;
    }

    speakingPhase = 'prep';
    speakingTimeLeft = turn.prepSec;
    examiner3d?.setMood('prep');
    examiner3d?.setAudioLevels(0, 0);
    render();

    startCountdownClock(turn.prepSec, token, () => {
      if (token !== speakingRunToken) return;
      void launchPart2SpeechAfterPrep(stageIdx, token);
    });
  }

  async function launchPart2SpeechAfterPrep(stageIdx: number, token: number): Promise<void> {
    if (token !== speakingRunToken) return;
    stopSpeakingClock(true);
    playBeep();
    const activeTest = getActiveSpeakingTest();
    const prefs = getExaminerSettings();
    const examMode = activeTest.examMode || 'ielts';

    speakingPhase = 'examiner_speaking';
    examiner3d?.setMood('speaking');
    examiner3d?.setSpeechToneFromText(PART2_START_CUE);
    examiner3d?.triggerReaction('encouraging', { intensity: 0.75, durationSec: 2.0 });
    render();

    await speakingEngine.speakExaminerPrompt(
      PART2_START_CUE,
      prefs.voiceName,
      examMode,
      (rms) => {
        if (token === speakingRunToken && !speakingPaused) examiner3d?.setAudioLevels(rms, 0);
      },
      prefs.audioDeliveryMode
    );
    if (token !== speakingRunToken) return;
    await beginCandidateRecordingPhase(stageIdx, token);
  }

  async function runSpeakingStage(stageIdx: number, token: number): Promise<void> {
    if (token !== speakingRunToken) return;
    const activeTest = getActiveSpeakingTest();
    const turn = activeTest.turns[stageIdx];
    if (!turn) return;

    const prefs = getExaminerSettings();
    const examMode = activeTest.examMode || 'ielts';

    speakingTurnIdx = stageIdx;
    speakingPhase = 'examiner_speaking';
    speakingTimeLeft = turn.prepSec || turn.speakSec;
    speakingStageStates[stageIdx] = 'active';
    examiner3d?.setMood('speaking');
    if (stageIdx === 0) {
      examiner3d?.triggerReaction('greeting');
    }
    examiner3d?.setSpeechToneFromText(turn.prompt, { isPart3: /part\s*3/i.test(turn.label) });
    examiner3d?.setAudioLevels(0, 0);
    render();

    // Play pre-generated server audio or on-demand Gemini 3.8 TTS audio
    const ttsRes = await speakingEngine.speakExaminerPrompt(
      turn.prompt,
      prefs.voiceName,
      examMode,
      (rms) => {
        if (token === speakingRunToken && !speakingPaused) examiner3d?.setAudioLevels(rms, 0);
      },
      prefs.audioDeliveryMode
    );
    if (token !== speakingRunToken) return;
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
    const token = speakingRunToken;

    if (startIdx === 0) {
      clearSpeakingResponses();
    }

    // Request mic permission ONCE up front; if blocked by browser/iframe, proceed gracefully in 3D Timer Mode
    try {
      await speakingEngine.ensureMicrophone();
      if (token !== speakingRunToken) return;
      speakingMicUnavailableReason = '';
      if (/microphone|permission denied/i.test(statusNotice)) {
        statusNotice = '';
        statusKind = '';
      }
    } catch (err) {
      if (token !== speakingRunToken) return;
      speakingMicUnavailableReason =
        err instanceof Error ? err.message : 'Microphone permission was denied.';
      setNotice(
        `${speakingMicUnavailableReason} Starting 3D Speaking stages in Timer Mode — enable Microphone in browser site settings and click (Enable Mic) anytime, or use Finish Stage →.`,
        'err'
      );
    }
    if (token !== speakingRunToken) return;

    await runSpeakingStage(startIdx, token);
  }

  async function retryAttachMicrophoneDuringStage(): Promise<void> {
    const token = speakingRunToken;
    try {
      await speakingEngine.ensureMicrophone();
      if (token !== speakingRunToken) return;
      speakingMicUnavailableReason = '';
      setNotice('Microphone connected — voice recording and auto-advance active.', 'ok');
      if (speakingPhase === 'candidate_speaking' && !activeStageRecorder) {
        const activeTest = getActiveSpeakingTest();
        const turn = activeTest.turns[speakingTurnIdx];
        const prefs = getExaminerSettings();
        const isLongTurn = Boolean(turn?.prepSec);
        const recorder = await speakingEngine.startStageRecording({
          silenceDelaySec: prefs.silenceDelaySec,
          autoAdvance: prefs.autoAdvance,
          minSpeakGraceSec: isLongTurn ? 8.0 : 2.4,
          noSpeechCheckInSec: isLongTurn ? 11.0 : 9.0,
          onLevel(rms) {
            if (token !== speakingRunToken || speakingPaused || speakingCheckInBusy) return;
            examiner3d?.setAudioLevels(0, rms);
            const fill = document.getElementById('ws-mic-meter-fill');
            if (fill) fill.style.width = `${Math.min(100, Math.round(rms * 140))}%`;
          },
          onSpeechDetected() {
            if (token !== speakingRunToken) return;
            speakingSpeechHeard = true;
            speakingCheckInCount = 0;
            speakingEncouragingFired = false;
            examiner3d?.setConfusion(0, { source: 'absence' });
          },
          onNoSpeechProgress(elapsedSec, checkInTotalSec) {
            applyNoSpeechConfusionProgress(elapsedSec, checkInTotalSec, token);
          },
          onNoSpeechCheckIn() {
            if (token !== speakingRunToken || speakingPaused) return;
            void handleNoSpeechCheckIn(token);
          },
          onSilenceCountdown(remainingSec, totalSec) {
            if (token !== speakingRunToken) return;
            updateSilenceHud(remainingSec, totalSec);
          },
          onAutoSilenceComplete() {
            if (token !== speakingRunToken || speakingPaused) return;
            void completeActiveStageAndTransition(token);
          },
        });
        if (token !== speakingRunToken || speakingPhase !== 'candidate_speaking') {
          void recorder.stop();
          return;
        }
        activeStageRecorder = recorder;
        if (turn) {
          startLiveReactionStreamForStage(turn, activeTest.examMode || 'ielts', token);
        }
      }
      render();
    } catch (err) {
      if (token !== speakingRunToken) return;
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

    rootEl.querySelectorAll<HTMLButtonElement>('[data-cycle-clock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextIdx = (CLOCK_STYLES.indexOf(clockStyle) + 1) % CLOCK_STYLES.length;
        clockStyle = CLOCK_STYLES[nextIdx];
        try {
          localStorage.setItem(CLOCK_STYLE_STORAGE_KEY, clockStyle);
        } catch {
          /* ignore storage errors */
        }
        const sec =
          activeTab === 'reading'
            ? readingTimeLeft
            : activeTab === 'listening'
              ? listeningTimeLeft
              : writingTimeLeft;
        const totalSec = Number(btn.dataset.clockTotal) || getActiveClockTotalSec();
        btn.dataset.clockStyle = clockStyle;
        btn.title = `${fmtClock(sec)} · Click to switch clock form (${clockStyle})`;
        btn.innerHTML = renderClockMarkup(sec, totalSec);
      });
    });

    rootEl.querySelector('[data-exam-tools-toggle]')?.addEventListener('click', () => {
      setExamToolsOpen(!examToolsOpen);
    });
    rootEl.querySelector('[data-toggle-idle-autopause]')?.addEventListener('click', () => {
      inactivityAutoPauseEnabled = !inactivityAutoPauseEnabled;
      writePreference('ieafl_idle_autopause', String(inactivityAutoPauseEnabled));
      if (!inactivityAutoPauseEnabled) {
        readingInactivitySec = listeningInactivitySec = writingInactivitySec = 0;
        readingPauseOfferVisible = listeningPauseOfferVisible = writingPauseOfferVisible = false;
      }
      render();
      rootEl?.querySelector<HTMLButtonElement>('[data-toggle-idle-autopause]')?.focus({ preventScroll: true });
    });

    rootEl.querySelector('[data-retry-ai-speaking]')?.addEventListener('click', () => {
      if (speakingPhase === 'complete') void scoreSpeakingExam(speakingRunToken, true);
    });
    rootEl.querySelector('[data-retry-transcription]')?.addEventListener('click', () => {
      void retrySpeakingTranscription();
    });

    rootEl.querySelectorAll<HTMLButtonElement>('[data-ws-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchWorkspaceTab(btn.dataset.wsTab as WorkspaceTab);
      });
    });

    // --- Catalog Filter & Card Events ---
    if (activeTab === 'catalog') {
      rootEl.querySelector('[data-cat-filters-toggle]')?.addEventListener('click', () => {
        catalogFiltersOpen = !catalogFiltersOpen;
        render();
        rootEl?.querySelector<HTMLButtonElement>('[data-cat-filters-toggle]')?.focus({ preventScroll: true });
      });
      rootEl.querySelector('[data-cat-show-more]')?.addEventListener('click', () => {
        catalogVisibleLimit += 12;
        render();
      });
      rootEl.querySelector('[data-cat-show-all]')?.addEventListener('click', () => {
        catalogVisibleLimit = Number.POSITIVE_INFINITY;
        render();
      });
      const search = rootEl.querySelector<HTMLInputElement>('[data-cat-search]');
      if (search) search.value = catalogFilter.searchQuery ?? '';
      const updateSearch = (value: string, start: number | null, end: number | null, direction?: 'forward' | 'backward' | 'none') => {
        catalogFilter = { ...catalogFilter, searchQuery: value };
        render();
        const next = rootEl?.querySelector<HTMLInputElement>('[data-cat-search]');
        next?.focus({ preventScroll: true });
        if (start !== null && end !== null) next?.setSelectionRange(start, end, direction);
      };
      search?.addEventListener('input', (event) => {
        if ((event as InputEvent).isComposing) return;
        updateSearch(search.value, search.selectionStart, search.selectionEnd, search.selectionDirection ?? undefined);
      });
      search?.addEventListener('compositionend', () => {
        updateSearch(search.value, search.selectionStart, search.selectionEnd, search.selectionDirection ?? undefined);
      });
      rootEl.querySelector('[data-cat-search-clear]')?.addEventListener('click', () => updateSearch('', 0, 0));
      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-exam]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.catExam;
          if (id !== 'all' && (!id || !isValidExamId(id))) return;
          catalogFilter = {
            ...catalogFilter,
            examId: id,
            branch: id === catalogFilter.examId ? catalogFilter.branch ?? 'all' : 'all',
            tier: id === catalogFilter.examId ? catalogFilter.tier ?? 'all' : 'all',
          };
          catalogVisibleLimit = 12;
          catalogCascadeNextRender = true;
          render();
          rootEl?.querySelector<HTMLButtonElement>(`[data-cat-exam="${id}"]`)?.focus();
        });
      });
      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-branch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const branch = btn.dataset.catBranch as ExamBranchFilter | undefined;
          if (!branch || (branch !== 'all' && branch !== 'thpt' && branch !== 'thcs')) return;
          catalogFilter = { ...catalogFilter, branch, tier: 'all' };
          catalogVisibleLimit = 12;
          catalogCascadeNextRender = true;
          render();
          rootEl?.querySelector<HTMLButtonElement>(`[data-cat-branch="${branch}"]`)?.focus();
        });
      });
      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-tier]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tier = btn.dataset.catTier as ExamTierFilter | undefined;
          const validTiers: ExamTierFilter[] = [
            'all',
            'nec',
            'dtqg',
            'dhbb',
            'tinh_tp',
            'thcs_provincial',
            'thcs_district',
          ];
          if (!tier || !validTiers.includes(tier)) return;
          const nextBranch: ExamBranchFilter =
            tier === 'thcs_provincial' || tier === 'thcs_district'
              ? 'thcs'
              : tier !== 'all'
                ? 'thpt'
                : catalogFilter.branch ?? 'all';
          catalogFilter = { ...catalogFilter, branch: nextBranch, tier };
          catalogVisibleLimit = 12;
          catalogCascadeNextRender = true;
          render();
          rootEl?.querySelector<HTMLButtonElement>(`[data-cat-tier="${tier}"]`)?.focus();
        });
      });
      rootEl.querySelector<HTMLButtonElement>('[data-cat-resume-sitting]')?.addEventListener('click', (event) => {
        const snap = getCloud();
        const id = (event.currentTarget as HTMLButtonElement).dataset.catResumeSitting;
        const exam = getCatalogExams(snap.testBank).find((item) => item.id === id);
        if (exam) launchFullLengthExam(exam, true);
      });
      rootEl.querySelector<HTMLButtonElement>('[data-cat-dismiss-sitting]')?.addEventListener('click', () => {
        const uid = getCloud().user?.uid || 'guest';
        dismissedContinueUsers.add(uid);
        writePreference(`ieafl_hide_continue_banner_${uid}`, '1');
        render();
        rootEl?.querySelector<HTMLInputElement>('[data-cat-search]')?.focus();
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
          catalogCascadeNextRender = true;
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const st = btn.dataset.catStatus as CompletionStatusFilter;
          if (!st) return;
          catalogFilter = { ...catalogFilter, status: st };
          catalogCascadeNextRender = true;
          render();
        });
      });

      const resetFilters = () => {
        catalogFilter = { examId: 'all', branch: 'all', tier: 'all', sectionCodes: [], status: 'all', searchQuery: '' };
        catalogVisibleLimit = 12;
        catalogFiltersOpen = false;
        catalogCascadeNextRender = true;
        render();
      };
      rootEl.querySelector('#ws-cat-empty-reset')?.addEventListener('click', resetFilters);

      rootEl.querySelectorAll<HTMLButtonElement>('[data-cat-open-exam]').forEach((card) => {
        card.addEventListener('click', () => {
          const id = card.dataset.catOpenExam || null;
          if (!id) return;
          openCatalogModal(id, card);
        });
      });
    }

    // --- Exam Detail Modal Events ---
    const modalBackdrop = rootEl.querySelector('#ws-exam-modal-backdrop');
    if (modalBackdrop) {
      modalBackdrop.addEventListener('cancel', (event) => {
        event.preventDefault();
        closeCatalogModal();
      });
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeCatalogModal();
      });
      rootEl.querySelector('#ws-exam-modal-close')?.addEventListener('click', closeCatalogModal);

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
    rootEl.querySelector('#ws-single-done-catalog')?.addEventListener('click', () => returnToCatalog(null));
    rootEl.querySelectorAll<HTMLButtonElement>('[data-runner-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.runnerOpenModal || null;
        if (!id) return;
        openCatalogModal(id, btn);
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
        examToolsOpen = false;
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
      bindReadingComfort(rootEl);
      bindReadingSplitControls(rootEl, currentTest);
      rootEl.querySelectorAll<HTMLButtonElement>('[data-mobile-pane]').forEach((button) => {
        button.addEventListener('click', () => {
          const pane = button.dataset.mobilePane;
          if ((pane !== 'passage' && pane !== 'questions') || pane === readingMobilePane) return;
          setReadingMobilePane(pane);
          render();
          rootEl?.querySelector<HTMLButtonElement>(`[data-mobile-pane="${pane}"]`)?.focus({ preventScroll: true });
          window.scrollTo({ top: mobilePaneScroll[pane], behavior: 'instant' });
        });
      });
      rootEl.querySelectorAll<HTMLButtonElement>('[data-dock-step], [data-review-next-wrong]:not([data-jump-q]):not([data-review-sat-num])').forEach((button) => {
        button.addEventListener('click', () => {
          const dock = rootEl?.querySelector('.ws-bottom-dock');
          const tiles = Array.from(dock?.querySelectorAll<HTMLButtonElement>('[data-pal-id]') ?? []);
          if (!tiles.length) return;
          const current = tiles.findIndex((tile) => Number(tile.dataset.jumpQ) === readingActiveQ);
          if (button.hasAttribute('data-review-next-wrong')) {
            if (readingReviewFilter === 'flagged') {
              readingReviewFilter = 'wrong';
              render();
              rootEl?.querySelector<HTMLButtonElement>('.ws-bottom-dock [data-review-next-wrong]')?.click();
              return;
            }
            const missed = tiles.filter((tile) => tile.classList.contains('is-wrong'));
            const next = missed.find((tile) => Number(tile.dataset.jumpQ) > readingActiveQ) ?? missed[0];
            next?.click();
          } else {
            const next = current < 0 ? 0 : Math.max(0, Math.min(tiles.length - 1, current + Number(button.dataset.dockStep)));
            tiles[next]?.click();
          }
        });
      });
      rootEl.querySelector('[data-dock-submit]')?.addEventListener('click', () => void submitReadingExam(false));
      const offerSlot = rootEl.querySelector('#ws-reading-offer-slot');
      if (offerSlot) bindSectionOfferBannerEvents(offerSlot, 'reading');

      rootEl.querySelector('#ws-reading-start-btn-gate')?.addEventListener('click', () => startSectionExam('reading'));
      rootEl.querySelector('#ws-reading-pause-btn')?.addEventListener('click', () => {
        if (readingPhase === 'active') pauseSectionExam('reading');
        else if (readingPhase === 'paused') resumeSectionExam('reading');
      });
      rootEl.querySelector('#ws-reading-resume-btn')?.addEventListener('click', () => resumeSectionExam('reading'));

      rootEl.querySelector('[data-reading-back]')?.addEventListener('click', () => returnToCatalog());
      rootEl.querySelectorAll<HTMLButtonElement>('[data-review-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const filter = btn.dataset.reviewFilter;
          if (filter !== 'all' && filter !== 'wrong' && filter !== 'flagged') return;
          readingReviewFilter = filter;
          render();
          rootEl?.querySelector<HTMLButtonElement>(`[data-review-filter="${filter}"]`)?.focus();
        });
      });

      const resetReading = () => {
        clearDraft('r', currentTest.id);
        readingReviewFilter = 'all';
        stopSectionTimer('reading');
        readingSectionIdx = 0;
        lastErrPickRowId = null;
        satQuestionIdx = 0;
        satModule2Unlocked = false;
        readingMobilePane = 'passage';
        mobilePaneScroll = { passage: 0, questions: 0 };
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
          if (Number.isNaN(nextIdx) || (isSatPerQuestionExam(currentTest) && !canNavigateSatModule(nextIdx))) return;
          readingSectionIdx = nextIdx;
          lastErrPickRowId = null;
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
      rootEl.querySelectorAll<HTMLButtonElement>('[data-sat-complete-mod1]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [first, second] = currentTest.sections ?? [];
          if (readingPhase !== 'active' || satModule2Unlocked || first?.template !== 'sat-module' || second?.template !== 'sat-module') return;
          const unanswered = first.items.filter((item) => !readingAnswers[item.id]?.trim()).length;
          if (unanswered > 0 && !window.confirm(`You still have ${unanswered} unanswered question(s) in Module 1. Once you move to Module 2, Module 1 will be locked. Continue?`)) return;
          satModule2Unlocked = true;
          readingSectionIdx = 1;
          lastErrPickRowId = null;
          satQuestionIdx = 0;
          satNavOpen = false;
          readingActiveQ = second.items[0]?.num ?? 1;
          setNotice('Module 1 submitted & locked · Module 2 unlocked.', 'ok');
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-sat-mod]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const modIdx = Number(btn.dataset.satMod);
          if (!Number.isInteger(modIdx) || modIdx < 0 || !canNavigateSatModule(modIdx)) return;
          readingSectionIdx = Math.max(0, modIdx);
          lastErrPickRowId = null;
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

      rootEl.querySelectorAll<HTMLButtonElement>('[data-tn-rq]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (readingPhase !== 'active') return;
          const qid = btn.dataset.tnRq;
          const val = btn.dataset.tnVal || '';
          if (!qid) return;
          const card = btn.closest<HTMLElement>('[data-q-num]');
          if (card?.dataset.qNum) readingActiveQ = Number(card.dataset.qNum);
          readingAnswers[qid] = readingAnswers[qid] === val ? '' : val;
          saveReadingDraft();
          render();
        });
      });

      rootEl.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-rq], [data-rq-select]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const qid = inp.dataset.rqSelect || inp.dataset.rq;
          const card = inp.closest<HTMLElement>('[data-q-num]');
          if (!qid) return;
          const restoreFocus = inp instanceof HTMLSelectElement && document.activeElement === inp;
          setReadingAnswer(qid, inp.value, Number(card?.dataset.qNum));
          if (restoreFocus) rootEl?.querySelector<HTMLSelectElement>(`[data-rq-select="${CSS.escape(qid)}"]`)?.focus({ preventScroll: true });
        });
      });

      rootEl.querySelectorAll<HTMLInputElement>('[data-rq-text]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const qid = inp.dataset.rqText;
          if (qid) readingAnswers[qid] = inp.value;
          saveReadingDraft();
          if (rootEl) {
            syncInlineExamDom(rootEl, currentTest, readingAnswers, readingFlags);
            const palette = getTestPaletteItems(currentTest, readingAnswers, readingFlags);
            const count = rootEl.querySelector('[data-reading-dock-count]');
            if (count) count.textContent = `${palette.filter((item) => item.answered).length}/${palette.length} answered`;
            if (qid) rootEl.querySelector(`[data-pal-id="${CSS.escape(qid)}"]`)?.classList.toggle('is-answered', Boolean(inp.value.trim()));
          }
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
          if (qid) {
            readingAnswers[qid] = inp.value;
            if (qid.endsWith(':inline')) {
              const questionId = qid.slice(0, -':inline'.length);
              readingAnswers[`${questionId}:inline`] = inp.value;
            }
          }
          saveReadingDraft();
          if (rootEl) {
            syncInlineExamDom(rootEl, currentTest, readingAnswers, readingFlags);
            const palette = getTestPaletteItems(currentTest, readingAnswers, readingFlags);
            const count = rootEl.querySelector('[data-reading-dock-count]');
            if (count) count.textContent = `${palette.filter((item) => item.answered).length}/${palette.length} answered`;
            if (qid) rootEl.querySelector(`[data-pal-id="${CSS.escape(qid)}"]`)?.classList.toggle('is-answered', Boolean(inp.value.trim()));
          }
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

      // Helper: preserve scroll positions across full render() calls in Error Correction & Gapped Text handlers
      const renderPreservingScroll = (): void => {
        const winY = window.scrollY;
        const selectors = ['.ws-err-lines', '.ws-err-passage', '.ws-err-table-wrap', '.ws-err-slots', '.ws-gapped-article', '.ws-gap-bank', '.ws-passage-pane', '.ws-questions-pane'];
        const saved = selectors.map((sel) => [sel, rootEl?.querySelector<HTMLElement>(sel)?.scrollTop ?? 0] as const);
        render();
        saved.forEach(([sel, top]) => {
          const el = rootEl?.querySelector<HTMLElement>(sel);
          if (el) el.scrollTop = top;
        });
        window.scrollTo({ top: winY, left: window.scrollX, behavior: 'instant' as ScrollBehavior });
      };

      const findErrorSectionForLine = (
        lineNum: number,
        el?: HTMLElement
      ): Extract<(typeof currentTest.sections extends Array<infer T> | undefined ? T : never), { template: 'error-correction' }> | undefined => {
        const sections = currentTest.sections ?? [];
        if (readingSectionIdx >= 0) {
          const active = sections[readingSectionIdx];
          if (active?.template === 'error-correction') return active;
        }
        const label = el?.closest<HTMLElement>('section[aria-label]')?.getAttribute('aria-label');
        if (label) {
          const byLabel = sections.find(
            (s): s is typeof s & { template: 'error-correction' } =>
              s.template === 'error-correction' && s.title === label
          );
          if (byLabel) return byLabel;
        }
        return sections.find(
          (s): s is typeof s & { template: 'error-correction' } =>
            s.template === 'error-correction' && s.lines.some((ln) => ln.lineNum === lineNum)
        );
      };

      // Error correction custom click-to-pick word / extend span / clear / focus chip
      rootEl.querySelectorAll<HTMLButtonElement>('[data-err-word-line]').forEach((wordBtn) => {
        wordBtn.addEventListener('click', () => {
          if (readingPhase !== 'active' || !rootEl) return;
          const lineNum = Number(wordBtn.dataset.errWordLine);
          const wordIdx = Number(wordBtn.dataset.errWordIdx);
          const wordText = wordBtn.dataset.errWordText || wordBtn.textContent?.trim() || '';
          if (!Number.isFinite(lineNum) || !Number.isFinite(wordIdx)) return;
          const errSec = findErrorSectionForLine(lineNum, wordBtn);
          const lineObj = errSec?.lines.find((ln) => ln.lineNum === lineNum);
          if (!errSec || !lineObj) return;

          // Try extending the last picked chip on the same line if adjacent and currently < 4 words
          if (lastErrPickRowId && errSec.keys.some((k) => k.id === lastErrPickRowId)) {
            const rawSpan = readingAnswers[`${lastErrPickRowId}:span`] || '';
            const spanMatch = rawSpan.match(/^(\d+):(\d+):(\d+)$/);
            if (spanMatch) {
              const spanLine = Number(spanMatch[1]);
              const s = Number(spanMatch[2]);
              const e = Number(spanMatch[3]);
              const isAdjacent = spanLine === lineNum && (wordIdx === e + 1 || wordIdx === s - 1);
              if (isAdjacent && e - s + 1 < 4) {
                const newStart = Math.min(s, wordIdx);
                const newEnd = Math.max(e, wordIdx);
                const wordTokens = tokenizeErrorLine(lineObj.text).filter((t) => t.isWord);
                const startTok = wordTokens.find((t) => t.idx === newStart);
                const endTok = wordTokens.find((t) => t.idx === newEnd);
                if (startTok && endTok) {
                  const rowId = lastErrPickRowId;
                  const rowObj = errSec.keys.find((k) => k.id === rowId);
                  readingAnswers[`${rowId}:mistake`] = lineObj.text.slice(startTok.start, endTok.end);
                  readingAnswers[`${rowId}:span`] = `${lineNum}:${newStart}:${newEnd}`;
                  if (rowObj) readingActiveQ = rowObj.num;
                  saveReadingDraft();
                  renderPreservingScroll();
                  rootEl
                    ?.querySelector<HTMLInputElement>(
                      `[data-err-field="correction"][data-err-row="${CSS.escape(rowId)}"]`
                    )
                    ?.focus({ preventScroll: true });
                  return;
                }
              }
            }
          }

          // Otherwise pick into the first empty mistake slot
          const emptySlot = errSec.keys.find((row) => !(readingAnswers[`${row.id}:mistake`] || '').trim());
          if (!emptySlot) {
            setNotice('All mistake slots are filled — clear one (×) to pick another word.', 'err');
            return;
          }
          readingAnswers[`${emptySlot.id}:line`] = String(lineNum);
          readingAnswers[`${emptySlot.id}:mistake`] = wordText;
          readingAnswers[`${emptySlot.id}:span`] = `${lineNum}:${wordIdx}:${wordIdx}`;
          lastErrPickRowId = emptySlot.id;
          readingActiveQ = emptySlot.num;
          saveReadingDraft();
          renderPreservingScroll();
          rootEl
            ?.querySelector<HTMLInputElement>(
              `[data-err-field="correction"][data-err-row="${CSS.escape(emptySlot.id)}"]`
            )
            ?.focus({ preventScroll: true });
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-err-clear-row]').forEach((clearBtn) => {
        clearBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          if (readingPhase !== 'active') return;
          const rowId = clearBtn.dataset.errClearRow;
          if (!rowId) return;
          readingAnswers[`${rowId}:line`] = '';
          readingAnswers[`${rowId}:mistake`] = '';
          readingAnswers[`${rowId}:correction`] = '';
          delete readingAnswers[`${rowId}:span`];
          if (lastErrPickRowId === rowId) lastErrPickRowId = null;
          saveReadingDraft();
          renderPreservingScroll();
        });
      });

      rootEl.querySelectorAll<HTMLElement>('[data-err-pick-row]').forEach((chip) => {
        chip.addEventListener('click', (event) => {
          if ((event.target as Element).closest('[data-err-clear-row]')) return;
          const rowId = chip.dataset.errPickRow;
          if (!rowId) return;
          lastErrPickRowId = rowId;
          rootEl
            ?.querySelector<HTMLInputElement>(
              `[data-err-field="correction"][data-err-row="${CSS.escape(rowId)}"]`
            )
            ?.focus({ preventScroll: true });
        });
      });

      // Error correction inputs (live sync without losing focus)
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
            if (field === 'mistake' || field === 'line') {
              delete readingAnswers[`${rowId}:span`];
            }
            saveReadingDraft();
            if (rootEl) {
              syncInlineExamDom(rootEl, currentTest, readingAnswers, readingFlags);
            }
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
            renderPreservingScroll();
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
          saveReadingDraft();
          renderPreservingScroll();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-gap-clear]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slotId = btn.dataset.gapClear;
          if (slotId) readingAnswers[slotId] = '';
          saveReadingDraft();
          renderPreservingScroll();
        });
      });

      // Multiple Matching quick letter selection
      rootEl.querySelectorAll<HTMLButtonElement>('[data-mm-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const raw = btn.dataset.mmPick || '';
          const [stmtId, letter] = raw.split(':');
          if (!stmtId || !letter) return;
          readingAnswers[stmtId] = readingAnswers[stmtId] === letter ? '' : letter;
          saveReadingDraft();
          const qn = Number(btn.dataset.qNum);
          if (qn) readingActiveQ = qn;
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-flag-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qid = btn.dataset.flagQ;
          if (qid) readingFlags[qid] = !readingFlags[qid];
          saveReadingDraft();
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-cross]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.cross;
          if (key) readingCrossed[key] = !readingCrossed[key];
          saveReadingDraft();
          render();
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-jump-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qn = Number(btn.dataset.jumpQ) || 1;
          const palId = btn.dataset.palId;
          const secAttr = btn.dataset.jumpSec;
          if (secAttr !== undefined && readingSectionIdx >= 0) {
            const targetSec = Number(secAttr);
            if (isSatPerQuestionExam(currentTest) && !canNavigateSatModule(targetSec)) return;
            if (!Number.isNaN(targetSec) && targetSec !== readingSectionIdx) {
              readingSectionIdx = targetSec;
              lastErrPickRowId = null;
            }
          }
          if (window.innerWidth < 1024) setReadingMobilePane('questions');
          readingActiveQ = qn;
          render();
          const findTarget = () =>
            (palId ? rootEl?.querySelector<HTMLElement>(`[data-qid="${palId.replace(/"/g, '\\"')}"]`) : null) ||
            document.getElementById(`ws-q-${qn}`);
          let targetEl = findTarget();
          if (!targetEl && readingPhase === 'submitted' && readingReviewFilter !== 'all') {
            readingReviewFilter = 'all';
            render();
            targetEl = findTarget();
          }
          targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const inlineInp = targetEl?.querySelector<HTMLInputElement>('input:not([type="radio"]):not(:disabled)');
          if (inlineInp?.type !== 'hidden') inlineInp?.focus({ preventScroll: true });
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
        restoreListeningDraft(LISTENING_TESTS[listeningTestIdx].id);
        listeningPhase = 'idle';
        listeningPauseReason = '';
        listeningPauseOfferVisible = false;
        resetListeningPlaybackState();
        listeningSavedCloud = false;
        listeningTimeLeft = LISTENING_TESTS[listeningTestIdx].durationSec;
        render();
      });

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
          listeningActiveQ = qn;
          rootEl?.querySelectorAll<HTMLElement>('[data-listen-jump-q]').forEach((tile) => {
            tile.classList.toggle('is-current', Number(tile.dataset.listenJumpQ) === qn);
          });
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
          inp?.focus({ preventScroll: true });
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-listen-flag], [data-listen-cross]').forEach((button) => {
        button.addEventListener('click', () => {
          const flag = button.dataset.listenFlag;
          const cross = button.dataset.listenCross;
          if (flag) {
            const value = listeningFlags[flag] = !listeningFlags[flag];
            if (!button.classList.contains('tn-q-badge')) {
              button.textContent = value ? 'Flagged' : 'Flag';
            } else {
              button.classList.toggle('is-flagged', value);
            }
            button.setAttribute('aria-pressed', String(value));
            rootEl?.querySelector(`[data-listen-pal-id="${CSS.escape(flag)}"]`)?.classList.toggle('is-flagged', value);
          }
          if (cross && listeningPhase === 'active') {
            const value = listeningCrossed[cross] = !listeningCrossed[cross];
            button.setAttribute('aria-pressed', String(value));
            button.closest('.ws-opt-row, .tn-opt-row')?.classList.toggle('is-crossed', value);
          }
          saveListeningDraft(currentListenTest.id);
        });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-tn-mcq]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (listeningPhase !== 'active') return;
          const qid = btn.dataset.tnMcq;
          const val = btn.dataset.tnVal || '';
          if (!qid) return;
          listeningAnswers[qid] = listeningAnswers[qid] === val ? '' : val;
          saveListeningDraft(currentListenTest.id);
          render();
        });
      });

      bindListeningMatchControls(rootEl, () => listeningPhase === 'active', (qid, value, questionNum, restoreFocus) => {
        listeningAnswers[qid] = value;
        listeningActiveQ = questionNum || listeningActiveQ;
        saveListeningDraft(currentListenTest.id);
        render();
        if (restoreFocus) rootEl?.querySelector<HTMLSelectElement>(`[data-listen-match="${CSS.escape(qid)}"]`)?.focus({ preventScroll: true });
      });

      rootEl.querySelectorAll<HTMLButtonElement>('[data-tn-two]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (listeningPhase !== 'active') return;
          const ids = (btn.dataset.tnTwo || '').split(',').filter(Boolean);
          const val = btn.dataset.tnVal || '';
          if (ids.length !== 2 || !val) return;
          const [id1, id2] = ids;
          let pair = [listeningAnswers[id1] || '', listeningAnswers[id2] || ''].filter(Boolean);
          if (pair.includes(val)) pair = pair.filter((x) => x !== val);
          else if (pair.length < 2) pair.push(val);
          else pair = [pair[1], val];
          listeningAnswers[id1] = pair[0] || '';
          listeningAnswers[id2] = pair[1] || '';
          saveListeningDraft(currentListenTest.id);
          render();
        });
      });
      rootEl.querySelectorAll<HTMLButtonElement>('[data-listen-locate]').forEach((button) => {
        button.addEventListener('click', () => {
          const row = rootEl?.querySelector(`[data-listen-cue="${Number(button.dataset.listenLocate)}"]`);
          row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      });
      rootEl.querySelectorAll<HTMLButtonElement>('[data-dock-step], [data-listen-next-wrong]').forEach((button) => {
        button.addEventListener('click', () => {
          const tiles = Array.from(rootEl?.querySelectorAll<HTMLButtonElement>('[data-listen-jump-q]') ?? []);
          const current = tiles.findIndex((tile) => Number(tile.dataset.listenJumpQ) === listeningActiveQ);
          if (button.hasAttribute('data-listen-next-wrong')) {
            [...tiles.slice(current + 1), ...tiles.slice(0, current + 1)].find((tile) => tile.classList.contains('is-wrong'))?.click();
          } else {
            const next = current < 0 ? 0 : Math.max(0, Math.min(tiles.length - 1, current + Number(button.dataset.dockStep)));
            tiles[next]?.click();
          }
        });
      });
      rootEl.querySelector('[data-dock-submit]')?.addEventListener('click', () => void submitListeningExam(false));

      rootEl.querySelectorAll<HTMLInputElement>('[data-lq]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const qid = inp.dataset.lq;
          if (qid && listeningPhase !== 'submitted') {
            listeningAnswers[qid] = inp.value;
            saveListeningDraft(currentListenTest.id);
          }
          const hadDupWarn = Boolean(rootEl?.querySelector('.ws-dup-warn'));
          const nextGrade = gradeListening(currentListenTest);
          if (hadDupWarn || nextGrade.duplicates.size > 0) {
            render();
          } else if (rootEl) {
            syncListeningCountsDom(rootEl, currentListenTest, listeningAnswers);
          }
        });
      });

      rootEl.querySelectorAll<HTMLInputElement>('[data-lq-text]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const qid = inp.dataset.lqText;
          if (qid && listeningPhase !== 'submitted') {
            listeningAnswers[qid] = inp.value;
            saveListeningDraft(currentListenTest.id);
          }
          if (rootEl) syncListeningCountsDom(rootEl, currentListenTest, listeningAnswers);
        });
      });

      const resetListening = () => {
        clearDraft('l', currentListenTest.id);
        stopSectionTimer('listening');
        stopListeningPlayback();
        listeningSectionIdx = 0;
        restoreListeningDraft(LISTENING_TESTS[listeningTestIdx].id);
        listeningPhase = 'idle';
        listeningPauseReason = '';
        listeningPauseOfferVisible = false;
        resetListeningPlaybackState();
        listeningSavedCloud = false;
        listeningTimeLeft = LISTENING_TESTS[listeningTestIdx].durationSec;
        render();
      };
      rootEl.querySelector('#ws-listen-reset-btn')?.addEventListener('click', resetListening);
      rootEl.querySelector('#ws-listen-retry-btn')?.addEventListener('click', resetListening);
      rootEl.querySelectorAll<HTMLButtonElement>('[data-listen-rate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          listeningRate = Number(btn.dataset.listenRate);
          if (listeningAudioEl) listeningAudioEl.playbackRate = listeningRate;
          rootEl?.querySelectorAll<HTMLButtonElement>('[data-listen-rate]').forEach((speedBtn) => {
            const active = speedBtn === btn;
            speedBtn.classList.toggle('is-active', active);
            speedBtn.setAttribute('aria-pressed', String(active));
          });
        });
      });
      rootEl.querySelector('[data-listen-mode-toggle]')?.addEventListener('click', () => {
        listeningMode = listeningMode === 'exam' ? 'practice' : 'exam';
        render();
        rootEl?.querySelector<HTMLButtonElement>('[data-listen-mode-toggle]')?.focus();
      });
      const seekBar = rootEl.querySelector<HTMLElement>('.ws-audio-bar.is-seekable');
      seekBar?.addEventListener('click', (event) => {
        const bounds = seekBar.getBoundingClientRect();
        if (bounds.width > 0) seekListening((event.clientX - bounds.left) / bounds.width, false);
      });
      seekBar?.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        seekListening(event.key === 'ArrowLeft' ? -5 : 5, true);
      });
      rootEl.querySelectorAll<HTMLButtonElement>('[data-listen-skip]').forEach((button) => {
        button.addEventListener('click', () => seekListening(Number(button.dataset.listenSkip), true));
      });
      rootEl.querySelector('#ws-listen-toggle')?.addEventListener('click', toggleListeningPlayback);
      rootEl.querySelector('#ws-listen-play-btn')?.addEventListener('click', () => {
        const resumeSec = listeningMode === 'practice' || listeningPhase === 'submitted' ? listeningAudioResumeSec : 0;
        listeningAudioCurrentSec = resumeSec;
        listeningAudioResumeSec = 0;
        startListeningPlayback(false, resumeSec);
      });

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
        restoreWritingDrafts(nextP, allPrompts);
        writingPhase = 'idle';
        writingPauseReason = '';
        writingPauseOfferVisible = false;
        writingInactivitySec = 0;
        writingResult = writingResultsById[nextP.id] || null;
        transformEval = transformEvalsById[nextP.id] || null;
        writingSavedCloud = false;
        render();
      });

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
          if (targetId !== writingPromptId) {
            const target = allPrompts.find((prompt) => prompt.id === targetId);
            if (!target) return;
            writingPromptId = target.id;
            if (writingPhase === 'idle' || writingPhase === 'submitted') {
              writingTimeLeft = target.durationSec;
            }
            if (writingPhase === 'paused') writingPauseReason = '';
          }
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
        const { units, packPrompts } = buildWritingUnitDescriptors(current, allPrompts);
        packPrompts.forEach((prompt) => clearDraft('w', prompt.id));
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
          saveWritingDraft(groupKey);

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
        clearDraft('w', current.id);
        restoreWritingDrafts(WRITING_PROMPTS[0], allPrompts);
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
          saveWritingDraft(storageKey);
          const w = editor.value.trim() ? editor.value.trim().split(/\s+/).filter(Boolean).length : 0;
          const p = editor.value.trim() ? editor.value.trim().split(/\n\s*\n/).filter((x) => x.trim()).length : 0;
          const meter = editor.parentElement?.querySelector('.ws-word-meter');
          const fill = meter?.querySelector<HTMLElement>('.ws-word-meter-fill');
          meter?.setAttribute('aria-valuenow', String(Math.min(w, minW)));
          if (fill) {
            fill.classList.toggle('is-met', w >= minW);
            fill.style.width = `${Math.min(100, 100 * w / minW)}%`;
          }
          const statsEl = rootEl?.querySelector<HTMLElement>(`[data-writing-stats-key="${storageKey}"]`);
          if (statsEl) {
            statsEl.innerHTML = `<strong style="color:${w >= minW ? 'var(--mint)' : 'var(--ink)'}">${w} / ${minW}+ words</strong> · ${p} paragraph${p === 1 ? '' : 's'}`;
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

      rootEl.querySelectorAll('[data-retry-ai-writing]').forEach((button) => {
        button.addEventListener('click', () => void submitWritingExam(false, true));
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
        examiner3d?.setConfusion(0, { source: 'absence' });
        if (speakingCheckInBusy) {
          speakingCheckInBusy = false;
          speakingEngine.stopExaminerPlayback();
          examiner3d?.setAudioLevels(0, 0);
          examiner3d?.setMood('listening');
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
        const token = speakingRunToken;
        void launchPart2SpeechAfterPrep(speakingTurnIdx, token);
      });

      rootEl.querySelector('#ws-speak-mute-btn')?.addEventListener('click', () => {
        if (!activeStageRecorder || speakingPaused) return;
        speakingMicMuted = !speakingMicMuted;
        activeStageRecorder.setMuted(speakingMicMuted);
        if (speakingMicMuted) {
          liveReactionMonitor.setActive(false);
          liveReactionMonitor.resetWindow();
          examiner3d?.clearConfusion();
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
        const token = speakingRunToken;
        void completeActiveStageAndTransition(token);
      });

      rootEl.querySelector('#ws-speak-continue-now-btn')?.addEventListener('click', () => {
        if (speakingPhase !== 'stage_clear' || speakingPaused) return;
        stopSpeakingClock(true);
        const token = speakingRunToken;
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
      rootEl.querySelector<HTMLSelectElement>('#ws-progress-hsg')?.addEventListener('change', (event) => {
        const value = (event.currentTarget as HTMLSelectElement).value;
        progressFocusExam = 'hsg';
        progressVariant = value;
        progressShowAllExams = false;
        progressHistoryLimit = PROGRESS_HISTORY_PAGE_SIZE;
        setStoredFocusExam('hsg');
        render();
        rootEl?.querySelector<HTMLButtonElement>('#ws-progress-hsg + .ieafl-dd button')?.focus({ preventScroll: true });
      });
      rootEl.querySelectorAll<HTMLButtonElement>('[data-progress-exam]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const eid = btn.dataset.progressExam;
          if (isValidExamId(eid)) {
            progressFocusExam = eid;
            progressVariant = 'all';
            progressShowAllExams = false;
            progressHistoryLimit = PROGRESS_HISTORY_PAGE_SIZE;
            setStoredFocusExam(eid);
            render();
          }
        });
      });

      rootEl.querySelector('#ws-progress-toggle-all')?.addEventListener('click', () => {
        progressShowAllExams = !progressShowAllExams;
        progressHistoryLimit = PROGRESS_HISTORY_PAGE_SIZE;
        render();
      });

      rootEl.querySelector('#ws-progress-load-more')?.addEventListener('click', () => {
        progressHistoryLimit += PROGRESS_HISTORY_PAGE_SIZE;
        render();
      });

      rootEl.querySelector('#ws-progress-show-less')?.addEventListener('click', () => {
        progressHistoryLimit = PROGRESS_HISTORY_PAGE_SIZE;
        render();
      });

      const currentFc = progressTrack(
        progressFocusExam,
        progressVariant,
        snap,
        snap.profile?.completedRoadmapSteps.length ?? 0
      ).fc;
      const persistExamGoal = async (nextTarget: number, nextDate: string, noticeMsg: string) => {
        if (!snap.user) return;
        const displayName = snap.profile?.displayName || snap.user.displayName || 'Learner';
        try {
          const savedGoal = saveExamGoalLocal(progressFocusExam, nextTarget, nextDate);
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
          setNotice(noticeMsg, 'ok');
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Failed to update goal.', 'err');
        } finally {
          render();
        }
      };

      bindExamCalendar(rootEl, {
        initialDate: currentFc.examDate,
        onApply: (examDate) => {
          const cfg = EXAM_CONFIGS[progressFocusExam];
          return persistExamGoal(currentFc.target, examDate, `Saved ${cfg.short} exam date ${examDate}.`);
        },
      });

      const carousel = rootEl.querySelector<HTMLElement>('[data-goal-carousel]');
      if (carousel) {
        const opts = currentFc.config.targetOptions;
        const prevBtn = carousel.querySelector<HTMLButtonElement>('[data-goal-step="-1"]');
        const nextBtn = carousel.querySelector<HTMLButtonElement>('[data-goal-step="1"]');
        const currEl = carousel.querySelector<HTMLElement>('[data-goal-current]');
        let idx = opts.findIndex((opt) => Math.abs(opt - currentFc.target) < 0.01);
        if (idx === -1) {
          idx = opts.reduce((best, opt, i) =>
            Math.abs(opt - currentFc.target) < Math.abs(opts[best] - currentFc.target) ? i : best, 0);
        }
        let saveTimer: number | null = null;
        let wheelCooldown = 0;
        let pointerStartY: number | null = null;

        const paintCarousel = (nextIdx: number) => {
          idx = Math.max(0, Math.min(opts.length - 1, nextIdx));
          const prev = idx > 0 ? opts[idx - 1] : null;
          const curr = opts[idx];
          const next = idx < opts.length - 1 ? opts[idx + 1] : null;
          if (prevBtn) {
            prevBtn.textContent = prev !== null ? formatGoalCarouselValue(prev) : '';
            prevBtn.disabled = prev === null;
          }
          if (currEl) currEl.textContent = formatGoalCarouselValue(curr);
          if (nextBtn) {
            nextBtn.textContent = next !== null ? formatGoalCarouselValue(next) : '';
            nextBtn.disabled = next === null;
          }
          carousel.setAttribute('aria-valuenow', String(curr));
          carousel.setAttribute('aria-valuetext', currentFc.config.formatScore(curr));
          saveExamGoalLocal(progressFocusExam, curr, currentFc.examDate);
          if (saveTimer !== null) window.clearTimeout(saveTimer);
          saveTimer = window.setTimeout(() => {
            saveTimer = null;
            const cfg = EXAM_CONFIGS[progressFocusExam];
            void persistExamGoal(curr, currentFc.examDate, `Saved ${cfg.short} goal ${cfg.formatScore(curr)}.`);
          }, 320);
        };

        prevBtn?.addEventListener('click', () => {
          if (idx > 0) paintCarousel(idx - 1);
        });
        nextBtn?.addEventListener('click', () => {
          if (idx < opts.length - 1) paintCarousel(idx + 1);
        });
        carousel.addEventListener('wheel', (e) => {
          e.preventDefault();
          const now = Date.now();
          if (now - wheelCooldown < 90 || Math.abs(e.deltaY) < 4) return;
          wheelCooldown = now;
          const delta = e.deltaY > 0 ? 1 : -1;
          const targetIdx = idx + delta;
          if (targetIdx >= 0 && targetIdx < opts.length) paintCarousel(targetIdx);
        }, { passive: false });
        carousel.addEventListener('pointerdown', (e) => {
          pointerStartY = e.clientY;
        });
        carousel.addEventListener('pointermove', (e) => {
          if (pointerStartY === null) return;
          const dy = e.clientY - pointerStartY;
          if (Math.abs(dy) >= 22) {
            pointerStartY = e.clientY;
            const delta = dy < 0 ? 1 : -1;
            const targetIdx = idx + delta;
            if (targetIdx >= 0 && targetIdx < opts.length) paintCarousel(targetIdx);
          }
        });
        const clearPointer = () => { pointerStartY = null; };
        carousel.addEventListener('pointerup', clearPointer);
        carousel.addEventListener('pointercancel', clearPointer);
        carousel.addEventListener('pointerleave', clearPointer);
        carousel.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
            e.preventDefault();
            if (idx > 0) paintCarousel(idx - 1);
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
            e.preventDefault();
            if (idx < opts.length - 1) paintCarousel(idx + 1);
          } else if (e.key === 'Home') {
            e.preventDefault();
            paintCarousel(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            paintCarousel(opts.length - 1);
          }
        });
      }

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

  }

  function onExplainWhyClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>('[data-explain-why]');
    if (!btn || !rootEl) return;
    const qid = btn.dataset.explainWhy || '';
    const qNum = btn.dataset.explainNum || '';
    const correctAnswer = btn.dataset.explainKey || '';
    const userAnswer = btn.dataset.explainUser || '';
    const prompt = btn.dataset.explainPrompt || '';
    const rawOpts = btn.dataset.explainOpts || '';
    const options = rawOpts ? rawOpts.split(' || ').filter(Boolean) : [];
    const outEl =
      (btn.nextElementSibling?.matches(`[data-explain-out="${CSS.escape(qid)}"]`)
        ? (btn.nextElementSibling as HTMLElement)
        : null) ||
      rootEl.querySelector<HTMLElement>(`[data-explain-out="${CSS.escape(qid)}"]`);
    if (!outEl) return;

    const isListening = activeTab === 'listening';
    const activeTest = isListening
      ? LISTENING_TESTS[listeningTestIdx] || LISTENING_TESTS[0]
      : READING_TESTS[readingTestIdx] || READING_TESTS[0];
    const testId = activeTest?.id || activeTab;
    const cacheKey = `${testId}:${qid}:${userAnswer}`;
    const cached = explainWhyCache.get(cacheKey);
    if (cached) {
      outEl.innerHTML = escHtml(cached).replace(/\r?\n/g, '<br>');
      outEl.hidden = !outEl.hidden;
      return;
    }

    if (btn.dataset.explainBusy === '1') return;
    btn.dataset.explainBusy = '1';
    btn.disabled = true;
    outEl.hidden = false;
    outEl.textContent = 'Explaining…';

    const passageEl = rootEl.querySelector<HTMLElement>('.ws-passage-body, .ws-prose-flow');
    const passageExcerpt = (passageEl?.textContent || '').trim().slice(0, 2500);
    const sectionTitle =
      rootEl.querySelector<HTMLElement>('.ws-tpl-head h3')?.textContent?.trim() || '';

    void fetch('/api/gemini/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        examTitle: activeTest?.title || '',
        sectionTitle,
        qNum,
        prompt,
        userAnswer,
        correctAnswer,
        options,
        passageExcerpt,
      }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          explanation?: string;
          error?: string;
        };
        if (!res.ok || !data.explanation) {
          throw new Error(data.error || 'Unable to generate explanation right now.');
        }
        explainWhyCache.set(cacheKey, data.explanation);
        outEl.innerHTML = escHtml(data.explanation).replace(/\r?\n/g, '<br>');
      })
      .catch((err: unknown) => {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Explanation service is unavailable right now.';
        outEl.innerHTML = escHtml(msg);
      })
      .finally(() => {
        delete btn.dataset.explainBusy;
        btn.disabled = false;
      });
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

  function onExamToolsOutsideClick(event: MouseEvent): void {
    if (!examToolsOpen || (event.target instanceof Element && event.target.closest('.ws-tools-anchor'))) return;
    setExamToolsOpen(false);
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
      closeCatalogModal();
      return;
    }
    if (e.key === 'Escape' && examToolsOpen) {
      e.preventDefault();
      setExamToolsOpen(false);
      rootEl.querySelector<HTMLButtonElement>('[data-exam-tools-toggle]')?.focus({ preventScroll: true });
      return;
    }
    const hlPopover = rootEl.querySelector<HTMLElement>('.ws-hl-popover');
    if (e.key === 'Escape' && hlPopover && !hlPopover.hidden) {
      hlPopover.hidden = true;
      return;
    }
    if (activeTab === 'listening' && e.code === 'Space' && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey &&
        !selectedModalExamId && canControlListening() &&
        !(e.target instanceof Element && e.target.closest('input, textarea, select, button, a, [contenteditable]'))) {
      e.preventDefault();
      toggleListeningPlayback();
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
        } else if (readingSectionIdx < modSecs.length - 1 && canNavigateSatModule(readingSectionIdx + 1)) {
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
        } else if (readingSectionIdx > 0 && canNavigateSatModule(readingSectionIdx - 1)) {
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
    const color = (e as CustomEvent<HighlightColor>).detail;
    if (color === 'yellow' || color === 'pink' || color === 'mint' || color === 'blue') {
      readingHighlightColor = color;
    }
  }

  function onExternalHighlightRange(e: Event): void {
    if (activeTab !== 'reading') return;
    if (!activeViewHasHighlighter(READING_TESTS[readingTestIdx], readingSectionIdx)) return;
    const detail = (e as CustomEvent<{ range?: Range; color?: HighlightColor }>).detail;
    if (!detail?.range) return;
    const color: HighlightColor =
      detail.color === 'mint' || detail.color === 'pink' || detail.color === 'blue' ? detail.color : 'yellow';
    if (applyReadingHighlight(detail.range, color)) {
      e.preventDefault();
    }
  }

  function onExternalHighlightRemove(e: Event): void {
    if (activeTab !== 'reading') return;
    const detail = (e as CustomEvent<{ index?: number }>).detail;
    const idx = detail?.index;
    if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0 || idx >= readingHighlights.length) return;
    readingHighlights.splice(idx, 1);
    const popover = rootEl?.querySelector<HTMLElement>('.ws-hl-popover');
    if (popover) popover.hidden = true;
    saveReadingHighlights();
    e.preventDefault();
  }

  function onExternalHighlightRecolor(e: Event): void {
    if (activeTab !== 'reading') return;
    const detail = (e as CustomEvent<{ index?: number; color?: HighlightColor }>).detail;
    const idx = detail?.index;
    const color = detail?.color;
    if (
      typeof idx !== 'number' ||
      !Number.isInteger(idx) ||
      idx < 0 ||
      idx >= readingHighlights.length ||
      !(color === 'yellow' || color === 'mint' || color === 'blue' || color === 'pink')
    ) {
      return;
    }
    readingHighlights[idx].color = color;
    saveReadingHighlights();
    e.preventDefault();
  }

  function onAiTestLockChange(): void {
    if (rootEl) render();
  }

  return {
    async mount(container: HTMLElement, initialTab?: string, opts?: WorkspaceMountOptions) {
      const version = ++workspaceMountVersion;
      const examSlug = opts?.exam?.trim().toLowerCase();
      const rawRouteExam = examSlug === 'hsgqg' ? 'nec' : examSlug;
      const normalizedRouteExam = normalizeExamId(rawRouteExam);
      let readingIdx = -1;
      let listeningIdx = -1;
      let writingMatch: WritingPrompt | undefined;
      if (opts && (opts.test || normalizedRouteExam || opts.section)) {
        if (initialTab === 'reading') {
          readingIdx = findRouteTestIndex(READING_TESTS, opts.test, (test) =>
            Boolean(normalizedRouteExam && test.examId === normalizedRouteExam && (!opts.section || test.sectionKey === opts.section)));
        } else if (initialTab === 'listening') {
          listeningIdx = findRouteTestIndex(LISTENING_TESTS, opts.test, (test) => test.examId === normalizedRouteExam);
        } else if (initialTab === 'writing') {
          const prompts = getAllWritingPrompts(getCloud());
          writingMatch = prompts.find(prompt => prompt.id === opts.test) ??
            prompts.find(prompt => prompt.examId === normalizedRouteExam);
        }
      }
      const testId = READING_TESTS[readingIdx]?.id || LISTENING_TESTS[listeningIdx]?.id || writingMatch?.id;
      const pending = testId && loadPracticeTest(testId);
      if (pending) await pending;
      if (version !== workspaceMountVersion) return;
      rootEl = container;
      examToolsOpen = false;
      const validTabs: WorkspaceTab[] = ['catalog', 'reading', 'listening', 'writing', 'speaking', 'progress'];
      if (initialTab && validTabs.includes(initialTab as WorkspaceTab)) {
        activeTab = initialTab as WorkspaceTab;
      } else {
        activeTab = 'catalog';
      }
      selectedModalExamId = null;
      showFullSummary = false;
      if (activeTab === 'catalog') statusNotice = '';
      if (activeTab === 'reading' || activeTab === 'listening' || activeTab === 'writing' || activeTab === 'speaking') {
        if (runnerMode !== 'full') {
          runnerMode = 'standalone';
          activeCatalogExamId = null;
        }
      }

      // Sync exam focus & auto-select matching exam/section test when deep-linked from Profile or Progress
      if (activeTab === 'progress') {
        progressVariant = opts?.variant ?? rawRouteExam ?? 'all';
        progressShowAllExams = false;
      }
      if (normalizedRouteExam) {
        progressFocusExam = normalizedRouteExam;
        setStoredFocusExam(normalizedRouteExam);
        if (activeTab === 'catalog') {
          if (catalogFilter.examId !== normalizedRouteExam) catalogVisibleLimit = 12;
          const nextBranch: ExamBranchFilter =
            rawRouteExam === 'thcs' || rawRouteExam === 'hsg_thcs' || rawRouteExam === 'hsg-thcs'
              ? 'thcs'
              : rawRouteExam === 'nec' || rawRouteExam === 'dhbb' || rawRouteExam === 'dtqg'
                ? 'thpt'
                : normalizedRouteExam === 'hsg'
                  ? catalogFilter.branch ?? 'all'
                  : 'all';
          const nextTier: ExamTierFilter =
            rawRouteExam === 'nec'
              ? 'nec'
              : rawRouteExam === 'dhbb'
                ? 'dhbb'
                : rawRouteExam === 'dtqg'
                  ? 'dtqg'
                  : normalizedRouteExam === 'hsg'
                    ? catalogFilter.tier ?? 'all'
                    : 'all';
          catalogFilter = {
            ...catalogFilter,
            examId: normalizedRouteExam,
            branch: nextBranch,
            tier: nextTier,
          };
        }
      } else {
        progressFocusExam = getStoredFocusExam();
      }

      if (opts && (opts.test || normalizedRouteExam || opts.section)) {
        if (activeTab === 'reading') {
          const idx = readingIdx;
          if (idx >= 0 && idx !== readingTestIdx) {
            stopSectionTimer('reading');
            readingTestIdx = idx;
            readingSectionIdx = 0;
            lastErrPickRowId = null;
            satQuestionIdx = 0;
            satModule2Unlocked = false;
            readingMobilePane = 'passage';
            mobilePaneScroll = { passage: 0, questions: 0 };
            satNavOpen = false;
            satRefSheetOpen = false;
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
          const idx = listeningIdx;
          if (idx >= 0 && idx !== listeningTestIdx) {
            stopSectionTimer('listening');
            stopListeningPlayback();
            listeningTestIdx = idx;
            listeningSectionIdx = 0;
            listeningPhase = 'idle';
            listeningPauseReason = '';
            listeningPauseOfferVisible = false;
            resetListeningPlaybackState();
            listeningSavedCloud = false;
            listeningTimeLeft = LISTENING_TESTS[idx].durationSec;
          }
        } else if (activeTab === 'writing') {
          const match = writingMatch;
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
          // National and provincial papers share examId 'hsg' but use different speaking rooms.
          const idx = findRouteTestIndex(SPEAKING_TESTS, opts.test, (test) =>
            rawRouteExam === 'nec' ? test.examMode === 'nec' : test.examId === normalizedRouteExam);
          if (idx >= 0 && idx !== speakingTestIdx) {
            speakingTestIdx = idx;
            resetSpeakingExamState(false);
          }
        }
      }

      loadedDraftUid = null;

      rootEl.addEventListener('click', onExplainWhyClick);
      rootEl.addEventListener('pointerdown', onSectionUserActivity);
      rootEl.addEventListener('keydown', onSectionUserActivity);
      rootEl.addEventListener('input', onSectionUserActivity);
      rootEl.addEventListener('change', onSectionUserActivity);
      rootEl.addEventListener('scroll', onSectionUserActivity, true);
      document.addEventListener('click', onExamToolsOutsideClick, true);
      window.addEventListener('keydown', onGlobalKeyDown);
      window.addEventListener('pagehide', flushPendingDrafts);
      window.addEventListener(EXAMINER_SETTINGS_EVENT, onExaminerSettingsUpdated);
      window.addEventListener('ieafl:hl-color', onHighlightColorChange);
      window.addEventListener('ieafl:hl-range', onExternalHighlightRange);
      window.addEventListener('ieafl:hl-remove', onExternalHighlightRemove);
      window.addEventListener('ieafl:hl-recolor', onExternalHighlightRecolor);
      window.addEventListener('ieafl:ai-test-lock-change', onAiTestLockChange);
      render();
    },
    unmount() {
      workspaceMountVersion++;
      catalogLaunchVersion++;
      removeNoticeToast(true);
      restoreHeaderNav();
      closeAllIeaflDropdowns(false);
      document.documentElement.classList.remove('ws-modal-open', 'ws-practice-hide-agent');
      if (rootEl) {
        rootEl.removeEventListener('click', onExplainWhyClick);
        rootEl.removeEventListener('pointerdown', onSectionUserActivity);
        rootEl.removeEventListener('keydown', onSectionUserActivity);
        rootEl.removeEventListener('input', onSectionUserActivity);
        rootEl.removeEventListener('change', onSectionUserActivity);
        rootEl.removeEventListener('scroll', onSectionUserActivity, true);
      }
      document.removeEventListener('click', onExamToolsOutsideClick, true);
      window.removeEventListener('keydown', onGlobalKeyDown);
      window.removeEventListener('pagehide', flushPendingDrafts);
      window.removeEventListener(EXAMINER_SETTINGS_EVENT, onExaminerSettingsUpdated);
      window.removeEventListener('ieafl:hl-color', onHighlightColorChange);
      window.removeEventListener('ieafl:hl-range', onExternalHighlightRange);
      window.removeEventListener('ieafl:hl-remove', onExternalHighlightRemove);
      window.removeEventListener('ieafl:hl-recolor', onExternalHighlightRecolor);
      window.removeEventListener('ieafl:ai-test-lock-change', onAiTestLockChange);
      flushPendingDrafts();
      clearAllTimers();
      rootEl = null;
    },
    renderLoginScreen,
    themeSwitch,
    notifyCloudUpdate() {
      if (getCloud().user) loginError = '';
      if (rootEl) render();
    },
    getTab() {
      return activeTab;
    },
  };
}
