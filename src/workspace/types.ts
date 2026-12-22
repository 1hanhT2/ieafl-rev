import type { User } from 'firebase/auth';
import type { AttemptRecord, CustomTestRecord, UserProfile } from '../firebase';

export type WorkspaceTab = 'catalog' | 'reading' | 'listening' | 'writing' | 'speaking' | 'progress';

export interface WorkspaceMountOptions {
  variant?: string;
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

export interface WorkspaceController {
  renderLoginScreen: (container: HTMLElement) => void;
  themeSwitch: () => string;
  mount: (container: HTMLElement, initialTab?: string, opts?: WorkspaceMountOptions) => Promise<void>;
  unmount: () => void;
  notifyCloudUpdate: (snap: CloudSnapshot) => void;
  getTab: () => WorkspaceTab;
}

export type TimedSectionKey = 'reading' | 'listening' | 'writing';
export type TimedSectionPhase = 'idle' | 'active' | 'paused' | 'submitted';
export type DraftKind = 'r' | 'l' | 'w';
export type ReadingMobilePane = 'passage' | 'questions';
export type HighlightColor = 'yellow' | 'mint' | 'blue' | 'pink';
export type ReadingHighlight = { paraKey: string; start: number; end: number; color: HighlightColor };
