import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { registerGeminiRoutes } from './server/routes/gemini.ts';
import { registerGradingRoutes } from './server/routes/grading.ts';
import { createAudioRoutes } from './server/routes/audio.ts';
import { createSpeakingLiveWss } from './server/ws/speakingLive.ts';
import { createReactionLiveWss } from './server/ws/reactionLive.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const { registerAudioRoutes, pregenerateSpeakingBank } = createAudioRoutes(__dirname);
  registerGeminiRoutes(app);
  registerGradingRoutes(app);
  registerAudioRoutes(app);

  // Attach Vite middleware in dev, or serve built dist/ in production
  const distDir = path.resolve(__dirname, 'dist');
  if (IS_PROD && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api/')) {
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      next();
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = createSpeakingLiveWss();
  const reactionWss = createReactionLiveWss();

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      const cleanPath = url.pathname.replace(/\/+$/, '');
      if (cleanPath === '/api/live-speaking') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else if (cleanPath === '/api/live-reaction-stt') {
        reactionWss.handleUpgrade(request, socket, head, (ws) => {
          reactionWss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`IEAFL server running on http://0.0.0.0:${PORT}`);
    if (process.env.GEMINI_API_KEY) {
      setTimeout(() => {
        void pregenerateSpeakingBank(['Zephyr']);
      }, 1500);
    }
  });
}

void startServer();
