import type { BarChartSpec, ChartRenderOptions } from './types';
import {
  CHART_GRID,
  CHART_INK,
  CHART_MUTED,
  computeAxisScale,
  escChartHtml,
  formatChartValue,
  pickChartColor,
  wrapChartModuleHtml,
} from './utils';

export function renderBarChartSvg(spec: BarChartSpec): string {
  const categories = spec.categories;
  const series = spec.series;
  const unit = spec.unit ?? '%';
  const maxDataVal = Math.max(
    1,
    ...series.flatMap((s) => s.values.map((v) => (Number.isFinite(v) ? v : 0)))
  );
  const scale = computeAxisScale(0, spec.yMax ?? maxDataVal * 1.12, 4);

  const padL = 44;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotH = 148;
  const perSeriesW = series.length >= 4 ? 18 : 24;
  const barGap = 4;
  const groupInnerW = series.length * perSeriesW + Math.max(0, series.length - 1) * barGap;
  const groupW = Math.max(92, groupInnerW + 30);
  const plotW = Math.max(280, categories.length * groupW);
  const W = padL + plotW + padR;
  const H = padT + plotH + padB;
  const baselineY = padT + plotH;

  const yFor = (val: number): number => {
    const ratio = (val - scale.min) / Math.max(1e-6, scale.max - scale.min);
    return baselineY - ratio * plotH;
  };

  let gridSvg = '';
  for (const tick of scale.ticks) {
    const ty = yFor(tick);
    if (tick > scale.min) {
      gridSvg += `<line x1="${padL}" y1="${ty.toFixed(1)}" x2="${W - padR}" y2="${ty.toFixed(1)}" stroke="${CHART_GRID}" stroke-width="1" stroke-dasharray="3 3"/>`;
    }
    gridSvg += `<text x="${padL - 6}" y="${(ty + 3).toFixed(1)}" text-anchor="end" font-size="9" font-weight="600" fill="${CHART_MUTED}">${escChartHtml(formatChartValue(tick, unit))}</text>`;
  }

  let barsSvg = '';
  categories.forEach((cat, ci) => {
    const cellLeft = padL + ci * groupW;
    const gx = cellLeft + (groupW - groupInnerW) / 2;
    series.forEach((s, si) => {
      const val = Number(s.values[ci] ?? 0);
      const topY = yFor(val);
      const bh = Math.max(0, baselineY - topY);
      const bx = gx + si * (perSeriesW + barGap);
      const color = pickChartColor(si, s.color);
      barsSvg += `<rect x="${bx.toFixed(1)}" y="${topY.toFixed(1)}" width="${perSeriesW}" height="${bh.toFixed(1)}" fill="${color}" stroke="${CHART_INK}" stroke-width="1.5"/>`;
      barsSvg += `<text x="${(bx + perSeriesW / 2).toFixed(1)}" y="${(topY - 4).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" fill="${CHART_INK}">${escChartHtml(formatChartValue(val, unit))}</text>`;
    });
    barsSvg += `<text x="${(cellLeft + groupW / 2).toFixed(1)}" y="${baselineY + 18}" text-anchor="middle" font-size="10" font-weight="600" fill="${CHART_INK}">${escChartHtml(cat)}</text>`;
  });

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" shape-rendering="crispEdges" role="img" aria-label="${escChartHtml(spec.title)}">
      ${gridSvg}
      <line x1="${padL}" y1="${baselineY}" x2="${W - padR}" y2="${baselineY}" stroke="${CHART_INK}" stroke-width="2"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${baselineY}" stroke="${CHART_INK}" stroke-width="2"/>
      ${barsSvg}
    </svg>
  `;
}

export function renderBarChartModule(spec: BarChartSpec, opts?: ChartRenderOptions): string {
  const legend = spec.series.map((s, idx) => ({
    label: s.label,
    color: pickChartColor(idx, s.color),
    kind: 'box' as const,
  }));
  return wrapChartModuleHtml(renderBarChartSvg(spec), {
    title: spec.title,
    subtitle: spec.subtitle,
    legend,
    showHeader: opts?.showHeader,
    showLegend: opts?.showLegend,
    className: opts?.className,
  });
}
