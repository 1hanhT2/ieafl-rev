export const CHART_PALETTE = [
  '#D873B3', // pink
  '#A98BF7', // lavender
  '#2BA676', // green
  '#5584DF', // blue
  '#ED6B50', // coral
  '#4AB39F', // mint
] as const;

export const CHART_INK = '#0A0A0A';
export const CHART_GRID = '#D4D0CB';
export const CHART_MUTED = '#4C4A46';

export function escChartHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function pickChartColor(idx: number, explicit?: string): string {
  return explicit || CHART_PALETTE[idx % CHART_PALETTE.length];
}

export function computeAxisScale(
  minVal: number,
  maxVal: number,
  tickCount = 4
): { min: number; max: number; step: number; ticks: number[] } {
  const safeMin = Number.isFinite(minVal) ? minVal : 0;
  const safeMax = Number.isFinite(maxVal) && maxVal > safeMin ? maxVal : safeMin + 100;
  const rawRange = safeMax - safeMin;
  const roughStep = rawRange / Math.max(1, tickCount);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const niceFactor = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceFactor * mag;
  const min = Math.floor(safeMin / step) * step;
  const max = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step * 0.001; v += step) {
    ticks.push(Math.round(v * 1000) / 1000);
  }
  return { min, max, step, ticks };
}

export function formatChartValue(value: number, unit?: string): string {
  const rounded = Math.abs(value - Math.round(value)) < 0.05 ? String(Math.round(value)) : value.toFixed(1);
  if (!unit) return rounded;
  return unit === '%' ? `${rounded}%` : `${rounded}${unit.startsWith(' ') ? unit : ` ${unit}`}`;
}

export interface ChartLegendItem {
  label: string;
  color: string;
  kind?: 'box' | 'line';
}

export function wrapChartModuleHtml(
  svgHtml: string,
  opts: {
    title?: string;
    subtitle?: string;
    legend?: ChartLegendItem[];
    showHeader?: boolean;
    showLegend?: boolean;
    className?: string;
  }
): string {
  const showHeader = opts.showHeader !== false;
  const showLegend = opts.showLegend !== false && Boolean(opts.legend && opts.legend.length > 0);
  const cls = ['ws-chart-box', opts.className || ''].filter(Boolean).join(' ');

  const headerHtml =
    showHeader && (opts.title || opts.subtitle)
      ? `
        <div class="ws-chart-head">
          ${opts.title ? `<p class="t-small fw-600">${escChartHtml(opts.title)}</p>` : ''}
          ${opts.subtitle ? `<p class="t-micro ws-chart-sub">${escChartHtml(opts.subtitle)}</p>` : ''}
        </div>
      `
      : '';

  const legendHtml = showLegend
    ? `
      <div class="ws-chart-legend t-micro">
        ${(opts.legend || [])
          .map((item) =>
            item.kind === 'line'
              ? `<span><i class="ws-legend-line" style="background:${escChartHtml(item.color)}"></i>${escChartHtml(item.label)}</span>`
              : `<span><i style="background:${escChartHtml(item.color)}"></i>${escChartHtml(item.label)}</span>`
          )
          .join('')}
      </div>
    `
    : '';

  return `<div class="${cls}">${headerHtml}${legendHtml}${svgHtml}</div>`;
}
