import { renderBarChartModule, renderBarChartSvg } from './barChart';
import { renderLineChartModule, renderLineChartSvg } from './lineChart';
import { renderPieChartModule, renderPieChartSvg } from './pieChart';
import { renderStackedBarChartModule, renderStackedBarChartSvg } from './stackedBarChart';
import { renderComboChartModule, renderComboChartSvg } from './comboChart';
import type {
  BarChartSpec,
  ChartKind,
  ChartRenderOptions,
  WritingChartSpec,
} from './types';

export * from './types';
export * from './utils';
export { renderBarChartSvg, renderBarChartModule } from './barChart';
export { renderLineChartSvg, renderLineChartModule } from './lineChart';
export { renderPieChartSvg, renderPieChartModule } from './pieChart';
export { renderStackedBarChartSvg, renderStackedBarChartModule } from './stackedBarChart';
export { renderComboChartSvg, renderComboChartModule } from './comboChart';
export {
  BATTERY_STORAGE_LINE_PRESET,
  MUNICIPAL_RENEWABLES_BAR_PRESET,
  HOUSEHOLD_ELECTRICITY_PIE_PRESET,
  COMMUTER_MODE_LINE_PRESET,
  NATIONAL_POWER_MIX_STACKED_PRESET,
  UNIVERSITY_LIBRARY_COMBO_PRESET,
  WRITING_CHART_PRESETS,
  WRITING_CHART_PRESET_LIST,
} from './presets';

export interface ChartModuleDescriptor {
  kind: ChartKind;
  label: string;
  description: string;
  renderSvg: (spec: WritingChartSpec) => string;
  renderModule: (spec: WritingChartSpec, opts?: ChartRenderOptions) => string;
}

export const CHART_MODULE_REGISTRY: Record<ChartKind, ChartModuleDescriptor> = {
  bar: {
    kind: 'bar',
    label: 'Grouped Bar Chart',
    description: 'Side-by-side category comparisons across multiple periods or cohorts.',
    renderSvg: (spec) => renderBarChartSvg(spec as Extract<WritingChartSpec, { kind: 'bar' }>),
    renderModule: (spec, opts) =>
      renderBarChartModule(spec as Extract<WritingChartSpec, { kind: 'bar' }>, opts),
  },
  line: {
    kind: 'line',
    label: 'Multi-Series Line Graph',
    description: 'Continuous trend trajectories with distinct geometric markers per series.',
    renderSvg: (spec) => renderLineChartSvg(spec as Extract<WritingChartSpec, { kind: 'line' }>),
    renderModule: (spec, opts) =>
      renderLineChartModule(spec as Extract<WritingChartSpec, { kind: 'line' }>, opts),
  },
  pie: {
    kind: 'pie',
    label: 'Comparative Pie / Donut Chart',
    description: 'Proportional breakdowns across one or multiple comparative time slices.',
    renderSvg: (spec) => renderPieChartSvg(spec as Extract<WritingChartSpec, { kind: 'pie' }>),
    renderModule: (spec, opts) =>
      renderPieChartModule(spec as Extract<WritingChartSpec, { kind: 'pie' }>, opts),
  },
  'stacked-bar': {
    kind: 'stacked-bar',
    label: 'Stacked Bar Chart',
    description: 'Part-to-whole composition across categories on a unified 0–100% axis.',
    renderSvg: (spec) =>
      renderStackedBarChartSvg(spec as Extract<WritingChartSpec, { kind: 'stacked-bar' }>),
    renderModule: (spec, opts) =>
      renderStackedBarChartModule(spec as Extract<WritingChartSpec, { kind: 'stacked-bar' }>, opts),
  },
  combo: {
    kind: 'combo',
    label: 'Dual-Axis Combo Chart',
    description: 'Bar volume paired with a secondary percentage or rate trend line.',
    renderSvg: (spec) => renderComboChartSvg(spec as Extract<WritingChartSpec, { kind: 'combo' }>),
    renderModule: (spec, opts) =>
      renderComboChartModule(spec as Extract<WritingChartSpec, { kind: 'combo' }>, opts),
  },
};

export function renderChartSvg(spec: WritingChartSpec): string {
  switch (spec.kind) {
    case 'bar':
      return renderBarChartSvg(spec);
    case 'line':
      return renderLineChartSvg(spec);
    case 'pie':
      return renderPieChartSvg(spec);
    case 'stacked-bar':
      return renderStackedBarChartSvg(spec);
    case 'combo':
      return renderComboChartSvg(spec);
  }
}

export function renderChartModule(spec: WritingChartSpec, opts?: ChartRenderOptions): string {
  switch (spec.kind) {
    case 'bar':
      return renderBarChartModule(spec, opts);
    case 'line':
      return renderLineChartModule(spec, opts);
    case 'pie':
      return renderPieChartModule(spec, opts);
    case 'stacked-bar':
      return renderStackedBarChartModule(spec, opts);
    case 'combo':
      return renderComboChartModule(spec, opts);
  }
}

/**
 * Converts legacy WritingPrompt tableData rows into a modular BarChartSpec
 * so custom/legacy table-only Task 1 items render cleanly through the bar module.
 */
export function tableDataToBarSpec(tableData: {
  caption: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}): BarChartSpec {
  const numericCols: number[] = [];
  for (let c = 1; c < tableData.headers.length; c++) {
    const isNumeric = tableData.rows.every((r) => typeof r[c] === 'number' || /^\d+(\.\d+)?$/.test(String(r[c] ?? '').trim()));
    if (isNumeric) numericCols.push(c);
  }
  const activeCols = numericCols.length ? numericCols : [1, 2, 3].filter((c) => c < tableData.headers.length);
  return {
    kind: 'bar',
    title: tableData.caption,
    unit: '%',
    categories: tableData.rows.map((r) => String(r[0] ?? '')),
    series: activeCols.map((ci) => ({
      label: String(tableData.headers[ci] ?? `Series ${ci}`),
      values: tableData.rows.map((r) => Number(r[ci] ?? 0)),
    })),
  };
}
