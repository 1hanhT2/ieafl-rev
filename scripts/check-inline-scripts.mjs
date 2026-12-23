import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
let scanned = 0;

for (const [, code] of scripts) {
  scanned += 1;
  if (!code.trim()) continue;
  if (code.includes('import ') || code.includes('export ')) continue;
  new vm.Script(code, { filename: `index.html#script${scanned}` });
}

console.log(`Inline scripts syntax OK (${scanned} <script> tags scanned)`);
