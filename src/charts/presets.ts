import type {
  BarChartSpec,
  ComboChartSpec,
  LineChartSpec,
  PieChartSpec,
  StackedBarChartSpec,
  WritingChartSpec,
} from './types';

export const BATTERY_STORAGE_LINE_PRESET: LineChartSpec = {
  kind: 'line',
  id: 'battery-storage-line',
  title: 'Utility Renewables Paired with Grid Battery Storage (%)',
  subtitle: 'Four major power grids · Biennial trajectory, 2020–2026',
  unit: '%',
  yMin: 0,
  yMax: 85,
  xLabels: ['2020', '2022', '2024', '2026'],
  series: [
    { label: 'East Asia', values: [24, 38, 56, 74] },
    { label: 'North America', values: [21, 35, 54, 71] },
    { label: 'Western Europe', values: [18, 31, 49, 65] },
    { label: 'Southeast Asia', values: [9, 17, 31, 48] },
  ],
};

export const MUNICIPAL_RENEWABLES_BAR_PRESET: BarChartSpec = {
  kind: 'bar',
  id: 'municipal-renewables-bar',
  title: 'Municipal Electricity from Renewable Sources (%)',
  subtitle: 'Four European cities · 2015, 2020, and 2025',
  unit: '%',
  yMax: 100,
  categories: ['Copenhagen', 'Rotterdam', 'Vienna', 'Milan'],
  series: [
    { label: '2015', values: [48, 22, 35, 19] },
    { label: '2020', values: [67, 41, 49, 31] },
    { label: '2025', values: [84, 63, 68, 52] },
  ],
};

export const HOUSEHOLD_ELECTRICITY_PIE_PRESET: PieChartSpec = {
  kind: 'pie',
  id: 'household-electricity-pie',
  title: 'Household Electricity Demand by End Use (2005 vs. 2025)',
  subtitle: 'Share of total residential kilowatt-hours (%)',
  unit: '%',
  donut: true,
  panels: [
    {
      title: '2005',
      centerLabel: '2005',
      slices: [
        { label: 'Space Heating', value: 44 },
        { label: 'Appliances & Lighting', value: 23 },
        { label: 'Water Heating', value: 21 },
        { label: 'Cooling & HVAC', value: 9 },
        { label: 'EV & Home Battery', value: 3 },
      ],
    },
    {
      title: '2025',
      centerLabel: '2025',
      slices: [
        { label: 'Space Heating', value: 24 },
        { label: 'Appliances & Lighting', value: 19 },
        { label: 'Water Heating', value: 16 },
        { label: 'Cooling & HVAC', value: 17 },
        { label: 'EV & Home Battery', value: 24 },
      ],
    },
  ],
};

export const COMMUTER_MODE_LINE_PRESET: LineChartSpec = {
  kind: 'line',
  id: 'commuter-mode-line',
  title: 'Urban Commuter Mode Share Across Metro Corridors (2010–2025)',
  subtitle: 'Proportion of weekday morning trips (%)',
  unit: '%',
  yMin: 0,
  yMax: 65,
  xLabels: ['2010', '2015', '2020', '2025'],
  series: [
    { label: 'Private Petrol Car', values: [54, 46, 35, 24] },
    { label: 'Metro & Light Rail', values: [26, 31, 38, 43] },
    { label: 'Electric Bus', values: [12, 14, 17, 20] },
    { label: 'Cycling & Micro-Mobility', values: [8, 9, 10, 13] },
  ],
};

export const NATIONAL_POWER_MIX_STACKED_PRESET: StackedBarChartSpec = {
  kind: 'stacked-bar',
  id: 'national-power-mix-stacked',
  title: 'National Electricity Generation Mix by Source (2025)',
  subtitle: '100% stacked composition across four countries',
  unit: '%',
  yMax: 100,
  categories: ['Norway', 'Germany', 'Vietnam', 'Australia'],
  segments: [
    { label: 'Hydro & Wind', values: [92, 43, 34, 29] },
    { label: 'Solar PV', values: [2, 16, 14, 24] },
    { label: 'Nuclear & Bio', values: [4, 15, 3, 2] },
    { label: 'Fossil Thermal', values: [2, 26, 49, 45] },
  ],
};

export const UNIVERSITY_LIBRARY_COMBO_PRESET: ComboChartSpec = {
  kind: 'combo',
  id: 'university-library-combo',
  title: 'University Library Print Loans vs. Digital Database Share (2018–2025)',
  subtitle: 'Left axis: annual print loans (thousands) · Right axis: digital share (%)',
  categories: ['2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'],
  barSeries: {
    label: 'Print Book Loans (k)',
    unit: 'k',
    yMax: 160,
    values: [142, 128, 76, 68, 74, 65, 58, 49],
  },
  lineSeries: {
    label: 'Digital Access Share (%)',
    unit: '%',
    yMin: 0,
    yMax: 100,
    values: [32, 41, 78, 82, 80, 85, 89, 93],
  },
};

export const WRITING_CHART_PRESETS = {
  batteryStorageLine: BATTERY_STORAGE_LINE_PRESET,
  municipalRenewablesBar: MUNICIPAL_RENEWABLES_BAR_PRESET,
  householdElectricityPie: HOUSEHOLD_ELECTRICITY_PIE_PRESET,
  commuterModeLine: COMMUTER_MODE_LINE_PRESET,
  nationalPowerMixStacked: NATIONAL_POWER_MIX_STACKED_PRESET,
  universityLibraryCombo: UNIVERSITY_LIBRARY_COMBO_PRESET,
} as const satisfies Record<string, WritingChartSpec>;

export const WRITING_CHART_PRESET_LIST: WritingChartSpec[] = Object.values(WRITING_CHART_PRESETS);
