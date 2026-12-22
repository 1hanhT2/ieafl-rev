import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const qp = await server.ssrLoadModule('/src/ui/questionPrimitives.ts');
  const el = await server.ssrLoadModule('/src/ui/examLayouts.ts');

  // 1. Flag badge (Reading & Listening channels)
  const rBadge = qp.renderQuestionBadge({ qid: 'r-1', num: 1, channel: 'reading', flagged: true });
  assert.ok(rBadge.includes('class="tn-q-badge is-flagged"'));
  assert.ok(rBadge.includes('data-flag-q="r-1"'));
  const lBadge = qp.renderQuestionBadge({ qid: 'l-2', num: 2, channel: 'listening', flagged: false });
  assert.ok(lBadge.includes('data-listen-flag="l-2"'));

  // 2. TFNG control
  const tfng = qp.renderTfngControl({
    qid: 'tf-1', num: 56, prompt: 'Sample statement', scale: 'tfng',
    value: 'FALSE', answerKey: 'F', flagged: true, submitted: true, correct: true,
  });
  assert.ok(tfng.includes('is-correct'));
  assert.ok(tfng.includes('data-rq-tile="tf-1"'));
  assert.ok(tfng.includes('is-selected is-key'));

  // 3. Inline blank (listening & key pill)
  const blank = qp.renderInlineBlank({
    qid: 'b-1', num: 3, value: 'wrong', channel: 'listening',
    submitted: true, correct: false, keyText: 'litter',
  });
  assert.ok(blank.includes('tn-blank-input is-wrong'));
  assert.ok(blank.includes('<span class="tn-blank-key">litter</span>'));

  // 4. Letter tiles
  const tiles = qp.renderLetterTileGroup({
    variant: 'mm',
    options: [
      { letter: 'A', selected: true, btnAttrs: 'data-mm-pick="q1:A"' },
      { letter: 'B', isKey: true, btnAttrs: 'data-mm-pick="q1:B"' },
    ],
  });
  assert.ok(tiles.includes('ws-mm-btns'));
  assert.ok(tiles.includes('is-selected'));
  assert.ok(tiles.includes('is-key'));

  // 5. Original collapsible drag-and-drop bank
  const bank = qp.renderDragDropBank({
    title: 'List of Headings',
    options: [{ code: 'i', text: 'Heading one', value: 'i. Heading one', usedInNums: [25], crossKey: 'bank::1:0' }],
  });
  assert.ok(bank.includes('ws-bank-card'));
  assert.ok(bank.includes('Used in Q25'));
  assert.ok(bank.includes('ws-bank-cross-btn'));

  // 6. Layout shells
  const shell = el.renderExamSheetShell({
    ariaLabel: 'Part 1', headerHtml: '<h3>Part 1</h3>',
    bodyHtml: el.renderSplitExamLayout({ passageHtml: '<p>P</p>', questionsHtml: '<p>Q</p>' }),
  });
  assert.ok(shell.includes('ws-unified-sheet'));
  assert.ok(shell.includes('ws-reading-split'));

  // 7. Confirm removed section.id forks in examTemplates.ts
  const tplSrc = fs.readFileSync('src/examTemplates.ts', 'utf8');
  assert.ok(!tplSrc.includes("if (section.id === 'nec25-r2') {\n                const flagged"), 'nec25-r2 TFNG fork should be removed');
  assert.ok(!tplSrc.includes("section.id === 'nec25-r3' ? `<span class=\"tn-mcq-prompt\">"), 'nec25-r3 badge fork should be removed');

  console.log('PASS: all shared question primitives, drag-and-drop bank, layout shells, and removed forks verified.');
} finally {
  await server.close();
}
