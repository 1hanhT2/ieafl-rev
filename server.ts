import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';
import zlib from 'node:zlib';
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

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader(
      'Content-Security-Policy-Report-Only',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://us.posthog.com https://us-assets.i.posthog.com https://apis.google.com https://www.gstatic.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://*.googleusercontent.com https://*.googleapis.com https://firebasestorage.googleapis.com",
        "media-src 'self' data: blob: https://firebasestorage.googleapis.com https://storage.googleapis.com",
        "connect-src 'self' wss: ws: https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://*.firebasestorage.app https://us.posthog.com https://us-assets.i.posthog.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; ')
    );
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  const { registerAudioRoutes, pregenerateSpeakingBank } = createAudioRoutes(__dirname);
  registerGeminiRoutes(app);
  registerGradingRoutes(app);
  registerAudioRoutes(app);

  // Attach Vite middleware in dev, or serve built dist/ in production
  const distDir = path.resolve(__dirname, 'dist');
  if (IS_PROD && fs.existsSync(distDir)) {
    const COMPRESSIBLE_MIME: Record<string, string> = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.xml': 'application/xml; charset=utf-8',
      '.txt': 'text/plain; charset=utf-8',
    };

    const sendCompressedStatic = (req: express.Request, res: express.Response, filePath: string): boolean => {
      if (req.method !== 'GET' || req.headers.range) return false;
      const accept = String(req.headers['accept-encoding'] || '');
      const encoding = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
      if (!encoding) return false;
      const ext = path.extname(filePath).toLowerCase();
      const contentType = COMPRESSIBLE_MIME[ext];
      if (!contentType) return false;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(filePath);
      } catch {
        return false;
      }
      if (!stat.isFile() || stat.size < 1024) return false;

      const normalized = filePath.replace(/\\/g, '/');
      if (normalized.includes('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (ext === '.html') {
        res.setHeader('Cache-Control', 'no-cache');
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Encoding', encoding);
      res.vary('Accept-Encoding');

      const compressor =
        encoding === 'br'
          ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
          : zlib.createGzip({ level: 6 });

      pipeline(fs.createReadStream(filePath), compressor, res, () => {});
      return true;
    };

    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.headers.range || req.path.startsWith('/api/')) {
        next();
        return;
      }
      let decodedPath: string;
      try {
        decodedPath = decodeURIComponent(req.path);
      } catch {
        next();
        return;
      }
      const rel = decodedPath === '/' ? '/index.html' : decodedPath;
      const filePath = path.resolve(distDir, '.' + rel);
      if (filePath !== distDir && !filePath.startsWith(distDir + path.sep)) {
        next();
        return;
      }
      if (sendCompressedStatic(req, res, filePath)) return;
      next();
    });

    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (normalized.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api/')) {
        const indexPath = path.join(distDir, 'index.html');
        if (sendCompressedStatic(req, res, indexPath)) return;
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexPath);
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
    if (process.env.GEMINI_API_KEY && process.env.AUTO_PREGEN_SPEAKING_AUDIO === 'true') {
      setTimeout(() => {
        void pregenerateSpeakingBank(['Zephyr']);
      }, 1500);
    }
  });
}

void startServer();
