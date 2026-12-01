import type { ChartRenderOptions, StackedBarChartSpec } from './types';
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

export function renderStackedBarChartSvg(spec: StackedBarChartSpec): string {
  const categories = spec.categories;
  const segments = spec.segments;
  const unit = spec.unit ?? '%';

  const totals = categories.map((_, ci) =>
    segments.reduce((sum, seg) => sum + Math.max(0, Number(seg.values[ci] ?? 0)), 0)
  );
  const maxTotal = Math.max(1, ...totals);
  const scale = computeAxisScale(0, spec.yMax ?? maxTotal, 4);

  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotH = 152;
  const colW = 104;
  const barW = 46;
  const plotW = Math.max(280, categories.length * colW);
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
    const cx = padL + ci * colW + colW / 2;
    const bx = cx - barW / 2;
    let cumVal = 0;

    segments.forEach((seg, si) => {
      const val = Math.max(0, Number(seg.values[ci] ?? 0));
      if (val <= 0) return;
      const bottomY = yFor(cumVal);
      cumVal += val;
      const topY = yFor(cumVal);
      const bh = Math.max(0, bottomY - topY);
      const color = pickChartColor(si, seg.color);
      barsSvg += `<rect x="${bx.toFixed(1)}" y="${topY.toFixed(1)}" width="${barW}" height="${bh.toFixed(1)}" fill="${color}" stroke="${CHART_INK}" stroke-width="1.5"/>`;
      if (bh >= 15) {
        const textFill = color === '#5584DF' ? '#FFFFFF' : CHART_INK;
        barsSvg += `<text x="${cx.toFixed(1)}" y="${(topY + bh / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="${textFill}">${escChartHtml(formatChartValue(val, unit))}</text>`;
      }
    });

    barsSvg += `<text x="${cx.toFixed(1)}" y="${baselineY + 18}" text-anchor="middle" font-size="10" font-weight="600" fill="${CHART_INK}">${escChartHtml(cat)}</text>`;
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

export function renderStackedBarChartModule(
  spec: StackedBarChartSpec,
  opts?: ChartRenderOptions
): string {
  const legend = spec.segments.map((seg, idx) => ({
    label: seg.label,
    color: pickChartColor(idx, seg.color),
    kind: 'box' as const,
  }));
  return wrapChartModuleHtml(renderStackedBarChartSvg(spec), {
    title: spec.title,
    subtitle: spec.subtitle,
    legend,
    showHeader: opts?.showHeader,
    showLegend: opts?.showLegend,
    className: opts?.className,
  });
}
