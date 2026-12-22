import { EXAM_CONFIGS, EXAM_ORDER, type ExamId } from './examScoring';
import { getSectionItemCount } from './examTemplates';
import {
  ALL_PART_CODES,
  PART_CODE_META,
  fmtMinutesShort,
  type CatalogExam,
  type CatalogExamPart,
  type CatalogFilterState,
  type CompletionStatusFilter,
  type CompositeScoreSummary,
  type ExamBranchFilter,
  type ExamCompletionInfo,
  type ExamTierFilter,
  type FullExamSitting,
  type PartCode,
} from './examCatalog';
import {
  LISTENING_TESTS,
  READING_TESTS,
  SPEAKING_TESTS,
  WRITING_PROMPTS,
  getDeferredPracticeCount,
} from './workspaceData';

function getPartItemCount(part: CatalogExamPart): { count: number; unit: 'Q' | 'task' | 'turn' } | null {
  const deferredCount = getDeferredPracticeCount(part.testId);
  if (deferredCount) return deferredCount.count > 0 ? deferredCount : null;
  if (part.workspaceTab === 'reading') {
    const test = READING_TESTS.find((t) => t.id === part.testId);
    if (!test) return null;
    if (Array.isArray(test.sections) && test.sections.length > 0) {
      const total = test.sections.reduce((sum, section) => sum + getSectionItemCount(section), 0);
      return total > 0 ? { count: total, unit: 'Q' } : null;
    }
    return test.questions.length > 0 ? { count: test.questions.length, unit: 'Q' } : null;
  }
  if (part.workspaceTab === 'listening') {
    const test = LISTENING_TESTS.find((t) => t.id === part.testId);
    if (!test) return null;
    if (test.questions.length > 0) return { count: test.questions.length, unit: 'Q' };
    const sectionCount = (test.sections ?? []).reduce(
      (sum, section) => sum + section.questions.length,
      0
    );
    return sectionCount > 0 ? { count: sectionCount, unit: 'Q' } : null;
  }
  if (part.workspaceTab === 'writing') {
    const prompt = WRITING_PROMPTS.find((w) => w.id === part.testId);
    if (!prompt) return { count: 1, unit: 'task' };
    const sections = (prompt as { sections?: unknown[] }).sections;
    if (Array.isArray(sections) && sections.length > 0) {
      return { count: sections.length, unit: 'task' };
    }
    if (Array.isArray(prompt.transformItems) && prompt.transformItems.length > 0) {
      return { count: prompt.transformItems.length, unit: 'Q' };
    }
    if (Array.isArray(prompt.tasks) && prompt.tasks.length > 0) {
      return { count: prompt.tasks.length, unit: 'task' };
    }
    return { count: 1, unit: 'task' };
  }
  if (part.workspaceTab === 'speaking') {
    const test = SPEAKING_TESTS.find((s) => s.id === part.testId);
    if (!test) return null;
    return test.turns.length > 0 ? { count: test.turns.length, unit: 'turn' } : null;
  }
  return null;
}

function getExamItemSummary(exam: CatalogExam): string {
  let qs = 0;
  let tasks = 0;
  let turns = 0;
  for (const part of exam.parts) {
    const info = getPartItemCount(part);
    if (!info) continue;
    if (info.unit === 'Q') qs += info.count;
    else if (info.unit === 'task') tasks += info.count;
    else turns += info.count;
  }
  const bits: string[] = [];
  if (qs > 0) bits.push(`${qs}Q`);
  if (tasks > 0) bits.push(`${tasks} task${tasks === 1 ? '' : 's'}`);
  if (turns > 0 && qs === 0) bits.push(`${turns} turns`);
  return bits.join(' · ');
}

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtExamNum(num: number): string {
  return String(num).padStart(2, '0');
}

function fmtStatusText(status: 'not_started' | 'partial' | 'done'): string {
  if (status === 'done') return 'Done';
  if (status === 'partial') return 'In progress';
  return 'Not started';
}

export function renderCatalogView(params: {
  allItems: ExamCompletionInfo[];
  filteredItems: ExamCompletionInfo[];
  filter: CatalogFilterState;
  activeSittings: Record<string, FullExamSitting | null>;
  hideContinueBanner?: boolean;
  filtersOpen?: boolean;
  visibleLimit?: number;
  animateCascade?: boolean;
}): string {
  const { allItems, filteredItems, filter, activeSittings } = params;
  const rawSearchQuery = filter.searchQuery ?? '';
  const searchQuery = rawSearchQuery.trim();
  const advancedFilterCount =
    filter.sectionCodes.length + (filter.status !== 'all' ? 1 : 0) +
    (filter.examId === 'hsg' && filter.tier && filter.tier !== 'all' ? 1 : 0);
  const showRefineDrawer = Boolean(params.filtersOpen);
  const hasActiveFilters =
    filter.examId !== 'all' ||
    (filter.branch && filter.branch !== 'all') ||
    (filter.tier && filter.tier !== 'all') ||
    advancedFilterCount > 0 ||
    searchQuery.length > 0;
  const defaultLimit = hasActiveFilters ? filteredItems.length : 12;
  const effectiveLimit = params.visibleLimit ?? defaultLimit;
  const displayedItems = filteredItems.slice(0, effectiveLimit);
  const remainingCount = Math.max(0, filteredItems.length - displayedItems.length);

  // Count exams per exam family across the full library
  const familyCounts: Record<'all' | ExamId, number> = {
    all: allItems.length,
    ielts: 0,
    hsg: 0,
    chuyen_anh: 0,
    sat: 0,
    olympic304: 0,
  };
  const hsgBranchCounts: Record<ExamBranchFilter, number> = {
    all: 0,
    thpt: 0,
    thcs: 0,
  };
  const hsgTierCounts: Record<ExamTierFilter, number> = {
    all: 0,
    nec: 0,
    dtqg: 0,
    dhbb: 0,
    tinh_tp: 0,
    thcs_provincial: 0,
    thcs_district: 0,
  };
  for (const item of allItems) {
    familyCounts[item.exam.examId] = (familyCounts[item.exam.examId] || 0) + 1;
    if (item.exam.examId === 'hsg') {
      hsgBranchCounts.all += 1;
      if (item.exam.branch === 'thpt') hsgBranchCounts.thpt += 1;
      else if (item.exam.branch === 'thcs') hsgBranchCounts.thcs += 1;
      if (item.exam.tier) {
        hsgTierCounts[item.exam.tier] = (hsgTierCounts[item.exam.tier] || 0) + 1;
      }
    }
  }
  const activeBranch: ExamBranchFilter = filter.branch ?? 'all';
  const activeTier: ExamTierFilter = filter.tier ?? 'all';
  const branchOptions: Array<{ value: ExamBranchFilter; label: string; count: number }> = [
    { value: 'all', label: 'All HSG', count: hsgBranchCounts.all },
    { value: 'thpt', label: 'HSG THPT (High School)', count: hsgBranchCounts.thpt },
    { value: 'thcs', label: 'HSG THCS (Middle School)', count: hsgBranchCounts.thcs },
  ];
  const tierOptions: Array<{ value: ExamTierFilter; label: string; count: number }> =
    filter.examId !== 'hsg'
      ? []
      : activeBranch === 'thcs'
        ? [
            { value: 'all', label: 'All THCS', count: hsgBranchCounts.thcs },
            { value: 'thcs_provincial', label: 'Provincial · Tỉnh/TP', count: hsgTierCounts.thcs_provincial },
            { value: 'thcs_district', label: 'District · Quận/Huyện', count: hsgTierCounts.thcs_district },
          ]
        : [
            { value: 'all', label: activeBranch === 'thpt' ? 'All THPT' : 'All Tiers', count: activeBranch === 'thpt' ? hsgBranchCounts.thpt : hsgBranchCounts.all },
            { value: 'nec', label: 'NEC (National)', count: hsgTierCounts.nec },
            { value: 'dtqg', label: 'ĐTQG (Team Selection)', count: hsgTierCounts.dtqg },
            { value: 'dhbb', label: 'DHBB (Regional)', count: hsgTierCounts.dhbb },
            { value: 'tinh_tp', label: 'Tỉnh / TP', count: hsgTierCounts.tinh_tp },
          ];

  // Find most recent resumable sitting (in-progress with at least 1 recorded result and remaining parts)
  let continueCandidate: { item: ExamCompletionInfo; sitting: FullExamSitting; done: number } | null = null;
  for (const item of allItems) {
    const sitting = activeSittings[item.exam.id];
    if (!sitting) continue;
    const done = Object.keys(sitting.results).length;
    if (done > 0 && done < item.totalParts) {
      if (
        !continueCandidate ||
        (sitting.updatedAtMs || sitting.startedAtMs) >
          (continueCandidate.sitting.updatedAtMs || continueCandidate.sitting.startedAtMs)
      ) {
        continueCandidate = { item, sitting, done };
      }
    }
  }

  const statusOptions: Array<{ value: CompletionStatusFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'not_started', label: 'Not started' },
    { value: 'partial', label: 'Partial' },
    { value: 'done', label: 'Done' },
  ];

  const examOptions: Array<{ value: 'all' | ExamId; label: string }> = [
    { value: 'all', label: 'All' },
    ...EXAM_ORDER.map((id) => ({ value: id, label: EXAM_CONFIGS[id].short })),
  ];

  const isBrandNewLearner = !continueCandidate && allItems.every((it) => it.completedCount === 0);
  const starterPool = filter.examId === 'all' ? allItems : filteredItems;
  const starterItem = isBrandNewLearner
    ? starterPool.find((it) => it.exam.examId === 'ielts' && it.totalParts >= 2 && it.totalDurationSec <= 4800) ||
      starterPool[0] ||
      null
    : null;

  return `
    <div class="ws-cat-wrap">
      ${
        continueCandidate && !params.hideContinueBanner
          ? `
            <div class="ws-cat-continue ws-cat-continue-slim" role="region" aria-label="Resume exam in progress">
              <div class="ws-cat-continue-info">
                <span class="ws-cat-continue-kicker">Continue Practice</span>
                <span class="ws-cat-continue-title t-small fw-600">${esc(continueCandidate.item.exam.title)}</span>
              </div>
              <div class="ws-cat-continue-actions">
                <button
                  type="button"
                  class="btn-primary btn-sm t-micro"
                  data-cat-resume-sitting="${esc(continueCandidate.item.exam.id)}"
                >
                  <span>Resume Next Part</span>
                </button>
                <button
                  type="button"
                  class="ws-cat-reset-btn t-micro fw-600"
                  data-cat-dismiss-sitting="${esc(continueCandidate.item.exam.id)}"
                  aria-label="Dismiss saved sitting banner"
                >Dismiss</button>
              </div>
            </div>
          `
          : !continueCandidate && starterItem && !hasActiveFilters
            ? `
              <div class="ws-cat-continue ws-cat-continue-slim" role="region" aria-label="Recommended first practice">
                <div class="ws-cat-continue-info">
                  <span class="ws-cat-continue-title t-small fw-600">${esc(starterItem.exam.title)}</span>
                </div>
                <div class="ws-cat-continue-actions">
                  <button
                    type="button"
                    class="btn-primary btn-sm t-small"
                    data-cat-open-exam="${esc(starterItem.exam.id)}"
                  >
                    <span>Open Starter Exam →</span>
                  </button>
                </div>
              </div>
            `
            : ''
      }

      <div class="ws-overview-controls ws-cat-controls" role="region" aria-label="Search and filter by exam family">
        <div class="ws-cat-search-wrap">
          <input
            type="search"
            class="ws-cat-search"
            data-cat-search
            value="${esc(filter.searchQuery ?? '')}"
            placeholder="Search exams, schools, topics..."
            aria-label="Search exams"
            autocomplete="off"
          />
          ${
            rawSearchQuery
              ? `<button type="button" class="ws-cat-search-clear" data-cat-search-clear aria-label="Clear search">×</button>`
              : ''
          }
        </div>
        <div class="ws-cat-pills" role="group" aria-label="Exam family">
          ${examOptions
            .map((opt) => {
              const active = filter.examId === opt.value;
              const count = familyCounts[opt.value] ?? 0;
              return `
                <button
                  type="button"
                  class="ws-cat-pill ${active ? 'is-active' : ''}"
                  data-cat-exam="${esc(opt.value)}"
                  aria-pressed="${active ? 'true' : 'false'}"
                >
                  <span>${esc(opt.label)}</span>
                  <span class="ws-cat-pill-count tnum">${count}</span>
                </button>
              `;
            })
            .join('')}
          <button
            type="button"
            class="ws-cat-filters-btn ${showRefineDrawer ? 'is-active' : ''}"
            data-cat-filters-toggle
            aria-expanded="${showRefineDrawer ? 'true' : 'false'}"
          >
            <span>Filters${advancedFilterCount > 0 ? ` (${advancedFilterCount})` : ''}</span>
            <span aria-hidden="true">${showRefineDrawer ? '▴' : '▾'}</span>
          </button>
        </div>
      </div>

      ${
        filter.examId === 'hsg'
          ? `
            <div class="ws-cat-tier-bar ws-cat-branch-stack" role="region" aria-label="HSG branch and tier filters">
              <div class="ws-cat-tier-row" role="group" aria-label="HSG level branch">
                <span class="ws-cat-filter-label t-micro">Branch</span>
                <div class="ws-cat-tier-pills">
                  ${branchOptions
                    .map((opt) => {
                      const active = activeBranch === opt.value;
                      return `
                        <button
                          type="button"
                          class="ws-cat-tier-btn t-micro fw-600 ${active ? 'is-active' : ''}"
                          data-cat-branch="${opt.value}"
                          aria-pressed="${active ? 'true' : 'false'}"
                        >
                          <span>${esc(opt.label)}</span>
                          <span class="ws-cat-pill-count tnum">${opt.count}</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            </div>
          `
          : ''
      }

      ${
        showRefineDrawer
          ? `
            <div class="ws-cat-filterbar ws-cat-refine-drawer" role="region" aria-label="Additional catalog filters">
              ${filter.examId === 'hsg' ? `<div class="ws-cat-tier-row" role="group" aria-label="HSG competition tier">
                <span class="ws-cat-filter-label t-micro">Tier</span>
                <div class="ws-cat-tier-pills">
                  ${tierOptions
                    .map((opt) => {
                      const active = activeTier === opt.value;
                      return `
                        <button
                          type="button"
                          class="ws-cat-tier-btn t-micro fw-600 ${active ? 'is-active' : ''}"
                          data-cat-tier="${opt.value}"
                          aria-pressed="${active ? 'true' : 'false'}"
                        >
                          <span>${esc(opt.label)}</span>
                          <span class="ws-cat-pill-count tnum">${opt.count}</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>` : ''}

              <div class="ws-cat-filter-controls">
                <div class="ws-cat-filter-group" role="group" aria-label="Filter by included sections">
                  <span class="ws-cat-filter-label t-micro">Sections</span>
                  <div class="ws-cat-seg">
                    ${ALL_PART_CODES.map((code) => {
                      const active = filter.sectionCodes.includes(code);
                      const meta = PART_CODE_META[code];
                      return `
                        <button
                          type="button"
                          class="ws-cat-seg-btn t-micro fw-600 ${active ? 'is-active' : ''}"
                          data-cat-section="${code}"
                          aria-pressed="${active ? 'true' : 'false'}"
                          title="${esc(meta.label)}"
                        >${esc(code)}</button>
                      `;
                    }).join('')}
                  </div>
                </div>

                <div class="ws-cat-filter-group" role="group" aria-label="Filter by completion status">
                  <span class="ws-cat-filter-label t-micro">Status</span>
                  <div class="ws-cat-seg">
                    ${statusOptions
                      .map((st) => {
                        const active = filter.status === st.value;
                        return `
                          <button
                            type="button"
                            class="ws-cat-seg-btn t-micro fw-600 ${active ? 'is-active' : ''}"
                            data-cat-status="${st.value}"
                            aria-pressed="${active ? 'true' : 'false'}"
                          >${esc(st.label)}</button>
                        `;
                      })
                      .join('')}
                  </div>
                </div>
              </div>
            </div>
          `
          : ''
      }

      ${
        filteredItems.length === 0
          ? (() => {
              const isEmptyThcs =
                filter.examId === 'hsg' &&
                activeBranch === 'thcs' &&
                advancedFilterCount === 0 &&
                searchQuery.length === 0 &&
                hsgBranchCounts.thcs === 0;
              const isEmptyCategory =
                isEmptyThcs ||
                (filter.examId !== 'all' &&
                  advancedFilterCount === 0 &&
                  searchQuery.length === 0 &&
                  (familyCounts[filter.examId] ?? 0) === 0);
              const catLabel = isEmptyThcs
                ? 'HSG THCS'
                : filter.examId !== 'all'
                  ? EXAM_CONFIGS[filter.examId].short
                  : 'this category';
              return `
                <div class="ws-cat-empty">
                  <p class="t-lead fw-600">${isEmptyCategory ? `No ${esc(catLabel)} papers added yet.` : 'No exams match these filters.'}</p>
                  <p class="t-small" style="margin-top:6px;opacity:0.78;">${isEmptyCategory ? 'This category is ready for past papers and practice tests.' : 'Clear your search or reset filters to browse all exams.'}</p>
                  <button type="button" class="btn-primary btn-sm t-small" id="ws-cat-empty-reset" style="margin-top:16px;">
                    <span>${isEmptyCategory ? 'Browse all exams' : 'Clear filters'}</span>
                  </button>
                </div>
              `;
            })()
          : `
            <div class="ws-cat-grid${params.animateCascade ? ' is-cascading' : ''}" role="list" aria-label="Practice exam catalog">
              ${displayedItems
                .map((item, idx) => {
                  const sitting = activeSittings[item.exam.id] || null;
                  const hasSitting = Boolean(sitting && Object.keys(sitting.results).length > 0);
                  return renderExamCard(item, hasSitting, idx);
                })
                .join('')}
            </div>
            ${
              remainingCount > 0
                ? `
                  <div class="ws-cat-more-bar">
                    <span class="t-micro tnum">Showing ${displayedItems.length} of ${filteredItems.length} exams</span>
                    <div class="ws-cat-more-actions">
                      <button type="button" class="btn-primary btn-sm t-small" data-cat-show-more>
                        <span>Show ${Math.min(12, remainingCount)} more</span>
                      </button>
                      <button type="button" class="ws-cat-reset-btn t-micro fw-600" data-cat-show-all>
                        Show all (${filteredItems.length})
                      </button>
                    </div>
                  </div>
                `
                : ''
            }
          `
      }
    </div>
  `;
}

function getCardPatternFamily(exam: ExamCompletionInfo['exam']): string {
  if (exam.examId === 'ielts') return 'ielts';
  if (exam.examId === 'sat') return 'sat';
  if (exam.examId === 'chuyen_anh') return 'chuyen_anh';
  if (exam.examId === 'olympic304') return 'olympic';
  if (exam.tier === 'nec') return 'nec';
  return 'hsg';
}

function getCardPatternVariant(exam: ExamCompletionInfo['exam']): string {
  const title = exam.title || '';
  const src = exam.sourceLabel || '';
  const id = exam.id || '';
  const combined = `${id} ${src} ${title}`;

  if (exam.examId === 'ielts') {
    const camMatch = combined.match(/cam(?:bridge(?:\s+ielts)?)?\s*(\d{2})/i);
    if (camMatch) return `cam${camMatch[1]}`;
    if (/actual/i.test(combined)) return 'actual';
    if (/visual\s+writing|rw-pack/i.test(combined)) return 'writing-pack';
    return 'default';
  }

  if (exam.tier === 'nec') {
    if (/road\s+to\s+nec/i.test(combined)) return 'road';
    const rangeMatch = combined.match(/(20\d{2})[–\-/](20\d{2}|\d{2})/);
    if (rangeMatch) {
      const endYr = rangeMatch[2].length === 2 ? `20${rangeMatch[2]}` : rangeMatch[2];
      return `nec-${endYr}`;
    }
    const yrMatch = combined.match(/\b(20\d{2})\b/);
    if (yrMatch) return `nec-${yrMatch[1]}`;
    return 'nec-other';
  }

  if (exam.examId === 'hsg') {
    if (exam.tier === 'dtqg') {
      if (/2026|2025[–\-]2026/.test(combined)) return 'dtqg-2026';
      if (/2024|2023[–\-]2024/.test(combined)) return 'dtqg-2024';
      if (/2023|2022[–\-]2023/.test(combined)) return 'dtqg-2023';
      return 'dtqg-other';
    }
    if (exam.tier === 'dhbb') {
      if (/2024/.test(combined)) return 'dhbb-2024';
      if (/2023/.test(combined)) return 'dhbb-2023';
      return 'dhbb-other';
    }
    if (exam.tier === 'tinh_tp') return 'tinh-tp';
    return 'custom';
  }

  if (exam.examId === 'olympic304') {
    const yrMatch = combined.match(/\b(20\d{2})\b/);
    if (yrMatch) return `y${yrMatch[1]}`;
    return 'default';
  }

  return 'default';
}

function renderExamCard(item: ExamCompletionInfo, hasSitting: boolean, index = 0): string {
  const { exam, completedCount, totalParts, pct, status, parts, uniqueCodes, totalDurationSec } = item;

  // Determine per-code completion so each bottom letter tile shows check state cleanly
  const codeStatus = new Map<PartCode, { done: number; total: number }>();
  for (const pInfo of parts) {
    const prev = codeStatus.get(pInfo.part.code) || { done: 0, total: 0 };
    prev.total += 1;
    if (pInfo.completed) prev.done += 1;
    codeStatus.set(pInfo.part.code, prev);
  }

  const showProgress = completedCount > 0 || hasSitting;
  const statusText = hasSitting && status !== 'done'
    ? `Resume · ${completedCount}/${totalParts}`
    : status === 'done'
      ? `Done`
      : completedCount > 0
        ? `${completedCount}/${totalParts}`
        : '';
  const itemSummary = getExamItemSummary(exam);

  return `
    <button
      type="button"
      class="ws-cat-card ${status === 'done' ? 'is-done' : ''}"
      style="--stagger-i:${Math.min(index, 7)}"
      role="listitem"
      data-family="${getCardPatternFamily(exam)}"
      data-variant="${getCardPatternVariant(exam)}"
      data-cat-open-exam="${esc(exam.id)}"
      aria-label="Exam ${exam.number}: ${esc(exam.title)}, ${completedCount} of ${totalParts} parts completed"
    >
      <div class="ws-cat-card-top">
        <span class="ws-cat-meta t-micro">${esc(exam.tierLabel || EXAM_CONFIGS[exam.examId].short)}</span>
        ${statusText ? `<span class="ws-cat-progress-label t-micro tnum">${status === 'done' ? '✓ ' : ''}${esc(statusText)}</span>` : ''}
      </div>

      <div class="ws-cat-card-body">
        <span class="ws-cat-title t-lead fw-600">${esc(exam.title)}</span>
        <div class="ws-cat-meta t-micro">
          <span class="tnum">${esc(fmtMinutesShort(totalDurationSec))}</span>
          ${itemSummary ? `<span aria-hidden="true">·</span><span>${esc(itemSummary)}</span>` : ''}
        </div>
      </div>

      <div class="ws-cat-card-foot">
        <div class="ws-cat-codes" aria-label="Included sections">
          ${uniqueCodes
            .map((code) => {
              const meta = PART_CODE_META[code];
              const cs = codeStatus.get(code) || { done: 0, total: 1 };
              const allDone = cs.done >= cs.total && cs.total > 0;
              const partDone = cs.done > 0 && !allDone;
              return `
                <span
                  class="ws-cat-code ${allDone ? 'is-complete' : partDone ? 'is-partial' : ''}"
                  style="--code-accent:${meta.color};--code-fg:${meta.textColor};"
                  title="${esc(meta.label)} (${cs.done}/${cs.total} done)"
                >
                  <span class="ws-cat-code-letter">${esc(code)}</span>
                  ${allDone ? '<span class="ws-cat-code-check" aria-hidden="true">✓</span>' : ''}
                </span>
              `;
            })
            .join('')}
        </div>
      </div>
    </button>
  `;
}

export function renderExamDetailModal(params: {
  item: ExamCompletionInfo;
  activeSitting: FullExamSitting | null;
}): string {
  const { item, activeSitting } = params;
  const { exam, completedCount, totalParts, totalDurationSec, parts } = item;
  const sittingDoneCount = activeSitting ? Object.keys(activeSitting.results).length : 0;
  const canResumeSitting = Boolean(activeSitting && sittingDoneCount > 0 && sittingDoneCount < totalParts);
  const startLabel = exam.isFullLength ? 'Start full exam' : 'Start practice pack';
  const resumeLabel = exam.isFullLength ? 'Resume exam' : 'Resume practice pack';
  const repeatedLabels = new Set(parts.filter(({ part }, idx) =>
    parts.some((other, otherIdx) => otherIdx !== idx && other.part.shortLabel === part.shortLabel)
  ).map(({ part }) => part.shortLabel));

  return `
    <dialog class="ws-modal-backdrop ws-exam-picker" id="ws-exam-modal-backdrop" aria-labelledby="ws-exam-modal-title">
      <div class="ws-modal-dialog">
        <div class="ws-modal-head">
          <div>
            <h2 class="ws-modal-title t-h2" id="ws-exam-modal-title">${esc(exam.title)}</h2>
            ${totalParts > 1 ? `<p class="ws-modal-time t-small tnum">
              ${esc(fmtMinutesShort(totalDurationSec))}${completedCount ? ` · ${completedCount}/${totalParts} completed` : ''}
            </p>` : ''}
          </div>
          <button
            type="button"
            class="ws-modal-close t-small fw-600"
            id="ws-exam-modal-close"
            aria-label="Close exam details"
            autofocus
          >×</button>
        </div>

        ${totalParts > 1 ? `
          <div class="ws-modal-cta">
            ${
              canResumeSitting
                ? `
                  <button type="button" class="btn-primary btn-sm t-small" data-modal-resume-full="${esc(exam.id)}">
                    <span>${esc(resumeLabel)}</span>
                  </button>
                  <button type="button" class="chip-toggle t-micro fw-600" data-modal-start-full="${esc(exam.id)}">
                    Start over
                  </button>
                `
                : `
                  <button type="button" class="btn-primary btn-sm t-small" data-modal-start-full="${esc(exam.id)}">
                    <span>${esc(startLabel)}</span>
                  </button>
                `
            }
          </div>
          <h3 class="ws-modal-parts-head t-small fw-600">Practice a section</h3>` : ''}

        <p class="ws-modal-parts-head t-small" data-practice-load-status role="status" hidden></p>
        <div class="ws-modal-parts" role="list">
          ${parts
            .map((pInfo) => {
              const p = pInfo.part;
              const meta = PART_CODE_META[p.code];
              return `
                <div role="listitem">
                  <button type="button" class="ws-modal-section"
                    data-modal-start-part="${esc(p.id)}"
                    data-modal-exam-id="${esc(exam.id)}"
                  >
                    <span
                      class="ws-cat-code ${pInfo.completed ? 'is-complete' : ''}"
                      style="--code-accent:${meta.color};--code-fg:${meta.textColor};"
                      aria-hidden="true"
                    >
                      <span class="ws-cat-code-letter">${esc(p.code)}</span>
                      ${pInfo.completed ? '<span class="ws-cat-code-check">✓</span>' : ''}
                    </span>
                    <span class="t-small fw-600">${esc(repeatedLabels.has(p.shortLabel) ? p.label : p.shortLabel)}${pInfo.completed ? ' <span class="ws-modal-time t-micro">· Completed</span>' : ''}</span>
                    <span class="ws-modal-time t-micro tnum">${p.durationSec > 0 ? esc(fmtMinutesShort(p.durationSec)) : ''}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </dialog>
  `;
}

export function renderRunnerContextBar(params: {
  mode: 'single' | 'full' | 'standalone';
  exam: CatalogExam | null;
  activePart: CatalogExamPart | null;
  partIndex: number;
  sitting: FullExamSitting | null;
  showFullSummary: boolean;
  currentPartSubmitted: boolean;
  stepperOpen?: boolean;
}): string {
  const {
    mode,
    exam,
    activePart,
    partIndex,
    sitting,
    showFullSummary,
    currentPartSubmitted,
  } = params;

  const totalParts = exam ? exam.parts.length : 0;
  const nextPart = exam && partIndex + 1 < exam.parts.length ? exam.parts[partIndex + 1] : null;
  const currentResult = activePart && sitting ? sitting.results[activePart.id] || null : null;

  const stepperHtml =
    mode === 'full' && exam
      ? `
        <details class="ws-stepper-disclosure"${params.stepperOpen ? ' open' : ''}>
          <summary class="t-small fw-600">${showFullSummary ? 'Exam sections' :
            `Section ${partIndex + 1} of ${totalParts} · ${esc(activePart?.shortLabel || '')}`}</summary>
          <nav class="ws-stepper" aria-label="Full-length exam sections">
          ${exam.parts
            .map((p, idx) => {
              const done = Boolean(sitting?.results[p.id]);
              const isCurrent = !showFullSummary && idx === partIndex;
              return `
                <button
                  type="button"
                  class="ws-stepper-step ${isCurrent ? 'is-current' : ''} ${done ? 'is-done' : ''}"
                  data-stepper-idx="${idx}"
                  aria-current="${isCurrent ? 'step' : 'false'}"
                  aria-label="${esc(p.shortLabel)}${done ? ', completed' : ''}"
                >
                  <span class="ws-stepper-num t-micro tnum" aria-hidden="true">${done ? '✓' : String(idx + 1)}</span>
                  <span class="ws-stepper-body">
                    <span class="ws-stepper-title t-micro fw-600">${esc(p.shortLabel)}</span>
                  </span>
                </button>
              `;
            })
            .join('')}
          </nav>
        </details>
      `
      : '';

  const nextPartBarHtml =
    mode === 'full' && exam && !showFullSummary && currentPartSubmitted
      ? `
        <div class="ws-next-part-bar" role="status" aria-live="polite">
          <div>
            <div class="t-small fw-600">
              Part ${partIndex + 1} of ${totalParts} completed${currentResult ? ` · ${esc(currentResult.headline || currentResult.scoreText)}` : ''}
            </div>
          </div>
          <div class="ws-next-part-actions">
            ${
              nextPart
                ? `<button type="button" class="btn-primary btn-sm t-small" id="ws-full-next-part"><span>Next: ${esc(nextPart.shortLabel)} →</span></button>`
                : `<button type="button" class="btn-primary btn-sm t-small" id="ws-full-finish-summary"><span>View Full Exam Summary →</span></button>`
            }
          </div>
        </div>
      `
      : '';

  if (!stepperHtml && !nextPartBarHtml) return '';

  return `
    <div class="ws-runner-chrome">
      ${stepperHtml}
      ${nextPartBarHtml}
    </div>
  `;
}

export function renderFullExamSummaryView(params: {
  exam: CatalogExam;
  summary: CompositeScoreSummary;
}): string {
  const { exam, summary } = params;

  return `
    <div class="ws-full-summary">
      <div class="ws-full-summary-hero">
        <div>
          <div class="t-micro tnum" style="opacity:0.78;">
            Exam ${fmtExamNum(exam.number)} · ${esc(exam.sourceLabel)} · Full-Length Composite Report
          </div>
          <h2 class="t-h2" style="margin-top:6px;">${esc(exam.title)}</h2>
          <p class="t-small" style="margin-top:6px;opacity:0.82;">${esc(summary.subline)}</p>
        </div>
        <div class="ws-full-summary-score">
          <div class="t-micro" style="opacity:0.78;">${esc(summary.scaleLabel)}</div>
          <div class="ws-full-summary-big tnum">${esc(summary.headline)}</div>
          <div class="t-micro tnum" style="margin-top:4px;opacity:0.8;">
            ${summary.completedCount}/${summary.totalParts} parts · ${esc(fmtMinutesShort(summary.totalDurationSec))} logged
          </div>
        </div>
      </div>

      <div class="ws-full-summary-table" role="list" aria-label="Section score breakdown">
        ${summary.partRows
          .map((row, idx) => {
            const meta = PART_CODE_META[row.part.code];
            const done = row.result !== null;
            return `
              <div class="ws-full-summary-row" role="listitem">
                <div class="ws-modal-part-left">
                  <span
                    class="ws-cat-code ${done ? 'is-complete' : ''}"
                    style="--code-accent:${meta.color};--code-fg:${meta.textColor};"
                    aria-hidden="true"
                  >
                    <span class="ws-cat-code-letter">${esc(row.part.code)}</span>
                    ${done ? '<span class="ws-cat-code-check">✓</span>' : ''}
                  </span>
                  <div>
                    <div class="t-small fw-600">
                      <span class="tnum" style="opacity:0.6;margin-right:6px;">${String(idx + 1).padStart(2, '0')}</span>
                      ${esc(row.part.label)}
                    </div>
                    <div class="t-micro" style="opacity:0.76;">${esc(row.part.topicTitle)}</div>
                  </div>
                </div>
                <div class="ws-full-summary-row-right">
                  <span class="t-small fw-600 tnum">${esc(row.nativeLabel)}</span>
                  <button
                    type="button"
                    class="ws-modal-part-btn t-micro fw-600"
                    data-summary-open-idx="${idx}"
                  >${done ? 'Retake' : 'Complete Part'}</button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="ws-full-summary-actions">
        <button type="button" class="btn-primary btn-sm t-small" id="ws-summary-back-catalog">
          <span>Back to Exams</span>
        </button>
        <button type="button" class="chip-toggle t-small fw-600" id="ws-summary-open-progress">
          View Progress &amp; Forecast
        </button>
        <button type="button" class="chip-toggle t-small fw-600" id="ws-summary-retake-full">
          Retake Full Exam
        </button>
      </div>
    </div>
  `;
}
