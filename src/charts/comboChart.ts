import type { ChartRenderOptions, ComboChartSpec } from './types';
import {
  CHART_GRID,
  CHART_INK,
  CHART_MUTED,
  CHART_PALETTE,
  computeAxisScale,
  escChartHtml,
  formatChartValue,
  wrapChartModuleHtml,
} from './utils';

export function renderComboChartSvg(spec: ComboChartSpec): string {
  const categories = spec.categories;
  const barSeries = spec.barSeries;
  const lineSeries = spec.lineSeries;

  const barColor = barSeries.color || CHART_PALETTE[1];
  const lineColor = lineSeries.color || CHART_PALETTE[4];
  const barUnit = barSeries.unit ?? '';
  const lineUnit = lineSeries.unit ?? '%';

  const maxBar = Math.max(1, ...barSeries.values);
  const barScale = computeAxisScale(0, barSeries.yMax ?? maxBar * 1.15, 4);

  const minLine = Math.min(...lineSeries.values);
  const maxLine = Math.max(...lineSeries.values);
  const lineScale = computeAxisScale(
    lineSeries.yMin !== undefined ? lineSeries.yMin : Math.min(0, minLine),
    lineSeries.yMax !== undefined ? lineSeries.yMax : maxLine * 1.12,
    4
  );

  const padL = 48;
  const padR = 48;
  const padT = 22;
  const padB = 34;
  const colW = 72;
  const barW = 30;
  const plotW = Math.max(320, categories.length * colW);
  const plotH = 156;
  const W = padL + plotW + padR;
  const H = padT + plotH + padB;
  const baselineY = padT + plotH;

  const yLeft = (val: number): number => {
    const ratio = (val - barScale.min) / Math.max(1e-6, barScale.max - barScale.min);
    return baselineY - ratio * plotH;
  };
  const yRight = (val: number): number => {
    const ratio = (val - lineScale.min) / Math.max(1e-6, lineScale.max - lineScale.min);
    return baselineY - ratio * plotH;
  };

  let gridSvg = '';
  for (const tick of barScale.ticks) {
    const ty = yLeft(tick);
    if (tick > barScale.min) {
      gridSvg += `<line x1="${padL}" y1="${ty.toFixed(1)}" x2="${W - padR}" y2="${ty.toFixed(1)}" stroke="${CHART_GRID}" stroke-width="1" stroke-dasharray="3 3"/>`;
    }
    gridSvg += `<text x="${padL - 6}" y="${(ty + 3).toFixed(1)}" text-anchor="end" font-size="9" font-weight="600" fill="${CHART_MUTED}">${escChartHtml(formatChartValue(tick, barUnit))}</text>`;
  }

  for (const tick of lineScale.ticks) {
    const ty = yRight(tick);
    gridSvg += `<text x="${W - padR + 6}" y="${(ty + 3).toFixed(1)}" text-anchor="start" font-size="9" font-weight="600" fill="${CHART_INK}">${escChartHtml(formatChartValue(tick, lineUnit))}</text>`;
  }

  let barsSvg = '';
  const linePts: Array<{ x: number; y: number; val: number }> = [];

  categories.forEach((cat, ci) => {
    const cx = padL + ci * colW + colW / 2;
    const bVal = Number(barSeries.values[ci] ?? 0);
    const by = yLeft(bVal);
    const bh = Math.max(0, baselineY - by);
    barsSvg += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${by.toFixed(1)}" width="${barW}" height="${bh.toFixed(1)}" fill="${barColor}" stroke="${CHART_INK}" stroke-width="1.5"/>`;
    barsSvg += `<text x="${cx.toFixed(1)}" y="${(baselineY + 18)}" text-anchor="middle" font-size="10" font-weight="600" fill="${CHART_INK}">${escChartHtml(cat)}</text>`;

    const lVal = Number(lineSeries.values[ci] ?? 0);
    linePts.push({ x: cx, y: yRight(lVal), val: lVal });
  });

  const poly = linePts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const lineSvg = `
    <polyline points="${poly}" fill="none" stroke="${CHART_INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline points="${poly}" fill="none" stroke="${lineColor}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
    ${linePts
      .map(
        (p) => `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="${lineColor}" stroke="${CHART_INK}" stroke-width="1.5"/>
      <text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="${CHART_INK}">${escChartHtml(formatChartValue(p.val, lineUnit))}</text>
    `
      )
      .join('')}
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="${escChartHtml(spec.title)}">
      ${gridSvg}
      ${barsSvg}
      <line x1="${padL}" y1="${baselineY}" x2="${W - padR}" y2="${baselineY}" stroke="${CHART_INK}" stroke-width="2"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${baselineY}" stroke="${CHART_INK}" stroke-width="2"/>
      <line x1="${W - padR}" y1="${padT}" x2="${W - padR}" y2="${baselineY}" stroke="${CHART_INK}" stroke-width="2"/>
      ${lineSvg}
    </svg>
  `;
}

export function renderComboChartModule(spec: ComboChartSpec, opts?: ChartRenderOptions): string {
  const legend = [
    {
      label: spec.barSeries.label,
      color: spec.barSeries.color || CHART_PALETTE[1],
      kind: 'box' as const,
    },
    {
      label: spec.lineSeries.label,
      color: spec.lineSeries.color || CHART_PALETTE[4],
      kind: 'line' as const,
    },
  ];
  return wrapChartModuleHtml(renderComboChartSvg(spec), {
    title: spec.title,
    subtitle: spec.subtitle,
    legend,
    showHeader: opts?.showHeader,
    showLegend: opts?.showLegend,
    className: opts?.className,
  });
}
