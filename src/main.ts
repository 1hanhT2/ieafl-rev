import type { Unsubscribe } from 'firebase/auth';
import {
  listenAuth,
  signInWithGoogle,
  signOutUser,
  checkIsAdmin,
  ensureUserProfile,
  updateUserGoals,
  deleteAttempt,
  syncRoadmapSteps,
  subscribeAttempts,
  subscribeTestBank,
  type UserProfile,
} from './firebase';
import type { createWorkspaceController, CloudSnapshot } from './workspace';
import type { progressTrack } from './progressTrack';
import { initFooterLogoShader } from './footerLogoShader';
import { initHeroLearnShader } from './heroLearnShader';
import { initCanvasEffects } from './canvasEffects';
import { initTelemetry, identifyLearner, resetLearner, captureAppError } from './telemetry';
import { enhanceIeaflSelects, closeAllIeaflDropdowns } from './ieaflSelect';
import {
  BUILTIN_AVATARS,
  EXAMINER_VOICES,
  EXAMINER_DEMEANORS,
  getExaminerSettings,
  saveExaminerSettings,
  selectBuiltInAvatarFromSettings,
  uploadCustomAvatarFromSettings,
  setCustomAvatarUrlFromSettings,
  previewExaminerVoice,
  stopVoicePreview,
  fetchSpeakingAudioBankStatus,
  triggerServerAudioPregenerate,
} from './examinerSettings';
import {
  EXAM_CONFIGS,
  EXAM_ORDER,
  classifyAttempt,
  computeExamForecast,
  getExamGoal,
  saveExamGoalLocal,
  isValidExamId,
  normalizeExamId,
} from './examScoring';

const cloudState: CloudSnapshot = {
  authReady: false,
  user: null,
  isAdmin: false,
  profile: null,
  attempts: [],
  testBank: [],
  authError: null,
};

let unsubAttempts: Unsubscribe | null = null;
let unsubTestBank: Unsubscribe | null = null;

function stopSubscriptions(): void {
  if (unsubAttempts) {
    unsubAttempts();
    unsubAttempts = null;
  }
  if (unsubTestBank) {
    unsubTestBank();
    unsubTestBank = null;
  }
}

function readLocalRoadmapSteps(): string[] {
  try {
    const raw = window.localStorage.getItem('ieafl.roadmapSteps');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function renderHeaderAuthControls(): void {
  const desktopBtn = document.getElementById('auth-btn-desktop') as HTMLButtonElement | null;
  const mobileBtn = document.getElementById('auth-btn-mobile') as HTMLButtonElement | null;

  if (desktopBtn) {
    const labelEl = desktopBtn.querySelector<HTMLElement>('.auth-user-label');
    const setDesktopLabel = (text: string): void => {
      if (labelEl) {
        labelEl.textContent = text;
      } else {
        desktopBtn.textContent = text;
      }
    };

    if (!cloudState.authReady) {
      setDesktopLabel('Auth…');
      desktopBtn.disabled = true;
      desktopBtn.removeAttribute('title');
    } else if (cloudState.user) {
      const userName = (
        cloudState.profile?.displayName ||
        cloudState.user.displayName ||
        cloudState.user.email?.split('@')[0] ||
        'Account'
      ).trim();
      setDesktopLabel(userName);
      desktopBtn.disabled = false;
      desktopBtn.title = `${userName} · Open user profile`;
      desktopBtn.setAttribute(
        'aria-label',
        `Signed in with Google as ${userName}. Open your profile and monthly band forecast.`
      );
    } else {
      setDesktopLabel('Google Sign-In');
      desktopBtn.disabled = false;
      desktopBtn.title = 'Sign in with Google';
      desktopBtn.setAttribute('aria-label', 'Google Sign-In via Firebase');
    }
  }

  if (mobileBtn) {
    if (!cloudState.authReady) {
      mobileBtn.textContent = '(Auth…)';
      mobileBtn.disabled = true;
    } else if (cloudState.user) {
      const firstName = (cloudState.profile?.displayName || cloudState.user.displayName || 'Account')
        .trim()
        .split(/\s+/)[0]
        .slice(0, 14);
      mobileBtn.textContent = `(${firstName} · Profile)`;
      mobileBtn.disabled = false;
      mobileBtn.setAttribute('aria-label', `Signed in as ${cloudState.user.email || firstName}. Open your profile and monthly band forecast.`);
    } else {
      mobileBtn.textContent = '(Google Sign-In)';
      mobileBtn.disabled = false;
      mobileBtn.setAttribute('aria-label', 'Google Sign-In via Firebase');
    }
  }
}

type WorkspaceController = ReturnType<typeof createWorkspaceController>;
let workspaceLoad: Promise<WorkspaceController> | undefined;

window.IEAFL_LOAD_WORKSPACE = () => {
  workspaceLoad ??= Promise.all([import('./workspace'), import('./progressTrack')])
    .then(([{ createWorkspaceController }, { progressTrack }]) => {
      const controller = createWorkspaceController(() => cloudState, (updatedProfile) => {
        cloudState.profile = updatedProfile;
        dispatchCloudChanged();
      });
      window.IEAFL_EXAM_SCORING = { ...examScoring, progressTrack };
      window.IEAFL_WORKSPACE = controller;
      return controller;
    }).catch((error) => {
      workspaceLoad = undefined;
      throw error;
    });
  return workspaceLoad;
};

function dispatchCloudChanged(): void {
  renderHeaderAuthControls();
  window.IEAFL_WORKSPACE?.notifyCloudUpdate(cloudState);
  window.dispatchEvent(new CustomEvent('ieafl:cloud-update', { detail: cloudState }));
}

listenAuth(async (user) => {
  stopSubscriptions();
  cloudState.user = user;
  cloudState.authError = null;
  cloudState.attempts = [];
  cloudState.testBank = [];
  cloudState.profile = null;
  cloudState.isAdmin = false;

  if (!user) {
    cloudState.authReady = true;
    resetLearner();
    dispatchCloudChanged();
    return;
  }

  identifyLearner(user.uid, { email: user.email || undefined, display_name: user.displayName || undefined });

  try {
    const [adminFlag, profile] = await Promise.all([
      checkIsAdmin(user),
      ensureUserProfile(user, readLocalRoadmapSteps()),
    ]);
    cloudState.isAdmin = adminFlag;
    cloudState.profile = profile;
    cloudState.authReady = true;

    // Mirror cloud roadmap steps into localStorage so Study Plan stays synced
    try {
      window.localStorage.setItem('ieafl.roadmapSteps', JSON.stringify(profile.completedRoadmapSteps));
    } catch {
      // ignore storage failure
    }

    dispatchCloudChanged();

    unsubAttempts = subscribeAttempts(
      user.uid,
      (attempts) => {
        cloudState.attempts = attempts;
        dispatchCloudChanged();
      },
      (err) => {
        cloudState.authError = err.message;
        dispatchCloudChanged();
      }
    );

    unsubTestBank = subscribeTestBank(
      adminFlag,
      (items) => {
        cloudState.testBank = items;
        dispatchCloudChanged();
      },
      (err) => {
        cloudState.authError = err.message;
        dispatchCloudChanged();
      }
    );
  } catch (err) {
    cloudState.authReady = true;
    captureAppError(err, { source: 'auth_sync' });
    cloudState.authError = err instanceof Error ? err.message : 'Firebase session sync failed.';
    dispatchCloudChanged();
  }
});

const AUTH_ERROR_TOAST_ID = 'auth-error-toast';
let authErrorToastTimer: number | undefined;

function getAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'The Google sign-in popup was blocked. Allow popups for this site, then try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in was cancelled before it finished. Try again whenever you are ready.';
    case 'auth/unauthorized-domain':
      return 'This site address is not authorized for Google Sign-In. Open the app from an approved domain or contact support.';
    default:
      return err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.';
  }
}

function showAuthErrorToast(message: string): void {
  let toast = document.getElementById(AUTH_ERROR_TOAST_ID) as HTMLDivElement | null;

  if (!toast) {
    const created = document.createElement('div');
    created.id = AUTH_ERROR_TOAST_ID;
    created.className = 'auth-error-toast';
    created.setAttribute('role', 'alert');
    created.setAttribute('aria-live', 'assertive');

    const msgEl = document.createElement('span');
    msgEl.className = 'auth-error-toast-msg';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'auth-error-toast-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Dismiss sign-in error');

    closeBtn.addEventListener('click', () => {
      if (authErrorToastTimer !== undefined) {
        window.clearTimeout(authErrorToastTimer);
        authErrorToastTimer = undefined;
      }
      created.remove();
    });

    created.append(msgEl, closeBtn);
    document.body.appendChild(created);
    toast = created;
  }

  const activeToast = toast;
  const activeMsg = activeToast.querySelector<HTMLElement>('.auth-error-toast-msg');
  if (activeMsg) {
    activeMsg.textContent = message;
  }

  if (authErrorToastTimer !== undefined) {
    window.clearTimeout(authErrorToastTimer);
  }
  authErrorToastTimer = window.setTimeout(() => {
    activeToast.remove();
    authErrorToastTimer = undefined;
  }, 9000);
}

async function handleHeaderAuthClick(source: 'header_desktop' | 'header_mobile'): Promise<void> {
  if (!cloudState.authReady) return;
  try {
    if (cloudState.user) {
      window.location.hash = '#/profile';
    } else {
      const loginButton = document.getElementById('ws-gate-google-btn');
      if (loginButton) {
        loginButton.click();
        return;
      }
      await signInWithGoogle(source);
      window.location.hash = '#/profile';
    }
  } catch (err) {
    cloudState.authError = err instanceof Error ? err.message : 'Google Sign-In error.';
    dispatchCloudChanged();
    showAuthErrorToast(getAuthErrorMessage(err));
  }
}

document.getElementById('auth-btn-desktop')?.addEventListener('click', () => void handleHeaderAuthClick('header_desktop'));
document.getElementById('auth-btn-mobile')?.addEventListener('click', () => void handleHeaderAuthClick('header_mobile'));

declare global {
  interface Window {
    IEAFL_CLOUD?: {
      getState: () => CloudSnapshot;
      signInWithGoogle: typeof signInWithGoogle;
      signOut: typeof signOutUser;
      syncRoadmapSteps: (steps: string[]) => Promise<void>;
      updateUserGoals: (targetBand: number, examDate: string, displayName?: string) => Promise<void>;
      deleteAttempt: (attemptId: string) => Promise<void>;
    };
    IEAFL_WORKSPACE?: WorkspaceController;
    IEAFL_LOAD_WORKSPACE?: () => Promise<WorkspaceController>;
    IEAFL_EXAMINER_SETTINGS?: {
      BUILTIN_AVATARS: typeof BUILTIN_AVATARS;
      EXAMINER_VOICES: typeof EXAMINER_VOICES;
      EXAMINER_DEMEANORS: typeof EXAMINER_DEMEANORS;
      get: typeof getExaminerSettings;
      save: typeof saveExaminerSettings;
      selectBuiltInAvatar: typeof selectBuiltInAvatarFromSettings;
      uploadCustomAvatar: typeof uploadCustomAvatarFromSettings;
      setCustomAvatarUrl: typeof setCustomAvatarUrlFromSettings;
      previewVoice: typeof previewExaminerVoice;
      stopVoicePreview: typeof stopVoicePreview;
      getAudioBankStatus: typeof fetchSpeakingAudioBankStatus;
      pregenerateAudioBank: typeof triggerServerAudioPregenerate;
    };
    IEAFL_EXAM_SCORING?: {
      progressTrack: typeof progressTrack;
      EXAM_CONFIGS: typeof EXAM_CONFIGS;
      EXAM_ORDER: typeof EXAM_ORDER;
      classifyAttempt: typeof classifyAttempt;
      computeExamForecast: typeof computeExamForecast;
      getExamGoal: typeof getExamGoal;
      saveExamGoalLocal: typeof saveExamGoalLocal;
      isValidExamId: typeof isValidExamId;
      normalizeExamId: typeof normalizeExamId;
    };
  }
}

const examScoring = {
  EXAM_CONFIGS,
  EXAM_ORDER,
  classifyAttempt,
  computeExamForecast,
  getExamGoal,
  saveExamGoalLocal,
  isValidExamId,
  normalizeExamId,
};

window.IEAFL_EXAMINER_SETTINGS = {
  BUILTIN_AVATARS,
  EXAMINER_VOICES,
  EXAMINER_DEMEANORS,
  get: getExaminerSettings,
  save: saveExaminerSettings,
  selectBuiltInAvatar: selectBuiltInAvatarFromSettings,
  uploadCustomAvatar: uploadCustomAvatarFromSettings,
  setCustomAvatarUrl: setCustomAvatarUrlFromSettings,
  previewVoice: previewExaminerVoice,
  stopVoicePreview,
  getAudioBankStatus: fetchSpeakingAudioBankStatus,
  pregenerateAudioBank: triggerServerAudioPregenerate,
};

window.IEAFL_CLOUD = {
  getState: () => cloudState,
  signInWithGoogle,
  signOut: signOutUser,
  async syncRoadmapSteps(steps: string[]) {
    if (!cloudState.user) return;
    await syncRoadmapSteps(cloudState.user.uid, steps);
    if (cloudState.profile) {
      cloudState.profile = { ...cloudState.profile, completedRoadmapSteps: [...steps].slice(0, 24) };
      dispatchCloudChanged();
    }
  },
  async updateUserGoals(targetBand: number, examDate: string, displayName?: string) {
    if (!cloudState.user) return;
    const resolvedName =
      (displayName && displayName.trim()) ||
      cloudState.profile?.displayName ||
      cloudState.user.displayName ||
      'Learner';
    await updateUserGoals(cloudState.user.uid, {
      targetBand,
      examDate,
      displayName: resolvedName,
    });
    if (cloudState.profile) {
      cloudState.profile = {
        ...cloudState.profile,
        displayName: resolvedName,
        targetBand,
        examDate,
      };
      dispatchCloudChanged();
    }
  },
  async deleteAttempt(attemptId: string) {
    if (!cloudState.user) return;
    await deleteAttempt(cloudState.user.uid, attemptId);
  },
};

// Notify inline SPA if workspace is already mounted on load
dispatchCloudChanged();

// Load the Study Agent on the first deliberate action rather than on every page visit.
const agentLauncher = document.getElementById('ieafl-agent-launcher') as HTMLButtonElement;
let agentLoad: Promise<void> | undefined;
function loadStudyAgent() {
  agentLoad ??= import('./studyAgent').then(({ initStudyAgent }) => {
    initStudyAgent();
    agentLauncher.remove();
  }).catch((err) => {
    agentLoad = undefined;
    agentLauncher.textContent = '↻';
    agentLauncher.setAttribute('aria-label', 'Retry opening AIEFL');
    agentLauncher.disabled = false;
    throw err;
  });
  return agentLoad;
}
agentLauncher.addEventListener('click', () => {
  agentLauncher.disabled = true;
  agentLauncher.textContent = '…';
  agentLauncher.setAttribute('aria-label', 'Loading AIEFL');
  void loadStudyAgent().then(() => document.getElementById('ieafl-agent-fab')?.click(), () => {});
});
function activateAgentForSelection(event: MouseEvent) {
  if (document.documentElement.classList.contains('ws-practice-hide-agent')) return;
  if (document.getElementById('ieafl-agent-root') || !(event.target instanceof Element)) return;
  if (!window.getSelection()?.toString().trim() && !event.target.closest('mark')) return;
  const target = event.target;
  if (event.type === 'contextmenu') event.preventDefault();
  void loadStudyAgent().then(() => {
    if (target.isConnected) target.dispatchEvent(new MouseEvent(event.type, {
      bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY,
      button: event.button,
    }));
  }, () => {});
}
document.addEventListener('mouseup', activateAgentForSelection);
document.addEventListener('contextmenu', activateAgentForSelection);

// Optional PostHog analytics + Sentry error monitoring (inert without env keys)
initTelemetry();

// Mount WebGL GLSL Pac-Man chase hover shader on the footer IEAFL wordmark
initFooterLogoShader();

// Mount WebGL GLSL animated dithering-dot shader on "LEARN" in the hero tagline
initHeroLearnShader();
initCanvasEffects();

// Stylize any native <select> elements on initial non-workspace views & route changes
enhanceIeaflSelects(document);
window.addEventListener('hashchange', () => {
  closeAllIeaflDropdowns(false);
  window.setTimeout(() => enhanceIeaflSelects(document), 0);
});
