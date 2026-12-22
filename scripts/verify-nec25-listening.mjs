import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  const { paperListening } = await server.ssrLoadModule('/src/fullPapers.ts');
  const { renderTextNativeListeningPart } = await server.ssrLoadModule('/src/textNativeListening.ts');
  const paper = paperListening.find((test) => test.id === 'nec25-official-l');
  assert.ok(paper);
  assert.equal(paper.questions.length, 25);
  assert.equal(paper.sections.length, 4);
  assert.ok(paper.questions.every((q) => q.prompt && !q.prompt.includes('Answer as instructed')));
  assert.ok(paper.instructions.includes('twice'));
  assert.match(paper.sections[0].textNative.blocks[0].instructions, /male speaker \(M\).*female speaker \(F\).*both speakers \(B\)/);
  assert.match(paper.sections[1].textNative.blocks[0].instructions, /A–J/);
  assert.match(paper.sections[2].textNative.blocks[0].instructions, /A, B, C or D/);
  assert.match(paper.sections[3].textNative.blocks[0].instructions, /NO MORE THAN THREE WORDS/);
  const answers = Object.fromEntries(paper.questions.map((q) => [q.id, q.answers[0]]));
  for (const section of paper.sections) {
    assert.ok(section.textNative);
    for (const submitted of [false, true]) {
      const html = renderTextNativeListeningPart({
        part: section.textNative, questions: section.questions, answers, flags: {}, crossed: {},
        submitted, paused: false, correctIds: new Set(section.questions.map((q) => q.id)),
        keysByQid: new Map(),
      });
      for (const q of section.questions) {
        assert.equal((html.match(new RegExp(`id="ws-lq-${q.num}"`, 'g')) ?? []).length, 1, `Q${q.num} appears once`);
        assert.ok(html.includes(q.num >= 16 ? `data-lq-text="${q.id}"` : q.num >= 6 && q.num <= 10 ? `data-listen-match="${q.id}"` : `data-tn-mcq="${q.id}"`), `Q${q.num} has a control`);
        if (q.num >= 6 && q.num <= 10) {
          assert.match(html, new RegExp(`value="${q.answers[0]}" selected`), `Q${q.num} retains its selected answer`);
        } else if (q.num < 16) {
          assert.match(html, new RegExp(`class="[^"]*is-selected[^"]*"\\s+data-tn-mcq="${q.id}"\\s+data-tn-val="${q.answers[0]}"`), `Q${q.num} retains its selected answer`);
        } else {
          assert.ok(html.includes(`value="${q.answers[0]}"`), `Q${q.num} retains its typed answer`);
        }
        assert.ok(submitted ? html.includes('disabled') : !html.includes('disabled'), `Q${q.num} lock state`);
      }
      assert.ok(!html.includes('Answer as instructed on the paper.'));
      assert.ok(!html.includes('There will be a piece of music'));
      if (section.shortLabel === 'Part 2') {
        assert.ok(html.includes('is proposing reducing demand for mining sand'));
        assert.equal((html.match(/data-listen-bank="/g) ?? []).length, 10);
        assert.equal((html.match(/data-listen-drop="/g) ?? []).length, 5);
        assert.ok(html.includes(`draggable="${!submitted}"`));
      }
      if (section.shortLabel === 'Part 1') {
        assert.ok(!html.includes('is-used'), 'answers chosen in other rows are not dimmed');
        assert.match(html, /class="tn-tile-btn is-selected[^"]*" data-tn-mcq="nec25-official-l-q3" data-tn-val="M"/);
        assert.match(html, /class="tn-tile-btn" data-tn-mcq="nec25-official-l-q2" data-tn-val="M"/);
      }
      if (section.shortLabel === 'Part 3') assert.ok(html.includes('geographical advantage over North America'));
      if (section.shortLabel === 'Part 4') assert.ok(html.includes('uncooperative is a perception'));
    }
  }
  console.log('PASS: NEC 2025 listening renders all 25 sourced questions and controls in active and review modes.');
} finally {
  await server.close();
}
