#!/usr/bin/env node
/**
 * Comprehensive Exam & Material Anomaly Detector
 *
 * Loads 100% of the exam corpus (eager built-ins, all 8 deferred JSON collections,
 * all transcribed papers, ocrPages.json, Listening, Writing, Speaking) via Vite SSR,
 * renders every structured Reading/Lexico section to HTML, checks renderer/UI code,
 * and reports all anomalies to CLI + an interactive filterable HTML report.
 *
 * Usage:
 *   node scripts/auditExams.mjs
 *   npm run audit:exams
 *   node scripts/auditExams.mjs --rule=word-form-hidden-root,misplaced-leading-blank
 *   node scripts/auditExams.mjs --severity=critical,high
 *   node scripts/auditExams.mjs --test=cam17
 *   node scripts/auditExams.mjs --json[=path]
 *   node scripts/auditExams.mjs --stdout-json
 *   node scripts/auditExams.mjs --no-html
 *   node scripts/auditExams.mjs --fail-on=critical
 */

import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// CLI arg parsing
// ---------------------------------------------------------------------------
const argv = process.argv.slice(2);
const flags = {
  rules: null,
  severities: null,
  testFilter: null,
  jsonPath: null,
  stdoutJson: false,
  noHtml: false,
  skipLocalAudio: false,
  failOn: null,
};

for (const arg of argv) {
  if (arg.startsWith('--rule=')) {
    flags.rules = new Set(arg.slice('--rule='.length).split(',').map((s) => s.trim()).filter(Boolean));
  } else if (arg.startsWith('--severity=')) {
    flags.severities = new Set(arg.slice('--severity='.length).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  } else if (arg.startsWith('--test=')) {
    flags.testFilter = arg.slice('--test='.length).trim().toLowerCase();
  } else if (arg === '--json') {
    flags.jsonPath = resolve(ROOT, 'exam-anomalies-report.json');
  } else if (arg.startsWith('--json=')) {
    flags.jsonPath = resolve(ROOT, arg.slice('--json='.length).trim());
  } else if (arg === '--stdout-json') {
    flags.stdoutJson = true;
  } else if (arg === '--no-html') {
    flags.noHtml = true;
  } else if (arg === '--skip-local-audio') {
    flags.skipLocalAudio = true;
  } else if (arg.startsWith('--fail-on=')) {
    flags.failOn = arg.slice('--fail-on='.length).trim().toLowerCase();
  }
}

const SEV_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
const SEV_ORDER = ['critical', 'high', 'medium', 'low'];

const RULE_META = {
  'unformatted-word-bank': { category: 'ocr-format', severity: 'high', label: 'Run-on word bank smashed onto one line' },
  'stray-ocr-punct-around-blank': { category: 'ocr-format', severity: 'medium', label: 'Stray OCR punctuation near blank' },
  'misplaced-leading-blank': { category: 'ocr-format', severity: 'critical', label: 'Blank input misplaced at start of line' },
  'unformatted-summary-block': { category: 'ocr-format', severity: 'medium', label: 'Unformatted summary title or inline blanks' },
  'ocr-edge-case-page': { category: 'ocr-format', severity: 'high', label: 'OCR page marked edgeCase or too short' },
  'word-form-hidden-root': { category: 'renderer', severity: 'critical', label: 'Word Formation root word missing/hidden' },
  'tfng-rendered-as-text-input': { category: 'renderer', severity: 'critical', label: 'T/F/NG question rendered as text input instead of T/F/NG buttons' },
  'legacy-summary-card-format': { category: 'renderer', severity: 'medium', label: 'Legacy summary completion card or UP TO THREE WORDS placeholder' },
  'unformatted-insertion-prompt': { category: 'renderer', severity: 'high', label: 'Long [A][B][C][D] insertion stem glued to passage' },
  'redundant-option-label': { category: 'renderer', severity: 'medium', label: 'Redundant option badge [A] [A]' },
  'tfng-as-letter-mcq': { category: 'renderer', severity: 'medium', label: 'T/F/NG rendered as letter-prefixed MCQ' },
  'multi-blank-completion-drift': { category: 'renderer', severity: 'high', label: 'Multi-blank or mixed inline/block completion drift' },
  'missing-rendered-control': { category: 'renderer', severity: 'critical', label: 'Question/item missing rendered input or token' },
  'redundant-section-chrome': { category: 'chrome-ux', severity: 'low', label: 'Repetitive section header chrome' },
  'scroll-reset-on-click': { category: 'chrome-ux', severity: 'high', label: 'Click handler calls render() without scroll restore' },
  'duplicate-catalog-exam': { category: 'chrome-ux', severity: 'medium', label: 'Duplicate catalog exam entry sharing examId|tier|title' },
  'writing-prompt-extract-merged': { category: 'writing-ls', severity: 'high', label: 'Writing instruction glued onto extract passage' },
  'writing-rubric-leak': { category: 'writing-ls', severity: 'critical', label: 'Examiner or answer-key rubric leaked into Writing prompt/passage' },
  'writing-prose-chart-dump': { category: 'writing-ls', severity: 'medium', label: 'Raw prose transcription of chart/table in Writing sourcePassage' },
  'listening-structure-anomaly': { category: 'writing-ls', severity: 'high', label: 'Listening structure or answer-key defect' },
  'listening-unlinked-passage-blanks': { category: 'writing-ls', severity: 'high', label: 'Listening passage with blanks not linked as inline textNative notes' },
  'unparsed-inline-prompt-blank': { category: 'writing-ls', severity: 'high', label: 'Question prompt contains blank marker not matched by inline blank renderer' },
  'missing-audio-file': { category: 'writing-ls', severity: 'critical', label: 'Listening test missing audioUrl or backing file in public/audio/' },
  'speaking-structure-anomaly': { category: 'writing-ls', severity: 'medium', label: 'Speaking turn or cue-card defect' },
  'duplicate-or-leaked-prompt': { category: 'data-hygiene', severity: 'high', label: 'Duplicate, leaked, or placeholder prompt' },
  'missing-or-invalid-key': { category: 'data-hygiene', severity: 'critical', label: 'Missing or out-of-range answer key' },
  'empty-content-block': { category: 'data-hygiene', severity: 'high', label: 'Empty passage, questions, or section block' },
  'error-correction-as-reading-split': { category: 'renderer', severity: 'high', label: 'Error-correction passage rendered as reading-split instead of error-correction template' },
  'wordform-passage-as-reading-split': { category: 'renderer', severity: 'high', label: 'Word-formation passage rendered as reading-split instead of word-formation template' },
  'insertion-mcq-as-letter-tile': { category: 'renderer', severity: 'medium', label: '4-option insertion MCQ rendered as bare letter-tile options' },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const findings = [];
const seenKeys = new Set();

function trimSnippet(s, max = 220) {
  if (!s) return undefined;
  const clean = String(s).replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function addFinding({ rule, severity, skill, testId, testTitle, sectionId, sectionTitle, qNum, message, snippet }) {
  const meta = RULE_META[rule];
  const sev = severity || meta?.severity || 'medium';
  const cat = meta?.category || 'data-hygiene';
  const key = `${rule}|${testId}|${sectionId ?? ''}|${qNum ?? ''}|${message}`;
  if (seenKeys.has(key)) return;
  seenKeys.add(key);
  findings.push({
    rule,
    severity: sev,
    category: cat,
    skill,
    testId: String(testId ?? ''),
    testTitle: String(testTitle ?? ''),
    sectionId: sectionId != null ? String(sectionId) : undefined,
    sectionTitle: sectionTitle != null ? String(sectionTitle) : undefined,
    qNum: qNum != null ? qNum : undefined,
    message,
    snippet: trimSnippet(snippet),
  });
}

function normText(s) {
  return String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function hasRunOnWordBank(text) {
  if (!text) return false;
  const s = String(text);
  // Matches >= 4 sequential inline letter markers on one line: A foo B bar C baz D qux
  return /\bA\s+[A-Za-z][^.\n]{1,55}?\s+B\s+[A-Za-z][^.\n]{1,55}?\s+C\s+[A-Za-z][^.\n]{1,55}?\s+D\s+[A-Za-z]/.test(s);
}

function countBlankTokens(text) {
  const matches = String(text ?? '').match(/(?:_{3,}|\{\{blank\}\})/g);
  return matches ? matches.length : 0;
}

function isTfngOptions(options) {
  if (!Array.isArray(options) || options.length !== 3) return false;
  const norm = options.map((o) => normText(o).replace(/^[a-c][.)]\s*/i, '').replace(/[.]/g, ''));
  const set = new Set(norm);
  if (set.size !== 3) return false;
  return (
    (set.has('t') && set.has('f') && set.has('ng')) ||
    (set.has('true') && set.has('false') && set.has('not given')) ||
    (set.has('y') && set.has('n') && set.has('ng')) ||
    (set.has('yes') && set.has('no') && set.has('not given'))
  );
}

function hasRedundantLetterOptions(options) {
  if (!Array.isArray(options) || options.length < 3) return false;
  let matches = 0;
  for (let i = 0; i < Math.min(options.length, 6); i++) {
    const letter = String.fromCharCode(65 + i);
    const val = String(options[i] ?? '').trim();
    const re = new RegExp(`^(?:\\[${letter}\\]|\\(${letter}\\)|${letter}[.)]?)$`, 'i');
    if (re.test(val)) matches++;
  }
  return matches >= 3;
}

function extractQuestionCard(html, num) {
  if (!html || num == null) return '';
  const needleRe = new RegExp(`id=["']ws-q-${escRegex(String(num))}["']`);
  const m = needleRe.exec(html);
  if (!m) return '';
  const start = Math.max(0, m.index - 64);
  const rest = html.slice(m.index + m[0].length);
  const nextMatch = /id=["']ws-q-\d+["']/.exec(rest);
  const end = nextMatch ? m.index + m[0].length + nextMatch.index : Math.min(html.length, m.index + 6000);
  return html.slice(start, end);
}

function hasRenderedRedundantOptionLabel(cardHtml) {
  if (!cardHtml) return false;
  const re = /<span[^>]*class=["'][^"']*\btn-opt-letter\b[^"']*["'][^>]*>\s*([A-Z])\s*<\/span>\s*<span[^>]*>\s*[\[(]?\1[\])]?[.)]?\s*<\/span>/gi;
  return re.test(cardHtml);
}

function hasRenderedSmashedWordBank(html) {
  if (!html) return false;
  const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = pRe.exec(html)) !== null) {
    if (hasRunOnWordBank(stripTags(m[1]))) return true;
  }
  return false;
}

function hasFormattedWordBank(html) {
  return Boolean(html && /\b(?:ws-ocr-word-bank|ws-word-bank)\b/.test(html));
}

function hasLegacySummaryCard(html) {
  if (!html) return false;
  if (/\b(?:ws-summary-completion|ws-summary-question)\b/.test(html)) return true;
  if (/<input\b[^>]*class=["'][^"']*\bws-inline-blank\b[^"']*["'][^>]*placeholder=["']UP TO THREE WORDS["']|<input\b[^>]*placeholder=["']UP TO THREE WORDS["'][^>]*class=["'][^"']*\bws-inline-blank\b[^"']*["']/i.test(html)) {
    return true;
  }
  return false;
}

function checkTfngRenderedControl({ html, test, sec, q }) {
  if (!html) return;
  if (q.type !== 'tfng' && !isTfngOptions(q.options)) return;
  const card = extractQuestionCard(html, q.num);
  if (!card) return;
  const hasTextInput = /<input\s+type=["']text["']/i.test(card);
  const hasTfngBtn = /\bws-tfng-btn\b/.test(card);
  if (hasTextInput || !hasTfngBtn) {
    addFinding({
      rule: 'tfng-rendered-as-text-input',
      severity: 'critical',
      skill: 'reading',
      testId: test.id,
      testTitle: test.title,
      sectionId: sec?.id,
      sectionTitle: sec?.title,
      qNum: q.num,
      message: hasTextInput
        ? `T/F/NG question Q${q.num} rendered <input type="text"> instead of ws-tfng-btn buttons`
        : `T/F/NG question Q${q.num} rendered card is missing ws-tfng-btn buttons`,
      snippet: stripTags(card),
    });
  }
}

function escRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function decodeHtml(s) {
  return String(s ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function stripTags(s) {
  return decodeHtml(String(s ?? '').replace(/<[^>]+>/g, ' '));
}

function isLineOptionBank(line) {
  const s = String(line ?? '').trim();
  return hasRunOnWordBank(s);
}

function findLineNumber(source, needle) {
  const idx = source.indexOf(needle);
  if (idx < 0) return -1;
  return source.slice(0, idx).split('\n').length;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const startedAt = Date.now();
let vite;

try {
  // Minimal browser global shims only if needed by any imported module
  if (typeof globalThis.localStorage === 'undefined') {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  }

  vite = await createServer({
    root: ROOT,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  });

  const wsData = await vite.ssrLoadModule('/src/workspaceData.ts');
  const examTpl = await vite.ssrLoadModule('/src/examTemplates.ts');
  const gradingMod = await vite.ssrLoadModule('/src/exam/grading.ts');
  const blockRendererMod = await vite.ssrLoadModule('/src/exam/blockRenderer.ts');
  const questionPrimitivesMod = await vite.ssrLoadModule('/src/ui/questionPrimitives.ts');
  const examCatalogMod = await vite.ssrLoadModule('/src/examCatalog.ts');
  const listeningHelpersMod = await vite.ssrLoadModule('/src/workspace/listeningHelpers.ts').catch(() => ({}));

  const { READING_TESTS, LISTENING_TESTS, WRITING_PROMPTS, SPEAKING_TESTS, loadPracticeTest } = wsData;
  const { renderStructuredExamBody, evaluateReadingTest: evaluateStructuredExam, isStructuredExam } = examTpl;
  const { groupSharedReadingQuestions } = gradingMod;
  const { renderUnifiedReadingQuestion } = blockRendererMod;
  const { PROMPT_BLANK_TOKEN_RE } = questionPrimitivesMod;
  const { getCatalogExams } = examCatalogMod;
  const { synthesizeListeningTextNative } = listeningHelpersMod;

  const UNPARSED_BLANK_CANDIDATE_RE = /(?:_{2,}|\{\{(?:q?\d+|blank)\}\}|\.{5,})/i;
  function checkUnparsedInlinePromptBlank({ skill, test, sec, q }) {
    if (Array.isArray(q.options) && q.options.length > 0) return;
    const prompt = String(q.prompt ?? '');
    if (!UNPARSED_BLANK_CANDIDATE_RE.test(prompt)) return;
    if (!new RegExp(PROMPT_BLANK_TOKEN_RE.source, 'i').test(prompt)) {
      addFinding({
        rule: 'unparsed-inline-prompt-blank',
        severity: 'high',
        skill,
        testId: test.id,
        testTitle: test.title,
        sectionId: sec?.id,
        sectionTitle: sec?.title,
        qNum: q.num,
        message: `Question prompt Q${q.num} contains blank marker not matched by PROMPT_BLANK_TOKEN_RE`,
        snippet: prompt,
      });
    }
  }

  // Hydrate ALL deferred tests
  let hydrationErrors = 0;
  const hydratePromises = [...READING_TESTS, ...LISTENING_TESTS, ...WRITING_PROMPTS].map((t) => {
    const p = loadPracticeTest(t.id);
    if (!p) return null;
    return p.catch((err) => {
      hydrationErrors++;
      addFinding({
        rule: 'empty-content-block',
        severity: 'critical',
        skill: 'reading',
        testId: t.id,
        testTitle: t.title,
        message: `Failed to hydrate deferred practice test: ${err?.message || err}`,
      });
    });
  }).filter(Boolean);

  await Promise.all(hydratePromises);

  // Track corpus statistics
  const stats = {
    readingTests: READING_TESTS.length,
    listeningTests: LISTENING_TESTS.length,
    writingPrompts: WRITING_PROMPTS.length,
    speakingTests: SPEAKING_TESTS.length,
    ocrPages: 0,
    totalSections: 0,
    totalQuestions: 0,
    hydrationErrors,
  };

  // =========================================================================
  // 1. OCR PAGES CHECK (`src/data/ocrPages.json`)
  // =========================================================================
  const ocrPagesPath = resolve(ROOT, 'src/data/ocrPages.json');
  if (existsSync(ocrPagesPath)) {
    const ocrPages = JSON.parse(readFileSync(ocrPagesPath, 'utf8'));
    const entries = Object.entries(ocrPages);
    stats.ocrPages = entries.length;
    for (const [pageUrl, page] of entries) {
      const text = Array.isArray(page?.paragraphs) ? page.paragraphs.join('\n') : String(page?.text ?? '');
      if (page?.edgeCase) {
        const reason = String(page?.edgeReason ?? '').trim();
        const isImageBacked = /maps? below|chart|diagram|table|graph|plan|picture/i.test(reason);
        addFinding({
          rule: 'ocr-edge-case-page',
          severity: isImageBacked ? 'low' : 'high',
          skill: 'ocr',
          testId: pageUrl,
          testTitle: `OCR Page ${pageUrl}`,
          message: isImageBacked
            ? `Intentionally image-backed scan page${reason ? ` (${reason})` : ''}`
            : `Page is flagged edgeCase: true${reason ? ` (${reason})` : ''}`,
          snippet: reason || page?.note || text,
        });
      } else if (text.trim().length < 100 && !page?.blank) {
        addFinding({
          rule: 'ocr-edge-case-page',
          severity: 'high',
          skill: 'ocr',
          testId: pageUrl,
          testTitle: `OCR Page ${pageUrl}`,
          message: `OCR page text is suspiciously short (${text.trim().length} chars)`,
          snippet: text,
        });
      }
    }
  }

  // =========================================================================
  // 2. STATIC UX CHECKS (section chrome is checked against rendered HTML below)
  // =========================================================================
  const workspacePath = resolve(ROOT, 'src/workspace.ts');
  if (existsSync(workspacePath)) {
    const wsSrc = readFileSync(workspacePath, 'utf8');
    const wsLines = wsSrc.split('\n');
    const targets = [
      { attr: 'data-gap-select-slot', label: 'Gapped Text slot selection' },
      { attr: 'data-gap-assign', label: 'Gapped Text paragraph assignment' },
      { attr: 'data-gap-clear', label: 'Gapped Text slot clear' },
    ];
    for (const { attr, label } of targets) {
      const idx = wsSrc.indexOf(`'[${attr}]'`);
      if (idx < 0) continue;
      const startLine = wsSrc.slice(0, idx).split('\n').length;
      const nextHandlerIdx = wsSrc.indexOf('rootEl.querySelectorAll', idx + 1);
      const endPos = nextHandlerIdx > idx ? nextHandlerIdx : Math.min(wsSrc.length, idx + 1400);
      const block = wsSrc.slice(idx, endPos);
      const callsRender = /\brender\(\)/.test(block);
      const restoresScroll = /renderPreservingScroll|scrollTop\s*=|restoreScroll|preserveScroll/.test(block);
      if (callsRender && !restoresScroll) {
        addFinding({
          rule: 'scroll-reset-on-click',
          severity: 'high',
          skill: 'ui',
          testId: 'src/workspace.ts',
          testTitle: `Workspace · ${label}`,
          qNum: `L${startLine}`,
          message: `Handler for [${attr}] calls full render() without preserving split-pane/passage scrollTop`,
          snippet: block.split('\n').slice(0, 8).join(' '),
        });
      }
    }
  }

  // =========================================================================
  // 3. READING & LEXICO-GRAMMAR TESTS (Data + SSR Rendered HTML)
  // =========================================================================
  function checkMcqOptionsAndPrompt({ test, sec, itemId, num, prompt, options, answer, qType, isReading, html }) {
    const stem = String(prompt ?? '');
    const cardHtml = html ? extractQuestionCard(html, num) : '';
    // Unformatted insertion prompt ([A][B][C][D] wall of text)
    if (stem.length > 220) {
      const markerMatches = stem.match(/\[[A-D]\]|\([A-D]\)/g) || [];
      const uniqueMarkers = new Set(markerMatches.map((m) => m[1]));
      const formattedInHtml = /\bws-insertion-excerpt\b/.test(cardHtml || html || '');
      if (uniqueMarkers.size >= 3 && !stem.includes('\n\n') && !formattedInHtml) {
        addFinding({
          rule: 'unformatted-insertion-prompt',
          severity: 'high',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: num,
          message: `Long insertion prompt (${stem.length} chars) glues question stem and [A]-[D] excerpt without paragraph break`,
          snippet: stem,
        });
      }
    }

    // Guard: 4-option insertion MCQ must render as standard vertical MCQ rows, NOT 30x30 .ws-mm-btn letter tiles
    const isInsertionMcqSet =
      Array.isArray(options) &&
      options.length === 4 &&
      options.every((o, i) => {
        const letter = String.fromCharCode(65 + i);
        const val = String(o ?? '').trim();
        return /^(?:[A-D][.)]\s*)?(?:\[[A-D]\]|\([A-D]\)|[A-D][.)]?)$/i.test(val) && val.toUpperCase().includes(letter);
      }) &&
      (/(?:\[A\][\s\S]*\[B\][\s\S]*\[C\][\s\S]*\[D\]|\(A\)[\s\S]*\(B\)[\s\S]*\(C\)[\s\S]*\(D\))/.test(stem) ||
        /\bwhere\s+(?:does|would)\s+(?:this|the)\s+sentence\b|\bbest\s+(?:fit|indicat)|\bbelong\b|\binsert(?:ed)?\b/i.test(stem));
    if (isInsertionMcqSet) {
      const hasLetterTileMarkup = /\bws-mm-btn\b/.test(cardHtml);
      if (hasLetterTileMarkup) {
        addFinding({
          rule: 'insertion-mcq-as-letter-tile',
          severity: 'medium',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: num,
          message: `4-option insertion MCQ Q${num} rendered as .ws-mm-btn letter tiles instead of standard vertical MCQ rows`,
          snippet: `${stem.slice(0, 90)} | options: ${options.join(' / ')}`,
        });
      }
    }

    // Redundant option label: skip intentional 4-option insertion MCQs (rendered as normal A/B/C/D MCQ rows per UX spec)
    const isRedundantRendered = isInsertionMcqSet
      ? false
      : html
        ? hasRenderedRedundantOptionLabel(cardHtml)
        : hasRedundantLetterOptions(options);
    if (isRedundantRendered) {
      addFinding({
        rule: 'redundant-option-label',
        severity: 'medium',
        skill: 'reading',
        testId: test.id,
        testTitle: test.title,
        sectionId: sec?.id,
        sectionTitle: sec?.title,
        qNum: num,
        message: `Options repeat their own letter prefix (${(options || []).slice(0, 4).join(', ')})`,
        snippet: `${stem.slice(0, 80)} | options: ${(options || []).join(' / ')}`,
      });
    }

    // TFNG rendered as letter MCQ
    if (isReading && qType !== 'tfng' && isTfngOptions(options)) {
      addFinding({
        rule: 'tfng-as-letter-mcq',
        severity: 'medium',
        skill: 'reading',
        testId: test.id,
        testTitle: test.title,
        sectionId: sec?.id,
        sectionTitle: sec?.title,
        qNum: num,
        message: `T/F/NG question has type '${qType}' instead of 'tfng', rendering letter-prefixed MCQ options`,
        snippet: `${stem.slice(0, 90)} | options: ${options.join(', ')}`,
      });
    }

    // Merged inline options leaked into prompt
    if (hasRunOnWordBank(stem)) {
      const bankFormattedInHtml = hasFormattedWordBank(html) && !hasRenderedSmashedWordBank(cardHtml || html);
      if (!bankFormattedInHtml) {
        addFinding({
          rule: 'unformatted-word-bank',
          severity: 'high',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: num,
          message: 'Prompt contains run-on inline A/B/C/D options smashed onto one line',
          snippet: stem,
        });
      }
    } else if (/\bA\s+[a-zA-Z][^\n]{5,75}\s+B\s+[a-zA-Z][^\n]{5,75}\s+C\s+/.test(stem) && stem.length < 400) {
      addFinding({
        rule: 'duplicate-or-leaked-prompt',
        severity: 'high',
        skill: 'reading',
        testId: test.id,
        testTitle: test.title,
        sectionId: sec?.id,
        sectionTitle: sec?.title,
        qNum: num,
        message: 'Prompt appears to have inline MCQ options merged into question text',
        snippet: stem,
      });
    }

    // Missing or invalid answer key
    const ans = String(answer ?? '').trim();
    if (!ans) {
      addFinding({
        rule: 'missing-or-invalid-key',
        severity: 'critical',
        skill: 'reading',
        testId: test.id,
        testTitle: test.title,
        sectionId: sec?.id,
        sectionTitle: sec?.title,
        qNum: num,
        message: 'Missing or empty answer key',
        snippet: stem,
      });
    } else if (
      (qType === 'mc' || !isReading) &&
      Array.isArray(options) &&
      options.length > 0 &&
      /^[A-Z]$/.test(ans)
    ) {
      const idx = ans.charCodeAt(0) - 65;
      const letterInOpts = options.some((o) => new RegExp(`^\\[?${ans}[.)\\]]?(?:\\s|$)`).test(String(o).trim()));
      if (idx >= options.length && !letterInOpts) {
        addFinding({
          rule: 'missing-or-invalid-key',
          severity: 'critical',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: num,
          message: `Answer key '${ans}' exceeds options length (${options.length})`,
          snippet: `${stem.slice(0, 80)} | options: ${options.join(' / ')}`,
        });
      }
    }
  }

  function checkSectionChrome(test, sec, html) {
    if (!html) return;
    const title = String(sec.title ?? '').trim();
    const eyebrowMatch = html.match(/<div[^>]*class=["'][^"']*\bws-tpl-eyebrow\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (eyebrowMatch && /data-sec-header-count/i.test(eyebrowMatch[1])) {
      addFinding({
        rule: 'redundant-section-chrome',
        severity: 'low',
        skill: 'reading',
        testId: test.id,
        testTitle: test.title,
        sectionId: sec.id,
        sectionTitle: title,
        message: 'Rendered ws-tpl-eyebrow includes redundant data-sec-header-count already shown in ws-sec-tabs',
        snippet: stripTags(eyebrowMatch[1]),
      });
    }
    const headMatch = html.match(/<div[^>]*class=["'][^"']*\bws-tpl-head\b[^"']*["'][^>]*>[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>/i);
    if (headMatch) {
      const h3Text = stripTags(headMatch[1]).trim();
      if (/\(questions?\s+\d+\s*[–-]\s*\d+\)/i.test(h3Text)) {
        addFinding({
          rule: 'redundant-section-chrome',
          severity: 'low',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec.id,
          sectionTitle: title,
          message: 'Rendered ws-tpl-head <h3> includes redundant "(Questions X–Y)" already shown in section popover/dock',
          snippet: h3Text,
        });
      }
    }
  }

  function checkDuplicatePrompts(test, sec, items) {
    const byNorm = new Map();
    for (const it of items) {
      const p = String(it.prompt ?? '').trim();
      if (p.length < 25) continue;
      // Ignore intentional choose-two pairs "(1 of 2)" / "(2 of 2)"
      if (/\(\s*\d+\s+of\s+\d+\s*\)\s*$/i.test(p)) continue;
      const key = normText(p);
      if (!byNorm.has(key)) byNorm.set(key, []);
      byNorm.get(key).push(it);
    }
    for (const [normP, group] of byNorm.entries()) {
      if (group.length > 1) {
        addFinding({
          rule: 'duplicate-or-leaked-prompt',
          severity: 'high',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: group.map((g) => g.num).join(','),
          message: `Identical prompt repeated ${group.length} times in the same section`,
          snippet: normP,
        });
      }
    }
  }

  function checkCompletionDrift(test, sec, questions) {
    const completions = questions.filter((q) => q.type === 'completion');
    let inlineOne = 0;
    let blockOther = 0;
    for (const q of completions) {
      const c = countBlankTokens(q.prompt);
      if (c >= 2) {
        addFinding({
          rule: 'multi-blank-completion-drift',
          severity: 'high',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: q.num,
          message: `Completion question has ${c} blank tokens (can break inline blank rendering)`,
          snippet: q.prompt,
        });
      }
      if (c === 1) inlineOne++;
      else blockOther++;
    }
    if (inlineOne > 0 && blockOther > 0) {
      // Only flag when both inline blanks and block underscore/multi-blank prompts coexist in the same completion set
      const blockSamples = completions.filter((q) => countBlankTokens(q.prompt) !== 1);
      const hasMultiOrRaw = blockSamples.some((q) => countBlankTokens(q.prompt) >= 2 || /_{2,}/.test(q.prompt));
      if (hasMultiOrRaw) {
        addFinding({
          rule: 'multi-blank-completion-drift',
          severity: 'high',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: blockSamples.map((q) => q.num).join(','),
          message: `Mixed completion input styles in same section (${inlineOne} single-blank inline vs ${blockOther} block/multi-blank)`,
          snippet: blockSamples[0]?.prompt,
        });
      }
    }
  }

  function checkControlRendered(html, id, num) {
    if (!html) return false;
    const escId = escRegex(id);
    // Check common data attributes referencing this item/question id
    const attrRe = new RegExp(
      `(?:data-rq-inline|data-rq-input|data-rq-opt|data-rq-tfng|data-rq-sel|data-mcq|data-wf|data-cloze|data-gap-assign|data-gap-select-slot|data-mm|data-err-|data-item-id)=["']${escId}(?:[:["'\\s])`,
      'i'
    );
    if (attrRe.test(html)) return true;
    const qAttrRe = new RegExp(`data-q-num=["']${escRegex(String(num))}["']`);
    if (qAttrRe.test(html)) return true;
    const idAttrRe = new RegExp(`id=["']ws-q-${escRegex(String(num))}["']`);
    if (idAttrRe.test(html)) return true;
    return false;
  }

  for (const test of READING_TESTS) {
    if (isStructuredExam(test)) {
      const sections = test.sections || [];
      let evalResult;
      try {
        evalResult = evaluateStructuredExam(test, {});
      } catch (err) {
        addFinding({
          rule: 'empty-content-block',
          severity: 'critical',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          message: `evaluateStructuredExam threw: ${err?.message || err}`,
        });
        continue;
      }

      for (let idx = 0; idx < sections.length; idx++) {
        const sec = sections[idx];
        stats.totalSections++;

        // Render section HTML via SSR
        let html = '';
        try {
          html = renderStructuredExamBody({
            test,
            activeSectionIdx: idx,
            answers: {},
            flags: {},
            crossed: {},
            activeQ: 1,
            submitted: false,
            paused: false,
            savingAttempt: false,
            evalResult,
          });
        } catch (err) {
          addFinding({
            rule: 'missing-rendered-control',
            severity: 'critical',
            skill: 'reading',
            testId: test.id,
            testTitle: test.title,
            sectionId: sec.id,
            sectionTitle: sec.title,
            message: `renderStructuredExamBody threw: ${err?.message || err}`,
          });
        }

        checkSectionChrome(test, sec, html);

        if (hasLegacySummaryCard(html)) {
          addFinding({
            rule: 'legacy-summary-card-format',
            severity: 'medium',
            skill: 'reading',
            testId: test.id,
            testTitle: test.title,
            sectionId: sec.id,
            sectionTitle: sec.title,
            message: 'Rendered HTML uses legacy ws-summary-completion / ws-summary-question card or placeholder="UP TO THREE WORDS" inside .ws-inline-blank',
            snippet: html.match(/ws-summary-completion|ws-summary-question|UP TO THREE WORDS/i)?.[0],
          });
        }

        // Template-specific checks
        if (sec.template === 'reading-split') {
          const qs = sec.questions || [];
          stats.totalQuestions += qs.length;

          // Guard: error-correction passage accidentally typed as reading-split
          const secInstr = String(sec.instructions ?? '');
          if (
            /\b(?:underline|identify|find)\b[\s\S]{0,60}\b(?:mistake|error)s?\b/i.test(secInstr) &&
            /\bcorrect\b/i.test(secInstr)
          ) {
            addFinding({
              rule: 'error-correction-as-reading-split',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: 'reading-split section instructions ask to underline/find and correct mistakes — should use error-correction template',
              snippet: secInstr,
            });
          }

          // Guard: word-formation passage (>= 2 numbered bracketed root words `(N. WORD)`) typed as reading-split
          const passageJoined = (sec.paragraphs || []).map((p) => String(p.text ?? '')).join('\n');
          const rootWordMatches = passageJoined.match(/\(\s*\d{1,2}\s*[.)]\s*[A-Z][A-Z\s-]{1,28}\)/g) || [];
          if (rootWordMatches.length >= 2) {
            addFinding({
              rule: 'wordform-passage-as-reading-split',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: `reading-split passage contains ${rootWordMatches.length} numbered bracketed root words (N. WORD) — should use word-formation template`,
              snippet: rootWordMatches.slice(0, 6).join(' '),
            });
          }

          if ((!sec.paragraphs || sec.paragraphs.length === 0) && (!sec.paperPages || sec.paperPages.length === 0)) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: 'reading-split section has 0 paragraphs and no paperPages',
            });
          }
          if (qs.length === 0) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: 'reading-split section has 0 questions',
            });
          }

          // Check paragraphs for stray run-on word banks
          for (const p of sec.paragraphs || []) {
            if (isLineOptionBank(p.text)) {
              addFinding({
                rule: 'unformatted-word-bank',
                severity: 'high',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: p.label,
                message: 'Passage paragraph contains smashed run-on A/B/C/D option bank',
                snippet: p.text,
              });
            }
          }

          // Track which qNums belong to ocrQuestionGroups (to allow concise Blank N labels in inline summaries)
          const ocrGroupNums = new Set();
          for (const grp of sec.ocrQuestionGroups || []) {
            const grpNums = Array.isArray(grp.qNums) ? grp.qNums : [];
            grpNums.forEach((n) => ocrGroupNums.add(n));
            const lines = Array.isArray(grp.lines) ? grp.lines : [];
            const isSummaryLike = /complete the summary/i.test(grp.instructions || '') || /summary/i.test(grp.title || '');
            const isNotesLike = grp.kind === 'notes' || isSummaryLike;

            // Check unformatted summary title & inline bare numbers
            if (isSummaryLike && lines.length >= 2) {
              const firstLine = String(lines[0] ?? '').trim();
              const hasQNumInFirst = grpNums.some((n) => new RegExp(`\\b${n}\\b`).test(firstLine));
              if (firstLine.length > 0 && firstLine.length <= 80 && !/[.?!]$/.test(firstLine) && !hasQNumInFirst) {
                const escapedFirst = firstLine.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                if (new RegExp(`<p[^>]*>\\s*${escapedFirst}\\s*</p>`, 'i').test(html)) {
                  addFinding({
                    rule: 'unformatted-summary-block',
                    severity: 'medium',
                    skill: 'reading',
                    testId: test.id,
                    testTitle: test.title,
                    sectionId: sec.id,
                    sectionTitle: sec.title,
                    qNum: grpNums.length ? `${grpNums[0]}-${grpNums[grpNums.length - 1]}` : undefined,
                    message: 'Summary title rendered as plain <p> instead of a heading',
                    snippet: firstLine,
                  });
                }
              }
            }

            const qPromptNorms = new Map();
            for (const qn of grpNums) {
              const qObj = qs.find((x) => x.num === qn);
              if (qObj && qObj.prompt && qObj.prompt.trim().length >= 25) {
                qPromptNorms.set(normText(qObj.prompt), qObj);
              }
            }

            for (let li = 0; li < lines.length; li++) {
              const line = String(lines[li] ?? '').trim();
              if (!line) continue;

              // 1. Run-on word bank line (only flag if rendered HTML actually shows a smashed <p> line, not ws-ocr-word-bank / ws-word-bank)
              if (isLineOptionBank(line)) {
                const bankFormattedInHtml = hasFormattedWordBank(html) && !hasRenderedSmashedWordBank(html);
                if (!bankFormattedInHtml) {
                  addFinding({
                    rule: 'unformatted-word-bank',
                    severity: 'high',
                    skill: 'reading',
                    testId: test.id,
                    testTitle: test.title,
                    sectionId: sec.id,
                    sectionTitle: sec.title,
                    qNum: grpNums.length ? `${grpNums[0]}-${grpNums[grpNums.length - 1]}` : undefined,
                    message: `OCR group line contains run-on word bank (${grp.title || grp.kind})`,
                    snippet: line,
                  });
                }
              }

              // 2. Stray OCR punctuation around blank numbers
              if (isNotesLike || grp.kind === 'list') {
                for (const n of grpNums) {
                  const punctRe = new RegExp(`\\b${n}\\s+[.,;:„]`);
                  if (punctRe.test(line)) {
                    addFinding({
                      rule: 'stray-ocr-punct-around-blank',
                      severity: 'medium',
                      skill: 'reading',
                      testId: test.id,
                      testTitle: test.title,
                      sectionId: sec.id,
                      sectionTitle: sec.title,
                      qNum: n,
                      message: `Stray OCR punctuation immediately after question number ${n}`,
                      snippet: line,
                    });
                  }
                }
              }
              if (/[„\uFFFD]/.test(line)) {
                addFinding({
                  rule: 'stray-ocr-punct-around-blank',
                  severity: 'medium',
                  skill: 'reading',
                  testId: test.id,
                  testTitle: test.title,
                  sectionId: sec.id,
                  sectionTitle: sec.title,
                  message: 'Line contains stray OCR glyph („ or replacement char)',
                  snippet: line,
                });
              }

              // 3. Misplaced leading blank (notes/summary line starts with qNum, internal blank was dropped)
              if (isNotesLike) {
                const leadMatch = line.match(/^(?:[•\-*]\s*)?(\d{1,2})\s+([A-Z][a-z]+.*)$/);
                if (leadMatch) {
                  const leadNum = Number(leadMatch[1]);
                  const rest = leadMatch[2];
                  if (grpNums.includes(leadNum)) {
                    const hasInternalBlank = /\{\{blank\}\}|_{3,}/.test(rest) || new RegExp(`\\b${leadNum}\\b`).test(rest);
                    const hasDanglingClue =
                      /\b(of|by|in|to|for|with|from|into|as|at|on|their|its|his|her|our|original|own|a|an|the)\s+(may|can|will|was|were|is|are|and|or|but|that|which|to|[.,;]|$)/i.test(rest) ||
                      /^(An|By|A|The|In|On|When|While|Some|Many|Most|One|Two|Three|These|Those)\s+[a-z]/.test(rest);
                    if (!hasInternalBlank && hasDanglingClue) {
                      addFinding({
                        rule: 'misplaced-leading-blank',
                        severity: 'critical',
                        skill: 'reading',
                        testId: test.id,
                        testTitle: test.title,
                        sectionId: sec.id,
                        sectionTitle: sec.title,
                        qNum: leadNum,
                        message: `Notes/summary line starts with Q${leadNum} and has no internal blank — input renders at index 0 instead of inside sentence`,
                        snippet: line,
                      });
                    }
                  }
                }
              }

              // 4. Duplicate OCR group lines repeating question prompts (only for kind === 'list', since renderCanonicalOcrGroup does not render grp.lines for tfng/ynng)
              if (grp.kind === 'list' && !isNotesLike && line.length >= 25) {
                const normL = normText(line.replace(/^\d{1,2}[.)]?\s+/, ''));
                for (const [normQP, qObj] of qPromptNorms.entries()) {
                  if (normL === normQP || (normQP.length >= 30 && normL.includes(normQP))) {
                    addFinding({
                      rule: 'duplicate-or-leaked-prompt',
                      severity: 'high',
                      skill: 'reading',
                      testId: test.id,
                      testTitle: test.title,
                      sectionId: sec.id,
                      sectionTitle: sec.title,
                      qNum: qObj.num,
                      message: `OCR group box duplicates Q${qObj.num} prompt text`,
                      snippet: line,
                    });
                    break;
                  }
                }
              }
            }
          }

          // Check individual questions
          checkDuplicatePrompts(test, sec, qs);
          checkCompletionDrift(test, sec, qs);
          for (const q of qs) {
            checkMcqOptionsAndPrompt({
              test,
              sec,
              itemId: q.id,
              num: q.num,
              prompt: q.prompt,
              options: q.options,
              answer: q.answer,
              qType: q.type,
              isReading: true,
              html,
            });
            checkTfngRenderedControl({ html, test, sec, q });
            checkUnparsedInlinePromptBlank({ skill: 'reading', test, sec, q });
            if (/^Answer as instructed/i.test(String(q.prompt ?? '').trim())) {
              addFinding({
                rule: 'duplicate-or-leaked-prompt',
                severity: 'high',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: q.num,
                message: 'Placeholder prompt "Answer as instructed..."',
                snippet: q.prompt,
              });
            } else if (/^Blank\s+\d+$/i.test(String(q.prompt ?? '').trim()) && !ocrGroupNums.has(q.num)) {
              addFinding({
                rule: 'duplicate-or-leaked-prompt',
                severity: 'high',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: q.num,
                message: 'Generic "Blank N" prompt outside inline OCR summary/notes group',
                snippet: q.prompt,
              });
            }
            if (html && !checkControlRendered(html, q.id, q.num)) {
              addFinding({
                rule: 'missing-rendered-control',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: q.num,
                message: `Question ${q.num} (${q.id}) has no interactive control in rendered HTML`,
                snippet: q.prompt,
              });
            }
          }
        } else if (sec.template === 'mcq-sheet') {
          const items = sec.items || [];
          stats.totalQuestions += items.length;
          if (items.length === 0) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: 'mcq-sheet section has 0 items',
            });
          }
          checkDuplicatePrompts(test, sec, items.map((it) => ({ num: it.num, prompt: it.stem })));
          for (const it of items) {
            checkMcqOptionsAndPrompt({
              test,
              sec,
              itemId: it.id,
              num: it.num,
              prompt: it.stem,
              options: it.options,
              answer: it.answer,
              qType: 'mc',
              isReading: false,
              html,
            });
            if (html && !checkControlRendered(html, it.id, it.num)) {
              addFinding({
                rule: 'missing-rendered-control',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: it.num,
                message: `MCQ item ${it.num} (${it.id}) missing rendered control`,
                snippet: it.stem,
              });
            }
          }
        } else if (sec.template === 'word-form-passage' || sec.template === 'word-form-sentences') {
          const items = sec.items || [];
          stats.totalQuestions += items.length;
          const hasWordBank = sec.template === 'word-form-passage' && Array.isArray(sec.wordBank) && sec.wordBank.length > 0;
          const renderedPlain = stripTags(html);

          if (items.length === 0) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: `${sec.template} section has 0 items`,
            });
          }

          if (sec.template === 'word-form-passage') {
            const passage = (sec.passageParagraphs || []).join('\n\n');
            const tokenIds = new Set([...passage.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1].trim()));
            const itemIds = new Set(items.map((it) => it.id));
            for (const it of items) {
              if (!tokenIds.has(it.id)) {
                addFinding({
                  rule: 'missing-rendered-control',
                  severity: 'critical',
                  skill: 'reading',
                  testId: test.id,
                  testTitle: test.title,
                  sectionId: sec.id,
                  sectionTitle: sec.title,
                  qNum: it.num,
                  message: `word-form-passage item ${it.id} has no matching {{${it.id}}} token in passageParagraphs`,
                });
              }
            }
            for (const tok of tokenIds) {
              if (!itemIds.has(tok)) {
                addFinding({
                  rule: 'missing-rendered-control',
                  severity: 'critical',
                  skill: 'reading',
                  testId: test.id,
                  testTitle: test.title,
                  sectionId: sec.id,
                  sectionTitle: sec.title,
                  message: `Orphan {{${tok}}} token in passageParagraphs with no matching item`,
                });
              }
            }
          }

          for (const it of items) {
            const root = String(it.rootWord ?? '').trim();
            if (!hasWordBank) {
              if (!root) {
                addFinding({
                  rule: 'word-form-hidden-root',
                  severity: 'critical',
                  skill: 'reading',
                  testId: test.id,
                  testTitle: test.title,
                  sectionId: sec.id,
                  sectionTitle: sec.title,
                  qNum: it.num,
                  message: `Word Formation item ${it.num} has no rootWord and section has no wordBank`,
                });
              } else if (html) {
                const rootRe = new RegExp(`\\b${escRegex(root)}\\b`, 'i');
                if (!rootRe.test(renderedPlain)) {
                  addFinding({
                    rule: 'word-form-hidden-root',
                    severity: 'critical',
                    skill: 'reading',
                    testId: test.id,
                    testTitle: test.title,
                    sectionId: sec.id,
                    sectionTitle: sec.title,
                    qNum: it.num,
                    message: `rootWord "${root}" exists in data but is NOT rendered in pre-submit HTML (hidden by renderer)`,
                    snippet: `template=${sec.template} · rootWord="${root}" · answer="${it.answer}"`,
                  });
                }
              }
            }
            if (!String(it.answer ?? '').trim()) {
              addFinding({
                rule: 'missing-or-invalid-key',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: it.num,
                message: 'Word Formation item missing answer key',
              });
            }
            if (html && !checkControlRendered(html, it.id, it.num)) {
              addFinding({
                rule: 'missing-rendered-control',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: it.num,
                message: `Word Formation item ${it.num} (${it.id}) missing rendered input control`,
              });
            }
          }
        } else if (sec.template === 'inline-cloze') {
          const items = sec.items || [];
          stats.totalQuestions += items.length;
          if (items.length === 0) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: 'inline-cloze section has 0 items',
            });
          }
          const passage = (sec.passageParagraphs || []).join('\n\n');
          const tokenIds = new Set([...passage.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1].trim()));
          const itemIds = new Set(items.map((it) => it.id));
          for (const it of items) {
            if (!tokenIds.has(it.id)) {
              addFinding({
                rule: 'missing-rendered-control',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: it.num,
                message: `inline-cloze item ${it.id} has no matching {{${it.id}}} token in passageParagraphs`,
              });
            }
            if (!String(it.answer ?? '').trim()) {
              addFinding({
                rule: 'missing-or-invalid-key',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: it.num,
                message: 'inline-cloze item missing answer key',
              });
            }
          }
          for (const tok of tokenIds) {
            if (!itemIds.has(tok)) {
              addFinding({
                rule: 'missing-rendered-control',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                message: `Orphan {{${tok}}} token in inline-cloze passage with no matching item`,
              });
            }
          }
        } else if (sec.template === 'gapped-text') {
          const slots = sec.slots || [];
          const bank = sec.bank || [];
          stats.totalQuestions += slots.length;
          if (slots.length === 0 || bank.length === 0) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: `gapped-text missing ${slots.length === 0 ? 'slots' : ''}${slots.length === 0 && bank.length === 0 ? ' and ' : ''}${bank.length === 0 ? 'bank' : ''}`,
            });
          }
          const letters = new Set(bank.map((b) => String(b.letter ?? '').trim().toUpperCase()));
          for (const sl of slots) {
            const ans = String(sl.answer ?? '').trim().toUpperCase();
            if (!ans || !letters.has(ans)) {
              addFinding({
                rule: 'missing-or-invalid-key',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: sl.num,
                message: `gapped-text slot key '${ans || '(empty)'}' not in bank letters [${[...letters].join(',')}]`,
              });
            }
          }
        } else if (sec.template === 'multiple-matching') {
          const passages = sec.sections || [];
          const stmts = sec.statements || [];
          stats.totalQuestions += stmts.length;
          if (passages.length === 0 || stmts.length === 0) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: `multiple-matching missing ${passages.length === 0 ? 'sections' : ''}${passages.length === 0 && stmts.length === 0 ? ' and ' : ''}${stmts.length === 0 ? 'statements' : ''}`,
            });
          }
          const letters = new Set(passages.map((p) => String(p.letter ?? '').trim().toUpperCase()));
          for (const st of stmts) {
            const ans = String(st.answer ?? '').trim().toUpperCase();
            if (!ans || !letters.has(ans)) {
              addFinding({
                rule: 'missing-or-invalid-key',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: st.num,
                message: `multiple-matching key '${ans || '(empty)'}' not in passage labels [${[...letters].join(',')}]`,
                snippet: st.statement,
              });
            }
          }
        } else if (sec.template === 'error-correction') {
          const keys = sec.keys || [];
          stats.totalQuestions += keys.length;
          if ((sec.lines || []).length === 0 || keys.length === 0) {
            addFinding({
              rule: 'empty-content-block',
              severity: 'high',
              skill: 'reading',
              testId: test.id,
              testTitle: test.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: 'error-correction section missing lines or keys',
            });
          }
          for (const k of keys) {
            if (!String(k.mistake ?? '').trim() || !String(k.correction ?? '').trim()) {
              addFinding({
                rule: 'missing-or-invalid-key',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: k.num,
                message: `error-correction key missing mistake or correction (line ${k.lineNum})`,
              });
            }
          }
        } else if (sec.template === 'sat-module') {
          const items = sec.items || [];
          stats.totalQuestions += items.length;
          for (const it of items) {
            if (!String(it.answer ?? '').trim()) {
              addFinding({
                rule: 'missing-or-invalid-key',
                severity: 'critical',
                skill: 'reading',
                testId: test.id,
                testTitle: test.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
                qNum: it.num,
                message: 'SAT item missing answer key',
                snippet: it.prompt,
              });
            }
          }
        }
      }
    } else {
      // Flat Reading test
      const paras = test.paragraphs || [];
      const qs = test.questions || [];
      stats.totalQuestions += qs.length;
      if (paras.length === 0) {
        addFinding({
          rule: 'empty-content-block',
          severity: 'high',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          message: 'Flat reading test has 0 paragraphs',
        });
      }
      if (qs.length === 0) {
        addFinding({
          rule: 'empty-content-block',
          severity: 'high',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          message: 'Flat reading test has 0 questions',
        });
      }
      checkDuplicatePrompts(test, null, qs);
      checkCompletionDrift(test, null, qs);

      let flatHtml = '';
      try {
        const groups = groupSharedReadingQuestions(qs, test.headingsList);
        flatHtml = groups.flatMap((group) =>
          group.questions.map((q) =>
            renderUnifiedReadingQuestion({
              question: q,
              group,
              answers: {},
              flags: {},
              crossed: {},
              activeQ: 1,
              submitted: false,
              paused: false,
            })
          )
        ).join('\n');
      } catch (err) {
        addFinding({
          rule: 'missing-rendered-control',
          severity: 'critical',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          message: `renderUnifiedReadingQuestion threw on flat reading test: ${err?.message || err}`,
        });
      }

      if (hasLegacySummaryCard(flatHtml)) {
        addFinding({
          rule: 'legacy-summary-card-format',
          severity: 'medium',
          skill: 'reading',
          testId: test.id,
          testTitle: test.title,
          message: 'Rendered flat reading HTML uses legacy ws-summary-completion / ws-summary-question card or placeholder="UP TO THREE WORDS" inside .ws-inline-blank',
          snippet: flatHtml.match(/ws-summary-completion|ws-summary-question|UP TO THREE WORDS/i)?.[0],
        });
      }

      for (const q of qs) {
        checkMcqOptionsAndPrompt({
          test,
          sec: null,
          itemId: q.id,
          num: q.num,
          prompt: q.prompt,
          options: q.options,
          answer: q.answer,
          qType: q.type,
          isReading: true,
          html: flatHtml,
        });
        checkTfngRenderedControl({ html: flatHtml, test, sec: null, q });
        checkUnparsedInlinePromptBlank({ skill: 'reading', test, sec: null, q });
      }
    }
  }

  // =========================================================================
  // 4. WRITING PROMPTS
  // =========================================================================
  for (const wp of WRITING_PROMPTS) {
    const tasks = Array.isArray(wp.tasks) && wp.tasks.length > 0 ? wp.tasks : [wp];
    for (const t of tasks) {
      stats.totalQuestions++;
      const prompt = String(t.prompt ?? '').trim();
      const sourcePassage = String(t.sourcePassage ?? '').trim();
      const secId = t.id !== wp.id ? t.id : undefined;
      const secTitle = t.title !== wp.title ? t.title : (t.shortLabel || undefined);

      if (prompt.length < 25) {
        addFinding({
          rule: 'writing-prompt-extract-merged',
          severity: 'high',
          skill: 'writing',
          testId: wp.id,
          testTitle: wp.title,
          sectionId: secId,
          sectionTitle: secTitle,
          message: `Writing task prompt is empty or too short (${prompt.length} chars)`,
          snippet: prompt,
        });
      } else if (
        !sourcePassage &&
        !(Array.isArray(t.charts) && t.charts.length > 0) &&
        !(Array.isArray(t.tables) && t.tables.length > 0) &&
        prompt.length > 350 &&
        /read the following extract|summari[sz]e|use your own words|\bextract\b/i.test(prompt)
      ) {
        addFinding({
          rule: 'writing-prompt-extract-merged',
          severity: 'high',
          skill: 'writing',
          testId: wp.id,
          testTitle: wp.title,
          sectionId: secId,
          sectionTitle: secTitle,
          message: `sourcePassage is empty and summary instruction is merged with long extract (${prompt.length} chars) inside prompt`,
          snippet: prompt,
        });
      }

      if (!t.minWords || t.minWords <= 0) {
        addFinding({
          rule: 'writing-prompt-extract-merged',
          severity: 'medium',
          skill: 'writing',
          testId: wp.id,
          testTitle: wp.title,
          sectionId: secId,
          sectionTitle: secTitle,
          message: `Writing task has invalid minWords (${t.minWords})`,
        });
      }

      // Check for leaked examiner / answer-key rubric text
      const rubricLeakRe =
        /official answer[- ]key rubric|\bmarking scheme\b|\bscoring rubric\b|\bexaminer(?:'s)? (?:rubric|notes?|guide|criteria)\b|\bband descriptor|\bassessment criteria\b|\bmark allocation\b|\b(?:summary|report)\s+MUST\s+cover\b|\bbased on the following criteria\b|\bThe mark is based on\b|\bTask achievement\s*[:(]\s*\d+\s*points?\b|\bContents?\s*:\s*\d+\s*points?\b|\bLanguage use\s*:\s*\d+\s*points?\b|\bPart\s+[123]\s*:\s*\d+\s*points?\b/i;
      const rubricFields = [
        ['prompt', prompt],
        ['sourcePassage', sourcePassage],
      ];
      for (const [fieldName, fieldVal] of rubricFields) {
        if (!fieldVal) continue;
        const m = fieldVal.match(rubricLeakRe);
        if (m) {
          addFinding({
            rule: 'writing-rubric-leak',
            severity: 'critical',
            skill: 'writing',
            testId: wp.id,
            testTitle: wp.title,
            sectionId: secId,
            sectionTitle: secTitle,
            message: `Leaked rubric/answer-key text detected in ${fieldName} ("${m[0]}")`,
            snippet: fieldVal.slice(Math.max(0, m.index - 40), m.index + 160),
          });
        }
      }

      // Check for raw prose chart/table transcription inside sourcePassage
      if (sourcePassage) {
        const hasStructuredVisual = Boolean(
          (Array.isArray(t.charts) && t.charts.length > 0) ||
            (Array.isArray(t.tables) && t.tables.length > 0) ||
            (Array.isArray(t.images) && t.images.length > 0) ||
            t.chart ||
            t.table
        );
        if (!hasStructuredVisual) {
          const isVisualReportTask =
            /\b(?:bar chart|line graph|pie chart|table|diagram|charts?|graphs?)\b/i.test(prompt) &&
            /\b(?:summari[sz]e|report|describe|compare|main features|trends)\b/i.test(prompt);
          const hasScanPhrase =
            /approximate readings? from the scan|chart bars are|readings? from the (?:scan|chart|graph|table)|values? read from/i.test(
              sourcePassage
            );
          const pipeTableRows = sourcePassage
            .split('\n')
            .filter((line) => /^[^|\n]+\|[^|\n]+\|/.test(line.trim())).length;
          const pctSeriesPairs = (
            sourcePassage.match(/(?:^|[,;\n—–:])\s*[A-Za-z][A-Za-z /\-]{1,30}\s+(?:about\s+)?~?\d+(?:\.\d+)?\s*%/g) || []
          ).length;

          if (
            hasScanPhrase ||
            (isVisualReportTask && (pipeTableRows >= 2 || pctSeriesPairs >= 4))
          ) {
            const reasons = [];
            if (hasScanPhrase) reasons.push('scan-reading wording');
            if (pipeTableRows >= 2) reasons.push(`${pipeTableRows} pipe-delimited table rows`);
            if (pctSeriesPairs >= 4) reasons.push(`${pctSeriesPairs} inline percentage series pairs`);
            addFinding({
              rule: 'writing-prose-chart-dump',
              severity: 'medium',
              skill: 'writing',
              testId: wp.id,
              testTitle: wp.title,
              sectionId: secId,
              sectionTitle: secTitle,
              message: `Visual report sourcePassage appears to be a raw prose chart/table dump without structured charts/tables (${reasons.join(', ')})`,
              snippet: sourcePassage,
            });
          }
        }
      }
    }
  }

  // =========================================================================
  // 5. LISTENING TESTS
  // =========================================================================
  for (const lt of LISTENING_TESTS) {
    const secs = Array.isArray(lt.sections) && lt.sections.length > 0 ? lt.sections : null;
    const allQs = secs ? secs.flatMap((s) => (s.questions || []).map((q) => ({ q, sec: s }))) : (lt.questions || []).map((q) => ({ q, sec: null }));
    stats.totalQuestions += allQs.length;

    if (allQs.length === 0) {
      addFinding({
        rule: 'listening-structure-anomaly',
        severity: 'high',
        skill: 'listening',
        testId: lt.id,
        testTitle: lt.title,
        message: 'Listening test has 0 questions',
      });
    }

    const hasMedia =
      Boolean(lt.audioFile || lt.audioUrl) ||
      (lt.cues?.length ?? 0) > 0 ||
      Boolean(secs?.some((s) => (s.cues?.length ?? 0) > 0 || s.textNative));
    if (!hasMedia) {
      addFinding({
        rule: 'listening-structure-anomaly',
        severity: 'medium',
        skill: 'listening',
        testId: lt.id,
        testTitle: lt.title,
        message: 'Listening test has no audioFile, audioUrl, cues, or textNative content',
      });
    }

    const audioUrl = String(lt.audioUrl ?? '').trim();
    const audioFile = String(lt.audioFile ?? '').trim();
    if (!audioUrl) {
      addFinding({
        rule: 'missing-audio-file',
        severity: 'critical',
        skill: 'listening',
        testId: lt.id,
        testTitle: lt.title,
        message: audioFile
          ? `Listening test relies on Express-only audioFile ("${audioFile}") without audioUrl`
          : 'Listening test is missing audioUrl',
        snippet: audioFile ? `audioFile="${audioFile}" audioUrl=(missing)` : undefined,
      });
    } else if (!/^https?:\/\//i.test(audioUrl)) {
      const cleanRel = audioUrl.split(/[?#]/)[0].replace(/^\/+/, '');
      const localPath = resolve(ROOT, 'public', cleanRel);
      const insidePublicAudio = cleanRel.startsWith('audio/');
      if (!insidePublicAudio) {
        addFinding({
          rule: 'missing-audio-file',
          severity: 'critical',
          skill: 'listening',
          testId: lt.id,
          testTitle: lt.title,
          message: `Listening audioUrl "${audioUrl}" does not point inside public/audio/`,
          snippet: `audioUrl="${audioUrl}"`,
        });
      } else if (!flags.skipLocalAudio) {
        if (!existsSync(localPath)) {
          addFinding({
            rule: 'missing-audio-file',
            severity: 'critical',
            skill: 'listening',
            testId: lt.id,
            testTitle: lt.title,
            message: `Referenced audio file does not exist at public/${cleanRel}`,
            snippet: `audioUrl="${audioUrl}"`,
          });
        } else {
          const fileSize = statSync(localPath).size;
          if (fileSize <= 0) {
            addFinding({
              rule: 'missing-audio-file',
              severity: 'critical',
              skill: 'listening',
              testId: lt.id,
              testTitle: lt.title,
              message: `Referenced audio file is empty (${fileSize} bytes) at public/${cleanRel}`,
              snippet: `audioUrl="${audioUrl}" size=${fileSize}`,
            });
          }
        }
      }
    }

    if (secs) {
      for (const sec of secs) {
        if (sec.textNative) {
          const blocks = sec.textNative.blocks;
          if (!Array.isArray(blocks) || blocks.length === 0) {
            addFinding({
              rule: 'listening-structure-anomaly',
              severity: 'high',
              skill: 'listening',
              testId: lt.id,
              testTitle: lt.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: 'Listening section has textNative with empty/missing blocks array',
            });
          }
        }

        // Check for substantive passage containing blanks not linked as inline textNative notes
        const rawPassage = String(sec.passage ?? '').trim();
        const passageBlanks = rawPassage.match(/(?:_{2,}|\{\{\s*q?\d+\s*\}\}|\(\s*\d+\s*\)\s*_{2,}|\b\d+[.)]\s*_{2,})/gi) || [];
        if (rawPassage.length >= 80 && passageBlanks.length >= 2) {
          const effectiveTN =
            sec.textNative ||
            (typeof synthesizeListeningTextNative === 'function' ? synthesizeListeningTextNative(sec) : undefined);
          const hasBlocks = Boolean(effectiveTN && Array.isArray(effectiveTN.blocks) && effectiveTN.blocks.length > 0);
          let linkedTokens = 0;
          if (hasBlocks) {
            const validNums = new Set((sec.questions || []).map((q) => Number(q.num)));
            const tnText = JSON.stringify(effectiveTN.blocks);
            const matchedToks = new Set(
              [...tnText.matchAll(/\{\{\s*q?(\d+)\s*\}\}/gi)]
                .map((m) => Number(m[1]))
                .filter((n) => validNums.size === 0 || validNums.has(n))
            );
            linkedTokens = matchedToks.size;
          }
          if (!hasBlocks || (!sec.textNative && linkedTokens < 2)) {
            addFinding({
              rule: 'listening-unlinked-passage-blanks',
              severity: 'high',
              skill: 'listening',
              testId: lt.id,
              testTitle: lt.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              message: !hasBlocks
                ? `Listening passage (${rawPassage.length} chars, ${passageBlanks.length} blanks) has no textNative inline notes rendering`
                : `Listening passage (${rawPassage.length} chars, ${passageBlanks.length} blanks) synthesized only ${linkedTokens} inline {{N}} question token(s)`,
              snippet: rawPassage,
            });
          }
        }
      }
    }

    const seenNums = new Map();
    for (const { q, sec } of allQs) {
      checkUnparsedInlinePromptBlank({ skill: 'listening', test: lt, sec, q });
      const answers = Array.isArray(q.answers) ? q.answers.map((a) => String(a ?? '').trim()).filter(Boolean) : [];
      if (answers.length === 0) {
        addFinding({
          rule: 'listening-structure-anomaly',
          severity: 'high',
          skill: 'listening',
          testId: lt.id,
          testTitle: lt.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: q.num,
          message: 'Listening question has empty answers array',
          snippet: q.prompt,
        });
      }
      if (!sec?.textNative && q.type === 'mc' && (!Array.isArray(q.options) || q.options.length < 2)) {
        addFinding({
          rule: 'listening-structure-anomaly',
          severity: 'high',
          skill: 'listening',
          testId: lt.id,
          testTitle: lt.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: q.num,
          message: `Listening MC question has fewer than 2 options (${q.options?.length ?? 0})`,
          snippet: q.prompt,
        });
      }
      if (q.type === 'completion' && countBlankTokens(q.prompt) >= 2) {
        addFinding({
          rule: 'listening-structure-anomaly',
          severity: 'medium',
          skill: 'listening',
          testId: lt.id,
          testTitle: lt.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: q.num,
          message: `Listening completion question has ${countBlankTokens(q.prompt)} blank tokens`,
          snippet: q.prompt,
        });
      }
      if (seenNums.has(q.num)) {
        addFinding({
          rule: 'listening-structure-anomaly',
          severity: 'high',
          skill: 'listening',
          testId: lt.id,
          testTitle: lt.title,
          sectionId: sec?.id,
          sectionTitle: sec?.title,
          qNum: q.num,
          message: `Duplicate question number ${q.num} within listening test`,
          snippet: q.prompt,
        });
      }
      seenNums.set(q.num, true);
    }
  }

  // =========================================================================
  // 6. SPEAKING TESTS
  // =========================================================================
  for (const st of SPEAKING_TESTS) {
    const turns = st.turns || [];
    stats.totalQuestions += turns.length;
    if (turns.length === 0) {
      addFinding({
        rule: 'speaking-structure-anomaly',
        severity: 'medium',
        skill: 'speaking',
        testId: st.id,
        testTitle: st.title,
        message: 'Speaking test has 0 turns',
      });
    }
    turns.forEach((turn, idx) => {
      if (!String(turn.prompt ?? '').trim()) {
        addFinding({
          rule: 'speaking-structure-anomaly',
          severity: 'medium',
          skill: 'speaking',
          testId: st.id,
          testTitle: st.title,
          qNum: idx + 1,
          message: `Speaking turn ${idx + 1} (${turn.label}) has empty prompt`,
        });
      }
      if (
        turn.part === 2 &&
        st.examMode !== 'nec' &&
        st.examMode !== 'hsg' &&
        (!Array.isArray(turn.cueCardBullets) || turn.cueCardBullets.length === 0)
      ) {
        addFinding({
          rule: 'speaking-structure-anomaly',
          severity: 'medium',
          skill: 'speaking',
          testId: st.id,
          testTitle: st.title,
          qNum: idx + 1,
          message: `Speaking Part 2 turn (${turn.label}) is missing cueCardBullets`,
          snippet: turn.prompt,
        });
      }
    });
  }

  // =========================================================================
  // 7. CATALOG DUPLICATE CHECK (`src/examCatalog.ts`)
  // =========================================================================
  const catalogExams = getCatalogExams([]);
  const catalogByKey = new Map();
  for (const exam of catalogExams) {
    const key = `${normText(exam.examId)}|${normText(exam.tier ?? '')}|${normText(exam.title)}`;
    if (!catalogByKey.has(key)) catalogByKey.set(key, []);
    catalogByKey.get(key).push(exam);
  }
  for (const [key, group] of catalogByKey.entries()) {
    if (group.length > 1) {
      addFinding({
        rule: 'duplicate-catalog-exam',
        severity: 'medium',
        skill: 'ui',
        testId: group[0].id,
        testTitle: group[0].title,
        message: `Duplicate catalog exam entry (${group.length} cards) sharing "${key}"`,
        snippet: `IDs: ${group.map((e) => e.id).join(', ')}`,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Filter & Summarize
  // ---------------------------------------------------------------------------
  const filtered = findings.filter((f) => {
    if (flags.rules && !flags.rules.has(f.rule)) return false;
    if (flags.severities && !flags.severities.has(f.severity)) return false;
    if (flags.testFilter) {
      const hay = `${f.testId} ${f.testTitle} ${f.sectionTitle ?? ''}`.toLowerCase();
      if (!hay.includes(flags.testFilter)) return false;
    }
    return true;
  });

  const elapsedMs = Date.now() - startedAt;

  const sevCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  const byRule = new Map();
  const affectedTests = new Set();

  for (const f of filtered) {
    sevCounts[f.severity] = (sevCounts[f.severity] || 0) + 1;
    affectedTests.add(f.testId);
    if (!byRule.has(f.rule)) {
      byRule.set(f.rule, { rule: f.rule, severity: f.severity, category: f.category, items: [], tests: new Set() });
    }
    const bucket = byRule.get(f.rule);
    bucket.items.push(f);
    bucket.tests.add(f.testId);
  }

  const ruleRows = [...byRule.values()].sort((a, b) => {
    const sr = (SEV_RANK[b.severity] || 0) - (SEV_RANK[a.severity] || 0);
    if (sr !== 0) return sr;
    return b.items.length - a.items.length;
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    elapsedMs,
    stats,
    totals: {
      findings: filtered.length,
      affectedTests: affectedTests.size,
      ...sevCounts,
    },
    ruleMeta: RULE_META,
    findings: filtered,
  };

  if (flags.jsonPath) {
    writeFileSync(flags.jsonPath, JSON.stringify(payload, null, 2), 'utf8');
  }

  if (!flags.noHtml) {
    const htmlPath = resolve(ROOT, 'exam-anomalies-report.html');
    writeFileSync(htmlPath, buildHtmlReport(payload), 'utf8');
  }

  if (flags.stdoutJson) {
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
  } else {
    console.log('');
    console.log('=== Exam & Material Anomaly Audit ===');
    console.log(
      `Corpus: ${stats.readingTests} Reading/Lexico · ${stats.listeningTests} Listening · ${stats.writingPrompts} Writing · ${stats.speakingTests} Speaking · ${stats.ocrPages} OCR pages`
    );
    console.log(
      `Scanned: ${stats.totalSections} structured sections · ${stats.totalQuestions} questions/items · ${(elapsedMs / 1000).toFixed(2)}s`
    );
    console.log(
      `Findings: ${filtered.length} across ${affectedTests.size} tests/targets  [CRITICAL: ${sevCounts.critical} | HIGH: ${sevCounts.high} | MEDIUM: ${sevCounts.medium} | LOW: ${sevCounts.low}]`
    );
    console.log('');

    if (ruleRows.length === 0) {
      console.log('No anomalies matched the current filters.');
    } else {
      console.log(
        `${'RULE ID'.padEnd(32)} ${'SEV'.padEnd(9)} ${'COUNT'.padStart(5)} ${'EXAMS'.padStart(5)}  SAMPLE`
      );
      console.log('-'.repeat(104));
      for (const r of ruleRows) {
        const sample = r.items[0];
        const loc = `${sample.testId}${sample.qNum != null ? ` Q${sample.qNum}` : ''}`;
        console.log(
          `${r.rule.padEnd(32)} ${r.severity.toUpperCase().padEnd(9)} ${String(r.items.length).padStart(5)} ${String(r.tests.size).padStart(5)}  ${loc}`
        );
      }
      console.log('');
      console.log('Top examples per rule:');
      for (const r of ruleRows) {
        console.log(`\n[${r.severity.toUpperCase()}] ${r.rule} (${r.items.length}) — ${RULE_META[r.rule]?.label ?? ''}`);
        for (const it of r.items.slice(0, 3)) {
          const where = [it.testId, it.sectionTitle ? `(${it.sectionTitle})` : '', it.qNum != null ? `Q${it.qNum}` : ''].filter(Boolean).join(' ');
          console.log(`  - ${where}: ${it.message}`);
          if (it.snippet) console.log(`    "${it.snippet.slice(0, 140)}"`);
        }
      }
    }

    console.log('');
    if (flags.jsonPath) console.log(`JSON report: ${flags.jsonPath}`);
    if (!flags.noHtml) console.log(`HTML report: ${resolve(ROOT, 'exam-anomalies-report.html')}`);
  }

  if (flags.failOn && SEV_RANK[flags.failOn]) {
    const threshold = SEV_RANK[flags.failOn];
    const failCount = filtered.filter((f) => (SEV_RANK[f.severity] || 0) >= threshold).length;
    if (failCount > 0) {
      process.exitCode = 1;
    }
  }
} finally {
  if (vite) await vite.close();
}

// ---------------------------------------------------------------------------
// Self-contained Interactive HTML Report Builder
// ---------------------------------------------------------------------------
function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildHtmlReport(data) {
  const embedded = safeJsonForScript(data);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Exam & Material Anomalies Report</title>
<style>
  :root {
    --bg: #0B101B;
    --panel: #121927;
    --panel2: #172033;
    --border: #243047;
    --text: #E5EDF7;
    --muted: #8FA3BF;
    --accent: #22D3EE;
    --critical: #EF4444;
    --high: #F59E0B;
    --medium: #38BDF8;
    --low: #34D399;
    --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --sans: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: var(--sans);
    font-size: 14px;
    line-height: 1.45;
  }
  header {
    padding: 20px 24px 16px;
    border-bottom: 1px solid var(--border);
    background: linear-gradient(180deg, #0F1726 0%, var(--bg) 100%);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  h1 { margin: 0; font-size: 20px; letter-spacing: -0.01em; }
  .sub { color: var(--muted); font-size: 12.5px; margin-top: 3px; }
  main { padding: 18px 24px 40px; max-width: 1480px; margin: 0 auto; }
  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
    margin-bottom: 16px;
  }
  .kpi {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px 14px;
  }
  .kpi .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
  .kpi .val { font-size: 24px; font-weight: 700; font-family: var(--mono); margin-top: 2px; }
  .kpi.crit .val { color: var(--critical); }
  .kpi.high .val { color: var(--high); }
  .kpi.med .val { color: var(--medium); }
  .kpi.low .val { color: var(--low); }
  .panel {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 14px;
    margin-bottom: 14px;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  input[type="search"], select, button {
    background: var(--panel2);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 7px 10px;
    font-size: 12.5px;
    font-family: var(--sans);
  }
  input[type="search"] { min-width: 240px; flex: 1; }
  button { cursor: pointer; }
  button:hover { border-color: var(--accent); }
  button.active { background: rgba(34, 211, 238, 0.14); border-color: var(--accent); color: var(--accent); }
  .rule-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    background: var(--panel2);
    border: 1px solid var(--border);
    color: var(--text);
    cursor: pointer;
    font-family: var(--mono);
  }
  .pill.active { border-color: var(--accent); background: rgba(34, 211, 238, 0.15); }
  .dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .dot.critical { background: var(--critical); }
  .dot.high { background: var(--high); }
  .dot.medium { background: var(--medium); }
  .dot.low { background: var(--low); }
  .group {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    margin-bottom: 12px;
    overflow: hidden;
  }
  .group-head {
    padding: 10px 14px;
    background: var(--panel2);
    border-bottom: 1px solid var(--border);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .group-title { font-weight: 600; font-family: var(--mono); font-size: 13px; }
  .group-desc { color: var(--muted); font-size: 12px; margin-left: 8px; font-family: var(--sans); font-weight: 400; }
  .badge {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    padding: 2px 7px;
    border-radius: 4px;
    font-family: var(--mono);
  }
  .badge.critical { background: rgba(239,68,68,0.18); color: #FCA5A5; }
  .badge.high { background: rgba(245,158,11,0.18); color: #FCD34D; }
  .badge.medium { background: rgba(56,189,248,0.18); color: #7DD3FC; }
  .badge.low { background: rgba(52,211,153,0.18); color: #6EE7B7; }
  .row {
    padding: 10px 14px;
    border-bottom: 1px solid rgba(36, 48, 71, 0.6);
    display: grid;
    grid-template-columns: 260px 1fr;
    gap: 12px;
  }
  .row:last-child { border-bottom: none; }
  .loc { font-family: var(--mono); font-size: 12px; color: var(--accent); word-break: break-word; }
  .loc .sec { color: var(--muted); font-family: var(--sans); font-size: 11.5px; display: block; margin-top: 2px; }
  .msg { font-size: 13px; }
  .snip {
    margin-top: 4px;
    font-family: var(--mono);
    font-size: 11.5px;
    color: var(--muted);
    background: rgba(11, 16, 27, 0.7);
    border: 1px solid rgba(36, 48, 71, 0.8);
    border-radius: 5px;
    padding: 5px 8px;
    word-break: break-word;
  }
  .bar-wrap { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
  .bar-row { display: grid; grid-template-columns: 250px 1fr 54px; align-items: center; gap: 10px; font-size: 12px; cursor: pointer; }
  .bar-track { height: 8px; background: var(--panel2); border-radius: 4px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 4px; }
  .muted { color: var(--muted); font-size: 12px; }
  .load-more { width: 100%; padding: 10px; margin-top: 8px; font-weight: 600; }
  @media (max-width: 780px) {
    .row { grid-template-columns: 1fr; }
    .bar-row { grid-template-columns: 160px 1fr 44px; }
  }
</style>
</head>
<body>
<header>
  <div>
    <h1>Exam &amp; Material Anomalies Report</h1>
    <div class="sub" id="subtitle"></div>
  </div>
  <div style="display:flex;gap:8px;align-items:center;">
    <button id="btn-group-rule" class="active">Group by Rule</button>
    <button id="btn-group-exam">Group by Exam</button>
    <button id="btn-download">Download JSON</button>
  </div>
</header>
<main>
  <div class="kpis" id="kpis"></div>
  <div class="panel">
    <div class="controls">
      <input type="search" id="search" placeholder="Filter by test ID, title, section, message, snippet…" />
      <select id="cat-filter"><option value="">All Categories</option></select>
      <select id="skill-filter"><option value="">All Skills</option></select>
      <button class="sev-btn active" data-sev="critical">Critical</button>
      <button class="sev-btn active" data-sev="high">High</button>
      <button class="sev-btn active" data-sev="medium">Medium</button>
      <button class="sev-btn active" data-sev="low">Low</button>
      <button id="btn-reset">Reset</button>
    </div>
    <div class="rule-pills" id="rule-pills"></div>
  </div>
  <div class="panel">
    <div class="muted" style="margin-bottom:6px;">Rule Breakdown (click any bar to toggle filter)</div>
    <div class="bar-wrap" id="chart"></div>
  </div>
  <div class="muted" id="match-summary" style="margin: 10px 2px;"></div>
  <div id="results"></div>
  <button id="btn-more" class="load-more" style="display:none;">Load more</button>
</main>
<script id="audit-data" type="application/json">${embedded}</script>
<script>
(function() {
  const DATA = JSON.parse(document.getElementById('audit-data').textContent);
  const SEV_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
  const SEV_COLOR = { critical: '#EF4444', high: '#F59E0B', medium: '#38BDF8', low: '#34D399' };
  const state = {
    sevs: new Set(['critical', 'high', 'medium', 'low']),
    rule: '',
    category: '',
    skill: '',
    q: '',
    groupBy: 'rule',
    limit: 250,
  };

  function esc(s) {
    return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  document.getElementById('subtitle').textContent =
    'Generated ' + new Date(DATA.generatedAt).toLocaleString() +
    ' · Scanned ' + DATA.stats.readingTests + ' Reading/Lexico, ' +
    DATA.stats.listeningTests + ' Listening, ' + DATA.stats.writingPrompts + ' Writing, ' +
    DATA.stats.speakingTests + ' Speaking, ' + DATA.stats.ocrPages + ' OCR pages in ' +
    (DATA.elapsedMs / 1000).toFixed(2) + 's';

  const kpis = [
    ['Corpus Items', DATA.stats.totalQuestions, ''],
    ['Total Findings', DATA.totals.findings, ''],
    ['Affected Exams', DATA.totals.affectedTests, ''],
    ['Critical', DATA.totals.critical, 'crit'],
    ['High', DATA.totals.high, 'high'],
    ['Medium', DATA.totals.medium, 'med'],
    ['Low', DATA.totals.low, 'low'],
  ];
  document.getElementById('kpis').innerHTML = kpis.map(([l, v, c]) =>
    '<div class="kpi ' + c + '"><div class="lbl">' + esc(l) + '</div><div class="val">' + v + '</div></div>'
  ).join('');

  const cats = [...new Set(DATA.findings.map((f) => f.category))].sort();
  const skills = [...new Set(DATA.findings.map((f) => f.skill))].sort();
  document.getElementById('cat-filter').innerHTML += cats.map((c) => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
  document.getElementById('skill-filter').innerHTML += skills.map((s) => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join('');

  const ruleTotals = new Map();
  for (const f of DATA.findings) {
    if (!ruleTotals.has(f.rule)) ruleTotals.set(f.rule, { rule: f.rule, severity: f.severity, count: 0 });
    ruleTotals.get(f.rule).count++;
  }
  const sortedRules = [...ruleTotals.values()].sort((a, b) => (SEV_RANK[b.severity] - SEV_RANK[a.severity]) || (b.count - a.count));
  const maxCount = Math.max(1, ...sortedRules.map((r) => r.count));

  function renderRuleControls() {
    document.getElementById('rule-pills').innerHTML = sortedRules.map((r) =>
      '<button class="pill ' + (state.rule === r.rule ? 'active' : '') + '" data-rule="' + esc(r.rule) + '">' +
      '<span class="dot ' + esc(r.severity) + '"></span>' + esc(r.rule) + ' <strong>' + r.count + '</strong></button>'
    ).join('');
    document.getElementById('chart').innerHTML = sortedRules.map((r) =>
      '<div class="bar-row" data-rule="' + esc(r.rule) + '">' +
      '<span style="font-family:var(--mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(r.rule) + '</span>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + Math.max(2, (r.count / maxCount) * 100) + '%;background:' + SEV_COLOR[r.severity] + '"></div></div>' +
      '<span style="text-align:right;font-family:var(--mono);">' + r.count + '</span></div>'
    ).join('');
    document.querySelectorAll('[data-rule]').forEach((el) => {
      el.addEventListener('click', () => {
        const r = el.getAttribute('data-rule');
        state.rule = state.rule === r ? '' : r;
        state.limit = 250;
        renderRuleControls();
        renderResults();
      });
    });
  }

  function getFiltered() {
    const q = state.q.trim().toLowerCase();
    return DATA.findings.filter((f) => {
      if (!state.sevs.has(f.severity)) return false;
      if (state.rule && f.rule !== state.rule) return false;
      if (state.category && f.category !== state.category) return false;
      if (state.skill && f.skill !== state.skill) return false;
      if (q) {
        const hay = (f.rule + ' ' + f.testId + ' ' + f.testTitle + ' ' + (f.sectionTitle || '') + ' ' + f.message + ' ' + (f.snippet || '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderResults() {
    const list = getFiltered();
    const shown = list.slice(0, state.limit);
    document.getElementById('match-summary').textContent =
      'Showing ' + shown.length + ' of ' + list.length + ' matching findings';

    const groups = new Map();
    for (const f of shown) {
      const k = state.groupBy === 'rule' ? f.rule : f.testId;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(f);
    }

    const html = [...groups.entries()].map(([key, items]) => {
      const first = items[0];
      const title = state.groupBy === 'rule' ? key : first.testId + ' — ' + first.testTitle;
      const desc = state.groupBy === 'rule' ? (DATA.ruleMeta[key]?.label || '') : first.skill;
      const sev = first.severity;
      const rows = items.map((it) => {
        const locMain = state.groupBy === 'rule' ? it.testId + (it.qNum != null ? ' · Q' + it.qNum : '') : it.rule + (it.qNum != null ? ' · Q' + it.qNum : '');
        const locSec = it.sectionTitle ? it.sectionTitle : it.testTitle;
        return '<div class="row">' +
          '<div class="loc">' + esc(locMain) + '<span class="sec">' + esc(locSec) + '</span></div>' +
          '<div><div class="msg"><span class="badge ' + esc(it.severity) + '">' + esc(it.severity) + '</span> ' + esc(it.message) + '</div>' +
          (it.snippet ? '<div class="snip">' + esc(it.snippet) + '</div>' : '') + '</div></div>';
      }).join('');
      return '<section class="group"><div class="group-head">' +
        '<div><span class="group-title">' + esc(title) + '</span><span class="group-desc">' + esc(desc) + '</span></div>' +
        '<div><span class="badge ' + esc(sev) + '">' + items.length + ' shown</span></div>' +
        '</div>' + rows + '</section>';
    }).join('');

    document.getElementById('results').innerHTML = html || '<div class="panel muted">No findings match the current filters.</div>';
    const more = document.getElementById('btn-more');
    more.style.display = list.length > shown.length ? 'block' : 'none';
    more.textContent = 'Load more (' + (list.length - shown.length) + ' remaining)';
  }

  document.getElementById('search').addEventListener('input', (e) => { state.q = e.target.value; state.limit = 250; renderResults(); });
  document.getElementById('cat-filter').addEventListener('change', (e) => { state.category = e.target.value; state.limit = 250; renderResults(); });
  document.getElementById('skill-filter').addEventListener('change', (e) => { state.skill = e.target.value; state.limit = 250; renderResults(); });
  document.querySelectorAll('.sev-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = btn.getAttribute('data-sev');
      if (state.sevs.has(s)) { state.sevs.delete(s); btn.classList.remove('active'); }
      else { state.sevs.add(s); btn.classList.add('active'); }
      state.limit = 250;
      renderResults();
    });
  });
  document.getElementById('btn-group-rule').addEventListener('click', () => {
    state.groupBy = 'rule';
    document.getElementById('btn-group-rule').classList.add('active');
    document.getElementById('btn-group-exam').classList.remove('active');
    renderResults();
  });
  document.getElementById('btn-group-exam').addEventListener('click', () => {
    state.groupBy = 'exam';
    document.getElementById('btn-group-exam').classList.add('active');
    document.getElementById('btn-group-rule').classList.remove('active');
    renderResults();
  });
  document.getElementById('btn-more').addEventListener('click', () => { state.limit += 250; renderResults(); });
  document.getElementById('btn-reset').addEventListener('click', () => {
    state.sevs = new Set(['critical', 'high', 'medium', 'low']);
    state.rule = ''; state.category = ''; state.skill = ''; state.q = ''; state.limit = 250;
    document.getElementById('search').value = '';
    document.getElementById('cat-filter').value = '';
    document.getElementById('skill-filter').value = '';
    document.querySelectorAll('.sev-btn').forEach((b) => b.classList.add('active'));
    renderRuleControls();
    renderResults();
  });
  document.getElementById('btn-download').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(getFiltered(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'exam-anomalies-filtered.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  renderRuleControls();
  renderResults();
})();
</script>
</body>
</html>`;
}
