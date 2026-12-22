import topics from '../data/transcribed/hsgqg-2024-25-speaking.md?raw';
import template from './fobi.html?raw';
import styles from './fobi.css?raw';
import './necFrame.css';
import type { SpeakingTest } from '../workspaceData';

const questions = Array.from(topics.matchAll(/^## Question # (\d+)[^\n]*\n\s*([^\r\n]+)/gm),
  ([, number, prompt]) => ({ label: `Question ${Number(number)}`, prompt: prompt.trim() }));

export function drawNecTest(test: SpeakingTest): SpeakingTest {
  if (test.id !== 'nec25-official-s' || !questions.length) return test;
  const question = questions[Math.floor(Math.random() * questions.length)];
  return { ...test, turns: [{ ...test.turns[0], ...question }] };
}

export type NecScreen = 'login' | 'mic' | 'opening' | 'testing' | 'saving-test' | 'draw' |
  'ready' | 'prep' | 'starting' | 'recording' | 'stopping' | 'review' | 'error' | 'submitted';

export function updateNecClock(root: ShadowRoot, screen: NecScreen, seconds: number) {
  if (screen === 'ready') root.getElementById('autoEnterSec')!.textContent = String(seconds);
  if (screen === 'testing') root.getElementById('micTimer')!.textContent = `00:00:${10 - seconds}`;
  [0, Math.floor(seconds / 60), seconds % 60].forEach((n, i) => {
    const box = root.getElementById(['timerHH', 'timerMM', 'timerSS'][i])!;
    box.textContent = String(n).padStart(2, '0');
    box.classList.toggle('timer-digit-red', screen === 'recording' && seconds <= 15);
  });
}

interface Session {
  test: SpeakingTest;
  index: number;
  screen: NecScreen;
  name: string;
  username: string;
  seconds: number;
  clipUrl: string;
  error: string;
  peaks: number[];
  act: (action: string, value?: string) => void;
}

export function drawMicWave(root: ShadowRoot, peaks: number[]) {
  const canvas = root.getElementById('micWaveformCanvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  const mid = canvas.height / 2;
  ctx.fillStyle = '#121212';
  const step = canvas.width / Math.max(180, peaks.length);
  peaks.forEach((level, i) => {
    const height = Math.max(1, level * mid);
    ctx.fillRect(i * step, mid - height, Math.max(1, step - 1), height * 2);
  });
}

function addFullscreenToggle(frame: HTMLElement) {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'nec-fullscreen';
  const update = () => {
    const expanded = document.fullscreenElement === frame || frame.classList.contains('is-expanded');
    toggle.title = expanded ? 'Thoát toàn màn hình' : 'Toàn màn hình';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-pressed', String(expanded));
    toggle.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="${expanded ? 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6' : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'}"/></svg>`;
  };
  toggle.onclick = async () => {
    if (document.fullscreenElement === frame) {
      await document.exitFullscreen();
    } else if (frame.classList.contains('is-expanded')) {
      frame.classList.remove('is-expanded');
    } else {
      try {
        await frame.requestFullscreen();
      } catch {
        // Embedded browsers may only allow expansion within the page.
        frame.classList.add('is-expanded');
      }
    }
    update();
  };
  frame.onfullscreenchange = update;
  frame.onkeydown = event => {
    if (event.key === 'Escape' && frame.classList.contains('is-expanded')) {
      frame.classList.remove('is-expanded');
      update();
    }
  };
  frame.append(toggle);
  update();
}

// Keep the original WinForms template isolated from the workspace's global styles.
export function mountNecExam(frame: HTMLElement, session: Session) {
  const { screen, test, index, seconds, clipUrl, act } = session;
  const host = frame.querySelector('div')!;
  if (!host.shadowRoot) addFullscreenToggle(frame);
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  root.querySelectorAll('audio').forEach((prev) => { prev.pause(); prev.src = ''; });
  root.innerHTML = `<style>${styles}</style>${template}`;
  const el = (id: string) => root.getElementById(id)!;
  const show = (id: string, visible = true) => el(id).classList.toggle('hidden', !visible);
  const text = (id: string, value: string) => { el(id).textContent = value; };
  const click = (id: string, action: string) => { el(id).onclick = () => act(action); };
  const login = screen === 'login';
  const mic = ['mic', 'opening', 'testing', 'saving-test'].includes(screen);
  const draw = screen === 'draw' || screen === 'ready';
  const review = screen === 'review';
  const mock = test.id === 'mock-s2';
  const turn = test.turns[index];
  const number = mock ? '1' : turn.label.replace(/^Question /, '');
  const panel = mic ? 'panelMicCheck' : draw ? 'panelPromptDraw' : review ? 'panelPostExam' : 'panelExamPhase';
  show('screenLogin', login);
  if (!login) {
    el('osClientWrap').classList.add('exam-framed');
    for (const id of ['screenExamShell', panel]) {
      show(id);
      el(id).classList.add('flex');
    }
  }
  if (login) {
    if (!mock) text('loginExamTitle', 'KỲ THI CHỌN HỌC SINH GIỎI QUỐC GIA NĂM 2026-2027');
    const username = el('loginUsername') as HTMLInputElement;
    username.value = session.username;
    // Practice credentials are local display values only.
    (el('loginPassword') as HTMLInputElement).value = 'demo';
    el('loginForm').onsubmit = event => {
      event.preventDefault();
      act('login', username.value.trim() || 'IEAFL');
    };
    click('btnExit', 'exit');
    return;
  }
  text('hdrName', session.name);
  text('hdrUsername', session.username);
  text('hdrSbd', session.username);
  text('hdrUnit', 'IEAFL');
  text('hdrPromptCode', mic || draw ? '' : number);
  if (mock) {
    const duration = (sec: number) => sec % 60 ? `${sec} GIÂY` : `${sec / 60} PHÚT`;
    text('hdrNoticeText', `TIẾNG ANH | CÂU ${index + 1}/${test.turns.length} | ${
      turn.prepSec ? `CHUẨN BỊ ${duration(turn.prepSec)}, ` : ''}GHI ÂM BÀI THI ${duration(turn.speakSec)}`);
  }
  updateNecClock(root, screen, seconds);
  if (clipUrl) {
    const audio = document.createElement('audio');
    audio.preload = 'auto';
    audio.src = clipUrl;
    root.append(audio);
    const replayBtn = el(mic ? 'btnMicReplay' : 'btnExamReplay');
    const reportPlaybackError = (msg: string) => {
      replayBtn.textContent = 'NGHE LẠI';
      if (mic) {
        show('micError');
        text('micError', msg);
      }
    };
    audio.addEventListener('play', () => { replayBtn.textContent = 'DỪNG PHÁT'; });
    audio.addEventListener('pause', () => { replayBtn.textContent = 'NGHE LẠI'; });
    audio.addEventListener('ended', () => {
      replayBtn.textContent = 'NGHE LẠI';
      audio.currentTime = 0;
    });
    audio.addEventListener('error', () => {
      reportPlaybackError('Không thể phát lại bản ghi. Vui lòng thử thu âm lại.');
    });
    replayBtn.onclick = () => {
      if (!audio.paused && !audio.ended) {
        audio.pause();
        return;
      }
      if (audio.ended) audio.currentTime = 0;
      if (mic) {
        show('micError', false);
        text('micError', '');
      }
      void audio.play().catch(() => {
        reportPlaybackError('Không thể phát lại bản ghi. Kiểm tra thiết bị âm thanh rồi thử lại.');
      });
    };
    el('btnExamStopReplay').onclick = () => {
      audio.pause();
      audio.currentTime = 0;
      replayBtn.textContent = 'NGHE LẠI';
    };
  }
  if (mic) {
    show('btnHeaderLogout');
    click('btnHeaderLogout', 'logout');
    show('btnMicReplay', !!clipUrl);
    show('btnMicComplete', !!clipUrl);
    click('btnMicComplete', 'checked');
    click('btnMicTest', screen === 'testing' ? 'stop' : 'test');
    if (screen !== 'mic') text('btnMicTest', screen === 'testing' ? 'DỪNG THU' : 'ĐANG XỬ LÝ…');
    (el('btnMicTest') as HTMLButtonElement).disabled = !['mic', 'testing'].includes(screen);
    show('micWaveformWrap', !!clipUrl || screen === 'testing');
    show('micTimer', !!clipUrl || screen === 'testing');
    if (clipUrl) {
      text('micTimer', `00:00:${10 - seconds}`);
      drawMicWave(root, session.peaks);
    }
    show('micError', !!session.error);
    text('micError', session.error);
  } else if (draw) {
    const ready = screen === 'ready';
    show('btnDrawPrompt', !ready);
    show('btnEnterExam', ready);
    show('autoEnterText', ready);
    text('drawnPromptNum', ready ? number : '0');
    click('btnDrawPrompt', 'draw');
    click('btnEnterExam', 'enter');
  } else if (review) {
    show('btnExamReplay');
    show('btnExamStopReplay');
    show('btnSubmitExam');
    if (index + 1 < test.turns.length) text('btnSubmitExam', 'CÂU TIẾP THEO');
    click('btnSubmitExam', 'submit');
  } else {
    const prep = screen === 'prep';
    const live = screen === 'recording';
    text('phaseTimerLabel', prep ? 'THỜI GIAN CHUẨN BỊ:' : 'THỜI GIAN GHI ÂM BÀI THI:');
    text('phaseStatusText', prep ? 'CHUẨN BỊ THU ÂM' : live ? 'ĐANG THU ÂM ...' :
      screen === 'error' ? session.error : screen === 'starting' ? 'ĐANG MỞ MICROPHONE…' : 'ĐANG LƯU BẢN GHI…');
    if (prep || live) text('topic', [turn.prompt, ...(turn.cueCardBullets || [])].join('\n'));
    show('phaseAction', prep || live || screen === 'error');
    text('phaseAction', prep ? 'BẮT ĐẦU GHI ÂM' : live ? 'KẾT THÚC GHI ÂM' : 'THỬ GHI LẠI');
    click('phaseAction', live ? 'stop' : 'record');
  }
}
