import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  const { paperReading } = await server.ssrLoadModule('/src/fullPapers.ts');
  const { evaluateReadingTest, renderStructuredExamBody } = await server.ssrLoadModule('/src/examTemplates.ts');
  let lists = 0;
  let fallback = 0;
  for (const test of paperReading) {
    for (const section of test.sections ?? []) {
      if (section.template !== 'reading-split') continue;
      for (const group of section.ocrQuestionGroups ?? []) {
        if (group.kind !== 'list' || !group.qNums.length) continue;
        const marker = `CONTEXT_CHECK_${lists++}`;
        const clone = { ...test, sections: [{ ...section, ocrQuestionGroups: [{ ...group, lines: [marker] }] }] };
        const html = renderStructuredExamBody({
          test: clone, activeSectionIdx: 0, answers: {}, flags: {}, crossed: {}, activeQ: group.qNums[0],
          submitted: false, paused: false, savingAttempt: false, evalResult: evaluateReadingTest(clone, {}),
        });
        assert.ok(html.includes(marker), `${section.id}: list context not rendered`);
      }
      if (test.id.startsWith('cam')) {
        fallback += section.questions.filter((q) => /^(?:Answer as instructed on the paper\.|Choose \d+ letters \(\d of \d\))$/.test(q.prompt)).length;
      }
    }
  }
  const nec = paperReading.find((test) => test.id === 'nec18-official-read');
  const section = nec.sections.find((s) => s.id === 'nec18-r2');
  assert.ok(section.questions.filter((q) => q.num >= 56 && q.num <= 60)
    .every((q) => q.options?.join('') === 'ABCDEF'));
  const html = renderStructuredExamBody({
    test: nec, activeSectionIdx: nec.sections.indexOf(section), answers: {}, flags: {}, crossed: {}, activeQ: 56,
    submitted: false, paused: false, savingAttempt: false, evalResult: evaluateReadingTest(nec, {}),
  });
  assert.ok(html.includes('data-rq-tile="nec18-r2-q56"'));
  assert.equal(fallback, 0, 'Cambridge reading contains generic fallback prompts');
  console.log(`PASS: ${lists} list groups render context; NEC 2018 Q56 letter tiles render.`);
  console.log('PASS: no generic Cambridge reading fallback prompts.');

  const { READING_TESTS, WRITING_PROMPTS, getDeferredPracticeCount, loadPracticeTest } = await server.ssrLoadModule('/src/workspaceData.ts');
  const writtenReading = READING_TESTS.find(test => test.id === 'hsgqg-2024-25-r');
  const recentReading = READING_TESTS.find(test => test.id === 'roat-r-1532');
  assert.equal(writtenReading.title, 'HSGQG 2024–2025 · Reading');
  assert.deepEqual(getDeferredPracticeCount(writtenReading.id), { count: 50, unit: 'Q' });
  assert.equal(writtenReading.sections, undefined);
  assert.equal(recentReading.questions.length, 0);
  const firstLoad = loadPracticeTest(writtenReading.id);
  assert.ok(firstLoad);
  assert.equal(loadPracticeTest(writtenReading.id), firstLoad, 'Concurrent requests should share the same load');
  await firstLoad;
  assert.equal(writtenReading.sections.length, 5);
  assert.equal(recentReading.questions.length, 0, 'Opening one paper should not load another');
  const writtenPrompt = WRITING_PROMPTS.find(test => test.id === 'hsgqg-2024-25-w');
  assert.ok(loadPracticeTest(writtenPrompt.id), 'Writing section should have an independent loader');
  await loadPracticeTest(writtenPrompt.id);
  assert.ok(writtenPrompt.tasks.length > 0);
  console.log('PASS: catalog metadata is available before individual paper content loads.');
} finally {
  await server.close();
}
