import type { ChartRenderOptions, LineChartSpec } from './types';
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

function renderSeriesMarker(
  shapeIndex: number,
  cx: number,
  cy: number,
  color: string
): string {
  const kind = shapeIndex % 4;
  if (kind === 0) {
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.2" fill="${color}" stroke="${CHART_INK}" stroke-width="1.5"/>`;
  }
  if (kind === 1) {
    return `<rect x="${(cx - 3.8).toFixed(1)}" y="${(cy - 3.8).toFixed(1)}" width="7.6" height="7.6" fill="${color}" stroke="${CHART_INK}" stroke-width="1.5"/>`;
  }
  if (kind === 2) {
    const pts = `${cx.toFixed(1)},${(cy - 4.8).toFixed(1)} ${(cx + 4.8).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + 4.8).toFixed(1)} ${(cx - 4.8).toFixed(1)},${cy.toFixed(1)}`;
    return `<polygon points="${pts}" fill="${color}" stroke="${CHART_INK}" stroke-width="1.5"/>`;
  }
  const pts = `${cx.toFixed(1)},${(cy - 4.6).toFixed(1)} ${(cx + 4.4).toFixed(1)},${(cy + 3.8).toFixed(1)} ${(cx - 4.4).toFixed(1)},${(cy + 3.8).toFixed(1)}`;
  return `<polygon points="${pts}" fill="${color}" stroke="${CHART_INK}" stroke-width="1.5"/>`;
}

export function renderLineChartSvg(spec: LineChartSpec): string {
  const xLabels = spec.xLabels;
  const series = spec.series;
  const unit = spec.unit ?? '%';
  const allValues = series.flatMap((s) => s.values.filter((v) => Number.isFinite(v)));
  const minData = allValues.length ? Math.min(...allValues) : 0;
  const maxData = allValues.length ? Math.max(...allValues) : 100;
  const scale = computeAxisScale(
    spec.yMin !== undefined ? spec.yMin : Math.min(0, minData),
    spec.yMax !== undefined ? spec.yMax : maxData * 1.1,
    4
  );

  const padL = 46;
  const padR = 46;
  const padT = 22;
  const padB = 34;
  const plotW = Math.max(320, xLabels.length * 88);
  const plotH = 166;
  const W = padL + plotW + padR;
  const H = padT + plotH + padB;
  const baselineY = padT + plotH;

  const xFor = (idx: number): number => {
    if (xLabels.length <= 1) return padL + plotW / 2;
    return padL + (idx / (xLabels.length - 1)) * (plotW - 24) + 12;
  };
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

  let xAxisSvg = '';
  xLabels.forEach((label, xi) => {
    const x = xFor(xi);
    gridSvg += `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${baselineY}" stroke="${CHART_GRID}" stroke-width="0.75" opacity="0.55"/>`;
    xAxisSvg += `<text x="${x.toFixed(1)}" y="${baselineY + 18}" text-anchor="middle" font-size="10" font-weight="600" fill="${CHART_INK}">${escChartHtml(label)}</text>`;
  });

  let areaSvg = '';
  let linesSvg = '';
  let markersSvg = '';
  let labelsSvg = '';

  const endPoints: Array<{ idx: number; x: number; y: number; val: number; color: string }> = [];

  series.forEach((s, si) => {
    const color = pickChartColor(si, s.color);
    const pts = s.values.map((v, vi) => ({ x: xFor(vi), y: yFor(v), val: v }));
    if (!pts.length) return;

    const polyPoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    if (spec.fillArea && series.length <= 2) {
      const areaPts = `${pts[0].x.toFixed(1)},${baselineY} ${polyPoints} ${pts[pts.length - 1].x.toFixed(1)},${baselineY}`;
      areaSvg += `<polygon points="${areaPts}" fill="${color}" fill-opacity="0.14"/>`;
    }

    linesSvg += `<polyline points="${polyPoints}" fill="none" stroke="${CHART_INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;
    linesSvg += `<polyline points="${polyPoints}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;

    pts.forEach((p, pi) => {
      markersSvg += renderSeriesMarker(si, p.x, p.y, color);
      if (pi === 0) {
        const yOff = si % 2 === 0 ? -9 : 14;
        labelsSvg += `<text x="${(p.x - 4).toFixed(1)}" y="${(p.y + yOff).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" fill="${CHART_INK}">${escChartHtml(formatChartValue(p.val, unit))}</text>`;
      }
    });

    const last = pts[pts.length - 1];
    endPoints.push({ idx: si, x: last.x, y: last.y, val: last.val, color });
  });

  // De-overlap right-edge value labels vertically
  endPoints.sort((a, b) => a.y - b.y);
  let prevY = -Infinity;
  for (const ep of endPoints) {
    const labelY = Math.max(ep.y + 3, prevY + 12);
    prevY = labelY;
    labelsSvg += `<text x="${(ep.x + 8).toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="start" font-size="9.5" font-weight="700" fill="${CHART_INK}">${escChartHtml(formatChartValue(ep.val, unit))}</text>`;
  }

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="${escChartHtml(spec.title)}">
      ${gridSvg}
      ${areaSvg}
      <line x1="${padL}" y1="${baselineY}" x2="${W - padR}" y2="${baselineY}" stroke="${CHART_INK}" stroke-width="2"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${baselineY}" stroke="${CHART_INK}" stroke-width="2"/>
      ${xAxisSvg}
      ${linesSvg}
      ${markersSvg}
      ${labelsSvg}
    </svg>
  `;
}

export function renderLineChartModule(spec: LineChartSpec, opts?: ChartRenderOptions): string {
  const legend = spec.series.map((s, idx) => ({
    label: s.label,
    color: pickChartColor(idx, s.color),
    kind: 'line' as const,
  }));
  return wrapChartModuleHtml(renderLineChartSvg(spec), {
    title: spec.title,
    subtitle: spec.subtitle,
    legend,
    showHeader: opts?.showHeader,
    showLegend: opts?.showLegend,
    className: opts?.className,
  });
}
