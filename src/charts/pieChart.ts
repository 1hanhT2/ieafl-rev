import type { ChartRenderOptions, PieChartSpec } from './types';
import {
  CHART_INK,
  escChartHtml,
  formatChartValue,
  pickChartColor,
  wrapChartModuleHtml,
} from './utils';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describePieSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number
): string {
  const sweep = endDeg - startDeg;
  if (sweep >= 359.9) {
    if (innerR <= 0) {
      return `M ${cx} ${cy - outerR} A ${outerR} ${outerR} 0 1 1 ${cx - 0.01} ${cy - outerR} Z`;
    }
    return [
      `M ${cx} ${cy - outerR} A ${outerR} ${outerR} 0 1 1 ${cx - 0.01} ${cy - outerR} Z`,
      `M ${cx} ${cy - innerR} A ${innerR} ${innerR} 0 1 0 ${cx - 0.01} ${cy - innerR} Z`,
    ].join(' ');
  }

  const startOuter = polarToCartesian(cx, cy, outerR, endDeg);
  const endOuter = polarToCartesian(cx, cy, outerR, startDeg);
  const largeArc = sweep <= 180 ? '0' : '1';

  if (innerR <= 0) {
    return [
      `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
      `L ${endOuter.x.toFixed(2)} ${endOuter.y.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${startOuter.x.toFixed(2)} ${startOuter.y.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  const startInner = polarToCartesian(cx, cy, innerR, endDeg);
  const endInner = polarToCartesian(cx, cy, innerR, startDeg);
  return [
    `M ${endOuter.x.toFixed(2)} ${endOuter.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${startOuter.x.toFixed(2)} ${startOuter.y.toFixed(2)}`,
    `L ${startInner.x.toFixed(2)} ${startInner.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${endInner.x.toFixed(2)} ${endInner.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function renderPieChartSvg(spec: PieChartSpec): string {
  const panels = spec.panels;
  const unit = spec.unit ?? '%';
  const count = Math.max(1, panels.length);
  const panelW = count === 1 ? 260 : 214;
  const W = count * panelW + 24;
  const H = 204;
  const outerR = 72;
  const innerR = spec.donut ? 30 : 0;
  const cy = 104;

  // Build consistent color mapping by slice label across panels
  const colorMap = new Map<string, string>();
  let nextIdx = 0;
  for (const panel of panels) {
    for (const slice of panel.slices) {
      if (!colorMap.has(slice.label)) {
        colorMap.set(slice.label, pickChartColor(nextIdx++, slice.color));
      }
    }
  }

  let panelsSvg = '';
  panels.forEach((panel, pi) => {
    const cx = 12 + pi * panelW + panelW / 2;
    const total = panel.slices.reduce((sum, s) => sum + Math.max(0, s.value), 0) || 1;
    let angle = 0;

    if (panel.title) {
      panelsSvg += `<text x="${cx.toFixed(1)}" y="18" text-anchor="middle" font-size="11" font-weight="700" fill="${CHART_INK}">${escChartHtml(panel.title)}</text>`;
    }

    panel.slices.forEach((slice) => {
      const val = Math.max(0, slice.value);
      const deg = (val / total) * 360;
      const color = colorMap.get(slice.label) || pickChartColor(0, slice.color);
      const d = describePieSlice(cx, cy, outerR, innerR, angle, angle + deg);
      panelsSvg += `<path d="${d}" fill="${color}" stroke="${CHART_INK}" stroke-width="1.5" stroke-linejoin="round"/>`;

      const pct = (val / total) * 100;
      if (pct >= 5) {
        const midAngle = angle + deg / 2;
        const labelR = innerR > 0 ? (outerR + innerR) / 2 : outerR * 0.64;
        const pos = polarToCartesian(cx, cy, labelR, midAngle);
        const textFill = color === '#5584DF' ? '#FFFFFF' : CHART_INK;
        panelsSvg += `<text x="${pos.x.toFixed(1)}" y="${(pos.y + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textFill}">${escChartHtml(formatChartValue(val, unit))}</text>`;
      }
      angle += deg;
    });

    if (spec.donut && panel.centerLabel) {
      panelsSvg += `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${CHART_INK}">${escChartHtml(panel.centerLabel)}</text>`;
    }
  });

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="${escChartHtml(spec.title)}">
      ${panelsSvg}
    </svg>
  `;
}

export function renderPieChartModule(spec: PieChartSpec, opts?: ChartRenderOptions): string {
  const seen = new Map<string, string>();
  let idx = 0;
  for (const panel of spec.panels) {
    for (const slice of panel.slices) {
      if (!seen.has(slice.label)) {
        seen.set(slice.label, pickChartColor(idx++, slice.color));
      }
    }
  }
  const legend = Array.from(seen.entries()).map(([label, color]) => ({
    label,
    color,
    kind: 'box' as const,
  }));
  return wrapChartModuleHtml(renderPieChartSvg(spec), {
    title: spec.title,
    subtitle: spec.subtitle,
    legend,
    showHeader: opts?.showHeader,
    showLegend: opts?.showLegend,
    className: opts?.className,
  });
}
