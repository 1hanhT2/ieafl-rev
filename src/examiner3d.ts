import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  VRM,
  VRMLoaderPlugin,
  VRMUtils,
  VRMExpressionPresetName,
  VRMHumanBoneName,
} from '@pixiv/three-vrm';
import {
  BUILTIN_AVATARS,
  type BuiltInAvatarId,
  getExaminerSettings,
  saveCustomAvatarToDb,
  loadCustomAvatarFromDb,
  deleteCustomAvatarFromDb,
} from './examinerSettings';

export type ExaminerMood = 'idle' | 'listening' | 'speaking' | 'thinking' | 'prep';
export type ExaminerDemeanor = 'warm' | 'neutral' | 'expressive';
export type ExaminerReactionKind =
  | 'greeting'
  | 'impressed'
  | 'encouraging'
  | 'wrap_up'
  | 'closing'
  | 'stage_reset';
export type ExaminerCameraPreset = 'front' | 'closeup' | 'desk';
export type ExaminerConfusionSource = 'speech' | 'absence';

interface DemeanorProfile {
  happyBase: number;
  relaxedBase: number;
  exprScale: number;
  confusionScale: number;
  glanceMinSec: number;
  glanceMaxSec: number;
  extraSpriteScale: number;
}

const DEMEANOR_PROFILES: Record<ExaminerDemeanor, DemeanorProfile> = {
  warm: {
    happyBase: 0.24,
    relaxedBase: 0.16,
    exprScale: 1.05,
    confusionScale: 0.85,
    glanceMinSec: 9,
    glanceMaxSec: 15,
    extraSpriteScale: 0.82,
  },
  neutral: {
    happyBase: 0.10,
    relaxedBase: 0.12,
    exprScale: 0.82,
    confusionScale: 0.95,
    glanceMinSec: 7,
    glanceMaxSec: 12,
    extraSpriteScale: 0,
  },
  expressive: {
    happyBase: 0.22,
    relaxedBase: 0.14,
    exprScale: 1.32,
    confusionScale: 1.12,
    glanceMinSec: 8,
    glanceMaxSec: 14,
    extraSpriteScale: 1.12,
  },
};

const REACTION_DEFAULT_DURATIONS: Record<ExaminerReactionKind, number> = {
  greeting: 2.8,
  impressed: 2.6,
  encouraging: 3.2,
  wrap_up: 2.2,
  closing: 3.6,
  stage_reset: 1.6,
};

type SpeechTone = 'neutral' | 'question' | 'warm' | 'challenge';
type GestureSide = 'right' | 'left' | 'calm' | 'both';

const SPEECH_WARM_RE =
  /thank you|great|interesting|good|welcome|lovely|nice|well done|pleasure/i;
const SPEECH_CHALLENGE_RE =
  /why do you think|to what extent|compare|disadvantage|controversial|agree or disagree|in the future/i;
const SPEECH_QUESTION_RE =
  /\?|\b(?:what|why|how|where|when|do you|would you|could you|tell me)\b/i;

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface AvatarStatus {
  state: 'loading' | 'ready' | 'error';
  label: string;
  format: 'VRM 1.0' | 'VRM 0.x' | 'GLB / Live3D' | 'Loading';
  progress?: number;
  error?: string;
  presetId: BuiltInAvatarId | 'custom';
}

export interface Examiner3DController {
  mount: (container: HTMLElement) => void;
  unmount: () => void;
  setAudioLevels: (examinerLevel: number, studentLevel: number) => void;
  setMood: (mood: ExaminerMood) => void;
  setDemeanor: (demeanor: ExaminerDemeanor) => void;
  triggerReaction: (
    kind: ExaminerReactionKind,
    opts?: { intensity?: number; durationSec?: number }
  ) => void;
  setSpeechToneFromText: (text: string, opts?: { isPart3?: boolean }) => void;
  setCameraPreset: (preset: ExaminerCameraPreset) => void;
  loadPreset: (presetId: BuiltInAvatarId) => Promise<void>;
  loadAvatarFile: (file: File) => Promise<void>;
  loadAvatarUrl: (url: string, label?: string) => Promise<void>;
  clearCustomAvatar: () => Promise<void>;
  applySavedSettings: () => Promise<void>;
  setPaused: (paused: boolean) => void;
  setConfusion: (level: number, opts?: { source?: ExaminerConfusionSource; holdSec?: number }) => void;
  clearConfusion: () => void;
  getStatus: () => AvatarStatus;
  onStatusChange: (listener: (status: AvatarStatus) => void) => () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function isDarkTheme(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
}

function makeBackdropGridTexture(maxAnisotropy: number, dark = isDarkTheme()): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    if (dark) {
      grad.addColorStop(0, '#151e2a');
      grad.addColorStop(1, '#0e141d');
    } else {
      grad.addColorStop(0, '#FAF1FA');
      grad.addColorStop(1, '#EFE0EF');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    ctx.strokeStyle = dark ? 'rgba(228, 238, 248, 0.07)' : 'rgba(10, 10, 10, 0.06)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= 1024; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }

    ctx.fillStyle = dark ? 'rgba(228, 238, 248, 0.78)' : 'rgba(10, 10, 10, 0.72)';
    ctx.font = '700 22px "Inter Tight", sans-serif';
    ctx.fillText('IEAFL · VRM / LIVE3D EXAMINER STUDIO', 44, 58);
    ctx.fillStyle = dark ? '#85baff' : '#2370E8';
    ctx.fillRect(44, 72, 112, 5);
    ctx.fillStyle = dark ? '#284661' : '#C5E2FA';
    ctx.fillRect(162, 72, 42, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
    grad.addColorStop(0, 'rgba(10, 10, 10, 0.36)');
    grad.addColorStop(0.55, 'rgba(10, 10, 10, 0.12)');
    grad.addColorStop(1, 'rgba(10, 10, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDeskWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const base = ctx.createLinearGradient(0, 0, 0, 512);
    base.addColorStop(0, '#3C2A1F');
    base.addColorStop(0.35, '#4A3528');
    base.addColorStop(0.7, '#34241B');
    base.addColorStop(1, '#281C15');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 512);

    for (const py of [128, 256, 384]) {
      ctx.fillStyle = 'rgba(16, 10, 6, 0.32)';
      ctx.fillRect(0, py, 1024, 2);
      ctx.fillStyle = 'rgba(255, 224, 194, 0.05)';
      ctx.fillRect(0, py + 2, 1024, 1);
    }

    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 420; i++) {
      const y = rand() * 512;
      const amp = 1.5 + rand() * 4.5;
      const freq = 0.004 + rand() * 0.012;
      const phase = rand() * Math.PI * 2;
      const alpha = 0.04 + rand() * 0.11;
      ctx.strokeStyle = rand() > 0.4
        ? `rgba(22, 13, 8, ${alpha.toFixed(3)})`
        : `rgba(116, 82, 58, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 0.8 + rand() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= 1024; x += 24) {
        const wy = y + Math.sin(x * freq + phase) * amp;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    const sheen = ctx.createLinearGradient(0, 0, 1024, 0);
    sheen.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
    sheen.addColorStop(0.5, 'rgba(255, 232, 206, 0.06)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 1024, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeDeskBlotterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1A1F2B';
    ctx.fillRect(0, 0, 512, 256);

    let seed = 4201;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 4500; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(197,226,250,0.035)' : 'rgba(6,8,14,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = 'rgba(197, 226, 250, 0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(12, 12, 488, 232);
    ctx.setLineDash([]);

    ctx.fillStyle = '#2370E8';
    ctx.fillRect(26, 214, 14, 14);
    ctx.fillStyle = '#C5E2FA';
    ctx.fillRect(30, 218, 6, 6);
    ctx.fillStyle = 'rgba(197, 226, 250, 0.55)';
    ctx.font = '700 13px "Silkscreen", "Courier New", monospace';
    ctx.fillText('IEAFL', 48, 226);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeMicMeshTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#191C22';
    ctx.fillRect(0, 0, 512, 512);

    const step = 16;
    ctx.lineWidth = 4.2;
    for (let i = -512; i <= 1024; i += step) {
      ctx.strokeStyle = '#6A717E';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 512, 512);
      ctx.stroke();

      ctx.strokeStyle = '#8F96A4';
      ctx.beginPath();
      ctx.moveTo(i + 512, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
    }

    ctx.fillStyle = '#CBD2DD';
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        ctx.fillRect(x - 1, y - 1, 3, 3);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeRubricPaperTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FBF8F1';
    ctx.fillRect(0, 0, 1024, 1024);

    let seed = 8803;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(90, 74, 52, 0.045)' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(rand() * 1024, rand() * 1024, 2 + rand() * 3, 2);
    }

    ctx.fillStyle = '#1D5CD6';
    ctx.fillRect(48, 72, 928, 78);
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(48, 150, 928, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px "Courier New", monospace';
    ctx.fillText('IEAFL SPEAKING · RUBRIC', 76, 122);

    ctx.save();
    ctx.translate(825, 218);
    ctx.rotate(-0.1);
    ctx.fillStyle = '#FF5A5A';
    ctx.fillRect(-110, -34, 220, 68);
    ctx.strokeStyle = '#0A0A0A';
    ctx.lineWidth = 6;
    ctx.strokeRect(-110, -34, 220, 68);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 30px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PART 1-3', 0, 10);
    ctx.restore();

    ctx.fillStyle = '#0A0A0A';
    ctx.font = '700 28px "Courier New", monospace';
    ctx.fillText('INTERVIEW NOTES', 64, 232);
    ctx.strokeStyle = 'rgba(10,10,10,0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 256);
    ctx.lineTo(660, 256);
    ctx.stroke();

    const criteria = [
      { label: 'FLUENCY & COHERENCE', checks: [0, 1, 2, 3] },
      { label: 'LEXICAL RESOURCE', checks: [0, 1, 2] },
      { label: 'GRAMMAR RANGE', checks: [0, 1, 2, 3] },
      { label: 'PRONUNCIATION', checks: [0, 1, 2, 3] },
    ];
    let y = 328;
    criteria.forEach((item, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#1D5CD6' : '#D873B3';
      ctx.fillRect(64, y - 28, 14, 34);
      ctx.fillStyle = '#141418';
      ctx.font = '700 28px "Courier New", monospace';
      ctx.fillText(item.label, 94, y);

      for (let b = 0; b < 5; b++) {
        const bx = 610 + b * 68;
        ctx.strokeStyle = '#141418';
        ctx.lineWidth = 4;
        ctx.strokeRect(bx, y - 30, 38, 38);
        if (item.checks.includes(b)) {
          ctx.fillStyle = b === 3 ? '#2BA676' : '#1D5CD6';
          ctx.fillRect(bx + 8, y - 22, 22, 22);
        }
      }

      ctx.strokeStyle = 'rgba(29, 92, 214, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, y + 36);
      ctx.lineTo(956, y + 36);
      ctx.moveTo(64, y + 76);
      ctx.lineTo(956, y + 76);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(20, 48, 120, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(88, y + 30);
      ctx.quadraticCurveTo(210, y + 20, 350, y + 30);
      ctx.quadraticCurveTo(470, y + 35, 570 - idx * 32, y + 26);
      ctx.stroke();

      y += 148;
    });

    ctx.strokeStyle = '#0A0A0A';
    ctx.lineWidth = 5;
    ctx.strokeRect(64, 888, 892, 86);
    ctx.fillStyle = '#0A0A0A';
    ctx.font = '700 28px "Courier New", monospace';
    ctx.fillText('EST. BAND:', 94, 942);
    ctx.fillStyle = '#1D5CD6';
    ctx.font = '700 48px "Courier New", monospace';
    ctx.fillText('7.5+', 320, 948);
    ctx.fillStyle = '#2BA676';
    ctx.fillRect(720, 910, 206, 42);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 24px "Courier New", monospace';
    ctx.fillText('ON TRACK', 762, 939);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeMugWrapTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#F4EEE3';
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = '#1D5CD6';
    ctx.fillRect(0, 0, 512, 28);
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(0, 28, 512, 5);
    ctx.fillStyle = '#D873B3';
    ctx.fillRect(0, 214, 512, 16);

    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand() > 0.35 ? 'rgba(92, 74, 56, 0.24)' : 'rgba(29, 92, 214, 0.14)';
      ctx.fillRect(rand() * 512, 34 + rand() * 176, 2 + rand() * 2, 2 + rand() * 2);
    }

    const star = [
      '...KK...',
      '..KYYK..',
      'KKKYYKKK',
      'KYYYYYYK',
      '.KYYYYK.',
      '.KYKKYK.',
      'KYK..KYK',
      'KK....KK',
    ];
    const ps = 9;
    const sx = 220;
    const sy = 90;
    star.forEach((row, r) => {
      for (let col = 0; col < row.length; col++) {
        const ch = row[col];
        if (ch === '.') continue;
        ctx.fillStyle = ch === 'K' ? '#0A0A0A' : '#FFD34D';
        ctx.fillRect(sx + col * ps, sy + r * ps, ps, ps);
      }
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#151820';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#C9A25B';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = '#2BA676';
    ctx.fillRect(36, 48, 20, 32);
    ctx.fillStyle = '#C5E2FA';
    ctx.fillRect(42, 54, 8, 12);

    ctx.fillStyle = '#F7F1E3';
    ctx.font = '700 28px "Courier New", monospace';
    ctx.fillText('EXAMINER CLAIRE', 78, 60);
    ctx.fillStyle = '#C9A25B';
    ctx.font = '700 20px "Courier New", monospace';
    ctx.fillText('IEAFL SPEAKING STUDIO', 78, 92);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

const PIXEL_GLYPH_Q: readonly string[] = [
  '....KKKKK.......',
  '...KHHFFFK......',
  '..KHHFFFFFK.....',
  '..KHFKKKFFKS....',
  '..KKK..KFFKS....',
  '.....KKHFFKS....',
  '.....KHFFKKS....',
  '.....KFFKKS.....',
  '.....KDDKS......',
  '.....KKKKS......',
  '......SSS.......',
  '.....KKKK.......',
  '.....KHFKS......',
  '.....KDDKS......',
  '.....KKKKS......',
  '......SSS.......',
];

const PIXEL_GLYPH_Q_BANG: readonly string[] = [
  '....KKKKK....KKKK...',
  '...KHHFFFK...KHFK...',
  '..KHHFFFFFK..KHFKS..',
  '..KHFKKKFFKS.KFFKS..',
  '..KKK..KFFKS.KFFKS..',
  '.....KKHFFKS.KFFKS..',
  '.....KHFFKKS.KFFKS..',
  '.....KFFKKS..KFFKS..',
  '.....KDDKS...KDDKS..',
  '.....KKKKS...KKKKS..',
  '......SSS.....SSS...',
  '.....KKKK....KKKK...',
  '.....KHFKS...KHFKS..',
  '.....KDDKS...KDDKS..',
  '.....KKKKS...KKKKS..',
  '......SSS.....SSS...',
];

const PIXEL_GLYPH_BULB: readonly string[] = [
  '.....KKKKKK.....',
  '...KKHHFFFFKK...',
  '..KHHFFFFFFDDK..',
  '..KHFFFFFFFFDK..',
  '.KHFFFFHHFFFFDK.',
  '.KHFFFHFFHFFFDK.',
  '.KHFFFHFFHFFFDK.',
  '.KFFFFFHHFFFFDK.',
  '..KFFFFFFFFFFK..',
  '..KDDFFFFFFDDK..',
  '...KDDFFFFDDK...',
  '....KDDDDDDK....',
  '....KKKKKKKK....',
  '.....KDDDDKS....',
  '.....KKKKKKS....',
  '......SSSSS.....',
];

const PIXEL_GLYPH_DOTS: readonly string[] = [
  '..................',
  '..................',
  '..................',
  '.KKKK..KKKK..KKKK.',
  'KHHFFKKHHFFKKHHFFK',
  'KHFFFDKHFFFDKHFFFD',
  'KFFDDK.KFFDDK.KFDD',
  'KDDDDK.KDDDDK.KDDK',
  '.KKKK...KKKK...KK.',
  '..SSS....SSS...SS.',
  '..................',
  '..................',
];

type AnimeCueGlyph = '?' | '?!' | 'bulb' | 'dots';

function makeAnimeCueTexture(
  glyph: AnimeCueGlyph,
  palette: { fill: string; highlight: string; shade: string }
): THREE.CanvasTexture {
  const rows =
    glyph === '?!'
      ? PIXEL_GLYPH_Q_BANG
      : glyph === 'bulb'
        ? PIXEL_GLYPH_BULB
        : glyph === 'dots'
          ? PIXEL_GLYPH_DOTS
          : PIXEL_GLYPH_Q;
  const gridCols = rows[0].length;
  const gridRows = rows.length;
  const gridSize = Math.max(gridCols, gridRows);
  const pixelScale = 8;
  const canvasSize = gridSize * pixelScale;

  const c = document.createElement('canvas');
  c.width = canvasSize;
  c.height = canvasSize;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvasSize, canvasSize);

    const padX = Math.floor((gridSize - gridCols) / 2);
    const padY = Math.floor((gridSize - gridRows) / 2);

    for (let r = 0; r < gridRows; r++) {
      const row = rows[r];
      for (let col = 0; col < gridCols; col++) {
        const ch = row[col];
        if (ch === '.' || ch === ' ') continue;
        if (ch === 'K') ctx.fillStyle = '#0A0A0A';
        else if (ch === 'S') ctx.fillStyle = 'rgba(10, 10, 10, 0.28)';
        else if (ch === 'H') ctx.fillStyle = palette.highlight;
        else if (ch === 'D') ctx.fillStyle = palette.shade;
        else ctx.fillStyle = palette.fill;
        ctx.fillRect((padX + col) * pixelScale, (padY + r) * pixelScale, pixelScale, pixelScale);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Pre-allocated math helpers outside render loop (zero GC)
const _camTargetPos = new THREE.Vector3();
const _lookAtTarget = new THREE.Vector3();
const _headWorldPos = new THREE.Vector3();
const _cueAnchorTarget = new THREE.Vector3();
const _box = new THREE.Box3();
const _boxSize = new THREE.Vector3();
const _boxCenter = new THREE.Vector3();
const _ringColor = new THREE.Color();
const _ringColorSpeaking = new THREE.Color('#2370E8');
const _ringColorListening = new THREE.Color('#22C98A');
const _ringColorThinking = new THREE.Color('#A98BF7');
const _ringColorIdle = new THREE.Color('#0A0A0A');

interface AnimeCueSprite {
  sprite: THREE.Sprite;
  kind: 'confusion' | 'bulb' | 'dots';
  baseOffset: [number, number, number];
  baseScale: number;
  baseTilt: number;
  swaySpeed: number;
  swayAmp: number;
  bobSpeed: number;
  bobAmp: number;
  phase: number;
  threshold: number;
  pop: number;
}

interface GlbRig {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  headBone: THREE.Object3D | null;
  neckBone: THREE.Object3D | null;
  spineBone: THREE.Object3D | null;
  morphMeshes: Array<{
    mesh: THREE.Mesh;
    dict: Record<string, number>;
  }>;
  baseHeadRot: THREE.Euler;
  baseSpineRot: THREE.Euler;
}

export function createExaminer3DController(): Examiner3DController {
  let hostEl: HTMLElement | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let controls: OrbitControls | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let themeObserver: MutationObserver | null = null;
  let backWallMatRef: THREE.MeshStandardMaterial | null = null;
  let backWallTexRef: THREE.CanvasTexture | null = null;
  let floorMatRef: THREE.MeshStandardMaterial | null = null;
  let currentMaxAniso = 1;
  let frameId = 0;
  let isMounted = false;
  let isSoftwareGl = false;

  // Shared GLTF + VRM loader
  const gltfLoader = new GLTFLoader();
  gltfLoader.register((parser) => new VRMLoaderPlugin(parser));

  // Avatar state
  let currentVrm: VRM | null = null;
  let currentGlbRig: GlbRig | null = null;
  let avatarRootGroup: THREE.Group | null = null;
  let lookAtTargetObj: THREE.Object3D | null = null;
  let micRingMat: THREE.MeshStandardMaterial | null = null;
  let avatarLoadToken = 0;
  let activeBlobUrl: string | null = null;
  let avatarEyeY = 1.45;
  let avatarInitialized = false;

  // Pointer-driven subtle eye contact offset
  let pointerNdcX = 0;
  let pointerNdcY = 0;

  // Live animation state
  let targetExaminerLevel = 0;
  let targetStudentLevel = 0;
  let smoothExaminerLevel = 0;
  let smoothStudentLevel = 0;
  let currentMood: ExaminerMood = 'idle';
  let currentDemeanor: ExaminerDemeanor = 'warm';
  let liveReactionCuesEnabled = true;
  let currentPreset: ExaminerCameraPreset = 'front';
  let isCameraTransitioning = false;
  let isPaused = false;
  let elapsedAnimTime = 0;

  // Natural blink state (single, double-blink, half-blink, post-speech, asymmetric lag)
  let blinkTimer = 2.6;
  let blinkAmount = 0;
  let blinkPeak = 1;
  let blinkLeftLag = 0;
  let blinkRightLag = 0;
  let doubleBlinkPending = false;
  let doubleBlinkDelay = 0;

  // Event-driven reaction state (#1, #2, #6, #7, #8, #17)
  let activeReaction: ExaminerReactionKind | null = null;
  let reactionElapsed = 0;
  let reactionDuration = 0;
  let reactionIntensity = 1;
  let impressedReaction = 0;

  // Clipboard / note-taking glance state (#3)
  let clipboardGlanceCooldown = 10;
  let clipboardGlanceTimer = 0;
  let clipboardGlanceDuration = 1.6;
  let clipboardGlanceWeight = 0;
  let clipboardGlanceHalfBlinkDone = false;

  // Thinking gaze side alternation (#4)
  let thinkingGazeSide = 1;

  // Phrase-end acknowledgment nods & micro-smile (#9)
  let studentSpeakStreak = 0;
  let ackNodTimer = 0;
  let ackSmileTimer = 0;

  // Vocal emphasis eyebrow raises (#10)
  let avgExaminerLevel = 0;
  let vocalEmphasis = 0;

  // Sentiment-tagged speech tone (#11)
  let speechTone: SpeechTone = 'neutral';

  // Soft listening concentration lean (#12)
  let softListenLean = 0;

  // Micro-saccades & natural eye contact breaks (#14)
  let saccadeTimer = 2.1;
  let saccadeTargetX = 0;
  let saccadeTargetY = 0;
  let saccadeX = 0;
  let saccadeY = 0;
  let gazeBreakCooldown = 8.5;
  let gazeBreakTimer = 0;
  let gazeBreakTargetX = 0;
  let gazeBreakTargetY = 0;
  let gazeBreakX = 0;
  let gazeBreakY = 0;

  // Varied speaking hand/arm cadence (#18)
  let gestureCycleTimer = 3.8;
  let gestureSide: GestureSide = 'right';
  let smoothGestureRight = 1;
  let smoothGestureLeft = 0;

  // Reusable per-frame reaction envelope outputs (zero GC)
  let reactHappy = 0;
  let reactRelaxed = 0;
  let reactSurprised = 0;
  let reactPitch = 0;
  let reactRoll = 0;
  let reactLean = 0;
  let reactSigh = 0;

  // Confusion / realism reaction state (eye squint, head tilt & anime swaying '?' cues)
  let speechConfusionTarget = 0;
  let speechConfusionHoldTimer = 0;
  let absenceConfusionTarget = 0;
  let smoothConfusion = 0;
  let confusionCueGroup: THREE.Group | null = null;
  let animeCueSprites: AnimeCueSprite[] = [];

  function syncDemeanorFromPrefs(): void {
    const prefs = getExaminerSettings() as {
      demeanor?: ExaminerDemeanor;
      liveReactionCuesEnabled?: boolean;
    };
    if (
      prefs.demeanor === 'warm' ||
      prefs.demeanor === 'neutral' ||
      prefs.demeanor === 'expressive'
    ) {
      currentDemeanor = prefs.demeanor;
    } else {
      currentDemeanor = 'warm';
    }
    if (typeof prefs.liveReactionCuesEnabled === 'boolean') {
      liveReactionCuesEnabled = prefs.liveReactionCuesEnabled;
    }
  }
  syncDemeanorFromPrefs();

  function triggerHalfBlink(): void {
    if (blinkAmount < 0.25) {
      blinkAmount = 1;
      blinkPeak = 0.55;
      blinkLeftLag = 0;
      blinkRightLag = 0.018;
    }
  }

  function nextClipboardGlanceDelay(): number {
    const prof = DEMEANOR_PROFILES[currentDemeanor];
    return prof.glanceMinSec + Math.random() * (prof.glanceMaxSec - prof.glanceMinSec);
  }
  clipboardGlanceCooldown = nextClipboardGlanceDelay();

  // Status notifications
  let status: AvatarStatus = {
    state: 'loading',
    label: BUILTIN_AVATARS[0].name,
    format: 'Loading',
    progress: 0,
    presetId: 'examiner-a',
  };
  const statusListeners = new Set<(s: AvatarStatus) => void>();

  function emitStatus(next: AvatarStatus): void {
    status = next;
    statusListeners.forEach((fn) => {
      try {
        fn(status);
      } catch {
        // ignore listener error
      }
    });
  }

  const sceneDisposables: Array<{ dispose: () => void }> = [];
  function trackScene<T extends { dispose: () => void }>(res: T): T {
    sceneDisposables.push(res);
    return res;
  }

  function computeCameraPreset(preset: ExaminerCameraPreset): {
    pos: [number, number, number];
    target: [number, number, number];
  } {
    const eye = avatarEyeY;
    if (preset === 'closeup') {
      return {
        pos: [0.02, eye - 0.02, 1.05],
        target: [0, eye - 0.06, 0],
      };
    }
    if (preset === 'desk') {
      return {
        pos: [0.92, eye + 0.06, 2.42],
        target: [0, eye - 0.28, 0.18],
      };
    }
    // 'front' — balanced studio portrait framing both examiner and studio desk
    return {
      pos: [0, eye - 0.04, 2.38],
      target: [0, eye - 0.3, 0.16],
    };
  }

  function snapCameraToPreset(preset: ExaminerCameraPreset): void {
    if (!camera || !controls) return;
    const cfg = computeCameraPreset(preset);
    camera.position.set(...cfg.pos);
    controls.target.set(...cfg.target);
    controls.update();
    isCameraTransitioning = false;
  }

  function disposeCurrentAvatar(): void {
    if (activeBlobUrl) {
      URL.revokeObjectURL(activeBlobUrl);
      activeBlobUrl = null;
    }
    if (currentVrm) {
      if (avatarRootGroup) avatarRootGroup.remove(currentVrm.scene);
      try {
        VRMUtils.deepDispose(currentVrm.scene);
      } catch {
        // ignore
      }
      currentVrm = null;
    }
    if (currentGlbRig) {
      currentGlbRig.mixer?.stopAllAction();
      if (avatarRootGroup) avatarRootGroup.remove(currentGlbRig.root);
      try {
        VRMUtils.deepDispose(currentGlbRig.root);
      } catch {
        // ignore
      }
      currentGlbRig = null;
    }
  }

  function getVrmDownArmSign(vrm: VRM): number {
    // VRM 0.x normalized bones face -Z locally (left arm along -X -> +Z lowers arm);
    // VRM 1.0 normalized bones face +Z locally (left arm along +X -> -Z lowers arm).
    const h = vrm.humanoid;
    const leftLower = h?.getNormalizedBoneNode(VRMHumanBoneName.LeftLowerArm);
    if (leftLower && Math.abs(leftLower.position.x) > 0.01) {
      return leftLower.position.x < 0 ? 1 : -1;
    }
    return vrm.meta?.metaVersion === '1' ? -1 : 1;
  }

  function applyRelaxedVrmPose(vrm: VRM): void {
    const h = vrm.humanoid;
    if (!h) return;
    const downSign = getVrmDownArmSign(vrm);
    const setRot = (name: VRMHumanBoneName, x: number, y: number, z: number): void => {
      const node = h.getNormalizedBoneNode(name);
      if (node) {
        node.rotation.set(x, y, z);
      }
    };
    // Lower arms out of T-pose into natural composed examiner posture
    setRot(VRMHumanBoneName.LeftShoulder, 0, 0, 0.05 * downSign);
    setRot(VRMHumanBoneName.RightShoulder, 0, 0, -0.05 * downSign);
    setRot(VRMHumanBoneName.LeftUpperArm, 0.08 * downSign, -0.06 * downSign, 1.24 * downSign);
    setRot(VRMHumanBoneName.RightUpperArm, 0.08 * downSign, 0.06 * downSign, -1.24 * downSign);
    setRot(VRMHumanBoneName.LeftLowerArm, 0.06, -0.38, 0.04 * downSign);
    setRot(VRMHumanBoneName.RightLowerArm, 0.06, 0.38, -0.04 * downSign);
    setRot(VRMHumanBoneName.LeftHand, 0.03, 0, -0.05 * downSign);
    setRot(VRMHumanBoneName.RightHand, 0.03, 0, 0.05 * downSign);
  }

  function stabilizeVrmSpringBones(vrm: VRM): void {
    const mgr = vrm.springBoneManager;
    if (!mgr) return;
    for (const joint of mgr.joints) {
      const isHair = /hair/i.test(joint.bone.name);
      if (isHair) {
        joint.settings.dragForce = Math.max(joint.settings.dragForce, 0.58);
        joint.settings.stiffness = Math.max(joint.settings.stiffness, 1.15);
        if (joint.settings.gravityPower < 0.16) {
          joint.settings.gravityPower = 0.18;
          joint.settings.gravityDir.set(0, -1, 0);
        }
      } else {
        joint.settings.dragForce = Math.max(joint.settings.dragForce, 0.25);
      }
    }
  }

  function handleVisibilityReset(): void {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible' && currentVrm) {
      currentVrm.scene.updateMatrixWorld(true);
      currentVrm.springBoneManager?.reset();
    }
  }

  function normalizeAndFrameAvatar(rootObj: THREE.Object3D, vrm: VRM | null): void {
    if (!avatarRootGroup) return;
    rootObj.updateMatrixWorld(true);
    _box.setFromObject(rootObj);
    _box.getSize(_boxSize);
    _box.getCenter(_boxCenter);

    // Normalize extreme scales (e.g. centimeter GLB exports) to ~1.62m standing height
    const height = _boxSize.y;
    if (height > 0.01 && (height < 0.7 || height > 2.6)) {
      const scale = 1.62 / height;
      rootObj.scale.multiplyScalar(scale);
      rootObj.updateMatrixWorld(true);
      _box.setFromObject(rootObj);
      _box.getSize(_boxSize);
      _box.getCenter(_boxCenter);
    }

    // Center X/Z and place feet flush on studio floor (y = 0)
    rootObj.position.x -= _boxCenter.x;
    rootObj.position.z -= _boxCenter.z;
    rootObj.position.y -= _box.min.y;
    rootObj.updateMatrixWorld(true);

    // Determine exact head/eye height for studio portrait framing
    let measuredEyeY = _box.min.y + _boxSize.y * 0.87;
    if (vrm?.humanoid) {
      const headNode = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Head);
      if (headNode) {
        headNode.getWorldPosition(_headWorldPos);
        measuredEyeY = _headWorldPos.y + 0.07;
      }
    } else if (currentGlbRig?.headBone) {
      currentGlbRig.headBone.getWorldPosition(_headWorldPos);
      measuredEyeY = _headWorldPos.y + 0.05;
    }

    avatarEyeY = THREE.MathUtils.clamp(measuredEyeY, 0.85, 2.0);
    snapCameraToPreset(currentPreset);
  }

  async function loadAvatarInternal(
    url: string,
    label: string,
    presetId: BuiltInAvatarId | 'custom',
    isObjectUrl = false
  ): Promise<void> {
    const token = ++avatarLoadToken;
    emitStatus({
      state: 'loading',
      label,
      format: 'Loading',
      progress: 5,
      presetId,
    });

    try {
      const gltf = await new Promise<{
        scene: THREE.Group;
        animations: THREE.AnimationClip[];
        userData: Record<string, unknown>;
      }>((resolve, reject) => {
        gltfLoader.load(
          url,
          (loaded) => resolve(loaded),
          (evt) => {
            if (token !== avatarLoadToken) return;
            if (evt.total > 0) {
              const pct = Math.min(99, Math.max(5, Math.round((evt.loaded / evt.total) * 100)));
              emitStatus({
                state: 'loading',
                label,
                format: 'Loading',
                progress: pct,
                presetId,
              });
            }
          },
          (err) => reject(err)
        );
      });

      if (token !== avatarLoadToken || !isMounted || !avatarRootGroup) {
        if (isObjectUrl) URL.revokeObjectURL(url);
        return;
      }

      disposeCurrentAvatar();
      if (isObjectUrl) {
        activeBlobUrl = url;
      }

      const vrm = (gltf.userData.vrm as VRM | undefined) || null;

      if (vrm) {
        try {
          VRMUtils.removeUnnecessaryVertices(gltf.scene);
          VRMUtils.combineSkeletons(gltf.scene);
        } catch {
          // Some VRM 0.x / custom models skip optimization safely
        }

        // VRM 0.x models face -Z by spec; rotate to face +Z toward camera
        VRMUtils.rotateVRM0(vrm);

        vrm.scene.traverse((obj) => {
          obj.frustumCulled = false;
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = false;
          }
        });

        applyRelaxedVrmPose(vrm);

        if (vrm.lookAt && lookAtTargetObj) {
          vrm.lookAt.target = lookAtTargetObj;
        }

        currentVrm = vrm;
        avatarRootGroup.add(vrm.scene);
        vrm.humanoid?.update();
        normalizeAndFrameAvatar(vrm.scene, vrm);
        stabilizeVrmSpringBones(vrm);
        vrm.scene.updateMatrixWorld(true);
        vrm.springBoneManager?.reset();
        vrm.update(0.016);

        const isVrm1 = vrm.meta?.metaVersion === '1';
        const metaName =
          vrm.meta && 'name' in vrm.meta && typeof vrm.meta.name === 'string' && vrm.meta.name.trim()
            ? vrm.meta.name.trim()
            : label;
        const displayLabel = presetId === 'custom' ? label : `${label}`;

        emitStatus({
          state: 'ready',
          label: displayLabel || metaName,
          format: isVrm1 ? 'VRM 1.0' : 'VRM 0.x',
          progress: 100,
          presetId,
        });
      } else {
        // Generic Live3D / Ready Player Me / GLB / GLTF Avatar Support
        const model = gltf.scene;
        const morphMeshes: GlbRig['morphMeshes'] = [];
        let headBone: THREE.Object3D | null = null;
        let neckBone: THREE.Object3D | null = null;
        let spineBone: THREE.Object3D | null = null;

        model.traverse((obj) => {
          obj.frustumCulled = false;
          const lower = obj.name.toLowerCase();
          if (!headBone && /(^|[_:.\-\s])head($|[_:.\-\s0-9])/.test(lower)) headBone = obj;
          if (!neckBone && /(^|[_:.\-\s])neck($|[_:.\-\s0-9])/.test(lower)) neckBone = obj;
          if (!spineBone && /(spine2|spine1|upperchest|chest|spine)/.test(lower)) spineBone = obj;

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = true;
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              morphMeshes.push({ mesh, dict: mesh.morphTargetDictionary });
            }
          }
        });

        let mixer: THREE.AnimationMixer | null = null;
        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          const idleClip =
            gltf.animations.find((c) => /idle|breath|stand/i.test(c.name)) || gltf.animations[0];
          mixer.clipAction(idleClip).play();
        }

        currentGlbRig = {
          root: model,
          mixer,
          headBone,
          neckBone,
          spineBone,
          morphMeshes,
          baseHeadRot: headBone ? (headBone as THREE.Object3D).rotation.clone() : new THREE.Euler(),
          baseSpineRot: spineBone ? (spineBone as THREE.Object3D).rotation.clone() : new THREE.Euler(),
        };

        avatarRootGroup.add(model);
        normalizeAndFrameAvatar(model, null);

        emitStatus({
          state: 'ready',
          label,
          format: 'GLB / Live3D',
          progress: 100,
          presetId,
        });
      }
    } catch (err) {
      if (isObjectUrl) URL.revokeObjectURL(url);
      if (token !== avatarLoadToken) return;
      const msg = err instanceof Error ? err.message : 'Failed to parse 3D avatar file.';
      console.error('[Examiner3D Avatar Load Error]', msg);
      emitStatus({
        state: 'error',
        label,
        format: 'Loading',
        error: `Could not load "${label}". Make sure it is a valid .vrm or .glb model (and CORS-enabled if loaded via URL).`,
        presetId,
      });
    }
  }

  function setGlbMorph(
    rig: GlbRig,
    candidateNames: string[],
    value: number
  ): void {
    for (const entry of rig.morphMeshes) {
      const influences = entry.mesh.morphTargetInfluences;
      if (!influences) continue;
      for (const name of candidateNames) {
        const idx = entry.dict[name];
        if (idx !== undefined) {
          influences[idx] = value;
          break;
        }
      }
    }
  }

  function buildScene(width: number, height: number): void {
    isSoftwareGl = detectSoftwareGl();

    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const dark = isDarkTheme();
    const bgHex = dark ? '#121a24' : '#F5EBF5';
    scene = new THREE.Scene();
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 4.2, 10.5);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    trackScene(envTex);
    pmrem.dispose();

    camera = new THREE.PerspectiveCamera(28, width / Math.max(1, height), 0.1, 30);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = false;
    controls.enableRotate = false;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.65;
    controls.maxDistance = 4.5;
    controls.minPolarAngle = Math.PI * 0.24;
    controls.maxPolarAngle = Math.PI * 0.66;
    renderer.domElement.style.cursor = 'default';
    renderer.domElement.style.touchAction = 'auto';

    snapCameraToPreset(currentPreset);

    // Balanced 3-Point Warm/Cool Studio Rig (tuned for both VRM MToon & PBR GLB)
    const hemiLight = new THREE.HemisphereLight(0xf2f7ff, 0x4b3b4c, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5ea, 1.55);
    keyLight.position.set(1.6, 2.6, 2.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 2.2;
    keyLight.shadow.camera.bottom = -0.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc5e2fa, 0.9);
    rimLight.position.set(-1.8, 2.1, -1.6);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    currentMaxAniso = maxAniso;

    // Architectural Swiss-grid studio backdrop wall
    const backWallGeo = trackScene(new THREE.PlaneGeometry(7.2, 4.0));
    const backWallTex = makeBackdropGridTexture(maxAniso, dark);
    backWallTexRef = backWallTex;
    const backWallMat = trackScene(
      new THREE.MeshStandardMaterial({
        map: backWallTex,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    backWallMatRef = backWallMat;
    const backWall = new THREE.Mesh(backWallGeo, backWallMat);
    backWall.position.set(0, 1.85, -1.25);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Studio floor + soft grounding contact shadow
    const floorMat = trackScene(
      new THREE.MeshStandardMaterial({
        color: dark ? 0x101720 : 0xebe0eb,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    floorMatRef = floorMat;
    const floor = new THREE.Mesh(
      trackScene(new THREE.PlaneGeometry(12, 12)),
      floorMat
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    if (typeof MutationObserver !== 'undefined') {
      themeObserver = new MutationObserver(() => {
        if (!scene) return;
        const nextDark = isDarkTheme();
        const nextBg = nextDark ? '#121a24' : '#F5EBF5';
        scene.background = new THREE.Color(nextBg);
        scene.fog = new THREE.Fog(nextBg, 4.2, 10.5);
        if (floorMatRef) {
          floorMatRef.color.setHex(nextDark ? 0x101720 : 0xebe0eb);
        }
        if (backWallMatRef) {
          const oldTex = backWallTexRef;
          const nextTex = makeBackdropGridTexture(currentMaxAniso, nextDark);
          backWallTexRef = nextTex;
          backWallMatRef.map = nextTex;
          backWallMatRef.needsUpdate = true;
          if (oldTex) oldTex.dispose();
        }
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
    }

    const contactShadow = new THREE.Mesh(
      trackScene(new THREE.PlaneGeometry(1.1, 1.1)),
      trackScene(
        new THREE.MeshBasicMaterial({
          map: trackScene(makeContactShadowTexture()),
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      )
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.005, 0);
    scene.add(contactShadow);

    // Warm Walnut Broadcast Studio Desk with realistic tactile props & retro 8-bit IEAFL cues
    const deskGroup = new THREE.Group();
    const deskContactTex = trackScene(makeContactShadowTexture());
    const makeDeskShadow = (x: number, z: number, sx: number, sz: number, opacity = 0.45) => {
      const m = new THREE.Mesh(
        trackScene(new THREE.PlaneGeometry(sx, sz)),
        trackScene(
          new THREE.MeshBasicMaterial({
            map: deskContactTex,
            transparent: true,
            opacity,
            depthWrite: false,
          })
        )
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.889, z);
      deskGroup.add(m);
    };

    const walnutTex = trackScene(makeDeskWoodTexture(maxAniso));
    const deskWoodMat = trackScene(
      new THREE.MeshStandardMaterial({
        map: walnutTex,
        roughness: 0.46,
        metalness: 0.08,
      })
    );
    const deskEdgeMat = trackScene(
      new THREE.MeshStandardMaterial({ color: 0x1e1d24, roughness: 0.38, metalness: 0.55 })
    );
    const darkMetalMat = trackScene(
      new THREE.MeshStandardMaterial({ color: 0x1f222a, roughness: 0.34, metalness: 0.78 })
    );
    const brassMat = trackScene(
      new THREE.MeshStandardMaterial({ color: 0xc9a25b, roughness: 0.28, metalness: 0.85 })
    );
    const chromeMat = trackScene(
      new THREE.MeshPhysicalMaterial({
        color: 0xdce0e8,
        metalness: 0.92,
        roughness: 0.16,
        clearcoat: 0.6,
      })
    );

    // Main walnut tabletop + beveled underside lip
    const deskTop = new THREE.Mesh(trackScene(new THREE.BoxGeometry(1.88, 0.052, 0.58)), deskWoodMat);
    deskTop.position.set(0, 0.861, 0.46);
    deskTop.castShadow = !isSoftwareGl;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    const deskLip = new THREE.Mesh(trackScene(new THREE.BoxGeometry(1.8, 0.022, 0.5)), deskEdgeMat);
    deskLip.position.set(0, 0.824, 0.46);
    deskLip.receiveShadow = true;
    deskGroup.add(deskLip);

    // Brushed front aluminum channel rail
    const frontRail = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(1.884, 0.024, 0.012)),
      deskEdgeMat
    );
    frontRail.position.set(0, 0.875, 0.748);
    deskGroup.add(frontRail);

    // Inlaid stitched dark leather desk blotter
    const blotterMat = trackScene(
      new THREE.MeshStandardMaterial({
        map: trackScene(makeDeskBlotterTexture(maxAniso)),
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    const blotter = new THREE.Mesh(trackScene(new THREE.BoxGeometry(1.06, 0.006, 0.42)), blotterMat);
    blotter.position.set(0.0, 0.89, 0.46);
    blotter.receiveShadow = true;
    deskGroup.add(blotter);

    // Audio-reactive recessed status LED strip on desk front edge
    micRingMat = trackScene(
      new THREE.MeshStandardMaterial({
        color: 0x0a0a0a,
        emissive: 0x0a0a0a,
        emissiveIntensity: 0.75,
        roughness: 0.24,
        metalness: 0.2,
      })
    );
    const deskStatusStrip = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(1.84, 0.009, 0.01)),
      micRingMat
    );
    deskStatusStrip.position.set(0, 0.876, 0.752);
    deskGroup.add(deskStatusStrip);

    // Grounded architectural legs + front modesty apron
    const legGeo = trackScene(new THREE.BoxGeometry(0.065, 0.835, 0.48));
    const leftLeg = new THREE.Mesh(legGeo, deskEdgeMat);
    leftLeg.position.set(-0.87, 0.4175, 0.46);
    leftLeg.castShadow = !isSoftwareGl;
    leftLeg.receiveShadow = true;
    deskGroup.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, deskEdgeMat);
    rightLeg.position.set(0.87, 0.4175, 0.46);
    rightLeg.castShadow = !isSoftwareGl;
    rightLeg.receiveShadow = true;
    deskGroup.add(rightLeg);

    const apronMat = trackScene(
      new THREE.MeshStandardMaterial({ color: 0x1a1a21, roughness: 0.62, metalness: 0.14 })
    );
    const frontApron = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(1.68, 0.44, 0.03)),
      apronMat
    );
    frontApron.position.set(0, 0.615, 0.68);
    frontApron.receiveShadow = true;
    deskGroup.add(frontApron);

    // 1. Multi-part Broadcast Condenser Microphone + Shock Mount + XLR
    const micAssembly = new THREE.Group();
    micAssembly.position.set(-0.46, 0.887, 0.47);
    micAssembly.rotation.y = 0.28;
    makeDeskShadow(-0.46, 0.47, 0.22, 0.22, 0.5);

    const rubberFoot = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.082, 0.084, 0.008, 32)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.92, metalness: 0.05 }))
    );
    rubberFoot.position.y = 0.004;
    micAssembly.add(rubberFoot);

    const micBase = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.068, 0.08, 0.022, 32)),
      darkMetalMat
    );
    micBase.position.y = 0.018;
    micBase.castShadow = !isSoftwareGl;
    micBase.receiveShadow = true;
    micAssembly.add(micBase);

    const micBaseCollar = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.022, 0.03, 0.016, 24)),
      chromeMat
    );
    micBaseCollar.position.y = 0.034;
    micAssembly.add(micBaseCollar);

    const lowerTube = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.011, 0.012, 0.088, 20)),
      darkMetalMat
    );
    lowerTube.position.y = 0.082;
    micAssembly.add(lowerTube);

    const clutchRing = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.0165, 0.0165, 0.022, 20)),
      chromeMat
    );
    clutchRing.position.y = 0.128;
    micAssembly.add(clutchRing);

    const upperTube = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.0085, 0.0085, 0.062, 16)),
      chromeMat
    );
    upperTube.position.y = 0.162;
    micAssembly.add(upperTube);

    const tiltHub = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.013, 0.013, 0.032, 18)),
      darkMetalMat
    );
    tiltHub.rotation.z = Math.PI / 2;
    tiltHub.position.y = 0.194;
    micAssembly.add(tiltHub);

    const thumbScrew = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 14)),
      brassMat
    );
    thumbScrew.rotation.z = Math.PI / 2;
    thumbScrew.position.set(0.022, 0.194, 0);
    micAssembly.add(thumbScrew);

    const micHead = new THREE.Group();
    micHead.position.set(0, 0.214, -0.004);
    micHead.rotation.x = -0.26;
    micAssembly.add(micHead);

    const shockOuter = new THREE.Mesh(
      trackScene(new THREE.TorusGeometry(0.056, 0.005, 12, 32)),
      darkMetalMat
    );
    shockOuter.rotation.x = Math.PI / 2;
    shockOuter.position.y = 0.012;
    micHead.add(shockOuter);

    const shockOuterTop = new THREE.Mesh(
      trackScene(new THREE.TorusGeometry(0.056, 0.0045, 12, 32)),
      darkMetalMat
    );
    shockOuterTop.rotation.x = Math.PI / 2;
    shockOuterTop.position.y = 0.056;
    micHead.add(shockOuterTop);

    const shockInner = new THREE.Mesh(
      trackScene(new THREE.TorusGeometry(0.029, 0.0045, 10, 24)),
      darkMetalMat
    );
    shockInner.rotation.x = Math.PI / 2;
    shockInner.position.y = 0.032;
    micHead.add(shockInner);

    const bandMat = trackScene(
      new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.85, metalness: 0.1 })
    );
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const sx = Math.cos(ang) * 0.055;
      const sz = Math.sin(ang) * 0.055;
      const strut = new THREE.Mesh(
        trackScene(new THREE.CylinderGeometry(0.0028, 0.0028, 0.048, 8)),
        chromeMat
      );
      strut.position.set(sx, 0.034, sz);
      micHead.add(strut);

      const band = new THREE.Mesh(
        trackScene(new THREE.CylinderGeometry(0.0018, 0.0018, 0.044, 6)),
        bandMat
      );
      band.position.set(Math.cos(ang) * 0.042, 0.04, Math.sin(ang) * 0.042);
      band.lookAt(Math.cos(ang) * 0.028, 0.026, Math.sin(ang) * 0.028);
      band.rotateX(Math.PI / 2);
      micHead.add(band);
    }

    const bodyMat = trackScene(
      new THREE.MeshPhysicalMaterial({
        color: 0x272b36,
        metalness: 0.72,
        roughness: 0.28,
        clearcoat: 0.35,
      })
    );
    const micBody = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.026, 0.024, 0.088, 28)),
      bodyMat
    );
    micBody.position.y = 0.03;
    micBody.castShadow = !isSoftwareGl;
    micHead.add(micBody);

    const xlrPlug = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.014, 0.013, 0.022, 18)),
      darkMetalMat
    );
    xlrPlug.position.y = -0.024;
    micHead.add(xlrPlug);

    const micCollar = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.0285, 0.0285, 0.012, 28)),
      chromeMat
    );
    micCollar.position.y = 0.078;
    micHead.add(micCollar);

    const micLed = new THREE.Mesh(
      trackScene(new THREE.SphereGeometry(0.0042, 12, 12)),
      micRingMat
    );
    micLed.position.set(0, 0.06, 0.0255);
    micHead.add(micLed);

    const gainKnob = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 14)),
      brassMat
    );
    gainKnob.rotation.z = Math.PI / 2;
    gainKnob.position.set(-0.029, 0.056, 0.004);
    micHead.add(gainKnob);

    const meshTex = trackScene(makeMicMeshTexture(maxAniso));
    const grilleMat = trackScene(
      new THREE.MeshStandardMaterial({
        map: meshTex,
        bumpMap: meshTex,
        bumpScale: 0.0035,
        metalness: 0.84,
        roughness: 0.3,
      })
    );
    const grilleCyl = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.028, 0.0275, 0.056, 28)),
      grilleMat
    );
    grilleCyl.position.y = 0.112;
    grilleCyl.castShadow = !isSoftwareGl;
    micHead.add(grilleCyl);

    const grilleDome = new THREE.Mesh(
      trackScene(new THREE.SphereGeometry(0.028, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)),
      grilleMat
    );
    grilleDome.position.y = 0.14;
    micHead.add(grilleDome);

    const midCrown = new THREE.Mesh(
      trackScene(new THREE.TorusGeometry(0.0285, 0.0022, 8, 28)),
      chromeMat
    );
    midCrown.rotation.x = Math.PI / 2;
    midCrown.position.y = 0.138;
    micHead.add(midCrown);

    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(
        trackScene(new THREE.BoxGeometry(0.0045, 0.058, 0.006)),
        chromeMat
      );
      rib.position.set(side * 0.0278, 0.111, 0);
      micHead.add(rib);
    }

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.19, -0.02),
      new THREE.Vector3(-0.04, 0.1, -0.05),
      new THREE.Vector3(-0.06, 0.015, -0.1),
      new THREE.Vector3(-0.02, 0.009, -0.19),
      new THREE.Vector3(0.06, 0.009, -0.27),
    ]);
    const cableMesh = new THREE.Mesh(
      trackScene(new THREE.TubeGeometry(cableCurve, 28, 0.0048, 10, false)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0x16171c, roughness: 0.72, metalness: 0.12 }))
    );
    micAssembly.add(cableMesh);
    deskGroup.add(micAssembly);

    // 2. Wooden Clipboard, Fanned Rubric Papers & Hexagonal #2 Pencil
    const folioGroup = new THREE.Group();
    folioGroup.position.set(0.42, 0.889, 0.46);
    folioGroup.rotation.y = -0.22;
    makeDeskShadow(0.42, 0.46, 0.4, 0.44, 0.34);

    const boardMat = trackScene(
      new THREE.MeshStandardMaterial({ color: 0x5d3f28, roughness: 0.68, metalness: 0.05 })
    );
    const clipboard = new THREE.Mesh(trackScene(new THREE.BoxGeometry(0.285, 0.008, 0.35)), boardMat);
    clipboard.position.y = 0.004;
    clipboard.castShadow = !isSoftwareGl;
    clipboard.receiveShadow = true;
    folioGroup.add(clipboard);

    const clipPlate = new THREE.Mesh(trackScene(new THREE.BoxGeometry(0.11, 0.008, 0.036)), chromeMat);
    clipPlate.position.set(0, 0.015, -0.15);
    folioGroup.add(clipPlate);

    const clipBar = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.005, 0.005, 0.118, 14)),
      chromeMat
    );
    clipBar.rotation.z = Math.PI / 2;
    clipBar.position.set(0, 0.018, -0.132);
    folioGroup.add(clipBar);

    const clipWire = new THREE.Mesh(
      trackScene(new THREE.TorusGeometry(0.022, 0.0028, 8, 20, Math.PI)),
      chromeMat
    );
    clipWire.rotation.x = Math.PI / 2;
    clipWire.position.set(0, 0.016, -0.156);
    folioGroup.add(clipWire);

    const blankSheetMat = trackScene(
      new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.88, metalness: 0.02 })
    );
    const sheetBottom = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(0.25, 0.0025, 0.3)),
      blankSheetMat
    );
    sheetBottom.position.set(-0.004, 0.0092, 0.012);
    sheetBottom.rotation.y = 0.04;
    sheetBottom.receiveShadow = true;
    folioGroup.add(sheetBottom);

    const sheetMid = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(0.25, 0.0025, 0.3)),
      blankSheetMat
    );
    sheetMid.position.set(0.003, 0.0118, 0.01);
    sheetMid.rotation.y = -0.025;
    sheetMid.receiveShadow = true;
    folioGroup.add(sheetMid);

    const rubricTex = trackScene(makeRubricPaperTexture(maxAniso));
    const sheetTopMat = trackScene(
      new THREE.MeshStandardMaterial({ map: rubricTex, roughness: 0.94, metalness: 0.0 })
    );
    const sheetTop = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(0.25, 0.0025, 0.3)),
      sheetTopMat
    );
    sheetTop.position.set(0, 0.0145, 0.01);
    sheetTop.receiveShadow = true;
    folioGroup.add(sheetTop);

    const pencilGroup = new THREE.Group();
    pencilGroup.position.set(0.088, 0.021, 0.035);
    pencilGroup.rotation.y = 0.32;
    pencilGroup.rotation.x = Math.PI / 2;

    const pencilBarrel = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.0052, 0.0052, 0.165, 6)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.42, metalness: 0.05 }))
    );
    pencilGroup.add(pencilBarrel);

    const ferrule = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.0054, 0.0054, 0.018, 12)),
      brassMat
    );
    ferrule.position.y = -0.09;
    pencilGroup.add(ferrule);

    const eraser = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.005, 0.005, 0.016, 12)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0xf28ba6, roughness: 0.86, metalness: 0.02 }))
    );
    eraser.position.y = -0.106;
    pencilGroup.add(eraser);

    const woodCone = new THREE.Mesh(
      trackScene(new THREE.ConeGeometry(0.0052, 0.024, 12)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0xe3c396, roughness: 0.78, metalness: 0.02 }))
    );
    woodCone.position.y = 0.094;
    pencilGroup.add(woodCone);

    const graphiteTip = new THREE.Mesh(
      trackScene(new THREE.ConeGeometry(0.0019, 0.0085, 8)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.45, metalness: 0.3 }))
    );
    graphiteTip.position.y = 0.1025;
    pencilGroup.add(graphiteTip);
    folioGroup.add(pencilGroup);

    deskGroup.add(folioGroup);

    // 3. Retro Speckled Stoneware Coffee Mug
    const mugGroup = new THREE.Group();
    mugGroup.position.set(0.69, 0.887, 0.48);
    mugGroup.rotation.y = -0.4;
    makeDeskShadow(0.69, 0.48, 0.16, 0.16, 0.42);

    const mugWrapTex = trackScene(makeMugWrapTexture(maxAniso));
    const mugWall = new THREE.Mesh(
      trackScene(new THREE.CylinderGeometry(0.044, 0.041, 0.1, 28, 1, false)),
      trackScene(new THREE.MeshStandardMaterial({ map: mugWrapTex, roughness: 0.42, metalness: 0.03 }))
    );
    mugWall.position.y = 0.05;
    mugWall.rotation.y = Math.PI;
    mugWall.castShadow = !isSoftwareGl;
    mugWall.receiveShadow = true;
    mugGroup.add(mugWall);

    const mugRim = new THREE.Mesh(
      trackScene(new THREE.TorusGeometry(0.0425, 0.0038, 10, 28)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0x1d5cd6, roughness: 0.24, metalness: 0.05 }))
    );
    mugRim.rotation.x = Math.PI / 2;
    mugRim.position.y = 0.099;
    mugGroup.add(mugRim);

    const coffeeSurface = new THREE.Mesh(
      trackScene(new THREE.CircleGeometry(0.039, 24)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0x26150c, roughness: 0.18, metalness: 0.08 }))
    );
    coffeeSurface.rotation.x = -Math.PI / 2;
    coffeeSurface.position.y = 0.095;
    mugGroup.add(coffeeSurface);

    const mugHandle = new THREE.Mesh(
      trackScene(new THREE.TorusGeometry(0.026, 0.006, 10, 20, Math.PI * 1.25)),
      trackScene(new THREE.MeshStandardMaterial({ color: 0xf4eee3, roughness: 0.3, metalness: 0.04 }))
    );
    mugHandle.rotation.z = -Math.PI * 0.62;
    mugHandle.position.set(0.042, 0.052, 0);
    mugGroup.add(mugHandle);

    deskGroup.add(mugGroup);

    // 4. Low-Profile Angled Wood & Brass Retro Desk Nameplate
    const plateGroup = new THREE.Group();
    plateGroup.position.set(0.0, 0.893, 0.69);
    const plateBase = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(0.28, 0.012, 0.048)),
      boardMat
    );
    plateBase.position.y = 0.006;
    plateBase.castShadow = !isSoftwareGl;
    plateBase.receiveShadow = true;
    plateGroup.add(plateBase);

    const plateFace = new THREE.Mesh(
      trackScene(new THREE.BoxGeometry(0.264, 0.052, 0.008)),
      trackScene(
        new THREE.MeshStandardMaterial({
          map: trackScene(makeNameplateTexture(maxAniso)),
          roughness: 0.82,
          metalness: 0.08,
        })
      )
    );
    plateFace.position.set(0, 0.028, -0.004);
    plateFace.rotation.x = -0.34;
    plateGroup.add(plateFace);

    deskGroup.add(plateGroup);
    scene.add(deskGroup);

    // LookAt target for lifelike VRM eye contact
    lookAtTargetObj = new THREE.Object3D();
    lookAtTargetObj.position.set(0, 1.45, 2.2);
    scene.add(lookAtTargetObj);

    // Root container for loaded VRM / Live3D GLB avatar
    avatarRootGroup = new THREE.Group();
    scene.add(avatarRootGroup);

    // Floating pixelated anime-style swaying '?' / '?!' reaction cluster beside examiner's head
    confusionCueGroup = new THREE.Group();
    confusionCueGroup.visible = false;
    confusionCueGroup.position.set(0, avatarEyeY, 0);

    const cueSpecs: Array<{
      kind: 'confusion' | 'bulb' | 'dots';
      glyph: AnimeCueGlyph;
      palette: { fill: string; highlight: string; shade: string };
      offset: [number, number, number];
      scale: number;
      tilt: number;
      swaySpeed: number;
      swayAmp: number;
      bobSpeed: number;
      bobAmp: number;
      phase: number;
      threshold: number;
    }> = [
      {
        kind: 'confusion',
        glyph: '?',
        palette: { fill: '#2370E8', highlight: '#C5E2FA', shade: '#164BB0' },
        offset: [0.19, 0.1, 0.06],
        scale: 0.125,
        tilt: -0.12,
        swaySpeed: 3.1,
        swayAmp: 0.18,
        bobSpeed: 2.3,
        bobAmp: 0.012,
        phase: 0.0,
        threshold: 0.24,
      },
      {
        kind: 'confusion',
        glyph: '?',
        palette: { fill: '#D873B3', highlight: '#FCE0F2', shade: '#9E3F7C' },
        offset: [0.27, 0.16, 0.04],
        scale: 0.092,
        tilt: -0.24,
        swaySpeed: 3.7,
        swayAmp: 0.21,
        bobSpeed: 2.8,
        bobAmp: 0.01,
        phase: 1.55,
        threshold: 0.52,
      },
      {
        kind: 'confusion',
        glyph: '?!',
        palette: { fill: '#FF5A5A', highlight: '#FFD4D4', shade: '#C42F2F' },
        offset: [-0.2, 0.12, 0.06],
        scale: 0.12,
        tilt: 0.16,
        swaySpeed: 3.4,
        swayAmp: 0.19,
        bobSpeed: 2.6,
        bobAmp: 0.011,
        phase: 3.1,
        threshold: 0.74,
      },
      {
        kind: 'bulb',
        glyph: 'bulb',
        palette: { fill: '#FFD84D', highlight: '#FFF5B8', shade: '#D98C1A' },
        offset: [0.21, 0.15, 0.06],
        scale: 0.135,
        tilt: -0.1,
        swaySpeed: 2.8,
        swayAmp: 0.12,
        bobSpeed: 3.2,
        bobAmp: 0.014,
        phase: 0.6,
        threshold: 0.2,
      },
      {
        kind: 'dots',
        glyph: 'dots',
        palette: { fill: '#8FA8FF', highlight: '#D6E2FF', shade: '#4B63BF' },
        offset: [-0.21, 0.13, 0.06],
        scale: 0.125,
        tilt: 0.06,
        swaySpeed: 1.8,
        swayAmp: 0.06,
        bobSpeed: 2.6,
        bobAmp: 0.012,
        phase: 2.0,
        threshold: 0.0,
      },
    ];

    animeCueSprites = cueSpecs.map((spec) => {
      const tex = trackScene(makeAnimeCueTexture(spec.glyph, spec.palette));
      const mat = trackScene(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          opacity: 0,
          depthTest: true,
          depthWrite: false,
        })
      );
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(spec.offset[0], spec.offset[1], spec.offset[2]);
      sprite.scale.set(0.001, 0.001, 1);
      sprite.renderOrder = 12;
      confusionCueGroup?.add(sprite);
      return {
        sprite,
        kind: spec.kind,
        baseOffset: spec.offset,
        baseScale: spec.scale,
        baseTilt: spec.tilt,
        swaySpeed: spec.swaySpeed,
        swayAmp: spec.swayAmp,
        bobSpeed: spec.bobSpeed,
        bobAmp: spec.bobAmp,
        phase: spec.phase,
        threshold: spec.threshold,
        pop: 0,
      };
    });

    scene.add(confusionCueGroup);
  }

  function updateAnimeConfusionCues(dt: number, t: number): void {
    if (!confusionCueGroup || animeCueSprites.length === 0) return;

    // Anchor snugly to live head bone world position (temple / hairline height)
    let anchorX = 0;
    let anchorY = avatarEyeY;
    let anchorZ = 0;
    if (currentVrm?.humanoid) {
      const headNode = currentVrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Head);
      if (headNode) {
        headNode.getWorldPosition(_headWorldPos);
        anchorX = _headWorldPos.x;
        anchorY = _headWorldPos.y + 0.05;
        anchorZ = _headWorldPos.z;
      }
    } else if (currentGlbRig?.headBone) {
      currentGlbRig.headBone.getWorldPosition(_headWorldPos);
      anchorX = _headWorldPos.x;
      anchorY = _headWorldPos.y + 0.04;
      anchorZ = _headWorldPos.z;
    }

    _cueAnchorTarget.set(anchorX, anchorY, anchorZ);
    confusionCueGroup.position.x = THREE.MathUtils.damp(
      confusionCueGroup.position.x,
      _cueAnchorTarget.x,
      10,
      dt
    );
    confusionCueGroup.position.y = THREE.MathUtils.damp(
      confusionCueGroup.position.y,
      _cueAnchorTarget.y,
      10,
      dt
    );
    confusionCueGroup.position.z = THREE.MathUtils.damp(
      confusionCueGroup.position.z,
      _cueAnchorTarget.z,
      10,
      dt
    );

    const prof = DEMEANOR_PROFILES[currentDemeanor];
    let anyVisible = false;
    for (const item of animeCueSprites) {
      let wantsVisible = false;
      let kindScale = 1;
      if (item.kind === 'confusion') {
        wantsVisible = smoothConfusion >= item.threshold;
      } else if (item.kind === 'bulb') {
        wantsVisible =
          liveReactionCuesEnabled && prof.extraSpriteScale > 0 && impressedReaction > 0.2;
        kindScale = prof.extraSpriteScale;
      } else if (item.kind === 'dots') {
        wantsVisible =
          liveReactionCuesEnabled &&
          prof.extraSpriteScale > 0 &&
          (currentMood === 'thinking' || currentMood === 'prep') &&
          smoothConfusion < 0.3;
        kindScale = prof.extraSpriteScale;
      }
      const targetPop = wantsVisible ? 1 : 0;
      const lambda = wantsVisible ? 9.5 : 8.0;
      item.pop = THREE.MathUtils.damp(item.pop, targetPop, lambda, dt);
      if (item.pop < 0.008) {
        item.pop = 0;
        item.sprite.visible = false;
        continue;
      }

      anyVisible = true;
      item.sprite.visible = true;
      // Playful anime overshoot on pop-in
      const elastic = item.pop * (1 + 0.2 * Math.sin(item.pop * Math.PI));
      const scale = Math.max(0.001, item.baseScale * elastic * kindScale);
      item.sprite.scale.set(scale, scale, 1);

      const sway = Math.sin(t * item.swaySpeed + item.phase) * item.swayAmp;
      const bob = Math.sin(t * item.bobSpeed + item.phase) * item.bobAmp;
      const liftIn = (1 - item.pop) * -0.05;

      item.sprite.position.set(
        item.baseOffset[0] + Math.sin(t * item.swaySpeed * 0.5 + item.phase) * 0.008,
        item.baseOffset[1] + bob + liftIn,
        item.baseOffset[2]
      );
      item.sprite.material.rotation = item.baseTilt + sway;
      item.sprite.material.opacity = THREE.MathUtils.clamp(item.pop * 1.15, 0, 1);
    }

    confusionCueGroup.visible = anyVisible;
  }

  function animateVrmAvatar(vrm: VRM, dt: number, t: number, vocalOpen: number): void {
    const h = vrm.humanoid;
    const expr = vrm.expressionManager;
    const prof = DEMEANOR_PROFILES[currentDemeanor];

    // 1. Subtle breathing & natural upper-body posture
    const spine = h?.getNormalizedBoneNode(VRMHumanBoneName.Spine);
    const chest = h?.getNormalizedBoneNode(VRMHumanBoneName.Chest);
    const neck = h?.getNormalizedBoneNode(VRMHumanBoneName.Neck);
    const head = h?.getNormalizedBoneNode(VRMHumanBoneName.Head);

    const breathAmp = currentMood === 'prep' ? 0.011 : 0.016;
    const breathSpeed = currentMood === 'prep' ? 1.15 : 1.45;
    const breath = Math.sin(t * breathSpeed) * breathAmp;
    const confusion = smoothConfusion * prof.confusionScale;
    const postureLean =
      confusion * 0.028 + softListenLean * 0.032 + reactLean + reactSigh;
    if (spine) {
      spine.rotation.x = THREE.MathUtils.damp(spine.rotation.x, breath + postureLean, 6, dt);
    }
    if (chest) {
      chest.rotation.x = THREE.MathUtils.damp(
        chest.rotation.x,
        breath * 0.7 + confusion * 0.032 + softListenLean * 0.032 + reactLean + reactSigh,
        6,
        dt
      );
      chest.rotation.y = THREE.MathUtils.damp(chest.rotation.y, Math.sin(t * 0.38) * 0.025, 4, dt);
    }

    // 2. Expressive Head & Neck Kinematics
    let targetPitch = Math.sin(t * 0.85) * 0.022;
    let targetYaw = Math.sin(t * 0.52) * 0.04 + pointerNdcX * 0.07;
    let targetRoll = Math.sin(t * 0.41) * 0.02;

    if (currentMood === 'speaking' || smoothExaminerLevel > 0.04) {
      const tonePitchBoost =
        speechTone === 'question' ? -0.025 : speechTone === 'challenge' ? 0.015 : 0;
      targetPitch +=
        Math.sin(t * 4.4) * 0.032 * Math.min(1, smoothExaminerLevel * 3.0) +
        tonePitchBoost -
        vocalEmphasis * 0.025;
      targetYaw += Math.sin(t * 1.7) * 0.055;
      targetRoll +=
        Math.sin(t * 2.1) * 0.025 + (speechTone === 'question' ? 0.045 : 0);
    } else if (currentMood === 'listening') {
      // Subtle drift + triggered phrase-end acknowledgment nods (#9)
      const nodScale = Math.max(0.15, 1 - smoothConfusion * 0.85);
      const ackNod =
        ackNodTimer > 0
          ? Math.sin(((0.95 - ackNodTimer) / 0.95) * Math.PI * 3.0) * 0.072 * nodScale
          : 0;
      targetPitch += 0.024 * nodScale + ackNod + softListenLean * 0.02;
      targetRoll += 0.034;
    } else if (currentMood === 'thinking') {
      targetPitch -= 0.048;
      targetYaw += 0.085 * thinkingGazeSide;
      targetRoll -= 0.032 * thinkingGazeSide;
    } else if (currentMood === 'prep') {
      targetPitch += 0.018;
      targetRoll += 0.022;
    }

    // Clipboard / note-taking glance down toward desk (#3)
    if (clipboardGlanceWeight > 0.005) {
      targetPitch += 0.15 * clipboardGlanceWeight;
      targetYaw -= 0.06 * clipboardGlanceWeight;
    }

    // Event-driven reaction head offsets (#1, #2, #6, #7, #8, #17)
    targetPitch += reactPitch;
    targetRoll += reactRoll;

    // Inquisitive puzzled head tilt + slight chin tuck / peering lean when confused
    if (confusion > 0.01) {
      targetRoll += (0.145 + Math.sin(t * 1.4) * 0.026) * confusion;
      targetPitch -= 0.048 * confusion;
      targetYaw -= 0.058 * confusion;
    }

    if (neck) {
      neck.rotation.x = THREE.MathUtils.damp(neck.rotation.x, targetPitch * 0.45, 6, dt);
      neck.rotation.y = THREE.MathUtils.damp(neck.rotation.y, targetYaw * 0.45, 5, dt);
      neck.rotation.z = THREE.MathUtils.damp(neck.rotation.z, targetRoll * 0.45, 5, dt);
    }
    if (head) {
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetPitch * 0.55, 6, dt);
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetYaw * 0.55, 5, dt);
      head.rotation.z = THREE.MathUtils.damp(head.rotation.z, targetRoll * 0.55, 5, dt);
    }

    // Varied speaking hand/arm cadence (#18) & clipboard note jotting (#3), arms comfortably downward
    const downSign = getVrmDownArmSign(vrm);
    const leftUpper = h?.getNormalizedBoneNode(VRMHumanBoneName.LeftUpperArm);
    const leftLower = h?.getNormalizedBoneNode(VRMHumanBoneName.LeftLowerArm);
    const rightUpper = h?.getNormalizedBoneNode(VRMHumanBoneName.RightUpperArm);
    const rightLower = h?.getNormalizedBoneNode(VRMHumanBoneName.RightLowerArm);
    const idleArmBreath = Math.sin(t * breathSpeed + 0.4) * 0.014;
    const toneArmScale = speechTone === 'challenge' ? 1.32 : 1.0;
    const speakWaveBase =
      currentMood === 'speaking'
        ? Math.sin(t * 2.6) * 0.045 * (0.35 + vocalOpen) * toneArmScale
        : 0;
    const jotWave =
      clipboardGlanceWeight > 0.02
        ? Math.sin(t * 9.5) * 0.035 * clipboardGlanceWeight
        : 0;

    const leftWave = speakWaveBase * smoothGestureLeft;
    const rightWave = speakWaveBase * smoothGestureRight;

    if (leftUpper && leftLower) {
      leftUpper.rotation.z = THREE.MathUtils.damp(
        leftUpper.rotation.z,
        (1.24 - idleArmBreath - leftWave * 0.65) * downSign,
        6,
        dt
      );
      leftLower.rotation.y = THREE.MathUtils.damp(
        leftLower.rotation.y,
        -0.38 - leftWave * 1.05,
        6,
        dt
      );
    }
    if (rightUpper && rightLower) {
      rightUpper.rotation.z = THREE.MathUtils.damp(
        rightUpper.rotation.z,
        (-1.24 + idleArmBreath + rightWave + jotWave * 0.35) * downSign,
        6,
        dt
      );
      rightLower.rotation.y = THREE.MathUtils.damp(
        rightLower.rotation.y,
        0.38 + rightWave * 1.25 + jotWave,
        6,
        dt
      );
    }

    // 3. Eye Contact Target (tracks camera + pointer + saccades + gaze breaks + thinking/clipboard)
    if (lookAtTargetObj && camera) {
      let gx =
        camera.position.x +
        pointerNdcX * 0.42 +
        Math.sin(t * 0.7) * 0.04 +
        saccadeX +
        gazeBreakX;
      let gy =
        avatarEyeY +
        (currentMood === 'thinking' ? 0.18 : 0) +
        smoothConfusion * 0.03 +
        pointerNdcY * 0.22 +
        Math.cos(t * 0.5) * 0.025 +
        saccadeY +
        gazeBreakY;

      if (currentMood === 'thinking') {
        gx += 0.28 * thinkingGazeSide;
      }
      if (clipboardGlanceWeight > 0.005) {
        gx -= 0.14 * clipboardGlanceWeight;
        gy -= 0.55 * clipboardGlanceWeight;
      }

      lookAtTargetObj.position.x = THREE.MathUtils.damp(lookAtTargetObj.position.x, gx, 6, dt);
      lookAtTargetObj.position.y = THREE.MathUtils.damp(lookAtTargetObj.position.y, gy, 6, dt);
      lookAtTargetObj.position.z = Math.max(1.4, camera.position.z);
    }

    // 4. Real-Time 5-Vowel Viseme Lip-Sync + Natural Blinking + Expressions
    if (expr) {
      const vAa = vocalOpen * (0.55 + 0.45 * Math.max(0, Math.sin(t * 14.2)));
      const vOh = vocalOpen * (0.35 * Math.max(0, Math.sin(t * 9.6 + 1.4)));
      const vIh = vocalOpen * (0.32 * Math.max(0, Math.cos(t * 11.8 + 0.5)));
      const vEe = vocalOpen * (0.24 * Math.max(0, Math.sin(t * 16.5 + 2.3)));
      const vOu = vocalOpen * (0.28 * Math.max(0, Math.cos(t * 7.8 + 2.1)));

      expr.setValue(VRMExpressionPresetName.Aa, THREE.MathUtils.clamp(vAa, 0, 0.92));
      expr.setValue(VRMExpressionPresetName.Oh, THREE.MathUtils.clamp(vOh, 0, 0.7));
      expr.setValue(VRMExpressionPresetName.Ih, THREE.MathUtils.clamp(vIh, 0, 0.65));
      expr.setValue(VRMExpressionPresetName.Ee, THREE.MathUtils.clamp(vEe, 0, 0.55));
      expr.setValue(VRMExpressionPresetName.Ou, THREE.MathUtils.clamp(vOu, 0, 0.6));

      // Compute final happy target early for Duchenne eye-smiling (#15)
      const moodHappy =
        currentMood === 'listening'
          ? prof.happyBase
          : currentMood === 'speaking'
            ? prof.happyBase * (speechTone === 'warm' ? 1.15 : speechTone === 'challenge' ? 0.45 : 0.65)
            : currentMood === 'prep'
              ? 0.12
              : prof.happyBase * 0.4;
      const ackSmileBoost = ackSmileTimer > 0 && smoothConfusion < 0.35 ? 0.16 : 0;
      const rawTargetHappy = (moodHappy + ackSmileBoost + reactHappy) * prof.exprScale;
      const targetHappy = THREE.MathUtils.clamp(
        rawTargetHappy * Math.max(0, 1 - smoothConfusion * 0.92),
        0,
        0.92
      );
      const prevHappy = expr.getValue(VRMExpressionPresetName.Happy) ?? 0;
      const nextHappy = THREE.MathUtils.damp(prevHappy, targetHappy, 5, dt);
      expr.setValue(VRMExpressionPresetName.Happy, nextHappy);

      // Duchenne eye-crinkle floor (#15) + clipboard squint (#3) + confusion squint
      const duchenneBlink =
        nextHappy > 0.24 ? Math.min(0.16, (nextHappy - 0.24) * 0.24) : 0;
      const squintFloor = THREE.MathUtils.clamp(
        smoothConfusion * prof.confusionScale * (0.34 + 0.04 * Math.sin(t * 2.2)) +
          clipboardGlanceWeight * 0.1,
        0,
        0.44
      );
      const asymLeftSquint =
        squintFloor + (currentMood === 'thinking' ? 0.06 : 0) + duchenneBlink;
      const asymRightSquint =
        squintFloor * 0.84 + (currentMood === 'thinking' ? 0.04 : 0) + duchenneBlink;

      // Natural blinking with optional BlinkLeft / BlinkRight asymmetry & lag (#13, #16)
      const blinkWaveL = Math.sin(THREE.MathUtils.clamp(blinkAmount - blinkLeftLag, 0, 1) * Math.PI) * blinkPeak;
      const blinkWaveR = Math.sin(THREE.MathUtils.clamp(blinkAmount - blinkRightLag, 0, 1) * Math.PI) * blinkPeak;
      const hasBlinkLR =
        Boolean(expr.getExpression(VRMExpressionPresetName.BlinkLeft)) &&
        Boolean(expr.getExpression(VRMExpressionPresetName.BlinkRight));
      if (hasBlinkLR) {
        expr.setValue(
          VRMExpressionPresetName.BlinkLeft,
          THREE.MathUtils.clamp(Math.max(blinkWaveL, asymLeftSquint), 0, 1)
        );
        expr.setValue(
          VRMExpressionPresetName.BlinkRight,
          THREE.MathUtils.clamp(Math.max(blinkWaveR, asymRightSquint), 0, 1)
        );
      } else {
        expr.setValue(
          VRMExpressionPresetName.Blink,
          THREE.MathUtils.clamp(Math.max(blinkWaveL, asymLeftSquint), 0, 1)
        );
      }

      // Relaxed expression (#3, #4, #5, #20, reactions)
      const moodRelaxed =
        currentMood === 'prep'
          ? 0.34
          : currentMood === 'thinking'
            ? 0.22
            : prof.relaxedBase;
      const targetRelaxed = THREE.MathUtils.clamp(
        (moodRelaxed + clipboardGlanceWeight * 0.26 + reactRelaxed) * prof.exprScale * Math.max(0, 1 - smoothConfusion * 0.7),
        0,
        0.85
      );
      const prevRelaxed = expr.getValue(VRMExpressionPresetName.Relaxed) ?? 0;
      expr.setValue(
        VRMExpressionPresetName.Relaxed,
        THREE.MathUtils.damp(prevRelaxed, targetRelaxed, 5, dt)
      );

      // Surprised expression (vocal emphasis #10, thinking #4, reactions #2, #7)
      const moodSurprised =
        currentMood === 'thinking'
          ? 0.1
          : speechTone === 'question' && currentMood === 'speaking'
            ? 0.08
            : 0;
      const targetSurprised = THREE.MathUtils.clamp(
        (moodSurprised + vocalEmphasis * 0.18 + reactSurprised) * prof.exprScale,
        0,
        0.65
      );
      const prevSurprised = expr.getValue(VRMExpressionPresetName.Surprised) ?? 0;
      expr.setValue(
        VRMExpressionPresetName.Surprised,
        THREE.MathUtils.damp(prevSurprised, targetSurprised, 7, dt)
      );

      // Subtle brow furrow + quizzical inner-brow mix (gentle confusion, never hostile)
      const targetAngry =
        smoothConfusion * prof.confusionScale * 0.24 +
        (speechTone === 'challenge' && currentMood === 'speaking' ? 0.06 : 0);
      const targetSad =
        smoothConfusion * prof.confusionScale * 0.16 +
        (currentMood === 'thinking' ? 0.08 : 0);
      const prevAngry = expr.getValue(VRMExpressionPresetName.Angry) ?? 0;
      const prevSad = expr.getValue(VRMExpressionPresetName.Sad) ?? 0;
      expr.setValue(
        VRMExpressionPresetName.Angry,
        THREE.MathUtils.damp(prevAngry, targetAngry, 5, dt)
      );
      expr.setValue(
        VRMExpressionPresetName.Sad,
        THREE.MathUtils.damp(prevSad, targetSad, 5, dt)
      );

      // Optional custom/ARKit eye squint morphs (confusion + Duchenne smile #15)
      if (expr.getExpression('eyeSquintLeft')) {
        expr.setValue(
          'eyeSquintLeft',
          THREE.MathUtils.clamp(confusion * 0.68 + nextHappy * 0.34, 0, 1)
        );
      }
      if (expr.getExpression('eyeSquintRight')) {
        expr.setValue(
          'eyeSquintRight',
          THREE.MathUtils.clamp(confusion * 0.62 * 0.88 + nextHappy * 0.34, 0, 1)
        );
      }
    }

    // 5. Sub-stepped VRM SpringBones (hair, ribbon, collar physics) + ExpressionManager + LookAt
    const steps = Math.max(1, Math.min(3, Math.ceil(dt / (1 / 60))));
    const stepDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      vrm.update(stepDt);
    }
  }

  function animateGlbAvatar(rig: GlbRig, dt: number, t: number, vocalOpen: number): void {
    rig.mixer?.update(dt);
    const prof = DEMEANOR_PROFILES[currentDemeanor];
    const confusion = smoothConfusion * prof.confusionScale;
    const breathSpeed = currentMood === 'prep' ? 1.15 : 1.45;
    const breathAmp = currentMood === 'prep' ? 0.011 : 0.015;

    if (rig.spineBone) {
      rig.spineBone.rotation.x =
        rig.baseSpineRot.x +
        Math.sin(t * breathSpeed) * breathAmp +
        confusion * 0.03 +
        softListenLean * 0.03 +
        reactLean +
        reactSigh;
    }
    if (rig.headBone) {
      const nodScale = Math.max(0.15, 1 - smoothConfusion * 0.85);
      const ackNod =
        currentMood === 'listening' && ackNodTimer > 0
          ? Math.sin(((0.95 - ackNodTimer) / 0.95) * Math.PI * 3.0) * 0.068 * nodScale
          : 0;
      const pitch =
        rig.baseHeadRot.x +
        Math.sin(t * 0.9) * 0.022 +
        (currentMood === 'listening' ? 0.024 * nodScale + ackNod + softListenLean * 0.02 : 0) +
        (currentMood === 'thinking' ? -0.048 : 0) +
        clipboardGlanceWeight * 0.15 +
        reactPitch -
        vocalEmphasis * 0.025 -
        confusion * 0.045;
      const yaw =
        rig.baseHeadRot.y +
        Math.sin(t * 0.55) * 0.04 +
        pointerNdcX * 0.06 +
        (currentMood === 'speaking' ? Math.sin(t * 1.8) * 0.05 : 0) +
        (currentMood === 'thinking' ? 0.08 * thinkingGazeSide : 0) -
        clipboardGlanceWeight * 0.06 -
        confusion * 0.055;
      const roll =
        rig.baseHeadRot.z +
        (0.14 + Math.sin(t * 1.4) * 0.025) * confusion +
        (currentMood === 'thinking' ? -0.03 * thinkingGazeSide : 0) +
        reactRoll;
      rig.headBone.rotation.x = THREE.MathUtils.damp(rig.headBone.rotation.x, pitch, 6, dt);
      rig.headBone.rotation.y = THREE.MathUtils.damp(rig.headBone.rotation.y, yaw, 5, dt);
      rig.headBone.rotation.z = THREE.MathUtils.damp(rig.headBone.rotation.z, roll, 5, dt);
    }

    // Drive Ready Player Me / ARKit / Live3D morph targets if present
    const moodHappy =
      currentMood === 'listening'
        ? prof.happyBase
        : currentMood === 'speaking'
          ? prof.happyBase * 0.65
          : currentMood === 'prep'
            ? 0.12
            : prof.happyBase * 0.4;
    const smile = THREE.MathUtils.clamp(
      (moodHappy + (ackSmileTimer > 0 && smoothConfusion < 0.35 ? 0.16 : 0) + reactHappy) *
        prof.exprScale *
        Math.max(0, 1 - smoothConfusion * 0.92),
      0,
      0.92
    );
    const duchenneBlink = smile > 0.24 ? Math.min(0.16, (smile - 0.24) * 0.24) : 0;
    const blinkL = Math.sin(THREE.MathUtils.clamp(blinkAmount - blinkLeftLag, 0, 1) * Math.PI) * blinkPeak;
    const blinkR = Math.sin(THREE.MathUtils.clamp(blinkAmount - blinkRightLag, 0, 1) * Math.PI) * blinkPeak;
    const squintFloor = confusion * 0.34 + clipboardGlanceWeight * 0.1 + duchenneBlink;

    setGlbMorph(rig, ['jawOpen', 'viseme_aa', 'mouthOpen', 'MouthOpen', 'A', 'aa'], vocalOpen * 0.85);
    setGlbMorph(rig, ['viseme_O', 'mouthFunnel', 'O', 'oh'], vocalOpen * 0.35 * Math.abs(Math.sin(t * 9.5)));
    setGlbMorph(rig, ['eyeBlinkLeft', 'eyesClosed', 'blink_L', 'Blink'], THREE.MathUtils.clamp(Math.max(blinkL, squintFloor), 0, 1));
    setGlbMorph(rig, ['eyeBlinkRight', 'blink_R'], THREE.MathUtils.clamp(Math.max(blinkR, squintFloor * 0.86), 0, 1));
    setGlbMorph(rig, ['eyeSquintLeft'], THREE.MathUtils.clamp(confusion * 0.72 + smile * 0.34, 0, 1));
    setGlbMorph(rig, ['eyeSquintRight'], THREE.MathUtils.clamp(confusion * 0.62 + smile * 0.34, 0, 1));
    setGlbMorph(rig, ['browDownLeft'], confusion * 0.36);
    setGlbMorph(rig, ['browDownRight'], confusion * 0.32);
    setGlbMorph(rig, ['browInnerUp'], THREE.MathUtils.clamp(confusion * 0.2 + vocalEmphasis * 0.22 + reactSurprised * 0.4, 0, 1));
    setGlbMorph(rig, ['mouthSmileLeft', 'mouthSmile', 'smile'], smile);
    setGlbMorph(rig, ['mouthSmileRight'], smile);
  }

  function startLoop(): void {
    if (!renderer || !scene || !camera) return;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void): void => {
      if (!renderer || !isMounted) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = (): void => {
        if (!isMounted) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = (): void => {
      if (!isMounted || !renderer || !scene || !camera) return;
      const unClampedDt = clock.getDelta();
      if (unClampedDt > 0.25 && currentVrm) {
        currentVrm.scene.updateMatrixWorld(true);
        currentVrm.springBoneManager?.reset();
      }
      const rawDt = Math.min(0.05, unClampedDt);

      if (!isPaused) {
        const dt = rawDt;
        elapsedAnimTime += dt;
        const t = elapsedAnimTime;

        smoothExaminerLevel = THREE.MathUtils.damp(smoothExaminerLevel, targetExaminerLevel, 16, dt);
        smoothStudentLevel = THREE.MathUtils.damp(smoothStudentLevel, targetStudentLevel, 10, dt);

        // Hold & decay timer for speech-driven confusion so cues never flicker or get stuck
        if (speechConfusionTarget > 0) {
          if (speechConfusionHoldTimer > 0) {
            speechConfusionHoldTimer = Math.max(0, speechConfusionHoldTimer - dt);
          } else {
            speechConfusionTarget = Math.max(0, speechConfusionTarget - dt * 0.38);
          }
        }
        const effectiveConfusion = Math.max(speechConfusionTarget, absenceConfusionTarget);
        const confusionLambda = effectiveConfusion > smoothConfusion ? 5.2 : 3.4;
        smoothConfusion = THREE.MathUtils.damp(
          smoothConfusion,
          effectiveConfusion,
          confusionLambda,
          dt
        );
        if (smoothConfusion < 0.004 && effectiveConfusion === 0) {
          smoothConfusion = 0;
        }

        const vocalOpen = THREE.MathUtils.clamp(
          smoothExaminerLevel * 2.5 +
            (currentMood === 'speaking' ? Math.abs(Math.sin(t * 13.5)) * 0.12 : 0),
          0,
          1
        );

        // Event-driven reaction envelope (#1, #2, #6, #7, #8, #17)
        reactHappy = 0;
        reactRelaxed = 0;
        reactSurprised = 0;
        reactPitch = 0;
        reactRoll = 0;
        reactLean = 0;
        reactSigh = 0;
        if (activeReaction) {
          reactionElapsed += dt;
          const p = THREE.MathUtils.clamp(reactionElapsed / Math.max(0.1, reactionDuration), 0, 1);
          const env =
            smoothstep01(0, 0.22, p) * (1 - smoothstep01(0.72, 1, p)) * reactionIntensity;
          if (activeReaction === 'greeting') {
            reactHappy = 0.42 * env;
            reactRelaxed = 0.28 * env;
            reactPitch = 0.085 * Math.sin(p * Math.PI) * reactionIntensity;
          } else if (activeReaction === 'impressed') {
            const surpEnv = p < 0.3 ? smoothstep01(0, 0.14, p) : 1 - smoothstep01(0.3, 0.6, p);
            reactSurprised = 0.28 * surpEnv * reactionIntensity;
            reactHappy = 0.38 * smoothstep01(0.22, 0.45, p) * (1 - smoothstep01(0.76, 1, p)) * reactionIntensity;
            reactLean = 0.035 * env;
            reactPitch = -0.02 * env;
            impressedReaction = env;
          } else if (activeReaction === 'encouraging') {
            reactHappy = 0.3 * env;
            reactRelaxed = 0.22 * env;
            reactRoll = 0.075 * env;
            reactLean = 0.025 * env;
          } else if (activeReaction === 'wrap_up') {
            const surpEnv = p < 0.35 ? smoothstep01(0, 0.12, p) : 1 - smoothstep01(0.35, 0.6, p);
            reactSurprised = 0.22 * surpEnv * reactionIntensity;
            reactHappy = 0.36 * env;
            reactPitch = 0.065 * Math.sin(p * Math.PI * 4) * env;
          } else if (activeReaction === 'closing') {
            reactHappy = 0.54 * env;
            reactRelaxed = 0.3 * env;
            reactPitch = 0.11 * Math.sin(p * Math.PI) * reactionIntensity;
          } else if (activeReaction === 'stage_reset') {
            reactSigh = -0.024 * Math.sin(p * Math.PI * 2) * reactionIntensity;
            reactRelaxed = 0.32 * env;
          }
          if (reactionElapsed >= reactionDuration) {
            activeReaction = null;
            reactionElapsed = 0;
            impressedReaction = 0;
          }
        } else {
          impressedReaction = THREE.MathUtils.damp(impressedReaction, 0, 8, dt);
        }

        // Clipboard / note-taking glance timer (#3)
        if ((currentMood === 'listening' || currentMood === 'prep') && smoothConfusion < 0.25) {
          if (clipboardGlanceTimer > 0) {
            clipboardGlanceTimer = Math.max(0, clipboardGlanceTimer - dt);
            if (!clipboardGlanceHalfBlinkDone && clipboardGlanceTimer < clipboardGlanceDuration * 0.25) {
              clipboardGlanceHalfBlinkDone = true;
              triggerHalfBlink();
            }
          } else {
            clipboardGlanceCooldown -= dt;
            if (clipboardGlanceCooldown <= 0) {
              clipboardGlanceDuration = 1.3 + Math.random() * 0.8;
              clipboardGlanceTimer = clipboardGlanceDuration;
              clipboardGlanceHalfBlinkDone = false;
              clipboardGlanceCooldown = nextClipboardGlanceDelay();
              triggerHalfBlink();
            }
          }
        } else {
          clipboardGlanceTimer = 0;
        }
        clipboardGlanceWeight = THREE.MathUtils.damp(
          clipboardGlanceWeight,
          clipboardGlanceTimer > 0 ? 1 : 0,
          4.2,
          dt
        );

        // Phrase-end acknowledgment nods & micro-smile (#9)
        if (currentMood === 'listening') {
          if (smoothStudentLevel > 0.08) {
            studentSpeakStreak += dt;
          } else if (smoothStudentLevel < 0.045 && studentSpeakStreak >= 1.35) {
            studentSpeakStreak = 0;
            if (smoothConfusion < 0.35) {
              ackNodTimer = 0.95;
              ackSmileTimer = 1.15;
            }
          }
        } else {
          studentSpeakStreak = 0;
        }
        if (ackNodTimer > 0) ackNodTimer = Math.max(0, ackNodTimer - dt);
        if (ackSmileTimer > 0) ackSmileTimer = Math.max(0, ackSmileTimer - dt);

        // Vocal emphasis eyebrow raises (#10)
        avgExaminerLevel = THREE.MathUtils.damp(avgExaminerLevel, smoothExaminerLevel, 2.2, dt);
        if (currentMood === 'speaking' && smoothExaminerLevel > avgExaminerLevel + 0.065) {
          vocalEmphasis = Math.min(1, vocalEmphasis + dt * 9);
        } else {
          vocalEmphasis = THREE.MathUtils.damp(vocalEmphasis, 0, 5.5, dt);
        }

        // Listening concentration lean (#12)
        const isSoftListening =
          currentMood === 'listening' &&
          smoothStudentLevel > 0.02 &&
          smoothStudentLevel < 0.14;
        softListenLean = THREE.MathUtils.damp(
          softListenLean,
          isSoftListening ? 1 : 0,
          3.5,
          dt
        );

        // Micro-saccades & natural eye contact breaks (#14)
        saccadeTimer -= dt;
        if (saccadeTimer <= 0) {
          saccadeTimer = 1.3 + Math.random() * 2.3;
          saccadeTargetX = (Math.random() * 2 - 1) * 0.07;
          saccadeTargetY = (Math.random() * 2 - 1) * 0.035;
        }
        saccadeX = THREE.MathUtils.damp(saccadeX, saccadeTargetX, 12, dt);
        saccadeY = THREE.MathUtils.damp(saccadeY, saccadeTargetY, 12, dt);

        if (smoothConfusion < 0.25 && clipboardGlanceWeight < 0.1) {
          if (gazeBreakTimer > 0) {
            gazeBreakTimer = Math.max(0, gazeBreakTimer - dt);
            if (gazeBreakTimer === 0) {
              gazeBreakTargetX = 0;
              gazeBreakTargetY = 0;
            }
          } else {
            gazeBreakCooldown -= dt;
            if (gazeBreakCooldown <= 0) {
              gazeBreakCooldown = 6.5 + Math.random() * 7.0;
              gazeBreakTimer = 0.7 + Math.random() * 0.5;
              if (Math.random() < 0.65) {
                gazeBreakTargetX = (Math.random() < 0.5 ? -1 : 1) * 0.32;
                gazeBreakTargetY = 0;
              } else {
                gazeBreakTargetX = 0;
                gazeBreakTargetY = -0.22;
              }
            }
          }
        } else {
          gazeBreakTimer = 0;
          gazeBreakTargetX = 0;
          gazeBreakTargetY = 0;
        }
        gazeBreakX = THREE.MathUtils.damp(gazeBreakX, gazeBreakTargetX, 5.5, dt);
        gazeBreakY = THREE.MathUtils.damp(gazeBreakY, gazeBreakTargetY, 5.5, dt);

        // Varied speaking hand/arm cadence (#18)
        if (currentMood === 'speaking') {
          gestureCycleTimer -= dt;
          if (gestureCycleTimer <= 0) {
            gestureCycleTimer = 3.2 + Math.random() * 2.0;
            gestureSide =
              gestureSide === 'right'
                ? 'left'
                : gestureSide === 'left'
                  ? 'calm'
                  : gestureSide === 'calm'
                    ? 'both'
                    : 'right';
          }
        }
        const gTargetR = gestureSide === 'right' || gestureSide === 'both' ? 1 : gestureSide === 'left' ? 0.2 : 0.12;
        const gTargetL = gestureSide === 'left' || gestureSide === 'both' ? 1 : gestureSide === 'right' ? 0.2 : 0.12;
        smoothGestureRight = THREE.MathUtils.damp(smoothGestureRight, gTargetR, 3.2, dt);
        smoothGestureLeft = THREE.MathUtils.damp(smoothGestureLeft, gTargetL, 3.2, dt);

        // Natural blinking timer with ~18% double-blink & slower prep interval (#5, #13, #16)
        if (doubleBlinkPending) {
          doubleBlinkDelay -= dt;
          if (doubleBlinkDelay <= 0) {
            doubleBlinkPending = false;
            blinkAmount = 1;
            blinkPeak = 0.92;
            blinkLeftLag = 0;
            blinkRightLag = 0.018;
          }
        } else {
          blinkTimer -= dt;
          if (blinkTimer <= 0) {
            blinkAmount = 1;
            blinkPeak = 1;
            blinkLeftLag = 0;
            blinkRightLag = 0.018;
            if (Math.random() < 0.18) {
              doubleBlinkPending = true;
              doubleBlinkDelay = 0.15;
            }
            blinkTimer =
              currentMood === 'prep'
                ? 3.4 + Math.random() * 2.4
                : 2.4 + Math.random() * 3.4;
          }
        }
        blinkAmount = Math.max(0, blinkAmount - dt * 7.2);

        if (currentVrm) {
          animateVrmAvatar(currentVrm, dt, t, vocalOpen);
        } else if (currentGlbRig) {
          animateGlbAvatar(currentGlbRig, dt, t, vocalOpen);
        }
        updateAnimeConfusionCues(dt, t);

        // Desk status strip smooth color shift (no distracting pulse)
        if (micRingMat) {
          const targetCol =
            currentMood === 'speaking'
              ? _ringColorSpeaking
              : currentMood === 'listening'
                ? _ringColorListening
                : currentMood === 'thinking' || currentMood === 'prep'
                  ? _ringColorThinking
                  : _ringColorIdle;
          _ringColor.copy(micRingMat.color).lerp(targetCol, Math.min(1, dt * 8));
          micRingMat.color.copy(_ringColor);
          micRingMat.emissive.copy(_ringColor);
          micRingMat.emissiveIntensity =
            currentMood === 'speaking'
              ? 0.85 + vocalOpen * 0.9
              : currentMood === 'listening'
                ? 0.75 + smoothStudentLevel * 1.1
                : 0.35;
        }

        // Smooth damped camera preset glide (POV is locked to controlled presets)
        if (controls) {
          if (isCameraTransitioning) {
            const cfg = computeCameraPreset(currentPreset);
            _camTargetPos.set(...cfg.pos);
            _lookAtTarget.set(...cfg.target);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 6, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 6, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 6, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _lookAtTarget.x, 6, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _lookAtTarget.y, 6, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _lookAtTarget.z, 6, dt);
            if (
              camera.position.distanceTo(_camTargetPos) < 0.004 &&
              controls.target.distanceTo(_lookAtTarget) < 0.004
            ) {
              isCameraTransitioning = false;
            }
          }
          controls.update();
        }
      } else if (controls) {
        controls.update();
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();
  }

  function handlePointerMove(e: PointerEvent): void {
    if (!hostEl) return;
    const r = hostEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    pointerNdcX = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    pointerNdcY = THREE.MathUtils.clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -1, 1);
  }

  async function loadAvatarFromSavedSettings(): Promise<void> {
    const prefs = getExaminerSettings();
    syncDemeanorFromPrefs();
    currentPreset = prefs.cameraPreset;
    if (prefs.avatarPreset === 'custom') {
      const saved = await loadCustomAvatarFromDb();
      if (saved && saved.buffer && saved.buffer.byteLength > 0) {
        const blob = new Blob([saved.buffer], { type: 'application/octet-stream' });
        const blobUrl = URL.createObjectURL(blob);
        await loadAvatarInternal(blobUrl, saved.name, 'custom', true);
        return;
      }
      if (prefs.customAvatarUrl) {
        await loadAvatarInternal(
          prefs.customAvatarUrl,
          prefs.customAvatarName || 'Custom Avatar URL',
          'custom',
          false
        );
        return;
      }
    }
    const preset =
      BUILTIN_AVATARS.find((p) => p.id === prefs.avatarPreset) || BUILTIN_AVATARS[0];
    await loadAvatarInternal(preset.url, preset.name, preset.id, false);
  }

  async function initInitialAvatar(): Promise<void> {
    if (avatarInitialized && (currentVrm || currentGlbRig)) return;
    avatarInitialized = true;
    await loadAvatarFromSavedSettings();
  }

  return {
    mount(container: HTMLElement) {
      if (isMounted && hostEl === container) return;
      this.unmount();
      hostEl = container;
      isMounted = true;

      const rect = container.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width || 480));
      const height = Math.max(260, Math.floor(rect.height || 360));

      buildScene(width, height);
      if (renderer) {
        container.innerHTML = '';
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.cursor = 'default';
        container.appendChild(renderer.domElement);
      }

      container.addEventListener('pointermove', handlePointerMove, { passive: true });
      document.addEventListener('visibilitychange', handleVisibilityReset);

      let resizeRaf = 0;
      let lastObservedW = 0;
      let lastObservedH = 0;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          const w = Math.max(200, Math.floor(entry.contentRect.width));
          const h = Math.max(180, Math.floor(entry.contentRect.height));
          if (w === lastObservedW && h === lastObservedH) return;
          lastObservedW = w;
          lastObservedH = h;
          if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
          resizeRaf = window.requestAnimationFrame(() => {
            resizeRaf = 0;
            if (!isMounted || !camera || !renderer) return;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h, false);
          });
        });
        resizeObserver.observe(container);
      }

      startLoop();
      void initInitialAvatar();
    },

    unmount() {
      isMounted = false;
      isPaused = false;
      avatarInitialized = false;
      avatarLoadToken++;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      frameId = 0;

      if (hostEl) {
        hostEl.removeEventListener('pointermove', handlePointerMove);
      }
      document.removeEventListener('visibilitychange', handleVisibilityReset);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (themeObserver) {
        themeObserver.disconnect();
        themeObserver = null;
      }

      disposeCurrentAvatar();

      if (controls) {
        controls.dispose();
        controls = null;
      }

      if (backWallTexRef) {
        try {
          backWallTexRef.dispose();
        } catch {
          // ignore
        }
        backWallTexRef = null;
      }
      backWallMatRef = null;
      floorMatRef = null;

      for (const item of sceneDisposables) {
        try {
          item.dispose();
        } catch {
          // ignore
        }
      }
      sceneDisposables.length = 0;

      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
        renderer = null;
      }

      scene = null;
      camera = null;
      hostEl = null;
      avatarRootGroup = null;
      lookAtTargetObj = null;
      micRingMat = null;
      confusionCueGroup = null;
      animeCueSprites = [];
      speechConfusionTarget = 0;
      speechConfusionHoldTimer = 0;
      absenceConfusionTarget = 0;
      smoothConfusion = 0;
      activeReaction = null;
      reactionElapsed = 0;
      reactionDuration = 0;
      reactionIntensity = 1;
      impressedReaction = 0;
      clipboardGlanceTimer = 0;
      clipboardGlanceWeight = 0;
      clipboardGlanceHalfBlinkDone = false;
      studentSpeakStreak = 0;
      ackNodTimer = 0;
      ackSmileTimer = 0;
      avgExaminerLevel = 0;
      vocalEmphasis = 0;
      speechTone = 'neutral';
      softListenLean = 0;
      saccadeX = 0;
      saccadeY = 0;
      saccadeTargetX = 0;
      saccadeTargetY = 0;
      gazeBreakTimer = 0;
      gazeBreakX = 0;
      gazeBreakY = 0;
      gazeBreakTargetX = 0;
      gazeBreakTargetY = 0;
      doubleBlinkPending = false;
      doubleBlinkDelay = 0;
      blinkPeak = 1;
      blinkLeftLag = 0;
      blinkRightLag = 0;
      gestureSide = 'right';
      smoothGestureRight = 1;
      smoothGestureLeft = 0;
    },

    setAudioLevels(examinerLevel: number, studentLevel: number) {
      targetExaminerLevel = THREE.MathUtils.clamp(examinerLevel, 0, 1);
      targetStudentLevel = THREE.MathUtils.clamp(studentLevel, 0, 1);
    },

    setMood(mood: ExaminerMood) {
      if (currentMood === 'speaking' && mood !== 'speaking' && blinkAmount < 0.25) {
        // Post-speech natural blink (#13)
        blinkAmount = 1;
        blinkPeak = 1;
        blinkLeftLag = 0;
        blinkRightLag = 0.018;
      }
      if (mood === 'thinking' && currentMood !== 'thinking') {
        thinkingGazeSide = -thinkingGazeSide;
      }
      if (mood === 'listening' && currentMood !== 'listening') {
        clipboardGlanceCooldown = nextClipboardGlanceDelay();
      }
      currentMood = mood;
    },

    setDemeanor(demeanor: ExaminerDemeanor) {
      currentDemeanor = demeanor;
      clipboardGlanceCooldown = Math.min(clipboardGlanceCooldown, nextClipboardGlanceDelay());
    },

    triggerReaction(
      kind: ExaminerReactionKind,
      opts?: { intensity?: number; durationSec?: number }
    ) {
      activeReaction = kind;
      reactionElapsed = 0;
      reactionDuration = Math.max(0.4, opts?.durationSec ?? REACTION_DEFAULT_DURATIONS[kind]);
      reactionIntensity = THREE.MathUtils.clamp(opts?.intensity ?? 1, 0.2, 1.5);
      if (kind === 'stage_reset') {
        triggerHalfBlink();
      }
    },

    setSpeechToneFromText(text: string, opts?: { isPart3?: boolean }) {
      const sample = text || '';
      if (opts?.isPart3 || SPEECH_CHALLENGE_RE.test(sample)) {
        speechTone = 'challenge';
      } else if (SPEECH_WARM_RE.test(sample)) {
        speechTone = 'warm';
      } else if (SPEECH_QUESTION_RE.test(sample)) {
        speechTone = 'question';
      } else {
        speechTone = 'neutral';
      }
    },

    setCameraPreset(preset: ExaminerCameraPreset) {
      currentPreset = preset;
      isCameraTransitioning = true;
    },

    async loadPreset(presetId: BuiltInAvatarId) {
      const preset = BUILTIN_AVATARS.find((p) => p.id === presetId) || BUILTIN_AVATARS[0];
      await deleteCustomAvatarFromDb();
      await loadAvatarInternal(preset.url, preset.name, preset.id, false);
    },

    async loadAvatarFile(file: File) {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.vrm') && !lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
        emitStatus({
          state: 'error',
          label: file.name,
          format: 'Loading',
          error: 'Unsupported file format. Please upload a .vrm (VRM 0.x / 1.0) or .glb (Live3D / Ready Player Me) avatar.',
          presetId: status.presetId,
        });
        return;
      }
      const buffer = await file.arrayBuffer();
      await saveCustomAvatarToDb(file.name, buffer);
      const blob = new Blob([buffer], { type: 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(blob);
      await loadAvatarInternal(blobUrl, file.name, 'custom', true);
    },

    async loadAvatarUrl(url: string, label?: string) {
      const clean = url.trim();
      if (!/^https?:\/\//i.test(clean) && !clean.startsWith('/')) {
        emitStatus({
          state: 'error',
          label: 'Remote Avatar',
          format: 'Loading',
          error: 'Please enter a valid https:// URL pointing directly to a .vrm or .glb model.',
          presetId: status.presetId,
        });
        return;
      }
      const inferredName = label || clean.split('/').pop()?.split('?')[0] || 'Custom VRM URL';
      await loadAvatarInternal(clean, inferredName, 'custom', false);
    },

    async clearCustomAvatar() {
      await deleteCustomAvatarFromDb();
      const preset = BUILTIN_AVATARS[0];
      await loadAvatarInternal(preset.url, preset.name, preset.id, false);
    },

    async applySavedSettings() {
      if (!isMounted) return;
      const prefs = getExaminerSettings();
      syncDemeanorFromPrefs();
      currentPreset = prefs.cameraPreset;
      isCameraTransitioning = true;
      await loadAvatarFromSavedSettings();
    },

    setPaused(paused: boolean) {
      const wasPaused = isPaused;
      isPaused = Boolean(paused);
      if (wasPaused && !isPaused && currentVrm) {
        currentVrm.scene.updateMatrixWorld(true);
        currentVrm.springBoneManager?.reset();
      }
    },

    setConfusion(level: number, opts?: { source?: ExaminerConfusionSource; holdSec?: number }) {
      const clamped = THREE.MathUtils.clamp(Number.isFinite(level) ? level : 0, 0, 1);
      const source: ExaminerConfusionSource = opts?.source === 'absence' ? 'absence' : 'speech';
      if (source === 'absence') {
        absenceConfusionTarget = clamped;
      } else {
        speechConfusionTarget = clamped;
        speechConfusionHoldTimer = clamped > 0.05 ? Math.max(1.2, opts?.holdSec ?? 3.6) : 0;
      }
    },

    clearConfusion() {
      speechConfusionTarget = 0;
      speechConfusionHoldTimer = 0;
      absenceConfusionTarget = 0;
    },

    getStatus() {
      return status;
    },

    onStatusChange(listener: (s: AvatarStatus) => void) {
      statusListeners.add(listener);
      listener(status);
      return () => {
        statusListeners.delete(listener);
      };
    },
  };
}
