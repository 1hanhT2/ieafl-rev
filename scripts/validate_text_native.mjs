import fs from 'node:fs';
import path from 'node:path';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: node scripts/validate_text_native.mjs <file1.json> [file2.json ...]');
  process.exit(1);
}

let hasError = false;

for (const filePath of files) {
  const abs = path.resolve(filePath);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    console.error(`[FAIL] ${filePath}: Invalid JSON (${err.message})`);
    hasError = true;
    continue;
  }

  if (!data || typeof data !== 'object' || !data.id) {
    console.error(`[FAIL] ${filePath}: Missing root "id"`);
    hasError = true;
    continue;
  }

  // Validate IELTS Listening format
  if (Array.isArray(data.parts)) {
    const seenNums = [];
    const checkBlanks = (str) => {
      for (const m of String(str || '').matchAll(/\{\{(\d+)\}\}/g)) {
        seenNums.push(Number(m[1]));
      }
    };

    for (const part of data.parts) {
      if (!Array.isArray(part.blocks)) {
        console.error(`[FAIL] ${filePath}: Part ${part.part} missing blocks[]`);
        hasError = true;
        continue;
      }
      for (const b of part.blocks) {
        if (b.kind === 'notes') {
          for (const g of b.groups || []) {
            for (const it of g.items || []) {
              checkBlanks(it.text);
              for (const sub of it.subitems || []) checkBlanks(sub);
            }
          }
        } else if (b.kind === 'table') {
          for (const row of b.rows || []) {
            for (const cell of row) checkBlanks(cell);
          }
        } else if (b.kind === 'choose_two') {
          for (const n of b.qNums || []) seenNums.push(Number(n));
        } else if (b.kind === 'mcq' || b.kind === 'match' || b.kind === 'map') {
          for (const it of b.items || []) seenNums.push(Number(it.num));
        } else {
          console.error(`[FAIL] ${filePath}: Unknown block kind "${b.kind}"`);
          hasError = true;
        }
      }
    }

    const counts = new Map();
    for (const n of seenNums) counts.set(n, (counts.get(n) || 0) + 1);
    const dups = [...counts.entries()].filter(([, c]) => c > 1).map(([n]) => n);
    const expectedTotal = Number.isInteger(data.totalQuestions)
      ? data.totalQuestions
      : (/^nec/i.test(String(data.id || '')) ? 25 : 40);
    const missing = [];
    for (let i = 1; i <= expectedTotal; i++) {
      if (!counts.has(i)) missing.push(i);
    }

    if (dups.length || missing.length) {
      console.error(`[FAIL] ${filePath}: dups=${JSON.stringify(dups)} missing=${JSON.stringify(missing)}`);
      hasError = true;
    } else {
      console.log(`[OK]   ${filePath}: Listening (${data.parts.length} parts, ${expectedTotal}/${expectedTotal} questions)`);
    }
    continue;
  }

  // Validate HSG / NEC paper format
  if (Array.isArray(data.sections)) {
    let totalItems = 0;
    for (const sec of data.sections) {
      if (!sec.template || !sec.id) {
        console.error(`[FAIL] ${filePath}: Section missing "id" or "template"`);
        hasError = true;
      }
      const list = sec.items || sec.keys || sec.slots || sec.statements || sec.questions || [];
      totalItems += list.length;
    }
    console.log(`[OK]   ${filePath}: HSG/NEC paper (${data.sections.length} sections, ${totalItems} items)`);
    continue;
  }

  console.error(`[FAIL] ${filePath}: Unrecognized structure (expected parts[] or sections[])`);
  hasError = true;
}

if (hasError) process.exit(1);
