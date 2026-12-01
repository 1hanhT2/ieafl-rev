export type ExaminerConfusionState = 'coherent' | 'mild_confusion' | 'strong_confusion';

export interface LiveReactionMonitorCallbacks {
  onReaction: (state: ExaminerConfusionState, level: number) => void;
}

export interface LiveReactionMonitorStartOptions {
  stream: MediaStream;
  audioCtx: AudioContext;
  prompt: string;
  stageLabel: string;
  examMode: string;
}

export interface LiveReactionMonitor {
  start: (opts: LiveReactionMonitorStartOptions) => void;
  setActive: (active: boolean) => void;
  resetWindow: () => void;
  stop: () => void;
  isRunning: () => boolean;
}

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000 || inputSampleRate <= 0) return input;
  const ratio = inputSampleRate / 16000;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLength);
  let offsetOut = 0;
  let offsetIn = 0;
  while (offsetOut < outLength) {
    const nextOffsetIn = Math.min(input.length, Math.round((offsetOut + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let i = offsetIn; i < nextOffsetIn; i++) {
      sum += input[i];
      count++;
    }
    out[offsetOut] = count > 0 ? sum / count : 0;
    offsetOut++;
    offsetIn = nextOffsetIn;
  }
  return out;
}

function float32ToPcm16Base64(float32: Float32Array, sampleRate: number): string {
  const pcmFloat = sampleRate !== 16000 ? downsampleTo16k(float32, sampleRate) : float32;
  const buf = new ArrayBuffer(pcmFloat.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < pcmFloat.length; i++) {
    const s = Math.max(-1, Math.min(1, pcmFloat[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Hidden behind-the-scenes live-STT reaction client.
 * Taps the active microphone stream as 16kHz PCM audio and streams it to
 * `/api/live-reaction-stt`, receiving only compact visual reaction states
 * (never raw transcripts and completely isolated from exam grading).
 */
export function createLiveReactionMonitor(cb: LiveReactionMonitorCallbacks): LiveReactionMonitor {
  let ws: WebSocket | null = null;
  let micSource: MediaStreamAudioSourceNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let silentGain: GainNode | null = null;
  let pingTimerId = 0;
  let running = false;
  let streamingActive = false;
  let serverReady = false;
  let sessionId = 0;

  function teardownAudioTap(): void {
    if (scriptNode) {
      scriptNode.onaudioprocess = null;
      try {
        scriptNode.disconnect();
      } catch {
        // ignore
      }
      scriptNode = null;
    }
    if (micSource) {
      try {
        micSource.disconnect();
      } catch {
        // ignore
      }
      micSource = null;
    }
    if (silentGain) {
      try {
        silentGain.disconnect();
      } catch {
        // ignore
      }
      silentGain = null;
    }
  }

  function cleanup(): void {
    running = false;
    streamingActive = false;
    serverReady = false;
    if (pingTimerId) {
      window.clearInterval(pingTimerId);
      pingTimerId = 0;
    }
    teardownAudioTap();
    if (ws) {
      const sock = ws;
      ws = null;
      sock.onopen = null;
      sock.onmessage = null;
      sock.onerror = null;
      sock.onclose = null;
      try {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'stop' }));
        }
        sock.close();
      } catch {
        // ignore
      }
    }
  }

  return {
    start(opts) {
      cleanup();
      const mySessionId = ++sessionId;
      running = true;
      streamingActive = true;
      serverReady = false;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/live-reaction-stt`;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        cleanup();
        return;
      }

      try {
        const ctx = opts.audioCtx;
        micSource = ctx.createMediaStreamSource(opts.stream);
        scriptNode = ctx.createScriptProcessor(4096, 1, 1);
        // Zero-gain sink keeps ScriptProcessorNode active without echoing mic audio to speakers
        silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        micSource.connect(scriptNode);
        scriptNode.connect(silentGain);
        silentGain.connect(ctx.destination);

        scriptNode.onaudioprocess = (ev) => {
          if (
            !running ||
            !streamingActive ||
            !serverReady ||
            mySessionId !== sessionId ||
            !ws ||
            ws.readyState !== WebSocket.OPEN
          ) {
            return;
          }
          // Skip sending near-silent frames to save bandwidth and avoid spurious STT hallucinations
          const channel = ev.inputBuffer.getChannelData(0);
          let peak = 0;
          for (let i = 0; i < channel.length; i += 8) {
            const a = Math.abs(channel[i]);
            if (a > peak) peak = a;
          }
          if (peak < 0.008) return;

          const base64 = float32ToPcm16Base64(channel, ctx.sampleRate);
          try {
            ws.send(JSON.stringify({ type: 'audio', data: base64 }));
          } catch {
            // ignore closed socket race
          }
        };
      } catch {
        cleanup();
        return;
      }

      ws.onopen = () => {
        if (!running || mySessionId !== sessionId || !ws) return;
        try {
          ws.send(
            JSON.stringify({
              type: 'start',
              prompt: opts.prompt.slice(0, 600),
              stageLabel: opts.stageLabel.slice(0, 120),
              examMode: opts.examMode,
            })
          );
        } catch {
          cleanup();
          return;
        }
        pingTimerId = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, 18000);
      };

      ws.onmessage = (ev) => {
        if (!running || mySessionId !== sessionId) return;
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            state?: ExaminerConfusionState;
            level?: number;
          };
          if (msg.type === 'pong') return;
          if (msg.type === 'ready') {
            serverReady = true;
            return;
          }
          if (msg.type === 'reaction' && msg.state) {
            const safeState: ExaminerConfusionState =
              msg.state === 'strong_confusion' || msg.state === 'mild_confusion'
                ? msg.state
                : 'coherent';
            const rawLevel = typeof msg.level === 'number' && Number.isFinite(msg.level) ? msg.level : 0;
            cb.onReaction(safeState, Math.max(0, Math.min(1, rawLevel)));
            return;
          }
          if (msg.type === 'error' || msg.type === 'closed') {
            cleanup();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        if (mySessionId === sessionId) cleanup();
      };

      ws.onclose = () => {
        if (mySessionId === sessionId) cleanup();
      };
    },

    setActive(nextActive: boolean) {
      streamingActive = Boolean(nextActive);
    },

    resetWindow() {
      if (running && ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'reset_window' }));
        } catch {
          // ignore
        }
      }
    },

    stop() {
      sessionId++;
      cleanup();
    },

    isRunning() {
      return running;
    },
  };
}
