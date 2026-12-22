import type { ListeningQuestion } from './workspaceData';
import {
  renderInlineBlank as renderSharedInlineBlank,
  renderLetterTileGroup,
  renderOptionList,
  renderQuestionBadge,
  renderQuestionCard,
} from './ui/questionPrimitives';

export interface TextNativeNoteItem {
  text: string;
  subitems?: string[];
}

export interface TextNativeNoteGroup {
  heading?: string;
  items: TextNativeNoteItem[];
}

export type TextNativeBlock =
  | {
      kind: 'notes';
      instructions: string;
      title: string;
      lead?: string;
      groups: TextNativeNoteGroup[];
    }
  | {
      kind: 'table';
      instructions: string;
      title?: string;
      headers: string[];
      rows: string[][];
    }
  | {
      kind: 'choose_two';
      range: string;
      instructions: string;
      prompt: string;
      qNums: [number, number];
      options: Array<[string, string]>;
    }
  | {
      kind: 'mcq';
      range: string;
      title?: string;
      instructions: string;
      items: Array<{
        num: number;
        prompt: string;
        options: Array<[string, string]>;
      }>;
    }
  | {
      kind: 'match';
      range: string;
      instructions: string;
      boxTitle: string;
      boxOptions: Array<[string, string]>;
      items: Array<{ num: number; label: string }>;
      interaction?: 'drag-select';
    }
  | {
      kind: 'map';
      range: string;
      instructions: string;
      title?: string;
      image: string;
      letters: string[];
      items: Array<{ num: number; label: string }>;
    };

export interface TextNativeListeningPart {
  part: number;
  title: string;
  blocks: TextNativeBlock[];
}

export interface TextNativeListeningPaper {
  id: string;
  parts: TextNativeListeningPart[];
}

function esc(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface RenderTextNativePartParams {
  part: TextNativeListeningPart;
  questions: ListeningQuestion[];
  answers: Record<string, string>;
  flags: Record<string, boolean>;
  crossed: Record<string, boolean>;
  submitted: boolean;
  paused: boolean;
  correctIds: Set<string>;
  keysByQid: Map<string, string[]>;
}

export function bindListeningMatchControls(
  root: HTMLElement,
  isActive: () => boolean,
  setAnswer: (qid: string, value: string, questionNum: number, restoreFocus: boolean) => void
): void {
  const dragType = 'application/x-ieafl-listening-match';
  root.querySelectorAll<HTMLElement>('[data-listen-bank][data-listen-value]').forEach((item) => {
    item.addEventListener('dragstart', (event) => {
      if (!isActive() || !event.dataTransfer) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData(dragType, JSON.stringify([item.dataset.listenBank, item.dataset.listenValue]));
    });
  });
  root.querySelectorAll<HTMLElement>('[data-listen-drop]').forEach((zone) => {
    zone.addEventListener('dragover', (event) => {
      if (!isActive() || !event.dataTransfer?.types.includes(dragType)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      zone.classList.add('is-dragover');
    });
    zone.addEventListener('dragleave', (event) => {
      if (!(event.relatedTarget instanceof Node) || !zone.contains(event.relatedTarget)) zone.classList.remove('is-dragover');
    });
    zone.addEventListener('drop', (event) => {
      zone.classList.remove('is-dragover');
      if (!isActive() || !event.dataTransfer) return;
      let data: unknown;
      try { data = JSON.parse(event.dataTransfer.getData(dragType)); } catch { return; }
      const select = zone.querySelector<HTMLSelectElement>('[data-listen-match]');
      if (!Array.isArray(data) || data[0] !== zone.dataset.listenBankGroup ||
          typeof data[1] !== 'string' || !select || !Array.from(select.options).some((option) => option.value === data[1])) return;
      event.preventDefault();
      const qid = select.dataset.listenMatch;
      if (qid) setAnswer(qid, data[1], Number(zone.id.replace('ws-lq-', '')), false);
    });
  });
  root.querySelectorAll<HTMLSelectElement>('[data-listen-match]').forEach((select) => {
    select.addEventListener('change', () => {
      const qid = select.dataset.listenMatch;
      if (!qid || !isActive()) return;
      const row = select.closest<HTMLElement>('[data-listen-drop]');
      setAnswer(qid, select.value, Number(row?.id.replace('ws-lq-', '')), true);
    });
  });
}

export function renderTextNativeListeningPart(params: RenderTextNativePartParams): string {
  const {
    part,
    questions,
    answers,
    flags,
    crossed,
    submitted,
    paused,
    correctIds,
    keysByQid,
  } = params;

  const qByNum = new Map<number, ListeningQuestion>();
  for (const q of questions) qByNum.set(q.num, q);

  const numBadge = (num: number): string => {
    const q = qByNum.get(num);
    if (!q) return `<span class="tn-q-badge">${num}</span>`;
    return renderQuestionBadge({
      qid: q.id,
      num,
      channel: 'listening',
      flagged: Boolean(flags[q.id]),
      disabled: paused,
    });
  };

  const renderInlineBlank = (num: number): string => {
    const q = qByNum.get(num);
    if (!q) return `[${num}]`;
    const val = answers[q.id] || '';
    const isOk = submitted && correctIds.has(q.id);
    const keys = keysByQid.get(q.id) ?? q.answers;
    return renderSharedInlineBlank({
      qid: q.id,
      num,
      value: val,
      channel: 'listening',
      flagged: Boolean(flags[q.id]),
      submitted,
      paused,
      correct: isOk,
      keyText: keys.join(' / '),
      wrapId: `ws-lq-${num}`,
    });
  };

  const interpolateBlanks = (raw: string): string => {
    const parts = raw.split(/(\{\{\d+\}\})/g);
    return parts
      .map((seg) => {
        const m = /^\{\{(\d+)\}\}$/.exec(seg);
        if (m) return renderInlineBlank(Number(m[1]));
        return esc(seg);
      })
      .join('');
  };

  const renderBlock = (block: TextNativeBlock): string => {
    if (block.kind === 'notes') {
      return `
        <div class="tn-notes-box">
          <p class="tn-inst">${esc(block.instructions)}</p>
          <h3 class="tn-box-title">${esc(block.title)}</h3>
          ${block.lead ? `<p class="tn-notes-lead">${esc(block.lead)}</p>` : ''}
          ${block.groups
            .map(
              (g) => `
              <div class="tn-notes-group">
                ${g.heading ? `<h4>${esc(g.heading)}</h4>` : ''}
                <ul class="tn-notes-list">
                  ${g.items
                    .map(
                      (it) => `
                      <li>
                        <span>${interpolateBlanks(it.text)}</span>
                        ${
                          it.subitems && it.subitems.length > 0
                            ? `<ul class="tn-notes-sublist">
                                ${it.subitems.map((sub) => `<li>${interpolateBlanks(sub)}</li>`).join('')}
                              </ul>`
                            : ''
                        }
                      </li>
                    `
                    )
                    .join('')}
                </ul>
              </div>
            `
            )
            .join('')}
        </div>
      `;
    }

    if (block.kind === 'table') {
      return `
        <div class="tn-notes-box">
          <p class="tn-inst">${esc(block.instructions)}</p>
          ${block.title ? `<h3 class="tn-box-title">${esc(block.title)}</h3>` : ''}
          <div class="tn-table-wrap">
            <table class="tn-table">
              <thead>
                <tr>${block.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${block.rows
                  .map(
                    (row) => `<tr>${row.map((cell) => `<td>${interpolateBlanks(cell)}</td>`).join('')}</tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    if (block.kind === 'choose_two') {
      const q1 = qByNum.get(block.qNums[0]);
      const q2 = qByNum.get(block.qNums[1]);
      if (!q1 || !q2) return '';
      const pairSel = [answers[q1.id] || '', answers[q2.id] || ''].filter(Boolean);
      const keys = keysByQid.get(q1.id) ?? q1.answers;
      const bothOk = submitted && correctIds.has(q1.id) && correctIds.has(q2.id);
      return `
        <div class="tn-group" id="ws-lq-${q1.num}">
          <div class="tn-group-head">
            <h4>${esc(block.range)}</h4>
            <p>${esc(block.instructions)} ${esc(block.prompt)}</p>
          </div>
          ${renderQuestionCard({
            id: `ws-lq-${q2.num}`,
            submitted,
            correct: bothOk,
            bodyHtml: renderOptionList({
              locked: submitted || paused,
              crossAttr: 'data-listen-cross',
              items: block.options.map(([letter, text]) => ({
                value: letter,
                letter,
                label: text,
                selected: pairSel.includes(letter),
                isKey: submitted && keys.some((k) => k.trim().toUpperCase() === letter),
                crossed: Boolean(crossed[`${q1.id}:${letter}`]),
                crossKey: `${q1.id}:${letter}`,
                btnAttrs: `data-tn-two="${esc(q1.id)},${esc(q2.id)}" data-tn-val="${esc(letter)}"`,
              })),
            }),
          })}
        </div>
      `;
    }

    if (block.kind === 'mcq') {
      return `
        <div class="tn-group">
          <div class="tn-group-head">
            <h4>${esc(block.range)}${block.title ? ` · ${esc(block.title)}` : ''}</h4>
            <p>${esc(block.instructions)}</p>
          </div>
          ${block.items
            .map((it) => {
              const q = qByNum.get(it.num);
              if (!q) return '';
              const val = (answers[q.id] || '').trim().toUpperCase();
              const isOk = submitted && correctIds.has(q.id);
              const keys = keysByQid.get(q.id) ?? q.answers;
              return renderQuestionCard({
                id: `ws-lq-${it.num}`,
                submitted,
                correct: isOk,
                badge: numBadge(it.num),
                promptHtml: esc(it.prompt),
                bodyHtml: renderOptionList({
                  locked: submitted || paused,
                  crossAttr: 'data-listen-cross',
                  items: it.options.map(([letter, text]) => ({
                    value: letter,
                    letter,
                    label: text,
                    selected: val === letter,
                    isKey: submitted && keys.some((k) => k.trim().toUpperCase() === letter),
                    crossed: Boolean(crossed[`${q.id}:${letter}`]),
                    crossKey: `${q.id}:${letter}`,
                    btnAttrs: `data-tn-mcq="${esc(q.id)}" data-tn-val="${esc(letter)}"`,
                  })),
                }),
              });
            })
            .join('')}
        </div>
      `;
    }

    if (block.kind === 'match') {
      const letters = block.boxOptions.map(([l]) => l);
      if (block.interaction === 'drag-select') {
        const groupId = `${part.part}-${block.range}`;
        return `
          <div class="tn-group">
            <div class="tn-group-head">
              <h4>${esc(block.range)}</h4>
              <p>${esc(block.instructions)}</p>
              <p class="tn-match-hint">Drag an answer to a question, or choose it from the dropdown.</p>
            </div>
            <div class="tn-match-grid">
              <div class="tn-info-box">
                <h5>${esc(block.boxTitle)}</h5>
                <ul class="tn-info-list tn-drag-bank">
                  ${block.boxOptions.map(([letter, text]) => `<li class="tn-drag-option" draggable="${!submitted && !paused}" data-listen-bank="${esc(groupId)}" data-listen-value="${esc(letter)}">
                    <strong>${esc(letter)}</strong><span>${esc(text)}</span>
                  </li>`).join('')}
                </ul>
              </div>
              <div class="tn-match-rows">
                ${block.items.map((item) => {
                  const q = qByNum.get(item.num);
                  if (!q) return '';
                  const value = (answers[q.id] || '').trim().toUpperCase();
                  const isOk = submitted && correctIds.has(q.id);
                  const keys = keysByQid.get(q.id) ?? q.answers;
                  return `<div class="tn-match-row tn-match-drop${submitted ? (isOk ? ' is-correct' : ' is-wrong') : ''}" id="ws-lq-${item.num}" data-listen-drop="${esc(q.id)}" data-listen-bank-group="${esc(groupId)}">
                    <div class="tn-match-label">${numBadge(item.num)}<span>${esc(item.label)}</span></div>
                    <select class="tn-match-select" data-listen-match="${esc(q.id)}" aria-label="Answer for question ${item.num}: ${esc(item.label)}" ${submitted || paused ? 'disabled' : ''}>
                      <option value="">Drop or choose an answer</option>
                      ${block.boxOptions.map(([letter, text]) => `<option value="${esc(letter)}" ${value === letter ? 'selected' : ''}>${esc(letter)} · ${esc(text)}</option>`).join('')}
                    </select>
                    ${submitted && !isOk ? `<span class="tn-match-key">Correct answer: ${esc(keys.join(' / '))}</span>` : ''}
                  </div>`;
                }).join('')}
              </div>
            </div>
          </div>`;
      }
      return `
        <div class="tn-group">
          <div class="tn-group-head">
            <h4>${esc(block.range)}</h4>
            <p>${esc(block.instructions)}</p>
          </div>
          <div class="tn-match-grid">
            <div class="tn-info-box">
              <h5>${esc(block.boxTitle)}</h5>
              <ul class="tn-info-list">
                ${block.boxOptions.map(([l, text]) => `<li><strong>${esc(l)}</strong><span>${esc(text)}</span></li>`).join('')}
              </ul>
            </div>
            <div class="tn-match-rows">
              ${block.items
                .map((it) => {
                  const q = qByNum.get(it.num);
                  if (!q) return '';
                  const val = (answers[q.id] || '').trim().toUpperCase();
                  const isOk = submitted && correctIds.has(q.id);
                  const keys = keysByQid.get(q.id) ?? q.answers;
                  return `
                    <div class="tn-match-row${submitted ? (isOk ? ' is-correct' : ' is-wrong') : ''}" id="ws-lq-${it.num}">
                      <div class="tn-match-label">${numBadge(it.num)}<span>${esc(it.label)}</span></div>
                      ${renderLetterTileGroup({
                        variant: 'tn',
                        locked: submitted || paused,
                        options: letters.map((l) => ({
                          letter: l,
                          selected: val === l,
                          isKey: submitted && keys.some((k) => k.trim().toUpperCase() === l),
                          btnAttrs: `data-tn-mcq="${esc(q.id)}" data-tn-val="${esc(l)}"`,
                        })),
                      })}
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    // map / diagram block
    const usedMapLetters = new Set<string>();
    for (const it of block.items) {
      const q = qByNum.get(it.num);
      const v = q ? (answers[q.id] || '').trim().toUpperCase() : '';
      if (v) usedMapLetters.add(v);
    }
    return `
      <div class="tn-group">
        <div class="tn-group-head">
          <h4>${esc(block.range)}${block.title ? ` · ${esc(block.title)}` : ''}</h4>
          <p>${esc(block.instructions)}</p>
        </div>
        <div class="tn-match-grid">
          <div class="tn-map-frame">
            <img src="${esc(block.image)}" alt="${esc(block.title || block.range)}" loading="lazy" />
          </div>
          <div class="tn-match-rows">
            ${block.items
              .map((it) => {
                const q = qByNum.get(it.num);
                if (!q) return '';
                const val = (answers[q.id] || '').trim().toUpperCase();
                const isOk = submitted && correctIds.has(q.id);
                const keys = keysByQid.get(q.id) ?? q.answers;
                return `
                  <div class="tn-match-row${submitted ? (isOk ? ' is-correct' : ' is-wrong') : ''}" id="ws-lq-${it.num}">
                    <div class="tn-match-label">${numBadge(it.num)}<span>${esc(it.label)}</span></div>
                    ${renderLetterTileGroup({
                      variant: 'tn',
                      locked: submitted || paused,
                      options: block.letters.map((l) => ({
                        letter: l,
                        selected: val === l,
                        isUsed: usedMapLetters.has(l),
                        isKey: submitted && keys.some((k) => k.trim().toUpperCase() === l),
                        btnAttrs: `data-tn-mcq="${esc(q.id)}" data-tn-val="${esc(l)}"`,
                      })),
                    })}
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
  };

  return `
    <div class="tn-sheet">
      <div class="tn-sheet-head">
        <h3>${esc(part.title)}</h3>
        <span class="t-micro" style="opacity:0.72;">Click any number badge to flag</span>
      </div>
      ${part.blocks.map(renderBlock).join('')}
    </div>
  `;
}
