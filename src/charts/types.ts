export type ChartKind = 'bar' | 'line' | 'pie' | 'stacked-bar' | 'combo';

export interface ChartSeries {
  label: string;
  values: number[];
  color?: string;
  unit?: string;
}

export interface BarChartSpec {
  kind: 'bar';
  id?: string;
  title: string;
  subtitle?: string;
  unit?: string;
  yMax?: number;
  categories: string[];
  series: ChartSeries[];
}

export interface LineChartSpec {
  kind: 'line';
  id?: string;
  title: string;
  subtitle?: string;
  unit?: string;
  yMin?: number;
  yMax?: number;
  xLabels: string[];
  series: ChartSeries[];
  fillArea?: boolean;
}

export interface PieSliceSpec {
  label: string;
  value: number;
  color?: string;
}

export interface PiePanelSpec {
  title?: string;
  centerLabel?: string;
  slices: PieSliceSpec[];
}

export interface PieChartSpec {
  kind: 'pie';
  id?: string;
  title: string;
  subtitle?: string;
  unit?: string;
  donut?: boolean;
  panels: PiePanelSpec[];
}

export interface StackedBarChartSpec {
  kind: 'stacked-bar';
  id?: string;
  title: string;
  subtitle?: string;
  unit?: string;
  yMax?: number;
  categories: string[];
  segments: ChartSeries[];
}

export interface ComboChartSpec {
  kind: 'combo';
  id?: string;
  title: string;
  subtitle?: string;
  categories: string[];
  barSeries: {
    label: string;
    values: number[];
    unit?: string;
    yMax?: number;
    color?: string;
  };
  lineSeries: {
    label: string;
    values: number[];
    unit?: string;
    yMin?: number;
    yMax?: number;
    color?: string;
  };
}

export type WritingChartSpec =
  | BarChartSpec
  | LineChartSpec
  | PieChartSpec
  | StackedBarChartSpec
  | ComboChartSpec;

export interface ChartRenderOptions {
  showHeader?: boolean;
  showLegend?: boolean;
  className?: string;
}
