import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { renderPaperPages } = await server.ssrLoadModule('/src/paperPages.ts');
  const paper = JSON.parse(readFileSync('src/data/transcribed/selection-2025-26-an-giang.json', 'utf8'));
  const paths = paper.sections.flatMap((section) => section.paperPages || []);
  assert.ok(paths.length > 0);
  for (const path of paths) {
    assert.ok(existsSync(`public${path}`), `Missing scan: ${path}`);
    assert.ok(renderPaperPages([path]).includes(`src="${path}"`), `Scan not rendered: ${path}`);
  }
  assert.ok(renderPaperPages(['/papers/cam21/19.jpg']).includes('src="/papers/cam21/19.jpg"'));
  assert.equal(renderPaperPages(['/papers/../secret.png', '/papers/test.svg', '//example.com/test.png']), '');
  console.log('PASS: paper scans render for JPG and An Giang PNG paths; unsafe paths are rejected.');
} finally {
  await server.close();
}
