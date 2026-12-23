import katex from 'katex';
import 'katex/dist/katex.min.css';
import { transcribeAudioBlob } from './liveSpeaking';

interface GroundingSource {
  title: string;
  uri: string;
}

interface AgentMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  selectedQuote?: string;
  sources?: GroundingSource[];
  searchQueries?: string[];
  grounded?: boolean;
  error?: boolean;
  thinkingText?: string;
  thinkingStatus?: string;
  thinkingOpen?: boolean;
  hasRealThought?: boolean;
  isStreaming?: boolean;
  isTyping?: boolean;
  typedVisibleCount?: number;
  thinkingTypedCount?: number;
  entering?: boolean;
}

interface ActiveSelectionPayload {
  text: string;
  surrounding: string;
  pageContext: string;
  sourceKind: 'page' | 'chatbot';
}

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function agentPixelIcon(size = 26): string {
  // 14x14 crisp-edge pixel-art Study Agent emblem matching IEAFL palette
  const palette: Record<string, string> = {
    K: '#0A0A0A', // ink outline / visor
    W: '#FFFFFF', // paper chassis
    S: '#C5E2FA', // sodium ice-blue eyes / highlight
    B: '#2370E8', // cobalt side ear-cups
    L: '#A98BF7', // lavender antenna spark
    G: '#22C98A', // mint smile / active pixel
  };
  const grid = [
    '......LL......',
    '......SS......',
    '......KK......',
    '..KKKKKKKKKK..',
    '.KWWWWWWWWWWK.',
    'BKWKKKKKKKKWKB',
    'BKWKSSKKSSKWKB',
    'BKWKSSKKSSKWKB',
    'BKWKKGGGGKKWKB',
    'BKWKKKKKKKKWKB',
    '.KWWWWWWWWWWK.',
    '..KKKKKKKKKK..',
    '....KKK.......',
    '....KK........',
  ];
  let rects = '';
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const fill = palette[ch];
      if (!fill) continue;
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
    }
  }
  return `<svg class="agent-pixel-icon" width="${size}" height="${size}" viewBox="0 0 14 14" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

function renderPixelGridIcon(grid: string[], className = 'agent-btn-pixel-icon'): string {
  let rects = '';
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    let x = 0;
    while (x < row.length) {
      if (row[x] === '#') {
        const start = x;
        while (x < row.length && row[x] === '#') x++;
        rects += `<rect x="${start}" y="${y}" width="${x - start}" height="1"/>`;
      } else {
        x++;
      }
    }
  }
  return `<svg class="${className}" viewBox="0 0 ${grid[0].length} ${grid.length}" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${rects}</svg>`;
}

function agentMicPixelIcon(recording: boolean): string {
  const idleGrid = [
    '....####....',
    '...######...',
    '...##..##...',
    '...######...',
    '...######...',
    '.#.######.#.',
    '.#..####..#.',
    '..########..',
    '.....##.....',
    '.....##.....',
    '...######...',
    '............',
  ];
  const stopGrid = [
    '..########..',
    '.#........#.',
    '.#.######.#.',
    '.#.######.#.',
    '.#.######.#.',
    '.#.######.#.',
    '.#.######.#.',
    '.#.######.#.',
    '.#........#.',
    '..########..',
    '............',
    '............',
  ];
  return renderPixelGridIcon(recording ? stopGrid : idleGrid);
}

function agentSendPixelIcon(sending: boolean): string {
  const sendGrid = [
    '.....##.....',
    '....####....',
    '...######...',
    '..########..',
    '.###.##.###.',
    '##...##...##',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '............',
  ];
  const busyGrid = [
    '............',
    '............',
    '............',
    '............',
    '............',
    '.##..##..##.',
    '.##..##..##.',
    '............',
    '............',
    '............',
    '............',
    '............',
  ];
  return renderPixelGridIcon(sending ? busyGrid : sendGrid);
}

function brandPixelWordmark(): string {
  const glyphs: Record<string, string[]> = {
    I: ['.#####.', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...', '.#####.'],
    E: ['#######', '#......', '#......', '#......', '######.', '#......', '#......', '#......', '#######'],
    A: ['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '#######', '#.....#', '#.....#', '#.....#'],
    F: ['#######', '#......', '#......', '#......', '######.', '#......', '#......', '#......', '#......'],
    L: ['#......', '#......', '#......', '#......', '#......', '#......', '#......', '#......', '#######'],
  };
  const letters = ['I', 'E', 'A', 'F', 'L'];
  const gap = 2;
  let cursorX = 0;
  let rects = '';
  for (const ch of letters) {
    const rows = glyphs[ch];
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        if (rows[y][x] === '#') {
          rects += `<rect x="${cursorX + x}" y="${y}" width="1" height="1" fill="currentColor"/>`;
        }
      }
    }
    cursorX += rows[0].length + gap;
  }
  const totalW = cursorX - gap;
  return `<span class="brand-inline" aria-label="IEAFL"><svg class="inline-logo-svg" viewBox="0 0 ${totalW} 9" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg></span>`;
}

function aieflFabBitmapWordmark(className = 'agent-fab-wordmark'): string {
  // Matches svgBitmapText() in index.html: 7x9 glyphs, 1-col spacing, 5x4 cell aspect
  const glyphs: Record<string, string[]> = {
    A: ['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '#######', '#.....#', '#.....#', '#.....#'],
    I: ['.#####.', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...', '.#####.'],
    E: ['#######', '#......', '#......', '#......', '######.', '#......', '#......', '#......', '#######'],
    F: ['#######', '#......', '#......', '#......', '######.', '#......', '#......', '#......', '#......'],
    L: ['#......', '#......', '#......', '#......', '#......', '#......', '#......', '#......', '#######'],
  };
  const letters = ['A', 'I', 'E', 'F', 'L'];
  let colOffset = 0;
  const rowMap = new Map<number, number[]>();
  for (let i = 0; i < letters.length; i++) {
    const rows = glyphs[letters[i]];
    const w = rows[0].length;
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < w; x++) {
        if (rows[y][x] === '#') {
          const arr = rowMap.get(y) ?? [];
          arr.push(colOffset + x);
          rowMap.set(y, arr);
        }
      }
    }
    colOffset += w + (i < letters.length - 1 ? 1 : 0);
  }
  let rects = '';
  rowMap.forEach((xs, y) => {
    xs.sort((a, b) => a - b);
    let start = xs[0];
    let prev = xs[0];
    for (let k = 1; k <= xs.length; k++) {
      if (k < xs.length && xs[k] === prev + 1) {
        prev = xs[k];
      } else {
        const span = prev - start + 1;
        rects += `<rect x="${start * 5}" y="${y * 4}" width="${span * 5}" height="4.04"/>`;
        if (k < xs.length) {
          start = xs[k];
          prev = xs[k];
        }
      }
    }
  });
  const vbW = colOffset * 5;
  const vbH = 9 * 4;
  return `<svg class="${className}" viewBox="0 0 ${vbW} ${vbH}" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${rects}</svg>`;
}

function renderLatexExpression(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return `<code>${esc(expr)}</code>`;
  }
}

function renderSimpleMarkdown(md: string): string {
  const mathTokens: Array<{ html: string; display: boolean }> = [];
  const pushMath = (expr: string, display: boolean): string => {
    const idx = mathTokens.length;
    mathTokens.push({ html: renderLatexExpression(expr, display), display });
    return display ? `\n@@MATH_BLOCK_${idx}@@\n` : `@@MATH_INLINE_${idx}@@`;
  };

  // Extract fenced/inline code spans first so literal $ inside code is untouched
  const codeSpans: string[] = [];
  let staged = String(md ?? '').replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code class="agent-code">${esc(code)}</code>`);
    return `@@CODE_SPAN_${idx}@@`;
  });

  // Extract display math ($$...$$ and \[...\]) before line splitting
  staged = staged.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => pushMath(expr, true));
  staged = staged.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => pushMath(expr, true));

  // Extract inline math (\(...\) and $...$ while avoiding currency like "$20 and $50")
  staged = staged.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) => pushMath(expr, false));
  staged = staged.replace(/\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/g, (full, expr: string) => {
    if (/^\d[\d,.\s]*(?:and|to|or)\b/i.test(expr.trim())) {
      return full;
    }
    return pushMath(expr, false);
  });

  const escaped = esc(staged);
  const lines = escaped.split('\n');
  let html = '';
  let inList = false;

  const restoreTokens = (line: string): string =>
    line
      .replace(/@@MATH_INLINE_(\d+)@@/g, (_, idx) => mathTokens[Number(idx)]?.html ?? '')
      .replace(/@@CODE_SPAN_(\d+)@@/g, (_, idx) => codeSpans[Number(idx)] ?? '');

  const formatInline = (line: string): string =>
    restoreTokens(line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'));

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      continue;
    }

    const blockMatch = /^@@MATH_BLOCK_(\d+)@@$/.exec(trimmed);
    if (blockMatch) {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      const token = mathTokens[Number(blockMatch[1])];
      html += `<div class="agent-math-block">${token?.html ?? ''}</div>`;
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.*)$/.exec(trimmed) || /^\d+\.\s+(.*)$/.exec(trimmed);
    if (bulletMatch) {
      if (!inList) {
        html += '<ul class="agent-md-list">';
        inList = true;
      }
      html += `<li>${formatInline(bulletMatch[1])}</li>`;
    } else {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      html += `<p>${formatInline(trimmed)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function getCurrentPageContext(): string {
  const hash = window.location.hash || '#/';
  if (hash.startsWith('#/app/reading')) return 'Workspace · Reading Practice';
  if (hash.startsWith('#/app/listening')) return 'Workspace · Listening Practice';
  if (hash.startsWith('#/app/writing')) return 'Workspace · Writing Studio';
  if (hash.startsWith('#/app/speaking')) return 'Workspace · 3D Speaking Examiner';
  if (hash.startsWith('#/app')) return 'IEAFL Practice Workspace';
  if (hash.startsWith('#/study-plan')) return '12-Week Study Plan Roadmap';
  if (hash.startsWith('#/profile')) return 'Student Profile & Band Forecast';
  return 'IEAFL Multi-Exam Platform';
}

function captureCurrentSelection(targetNode?: Node | null): ActiveSelectionPayload | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return null;
  const text = sel.toString().trim();
  if (text.length < 2) return null;

  const anchor = targetNode || sel.anchorNode;
  const el =
    anchor instanceof HTMLElement
      ? anchor
      : anchor?.parentElement || null;

  const isInsideAgent = Boolean(el?.closest('#ieafl-agent-drawer'));
  const blockEl = el?.closest(
    '.ws-para, .ws-q-card, .ws-cue-row, .ws-examiner-prompt-card, .agent-msg-body, p, li, article, section'
  );
  const surrounding = (blockEl?.textContent || text).replace(/\s+/g, ' ').trim().slice(0, 800);

  return {
    text: text.slice(0, 600),
    surrounding,
    pageContext: isInsideAgent ? 'IEAFL Study Agent Reply' : getCurrentPageContext(),
    sourceKind: isInsideAgent ? 'chatbot' : 'page',
  };
}

export function initStudyAgent(): void {
  if (document.getElementById('ieafl-agent-root')) return;

  let isOpen = false;
  let useSearch = true;
  let busy = false;
  let micRecording = false;
  let micStatus = '';
  let draftInput = '';
  let pendingSelection: ActiveSelectionPayload | null = null;
  let contextSelection: ActiveSelectionPayload | null = null;
  type HighlightColor = 'yellow' | 'mint' | 'blue' | 'pink';
  let activeHighlightColor: HighlightColor = 'yellow';
  let contextRange: Range | null = null;
  let contextExistingMark: HTMLElement | null = null;
  let mediaRecorder: MediaRecorder | null = null;
  let audioChunks: BlobPart[] = [];

  const WELCOME_TEXT =
    "Hey man, welcome to **AIEFL** — good to have you here. Whatever exam you're tackling today, just drop a question or highlight any text and **right-click** to ask.\n\nWhat are we working on first?";

  let welcomeTyped = false;
  let welcomeVisibleCount = 0;
  let welcomeTimer: number | null = null;

  const messages: AgentMessage[] = [
    {
      id: 'welcome-0',
      role: 'model',
      text: WELCOME_TEXT,
      grounded: false,
    },
  ];

  const root = document.createElement('div');
  root.id = 'ieafl-agent-root';
  document.body.appendChild(root);

  const menuEl = document.createElement('div');
  menuEl.id = 'ieafl-selection-menu';
  menuEl.className = 'agent-ctx-menu';
  menuEl.setAttribute('role', 'menu');
  menuEl.hidden = true;
  document.body.appendChild(menuEl);

  const floatBtn = document.createElement('button');
  floatBtn.id = 'ieafl-selection-fab';
  floatBtn.type = 'button';
  floatBtn.className = 'agent-sel-pill t-micro';
  floatBtn.hidden = true;
  floatBtn.innerHTML = `${agentPixelIcon(16)}<span>Ask ${brandPixelWordmark()} Agent</span>`;
  document.body.appendChild(floatBtn);

  function hideContextMenu(): void {
    menuEl.hidden = true;
    contextRange = null;
    contextExistingMark = null;
  }

  function hideSelectionPill(): void {
    floatBtn.hidden = true;
  }

  function isAgentLockedByTest(): boolean {
    return document.documentElement.classList.contains('ws-practice-hide-agent');
  }

  function resolvePassageBody(node: Node | null): HTMLElement | null {
    if (!node) return null;
    const el = node instanceof HTMLElement ? node : node.parentElement;
    if (!el || el.closest('#ieafl-agent-drawer') || el.closest('[data-err-passage]')) return null;
    return el.closest<HTMLElement>('.ws-passage-body, #ws-passage-body');
  }

  function resolveExistingHighlightMark(node: Node | null): HTMLElement | null {
    if (!node) return null;
    const el = node instanceof HTMLElement ? node : node.parentElement;
    if (!el || !el.closest('.ws-passage-body, #ws-passage-body') || el.closest('[data-err-passage]')) return null;
    return el.closest<HTMLElement>('mark[data-reading-highlight], mark.ws-hl-yellow, mark.ws-hl-pink, mark.ws-hl-mint, mark.ws-hl-blue');
  }

  function isRangeHighlightable(range: Range): boolean {
    if (range.collapsed) return false;
    const startBody = resolvePassageBody(range.startContainer);
    const endBody = resolvePassageBody(range.endContainer);
    if (!startBody || startBody !== endBody) return false;
    const startEl =
      range.startContainer instanceof HTMLElement
        ? range.startContainer
        : range.startContainer.parentElement;
    const endEl =
      range.endContainer instanceof HTMLElement
        ? range.endContainer
        : range.endContainer.parentElement;
    if (startEl?.closest('input, textarea, select') || endEl?.closest('input, textarea, select')) {
      return false;
    }
    return true;
  }

  function applyRangeHighlight(range: Range, color: HighlightColor): boolean {
    if (!isRangeHighlightable(range)) return false;
    const mark = document.createElement('mark');
    mark.className = `ws-hl-${color}`;
    try {
      range.surroundContents(mark);
      window.getSelection()?.removeAllRanges();
      return true;
    } catch {
      const container =
        range.commonAncestorContainer instanceof HTMLElement
          ? range.commonAncestorContainer
          : range.commonAncestorContainer.parentElement;
      if (!container) return false;
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      const textNodes: Text[] = [];
      let current = walker.nextNode();
      while (current) {
        const textNode = current as Text;
        const parentEl = textNode.parentElement;
        if (
          textNode.nodeValue &&
          textNode.nodeValue.trim().length > 0 &&
          parentEl &&
          !parentEl.closest('input, textarea, select, button, .ws-para-tag') &&
          range.intersectsNode(textNode)
        ) {
          textNodes.push(textNode);
        }
        current = walker.nextNode();
      }
      if (textNodes.length === 0) return false;
      for (const textNode of textNodes) {
        const startOffset = textNode === range.startContainer ? range.startOffset : 0;
        const endOffset =
          textNode === range.endContainer ? range.endOffset : textNode.length;
        if (endOffset <= startOffset) continue;
        let targetNode = textNode;
        if (endOffset < targetNode.length) {
          targetNode.splitText(endOffset);
        }
        if (startOffset > 0) {
          targetNode = targetNode.splitText(startOffset);
        }
        const sliceMark = document.createElement('mark');
        sliceMark.className = `ws-hl-${color}`;
        targetNode.parentNode?.insertBefore(sliceMark, targetNode);
        sliceMark.appendChild(targetNode);
      }
      window.getSelection()?.removeAllRanges();
      return true;
    }
  }

  function unwrapHighlightMark(markEl: HTMLElement): void {
    const parent = markEl.parentNode;
    if (!parent) return;
    while (markEl.firstChild) {
      parent.insertBefore(markEl.firstChild, markEl);
    }
    markEl.remove();
    parent.normalize();
  }

  function showContextMenu(
    x: number,
    y: number,
    payload: ActiveSelectionPayload,
    opts?: { canHighlight?: boolean; range?: Range | null; existingMark?: HTMLElement | null }
  ): void {
    contextSelection = payload;
    contextRange = opts?.range ?? null;
    contextExistingMark = opts?.existingMark ?? null;
    const showHighlightRow = Boolean(opts?.canHighlight || opts?.existingMark);
    const preview =
      payload.text.length > 46 ? `${payload.text.slice(0, 44)}…` : payload.text;
    const askLabel =
      payload.sourceKind === 'chatbot'
        ? "I don't understand what you said — explain simply"
        : 'Ask IEAFL Agent about this selection';

    menuEl.innerHTML = `
      <div class="agent-ctx-head t-micro">
        <span class="agent-ctx-title">${agentPixelIcon(18)}<span>${brandPixelWordmark()} AGENT · RIGHT-CLICK</span></span>
        <span class="agent-ctx-quote">"${esc(preview)}"</span>
      </div>
      ${
        showHighlightRow
          ? `<div class="agent-ctx-hl-row" role="group" aria-label="Passage highlighter">
              <span class="t-micro fw-600">${opts?.existingMark && !opts?.canHighlight ? 'Mark' : 'Highlight'}</span>
              <div class="agent-ctx-hl-swatches">
                <button type="button" class="ws-hl-swatch hl-yellow agent-ctx-hl-btn" data-ctx-hl="yellow" aria-pressed="${activeHighlightColor === 'yellow' ? 'true' : 'false'}" title="Yellow highlight">Y</button>
                <button type="button" class="ws-hl-swatch hl-mint agent-ctx-hl-btn" data-ctx-hl="mint" aria-pressed="${activeHighlightColor === 'mint' ? 'true' : 'false'}" title="Mint highlight">M</button>
                <button type="button" class="ws-hl-swatch hl-blue agent-ctx-hl-btn" data-ctx-hl="blue" aria-pressed="${activeHighlightColor === 'blue' ? 'true' : 'false'}" title="Blue highlight">B</button>
                <button type="button" class="ws-hl-swatch hl-pink agent-ctx-hl-btn" data-ctx-hl="pink" aria-pressed="${activeHighlightColor === 'pink' ? 'true' : 'false'}" title="Pink highlight">P</button>
                ${
                  opts?.existingMark
                    ? `<button type="button" class="agent-ctx-hl-remove t-micro" data-ctx-action="unhighlight" title="Remove this highlight">Remove</button>`
                    : ''
                }
              </div>
            </div>`
          : ''
      }
      <button type="button" class="agent-ctx-item t-small" data-ctx-action="understand">${esc(askLabel)}</button>
      <button type="button" class="agent-ctx-item t-small" data-ctx-action="grammar">Break down grammar &amp; vocabulary</button>
      <button type="button" class="agent-ctx-item t-small" data-ctx-action="trap">Check exam trap / distractor logic</button>
      <button type="button" class="agent-ctx-item t-micro is-muted" data-ctx-action="copy">Copy selected text</button>
    `;

    menuEl.hidden = false;
    const rect = menuEl.getBoundingClientRect();
    const clampedX = Math.min(window.innerWidth - rect.width - 12, Math.max(12, x));
    const clampedY = Math.min(window.innerHeight - rect.height - 12, Math.max(12, y));
    menuEl.style.left = `${clampedX}px`;
    menuEl.style.top = `${clampedY}px`;
  }

  async function sendToAgent(opts: {
    userText: string;
    selection?: ActiveSelectionPayload | null;
    intent?: 'understand' | 'grammar' | 'trap' | 'general';
  }): Promise<void> {
    if (isAgentLockedByTest()) return;
    if (busy) return;
    const trimmed = opts.userText.trim();
    if (!trimmed && !opts.selection) return;

    const sel = opts.selection ?? pendingSelection;
    pendingSelection = null;
    draftInput = '';
    isOpen = true;
    finishWelcomeTyping();

    const userDisplay =
      trimmed ||
      (sel?.sourceKind === 'chatbot'
        ? "I didn't quite understand this part of your explanation. Can you clarify?"
        : "I don't fully understand this excerpt. Can you help me break it down?");

    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: userDisplay,
      selectedQuote: sel?.text,
      entering: true,
    };
    messages.push(userMsg);

    const historyPayload = messages
      .filter((m) => !m.error && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    const initialWaitingText = sel
      ? 'Checking your selection and mapping out a clear breakdown...'
      : 'Thinking through your question and checking the details...';

    const assistantMsg: AgentMessage = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'model',
      text: '',
      thinkingText: initialWaitingText,
      thinkingStatus: sel ? 'Checking selection' : 'Thinking',
      thinkingOpen: false,
      hasRealThought: false,
      isStreaming: true,
      isTyping: true,
      typedVisibleCount: 0,
      thinkingTypedCount: 0,
      entering: true,
    };
    messages.push(assistantMsg);

    busy = true;
    render();
    userMsg.entering = false;
    assistantMsg.entering = false;
    scrollToBottom();
    startResponseTyping(assistantMsg);

    const updateThinkingHeaderDom = (): void => {
      const wrapEl = document.getElementById(`agent-thinking-wrap-${assistantMsg.id}`);
      const waveEl = document.getElementById(`agent-thinking-wave-${assistantMsg.id}`);
      const labelEl = document.getElementById(`agent-thinking-label-${assistantMsg.id}`);
      const queriesEl = document.getElementById(`agent-thinking-queries-${assistantMsg.id}`);
      const hasAnswerStarted = assistantMsg.text.length > 0;
      const active = Boolean(assistantMsg.isStreaming || (assistantMsg.isTyping && !hasAnswerStarted));

      if (wrapEl) {
        wrapEl.classList.toggle('is-waiting', !hasAnswerStarted && active);
        wrapEl.classList.toggle('is-open', Boolean(assistantMsg.thinkingOpen));
      }
      if (waveEl) {
        waveEl.classList.toggle('is-active', active);
      }
      if (labelEl) {
        labelEl.classList.toggle('is-shimmering', active);
        labelEl.textContent = getThinkingLabel(assistantMsg);
      }
      if (queriesEl && assistantMsg.searchQueries && assistantMsg.searchQueries.length > 0) {
        queriesEl.innerHTML = assistantMsg.searchQueries
          .slice(0, 4)
          .map((q) => `<span class="agent-thinking-query-chip">${esc(q)}</span>`)
          .join('');
      }
    };

    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          messages: historyPayload,
          selectedText: sel?.text,
          surroundingContext: sel?.surrounding,
          pageContext: sel?.pageContext || getCurrentPageContext(),
          sourceKind: sel?.sourceKind || 'page',
          intent: opts.intent || 'general',
          useSearch,
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        let errMessage = 'Gemini Study Agent request failed.';
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson?.error) errMessage = errJson.error;
        } catch {
          // ignore non-json error body
        }
        throw new Error(errMessage);
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';

        const handleSsePayload = (rawJson: string): void => {
          if (!rawJson) return;
          let evt: {
            type?: string;
            text?: string;
            queries?: string[];
            sources?: GroundingSource[];
            searchQueries?: string[];
            grounded?: boolean;
            error?: string;
          };
          try {
            evt = JSON.parse(rawJson);
          } catch {
            return;
          }

          if (evt.type === 'thought' && typeof evt.text === 'string' && evt.text) {
            if (!assistantMsg.hasRealThought) {
              assistantMsg.hasRealThought = true;
              assistantMsg.thinkingText = evt.text;
              assistantMsg.thinkingTypedCount = 0;
            } else {
              assistantMsg.thinkingText = `${assistantMsg.thinkingText || ''}${evt.text}`;
            }
            if (!assistantMsg.searchQueries?.length) {
              assistantMsg.thinkingStatus = 'Thinking';
            }
            updateThinkingHeaderDom();
          } else if (evt.type === 'search' && Array.isArray(evt.queries)) {
            assistantMsg.searchQueries = evt.queries;
            assistantMsg.thinkingStatus =
              evt.queries.length === 1
                ? 'Searching 1 topic'
                : `Searching ${evt.queries.length} topics`;
            updateThinkingHeaderDom();
          } else if (evt.type === 'delta' && typeof evt.text === 'string' && evt.text) {
            const firstAnswerToken = assistantMsg.text.length === 0;
            assistantMsg.text += evt.text;
            if (firstAnswerToken) {
              const previewEl = document.getElementById(`agent-thinking-preview-${assistantMsg.id}`);
              if (previewEl) {
                previewEl.innerHTML = renderSimpleMarkdown(assistantMsg.thinkingText || '');
              }
              updateThinkingHeaderDom();
            }
          } else if (evt.type === 'done') {
            assistantMsg.sources = Array.isArray(evt.sources) ? evt.sources : [];
            if (Array.isArray(evt.searchQueries) && evt.searchQueries.length > 0) {
              assistantMsg.searchQueries = evt.searchQueries;
            }
            assistantMsg.grounded = Boolean(evt.grounded);
            assistantMsg.isStreaming = false;
            updateThinkingHeaderDom();
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Gemini Study Agent request failed.');
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const frames = sseBuffer.split(/\r?\n\r?\n/);
          sseBuffer = frames.pop() ?? '';
          for (const frame of frames) {
            const dataLines = frame
              .split(/\r?\n/)
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trimStart());
            if (dataLines.length > 0) {
              handleSsePayload(dataLines.join('\n'));
            }
          }
        }
        if (sseBuffer.trim()) {
          const dataLines = sseBuffer
            .split(/\r?\n/)
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart());
          if (dataLines.length > 0) {
            handleSsePayload(dataLines.join('\n'));
          }
        }

        assistantMsg.isStreaming = false;
        if (!assistantMsg.text.trim()) {
          assistantMsg.text =
            'Could you share which part feels unclear so I can focus there?';
        }
        updateThinkingHeaderDom();
      } else {
        const data = (await res.json()) as {
          text?: string;
          sources?: GroundingSource[];
          searchQueries?: string[];
          grounded?: boolean;
          error?: string;
        };
        assistantMsg.text =
          data.text || 'Could you share which part feels unclear so I can focus there?';
        assistantMsg.sources = Array.isArray(data.sources) ? data.sources : [];
        assistantMsg.searchQueries = Array.isArray(data.searchQueries) ? data.searchQueries : [];
        assistantMsg.grounded = Boolean(data.grounded);
        assistantMsg.isStreaming = false;
        updateThinkingHeaderDom();
      }
    } catch (err) {
      stopResponseTyping(assistantMsg.id);
      assistantMsg.isStreaming = false;
      assistantMsg.isTyping = false;
      assistantMsg.error = true;
      assistantMsg.text =
        err instanceof Error
          ? err.message
          : 'Unable to reach the Gemini Study Agent right now.';
      busy = false;
      render();
      scrollToBottom();
    }
  }

  async function toggleAgentVoiceInput(): Promise<void> {
    if (micRecording && mediaRecorder) {
      mediaRecorder.stop();
      micRecording = false;
      micStatus = 'Transcribing with Gemini 3.5…';
      render();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunks.push(ev.data);
      };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
        try {
          const transcript = await transcribeAudioBlob(blob, 'Student asking IEAFL Study Agent');
          if (transcript) {
            draftInput = draftInput ? `${draftInput} ${transcript}` : transcript;
            micStatus = 'Transcribed cleanly — press Send or edit.';
          } else {
            micStatus = 'No speech detected. Try speaking closer to the mic.';
          }
        } catch (err) {
          micStatus = err instanceof Error ? err.message : 'Transcription error.';
        } finally {
          render();
          const inputEl = document.getElementById('agent-input') as HTMLTextAreaElement | null;
          inputEl?.focus();
        }
      };
      mediaRecorder.start();
      micRecording = true;
      micStatus = 'Recording microphone… click Stop to transcribe.';
      render();
    } catch {
      micStatus = 'Microphone permission denied. You can still type or right-click text.';
      render();
    }
  }

  const responseTimers = new Map<string, number>();

  function scrollToBottom(): void {
    const thread = document.getElementById('agent-thread');
    if (thread) {
      thread.scrollTop = thread.scrollHeight;
    }
  }

  function scrollIfNearBottom(): void {
    const thread = document.getElementById('agent-thread');
    if (!thread) return;
    const distanceFromBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight;
    if (distanceFromBottom < 80) {
      thread.scrollTop = thread.scrollHeight;
    }
  }

  function countVisibleChars(raw: string): number {
    let count = 0;
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] === '*' && raw[i + 1] === '*') {
        i++;
        continue;
      }
      if (raw[i] === '`') {
        continue;
      }
      count++;
    }
    return count;
  }

  function formatPendingLatexPreview(rawTail: string): string {
    const cleaned = rawTail
      .replace(/\\times\b/g, '×')
      .replace(/\\div\b/g, '÷')
      .replace(/\\cdot\b/g, '·')
      .replace(/\\pm\b/g, '±')
      .replace(/\\leq\b/g, '≤')
      .replace(/\\geq\b/g, '≥')
      .replace(/\\neq\b/g, '≠')
      .replace(/\\approx\b/g, '≈')
      .replace(/\\rightarrow|\\to\b/g, '→')
      .replace(/\\%/g, '%')
      .replace(/\\(?:text|textbf|mathbf|mathrm|mathit|operatorname)\s*\{/g, '')
      .replace(/\\[a-zA-Z]*$/, '')
      .replace(/[{}]/g, '')
      .trim();
    return esc(cleaned);
  }

  function splitUnclosedMathTail(
    text: string
  ): { prefix: string; pendingText: string; display: boolean } | null {
    let i = 0;
    let inCode = false;
    let openMath: { idx: number; delimLen: number; display: boolean; kind: '$$' | '\\[' | '\\(' | '$' } | null = null;

    while (i < text.length) {
      if (text[i] === '`') {
        if (!openMath) inCode = !inCode;
        i++;
        continue;
      }
      if (inCode) {
        i++;
        continue;
      }

      if (!openMath) {
        if (text[i] === '$' && text[i + 1] === '$') {
          openMath = { idx: i, delimLen: 2, display: true, kind: '$$' };
          i += 2;
          continue;
        }
        if (text[i] === '\\' && text[i + 1] === '[') {
          openMath = { idx: i, delimLen: 2, display: true, kind: '\\[' };
          i += 2;
          continue;
        }
        if (text[i] === '\\' && text[i + 1] === '(') {
          openMath = { idx: i, delimLen: 2, display: false, kind: '\\(' };
          i += 2;
          continue;
        }
        if (text[i] === '$' && text[i + 1] !== ' ' && text[i + 1] !== undefined) {
          openMath = { idx: i, delimLen: 1, display: false, kind: '$' };
          i++;
          continue;
        }
      } else {
        if (openMath.kind === '$$' && text[i] === '$' && text[i + 1] === '$') {
          openMath = null;
          i += 2;
          continue;
        }
        if (openMath.kind === '\\[' && text[i] === '\\' && text[i + 1] === ']') {
          openMath = null;
          i += 2;
          continue;
        }
        if (openMath.kind === '\\(' && text[i] === '\\' && text[i + 1] === ')') {
          openMath = null;
          i += 2;
          continue;
        }
        if (openMath.kind === '$') {
          if (text[i] === '\n') {
            openMath = null;
            i++;
            continue;
          }
          if (text[i] === '$' && text[i - 1] !== ' ' && !/\d/.test(text[i + 1] || '')) {
            openMath = null;
            i++;
            continue;
          }
        }
      }
      i++;
    }

    if (!openMath) return null;
    return {
      prefix: text.slice(0, openMath.idx),
      pendingText: text.slice(openMath.idx + openMath.delimLen),
      display: openMath.display,
    };
  }

  function buildMarkdownHtmlAtProgress(
    fullText: string,
    visibleCount: number,
    showCaret: boolean
  ): string {
    let bold = false;
    let inCode = false;
    let visible = 0;
    let i = 0;
    let out = '';
    while (i < fullText.length && visible < visibleCount) {
      if (!inCode && fullText[i] === '*' && fullText[i + 1] === '*') {
        bold = !bold;
        out += '**';
        i += 2;
        continue;
      }
      if (fullText[i] === '`') {
        inCode = !inCode;
        out += '`';
        i++;
        continue;
      }
      out += fullText[i];
      visible++;
      i++;
    }
    if (inCode) out += '`';
    if (bold) out += '**';

    const caretHtml = showCaret ? '<span class="agent-typing-caret" aria-hidden="true"></span>' : '';
    const unclosedMath = splitUnclosedMathTail(out);
    if (unclosedMath) {
      const prefixHtml = unclosedMath.prefix ? renderSimpleMarkdown(unclosedMath.prefix) : '';
      const preview = formatPendingLatexPreview(unclosedMath.pendingText);
      if (unclosedMath.display) {
        return `${prefixHtml}<div class="agent-math-pending is-block">${preview}${caretHtml}</div>`;
      }
      const inlinePending = `<span class="agent-math-pending is-inline">${preview}${caretHtml}</span>`;
      if (!prefixHtml) return `<p>${inlinePending}</p>`;
      if (prefixHtml.endsWith('</p>')) {
        return `${prefixHtml.slice(0, -4)} ${inlinePending}</p>`;
      }
      if (prefixHtml.endsWith('</li></ul>')) {
        return `${prefixHtml.slice(0, -10)} ${inlinePending}</li></ul>`;
      }
      return `${prefixHtml}<p>${inlinePending}</p>`;
    }

    let html = out ? renderSimpleMarkdown(out) : '<p></p>';
    if (showCaret) {
      if (html.endsWith('</p>')) {
        html = `${html.slice(0, -4)}${caretHtml}</p>`;
      } else if (html.endsWith('</li></ul>')) {
        html = `${html.slice(0, -10)}${caretHtml}</li></ul>`;
      } else {
        html += caretHtml;
      }
    }
    return html;
  }

  function getLastTypedChar(fullText: string, visibleCount: number): string {
    let visible = 0;
    for (let i = 0; i < fullText.length; i++) {
      if (fullText[i] === '*' && fullText[i + 1] === '*') {
        i++;
        continue;
      }
      if (fullText[i] === '`') {
        continue;
      }
      visible++;
      if (visible === visibleCount) return fullText[i];
    }
    return '';
  }

  function nextTypingDelay(ch: string, backlog = 0): number {
    let base: number;
    if (ch === '\n') {
      base = 165 + Math.random() * 95;
    } else if (ch === '.' || ch === '?' || ch === '!' || ch === '—') {
      base = 120 + Math.random() * 90;
    } else if (ch === ',' || ch === ':') {
      base = 68 + Math.random() * 48;
    } else if (ch === ' ') {
      base = 30 + Math.random() * 34;
    } else {
      const microPause = Math.random() < 0.1 ? 26 : 0;
      base = 14 + Math.random() * 28 + microPause;
    }
    if (backlog > 12) {
      const paceScale = Math.max(0.24, 12 / backlog);
      return Math.max(8, base * paceScale);
    }
    return base;
  }

  function getThinkingLabel(m: AgentMessage): string {
    const hasAnswerStarted = m.text.length > 0;
    if (m.isStreaming || (m.isTyping && !hasAnswerStarted)) {
      return m.thinkingStatus || 'Thinking';
    }
    if (m.searchQueries && m.searchQueries.length > 0) {
      const n = m.searchQueries.length;
      return n === 1 ? 'Checked 1 search topic' : `Checked ${n} search topics`;
    }
    return 'Thought process';
  }

  function stopResponseTyping(msgId: string): void {
    const timer = responseTimers.get(msgId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      responseTimers.delete(msgId);
    }
  }

  function startResponseTyping(msg: AgentMessage): void {
    if (responseTimers.has(msg.id)) return;

    const tick = (): void => {
      responseTimers.delete(msg.id);
      if (msg.error) return;

      const hasAnswer = msg.text.length > 0;
      if (!hasAnswer) {
        // Still waiting for first answer token: type the thinking / waiting text smoothly
        const thinkingRaw = msg.thinkingText || '';
        const totalThinking = countVisibleChars(thinkingRaw);
        const curThinking = msg.thinkingTypedCount ?? 0;

        if (curThinking < totalThinking) {
          const ch = getLastTypedChar(thinkingRaw, curThinking);
          const stepSize =
            ch && /[a-z]/i.test(ch) && curThinking + 2 < totalThinking && Math.random() < 0.24
              ? 2
              : 1;
          msg.thinkingTypedCount = Math.min(totalThinking, curThinking + stepSize);
          const previewEl = document.getElementById(`agent-thinking-preview-${msg.id}`);
          if (previewEl) {
            previewEl.innerHTML = buildMarkdownHtmlAtProgress(
              thinkingRaw,
              msg.thinkingTypedCount,
              true
            );
            scrollIfNearBottom();
          }
          const justTyped = getLastTypedChar(thinkingRaw, msg.thinkingTypedCount);
          const id = window.setTimeout(
            tick,
            nextTypingDelay(justTyped, totalThinking - msg.thinkingTypedCount)
          );
          responseTimers.set(msg.id, id);
          return;
        }

        // Finished current waiting text; wait gently until stream delivers answer or more thoughts
        if (msg.isStreaming) {
          const id = window.setTimeout(tick, 45);
          responseTimers.set(msg.id, id);
          return;
        }
      }

      // Answer text is available (or stream ended)
      const totalAnswer = countVisibleChars(msg.text);
      const curAnswer = msg.typedVisibleCount ?? 0;

      if (curAnswer < totalAnswer) {
        const backlog = totalAnswer - curAnswer;
        const ch = getLastTypedChar(msg.text, curAnswer);
        let stepSize = 1;
        if (backlog > 70) {
          stepSize = ch && /[a-z]/i.test(ch) ? 4 : 2;
        } else if (backlog > 32) {
          stepSize = ch && /[a-z]/i.test(ch) ? 3 : 1;
        } else if (
          ch &&
          /[a-z]/i.test(ch) &&
          curAnswer + 2 < totalAnswer &&
          Math.random() < 0.26
        ) {
          stepSize = 2;
        }
        msg.typedVisibleCount = Math.min(totalAnswer, curAnswer + stepSize);

        const bodyEl = document.getElementById(`agent-msg-body-${msg.id}`);
        if (bodyEl) {
          const stillTyping = msg.isStreaming || msg.typedVisibleCount < totalAnswer;
          bodyEl.innerHTML = buildMarkdownHtmlAtProgress(
            msg.text,
            msg.typedVisibleCount,
            stillTyping
          );
          scrollIfNearBottom();
        }

        const justTyped = getLastTypedChar(msg.text, msg.typedVisibleCount);
        const id = window.setTimeout(
          tick,
          nextTypingDelay(justTyped, totalAnswer - msg.typedVisibleCount)
        );
        responseTimers.set(msg.id, id);
        return;
      }

      if (msg.isStreaming) {
        const bodyEl = document.getElementById(`agent-msg-body-${msg.id}`);
        if (bodyEl && msg.text) {
          bodyEl.innerHTML = buildMarkdownHtmlAtProgress(msg.text, curAnswer, true);
        }
        const id = window.setTimeout(tick, 36);
        responseTimers.set(msg.id, id);
        return;
      }

      // Both streaming and typing are complete
      msg.isTyping = false;
      busy = false;
      render();
      scrollIfNearBottom();
    };

    const initialId = window.setTimeout(tick, 120);
    responseTimers.set(msg.id, initialId);
  }

  function stopWelcomeTimer(): void {
    if (welcomeTimer !== null) {
      window.clearTimeout(welcomeTimer);
      welcomeTimer = null;
    }
  }

  function finishWelcomeTyping(): void {
    stopWelcomeTimer();
    if (welcomeTyped) return;
    welcomeTyped = true;
    welcomeVisibleCount = countVisibleChars(WELCOME_TEXT);
    const bodyEl = document.getElementById('agent-welcome-body');
    if (bodyEl) {
      bodyEl.innerHTML = renderSimpleMarkdown(WELCOME_TEXT);
    }
  }

  function startWelcomeTyping(): void {
    if (welcomeTyped || !isOpen || welcomeTimer !== null) return;
    const totalVisible = countVisibleChars(WELCOME_TEXT);

    const step = (): void => {
      welcomeTimer = null;
      if (!isOpen || welcomeTyped) return;

      const ch = getLastTypedChar(WELCOME_TEXT, welcomeVisibleCount);
      // Occasionally type 2 fast letters in a burst inside words
      const stepSize =
        ch && /[a-z]/i.test(ch) && welcomeVisibleCount + 2 < totalVisible && Math.random() < 0.24
          ? 2
          : 1;
      welcomeVisibleCount = Math.min(totalVisible, welcomeVisibleCount + stepSize);

      const done = welcomeVisibleCount >= totalVisible;
      const bodyEl = document.getElementById('agent-welcome-body');
      if (bodyEl) {
        bodyEl.innerHTML = done
          ? renderSimpleMarkdown(WELCOME_TEXT)
          : buildMarkdownHtmlAtProgress(WELCOME_TEXT, welcomeVisibleCount, true);
      }

      if (done) {
        welcomeTyped = true;
        return;
      }

      const justTyped = getLastTypedChar(WELCOME_TEXT, welcomeVisibleCount);
      welcomeTimer = window.setTimeout(step, nextTypingDelay(justTyped));
    };

    welcomeTimer = window.setTimeout(step, 140);
  }

  function renderMessageBodyHtml(m: AgentMessage): string {
    if (m.id === 'welcome-0') {
      return !welcomeTyped
        ? buildMarkdownHtmlAtProgress(m.text, welcomeVisibleCount, true)
        : renderSimpleMarkdown(m.text);
    }
    if (m.role === 'model' && !m.error && (m.isStreaming || m.isTyping)) {
      if (!m.text) return '';
      const count = m.typedVisibleCount ?? 0;
      const total = countVisibleChars(m.text);
      const showCaret = Boolean(m.isStreaming || count < total);
      return buildMarkdownHtmlAtProgress(m.text, count, showCaret);
    }
    return renderSimpleMarkdown(m.text);
  }

  function renderThinkingSection(m: AgentMessage): string {
    if (m.id === 'welcome-0' || m.role !== 'model' || m.error) return '';
    const hasThinkingContent = Boolean(m.thinkingText || (m.searchQueries && m.searchQueries.length > 0));
    if (!hasThinkingContent && !m.isStreaming) return '';

    const hasAnswerStarted = m.text.length > 0;
    const isThinkingActive = Boolean(m.isStreaming || (m.isTyping && !hasAnswerStarted));
    const isWaiting = Boolean(isThinkingActive && !hasAnswerStarted);
    const label = getThinkingLabel(m);
    const thinkingRaw = m.thinkingText || '';
    const thinkingHtml =
      isWaiting && (m.thinkingTypedCount ?? 0) < countVisibleChars(thinkingRaw)
        ? buildMarkdownHtmlAtProgress(thinkingRaw, m.thinkingTypedCount ?? 0, true)
        : isWaiting
          ? buildMarkdownHtmlAtProgress(thinkingRaw, countVisibleChars(thinkingRaw), true)
          : renderSimpleMarkdown(thinkingRaw);

    return `
      <div class="agent-thinking-wrap${isWaiting ? ' is-waiting' : ''}${m.thinkingOpen ? ' is-open' : ''}" id="agent-thinking-wrap-${esc(m.id)}">
        <button type="button" class="agent-thinking-toggle t-micro" data-toggle-thinking="${esc(m.id)}" aria-expanded="${m.thinkingOpen ? 'true' : 'false'}">
          <span class="agent-thinking-wave${isThinkingActive ? ' is-active' : ''}" id="agent-thinking-wave-${esc(m.id)}" aria-hidden="true">
            <i></i><i></i><i></i>
          </span>
          <span class="agent-thinking-label${isThinkingActive ? ' is-shimmering' : ''}" id="agent-thinking-label-${esc(m.id)}">${esc(label)}</span>
          <svg class="agent-thinking-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 4.25L6 7.75L9.5 4.25" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>
          </svg>
        </button>
        <div class="agent-thinking-body">
          <div class="agent-thinking-inner">
            <div class="agent-thinking-preview t-micro" id="agent-thinking-preview-${esc(m.id)}">${thinkingHtml}</div>
            <div class="agent-thinking-queries t-micro" id="agent-thinking-queries-${esc(m.id)}">${
              m.searchQueries && m.searchQueries.length > 0
                ? m.searchQueries
                    .slice(0, 4)
                    .map((q) => `<span class="agent-thinking-query-chip">${esc(q)}</span>`)
                    .join('')
                : ''
            }</div>
          </div>
        </div>
      </div>
    `;
  }

  function render(): void {
    root.innerHTML = `
      <button type="button" id="ieafl-agent-fab" class="agent-fab t-small" title="${isOpen ? 'Close AIEFL' : 'Ask AIEFL'}" aria-expanded="${isOpen ? 'true' : 'false'}" aria-controls="ieafl-agent-drawer" aria-label="${isOpen ? 'Close AIEFL' : 'Open AIEFL'}">
        <span class="agent-fab-icon-wrap" aria-hidden="true">${agentPixelIcon(20)}</span>
        <span class="agent-fab-label" aria-hidden="true">${aieflFabBitmapWordmark()}</span>
      </button>

      <aside id="ieafl-agent-drawer" class="agent-drawer${isOpen ? ' is-open' : ''}" aria-label="IEAFL Gemini Study Agent" ${isOpen ? '' : 'inert'}>
        <header class="agent-head">
          <div class="agent-head-brand">
            ${agentPixelIcon(28)}
            <div>
              <p class="t-micro fw-600" aria-label="AIEFL"><span class="brand-inline" style="margin-inline:0;">${aieflFabBitmapWordmark('inline-logo-svg')}</span></p>
              <p class="t-micro" style="opacity:0.78;margin-top:2px;">Select any text on the page or in this chat, then right-click to ask.</p>
            </div>
          </div>
          <div class="agent-head-actions">
            <button type="button" class="chip-toggle t-micro" id="agent-close-btn">(Close)</button>
          </div>
        </header>

        <div class="agent-thread" id="agent-thread" role="log" aria-live="polite">
          ${messages
            .map(
              (m) => `
            <div class="agent-msg ${m.role === 'user' ? 'is-user' : 'is-model'}${m.error ? ' is-error' : ''}${m.entering ? ' is-entering' : ''}">
              <div class="agent-msg-meta t-micro">
                <span>${m.role === 'user' ? 'YOU' : 'AIEFL'}</span>
              </div>
              ${
                m.selectedQuote
                  ? `<blockquote class="agent-quote t-micro">"${esc(m.selectedQuote)}"</blockquote>`
                  : ''
              }
              ${renderThinkingSection(m)}
              <div class="agent-msg-body t-small" id="${m.id === 'welcome-0' ? 'agent-welcome-body' : `agent-msg-body-${esc(m.id)}`}">${renderMessageBodyHtml(m)}</div>
              ${
                m.sources && m.sources.length > 0 && !m.isStreaming && !m.isTyping
                  ? `<div class="agent-sources">
                      <span class="t-micro fw-600">Verified Google Search Sources:</span>
                      <div class="agent-source-list">
                        ${m.sources
                          .slice(0, 5)
                          .map(
                            (s) =>
                              `<a class="agent-source-link t-micro" href="${esc(s.uri)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a>`
                          )
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }
            </div>
          `
            )
            .join('')}
        </div>

        ${
          pendingSelection
            ? `<div class="agent-attached-sel t-micro">
                <div>
                  <strong>Attached selection (${esc(pendingSelection.pageContext)}):</strong>
                  <span>"${esc(pendingSelection.text.slice(0, 120))}${pendingSelection.text.length > 120 ? '…' : ''}"</span>
                </div>
                <button type="button" class="chip-toggle t-micro" id="agent-clear-sel">(Remove)</button>
              </div>`
            : ''
        }

        ${micStatus ? `<div class="agent-mic-note t-micro">${esc(micStatus)}</div>` : ''}

        <form class="agent-composer" id="agent-form">
          <textarea id="agent-input" class="agent-textarea t-small" rows="2" placeholder="Ask about IELTS, NEC, Digital SAT, HSG, or Olympic 30/4 — or tell me what felt unclear…" ${busy ? 'disabled' : ''}>${esc(draftInput)}</textarea>
          <div class="agent-composer-bar">
            <button type="button" class="chip-toggle t-micro agent-icon-btn" id="agent-mic-btn" aria-pressed="${micRecording ? 'true' : 'false'}" aria-label="${micRecording ? 'Stop Mic & Transcribe' : 'Voice Question (Gemini STT)'}" title="${micRecording ? 'Stop Mic & Transcribe' : 'Voice Question · Gemini STT'}" ${busy ? 'disabled' : ''}>
              ${agentMicPixelIcon(micRecording)}
            </button>
            <button type="submit" class="btn-primary btn-sm t-small agent-icon-btn" id="agent-send-btn" aria-label="${busy ? 'Sending…' : 'Ask Agent'}" title="${busy ? 'Sending…' : 'Ask Agent'}" ${busy ? 'disabled' : ''}>
              <span>${agentSendPixelIcon(busy)}</span>
            </button>
          </div>
        </form>
      </aside>
    `;

    const syncDrawerOpenState = (nextOpen: boolean): void => {
      isOpen = nextOpen;
      if (!isOpen) stopWelcomeTimer();
      const drawer = document.getElementById('ieafl-agent-drawer');
      const fab = document.getElementById('ieafl-agent-fab');
      if (drawer && fab) {
        drawer.classList.toggle('is-open', isOpen);
        if (isOpen) drawer.removeAttribute('inert');
        else drawer.setAttribute('inert', '');
        fab.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        fab.setAttribute('title', isOpen ? 'Close AIEFL' : 'Ask AIEFL');
        fab.setAttribute('aria-label', isOpen ? 'Close AIEFL' : 'Open AIEFL');
      } else {
        render();
      }
      if (isOpen) {
        scrollToBottom();
        startWelcomeTyping();
      }
    };

    // Wire drawer controls
    document.getElementById('ieafl-agent-fab')?.addEventListener('click', () => {
      syncDrawerOpenState(!isOpen);
    });

    document.getElementById('agent-close-btn')?.addEventListener('click', () => {
      syncDrawerOpenState(false);
    });

    document.getElementById('agent-clear-sel')?.addEventListener('click', () => {
      pendingSelection = null;
      render();
    });

    document.getElementById('agent-mic-btn')?.addEventListener('click', () => {
      void toggleAgentVoiceInput();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-toggle-thinking]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msgId = btn.dataset.toggleThinking;
        const targetMsg = messages.find((item) => item.id === msgId);
        if (!targetMsg) return;
        targetMsg.thinkingOpen = !targetMsg.thinkingOpen;
        btn.setAttribute('aria-expanded', targetMsg.thinkingOpen ? 'true' : 'false');
        const wrapEl = document.getElementById(`agent-thinking-wrap-${targetMsg.id}`);
        wrapEl?.classList.toggle('is-open', Boolean(targetMsg.thinkingOpen));
      });
    });

    const inputEl = document.getElementById('agent-input') as HTMLTextAreaElement | null;
    inputEl?.addEventListener('input', () => {
      draftInput = inputEl.value;
    });
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void sendToAgent({ userText: draftInput });
      }
    });

    document.getElementById('agent-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      void sendToAgent({ userText: draftInput });
    });
  }

  // Right-click handler on any highlighted text (page OR inside chatbot) or existing passage mark
  document.addEventListener('contextmenu', (e) => {
    if (isAgentLockedByTest()) {
      hideContextMenu();
      hideSelectionPill();
      return;
    }
    const targetNode = e.target as Node | null;
    const existingMark = resolveExistingHighlightMark(targetNode);
    const payload = captureCurrentSelection(targetNode);

    if (payload) {
      const sel = window.getSelection();
      let clonedRange: Range | null = null;
      let canHighlight = false;
      if (sel && sel.rangeCount > 0) {
        const activeRange = sel.getRangeAt(0);
        if (isRangeHighlightable(activeRange)) {
          clonedRange = activeRange.cloneRange();
          canHighlight = true;
        }
      }
      const markInSelection =
        existingMark ||
        resolveExistingHighlightMark(clonedRange?.commonAncestorContainer ?? null);
      e.preventDefault();
      hideSelectionPill();
      showContextMenu(e.clientX, e.clientY, payload, {
        canHighlight,
        range: clonedRange,
        existingMark: markInSelection,
      });
      return;
    }

    if (existingMark) {
      const markText = (existingMark.textContent || '').trim();
      if (markText.length >= 1) {
        const blockEl = existingMark.closest('.ws-para, .ws-passage-body, article, section');
        const markPayload: ActiveSelectionPayload = {
          text: markText.slice(0, 600),
          surrounding: (blockEl?.textContent || markText).replace(/\s+/g, ' ').trim().slice(0, 800),
          pageContext: getCurrentPageContext(),
          sourceKind: 'page',
        };
        e.preventDefault();
        hideSelectionPill();
        showContextMenu(e.clientX, e.clientY, markPayload, {
          canHighlight: false,
          range: null,
          existingMark,
        });
        return;
      }
    }

    hideContextMenu();
  });

  // Floating subtle selection helper for trackpad/touch users alongside right-click
  document.addEventListener('mouseup', (e) => {
    if (isAgentLockedByTest()) {
      hideSelectionPill();
      return;
    }
    if ((e.target as HTMLElement | null)?.closest('#ieafl-selection-menu, #ieafl-selection-fab')) {
      return;
    }
    window.setTimeout(() => {
      const payload = captureCurrentSelection(e.target as Node | null);
      if (!payload || payload.text.length < 3) {
        hideSelectionPill();
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      contextSelection = payload;
      floatBtn.hidden = false;
      const top = Math.max(66, rect.top - 36);
      const left = Math.min(window.innerWidth - 260, Math.max(12, rect.left));
      floatBtn.style.top = `${top}px`;
      floatBtn.style.left = `${left}px`;
    }, 20);
  });

  floatBtn.addEventListener('click', () => {
    const sel = contextSelection;
    hideSelectionPill();
    if (!sel) return;
    const prompt =
      sel.sourceKind === 'chatbot'
        ? `I didn't quite understand this part of what you just said: "${sel.text}". Can you re-explain it more clearly and check what I'm missing?`
        : `I selected "${sel.text}" while studying and I'm not completely sure about it. Can you explain it clearly and ask me clarifying questions to help?`;
    void sendToAgent({ userText: prompt, selection: sel, intent: 'understand' });
  });

  menuEl.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });

  menuEl.addEventListener('click', (e) => {
    const targetEl = e.target as HTMLElement | null;

    const hlBtn = targetEl?.closest<HTMLButtonElement>('[data-ctx-hl]');
    if (hlBtn) {
      const color = (hlBtn.dataset.ctxHl as HighlightColor) || 'yellow';
      activeHighlightColor = color;
      window.dispatchEvent(new CustomEvent<HighlightColor>('ieafl:hl-color', { detail: color }));
      const savedRange = contextRange;
      const savedMark = contextExistingMark;
      hideContextMenu();
      hideSelectionPill();
      if (savedRange) {
        const hlEvt = new CustomEvent<{ range: Range; color: HighlightColor }>('ieafl:hl-range', {
          detail: { range: savedRange, color },
          cancelable: true,
        });
        window.dispatchEvent(hlEvt);
        if (!hlEvt.defaultPrevented) {
          applyRangeHighlight(savedRange, color);
        }
      } else if (savedMark) {
        if (savedMark.dataset.readingHighlight !== undefined) {
          const recolorEvt = new CustomEvent<{ index: number; color: HighlightColor }>('ieafl:hl-recolor', {
            detail: { index: Number(savedMark.dataset.readingHighlight), color },
            cancelable: true,
          });
          window.dispatchEvent(recolorEvt);
          if (!recolorEvt.defaultPrevented) {
            savedMark.className = `ws-hl-${color}`;
          }
        } else {
          savedMark.className = `ws-hl-${color}`;
        }
      }
      return;
    }

    const btn = targetEl?.closest<HTMLButtonElement>('[data-ctx-action]');
    if (!btn) return;
    const action = btn.dataset.ctxAction;
    const sel = contextSelection;
    const savedMark = contextExistingMark;
    hideContextMenu();
    hideSelectionPill();

    if (action === 'unhighlight') {
      if (savedMark) {
        if (savedMark.dataset.readingHighlight !== undefined) {
          const rmEvt = new CustomEvent<{ index: number }>('ieafl:hl-remove', {
            detail: { index: Number(savedMark.dataset.readingHighlight) },
            cancelable: true,
          });
          window.dispatchEvent(rmEvt);
          if (!rmEvt.defaultPrevented) {
            unwrapHighlightMark(savedMark);
          }
        } else {
          unwrapHighlightMark(savedMark);
        }
      }
      return;
    }

    if (!sel) return;

    if (action === 'copy') {
      void navigator.clipboard?.writeText(sel.text).catch(() => undefined);
      return;
    }

    if (action === 'grammar') {
      void sendToAgent({
        userText: `Please break down the grammar structure and key vocabulary in "${sel.text}".`,
        selection: sel,
        intent: 'grammar',
      });
    } else if (action === 'trap') {
      void sendToAgent({
        userText: `Could there be an exam trap, distractor, or rubric nuance in "${sel.text}"?`,
        selection: sel,
        intent: 'trap',
      });
    } else {
      const prompt =
        sel.sourceKind === 'chatbot'
          ? `I didn't quite understand this part of your reply: "${sel.text}". Can you explain it more simply and check what I'm unsure about?`
          : `I don't fully understand "${sel.text}". Can you explain it and ask me what part is tripping me up?`;
      void sendToAgent({
        userText: prompt,
        selection: sel,
        intent: 'understand',
      });
    }
  });

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest('#ieafl-selection-menu')) {
      hideContextMenu();
    }
    if (!target?.closest('#ieafl-selection-fab')) {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) hideSelectionPill();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideContextMenu();
      hideSelectionPill();
    }
  });

  render();
}
