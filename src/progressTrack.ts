import { getCatalogExams } from './examCatalog';
import { computeExamForecast, type ExamId } from './examScoring';
import type { CloudSnapshot } from './workspace';

const menuLabels = {
  nec: 'HSGQG',
  dtqg: 'ĐTQG',
  dhbb: 'DHBB',
  tinh_tp: 'THPT · Tỉnh/TP',
  thcs_provincial: 'THCS · Tỉnh/TP',
  thcs_district: 'THCS · Quận/Huyện',
};

const labels = {
  ...menuLabels,
  thpt: 'HSG THPT',
  thcs: 'HSG THCS',
};

export function progressTrack(examId: ExamId, selection: string, snap: CloudSnapshot, roadmapCount: number) {
  const active = examId === 'hsg';
  const variant = active && Object.hasOwn(labels, selection) ? selection as keyof typeof labels : 'all';
  const parts = variant === 'all' ? null : getCatalogExams(snap.testBank ?? [])
    .filter(exam => exam.examId === 'hsg' && (exam.branch === variant || exam.tier === variant))
    .flatMap(exam => exam.parts);
  const testIds = parts && new Set(parts.map(part => part.testId));
  const attempts = snap.attempts ?? [];
  const fc = computeExamForecast(examId, testIds ? attempts.filter(a => testIds.has(a.testId)) : attempts,
    snap.profile ?? null, roadmapCount);
  if (parts) {
    for (const row of fc.sectionRows) {
      const part = parts.find(p => p.sectionKey === row.section.key);
      row.practiceHref = part
        ? `#/workspace/${part.workspaceTab}?exam=hsg&test=${encodeURIComponent(part.testId)}`
        : '';
    }
  }
  const trackLabel = variant === 'all' ? fc.config.short : labels[variant];
  const hasSelectedOption = active && Object.hasOwn(menuLabels, variant);
  const hsgSelect = `<select id="ws-progress-hsg" class="ws-3d-select" data-active="${active}" aria-label="HSG variant: ${hasSelectedOption ? trackLabel : 'Choose a variant'}">
    ${hasSelectedOption ? '' : '<option value="" disabled selected>HSG</option>'}
    ${Object.entries(menuLabels).map(([key, label]) =>
      `<option value="${key}" ${hasSelectedOption && variant === key ? 'selected' : ''}>${label}</option>`
    ).join('')}
  </select>`;
  return { fc, trackLabel, hsgSelect, variant, noPapers: parts?.length === 0 };
}
