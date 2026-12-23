import type { WritingChartSpec } from '../charts/types';
import type { WritingTableData } from '../workspaceData';

export interface WritingVisualBundle {
  charts?: WritingChartSpec[];
  tables?: WritingTableData[];
  paperPages?: string[];
}

/**
 * Native chart and table visuals for non-HSGQG-transcribed Writing Task 1 /
 * Part 1–2 report prompts (Bình Phước, Lê Khiết, Cambridge IELTS 17 & 21).
 * Keyed by writing prompt ID (e.g. `'cam17-t2-w'`, `'hsg-bp24-w'`).
 */
export const WRITING_VISUALS: Record<string, WritingVisualBundle> = {
  'hsg-bp24-w': {
    charts: [
      {
        kind: 'bar',
        id: 'hsg-bp24-parental-time',
        title: 'Time Australian Mothers and Fathers Spent Helping Children (2013)',
        subtitle: 'Approximate bar readings from the original exam scan (%)',
        unit: '%',
        yMax: 100,
        categories: ['Dressing', 'Homework', 'Playing games', 'Preparing for beds'],
        series: [
          { label: 'Mother', values: [70, 60, 24, 46] },
          { label: 'Father', values: [20, 30, 70, 50] },
          { label: 'Both', values: [5, 9, 6, 2] },
        ],
      },
    ],
  },

  'dhbb24-30-w': {
    charts: [
      {
        kind: 'line',
        id: 'dhbb24-global-water-use',
        title: 'Global water use by sector (1900–2000)',
        subtitle: 'Approximate readings from the original exam scan (km³)',
        unit: ' km³',
        yMin: 0,
        yMax: 3000,
        xLabels: ['1900', '1910', '1920', '1930', '1940', '1950', '1960', '1970', '1980', '1990', '2000'],
        series: [
          {
            label: 'Agriculture',
            values: [500, 600, 750, 850, 1000, 1200, 1500, 1700, 2200, 2500, 3000],
          },
          {
            label: 'Industrial use',
            values: [100, 120, 150, 170, 200, 250, 350, 500, 750, 1000, 1400],
          },
          {
            label: 'Domestic use',
            values: [30, 40, 50, 60, 80, 100, 130, 180, 250, 350, 500],
          },
        ],
      },
    ],
    tables: [
      {
        title: 'Water consumption in Brazil and Congo in 2000',
        headers: ['Country', 'Population', 'Irrigated land', 'Water consumption per person'],
        rows: [
          ['Brazil', '176 million', '26,500 km²', '359 m³'],
          ['Democratic Republic of Congo', '5.2 million', '100 km²', '8 m³'],
        ],
      },
    ],
  },

  'cam17-t1-w': {
    paperPages: ['/papers/diagrams/cam17-t1-w.png'],
  },

  'cam17-t2-w': {
    tables: [
      {
        title: 'Police Budget 2017–2018 (in £m)',
        headers: ['Sources', '2017', '2018'],
        rows: [
          ['National Government', '175.5m', '177.8m'],
          ['Local Taxes', '91.2m', '102.3m'],
          ['Other sources (eg grants)', '38m', '38.5m'],
          ['Total', '304.7m', '318.6m'],
        ],
      },
    ],
    charts: [
      {
        kind: 'pie',
        id: 'cam17-t2-police-spending',
        title: 'How the money was spent',
        unit: '%',
        panels: [
          {
            title: '2017',
            slices: [
              { label: 'Salaries (officers and staff)', value: 75 },
              { label: 'Technology', value: 8 },
              { label: 'Buildings and transport', value: 17 },
            ],
          },
          {
            title: '2018',
            slices: [
              { label: 'Salaries (officers and staff)', value: 69 },
              { label: 'Technology', value: 14 },
              { label: 'Buildings and transport', value: 17 },
            ],
          },
        ],
      },
    ],
  },

  'cam17-t3-w': {
    charts: [
      {
        kind: 'bar',
        id: 'cam17-t3-weekly-spending',
        title: '1968 and 2018: average weekly spending by families',
        subtitle: 'Approximate bar readings from the original exam scan (% of weekly income)',
        unit: '%',
        yMax: 40,
        categories: [
          'Food',
          'Housing',
          'Fuel and power',
          'Clothing and footwear',
          'Household goods',
          'Personal goods',
          'Transport',
          'Leisure',
        ],
        series: [
          { label: '1968', values: [35, 10, 6, 10, 8, 8, 8, 9] },
          { label: '2018', values: [17, 19, 4, 5, 8, 4, 14, 22] },
        ],
      },
    ],
  },

  'cam17-t4-w': {
    charts: [
      {
        kind: 'line',
        id: 'cam17-t4-shop-closures-openings',
        title: 'Number of shop closures and openings 2011–2018',
        subtitle: 'Approximate readings from the original exam scan',
        yMin: 0,
        yMax: 9000,
        xLabels: ['2011', '2012', '2013', '2014', '2015', '2016', '2017', '2018'],
        series: [
          { label: 'Closures', values: [6400, 5900, 7200, 6500, 600, 5200, 5000, 5200] },
          { label: 'Openings', values: [8500, 3900, 5000, 6200, 4000, 4000, 4200, 3000] },
        ],
      },
    ],
  },

  'cam21-t1-w': {
    charts: [
      {
        kind: 'line',
        id: 'cam21-t1-us-jobs-by-sector',
        title: 'Number of jobs in four sectors of the economy in the US, 1960–2020',
        subtitle: 'Approximate readings from the original exam scan (jobs in millions)',
        unit: 'M',
        yMin: 0,
        yMax: 25,
        xLabels: ['1960', '1980', '2000', '2020'],
        series: [
          { label: 'Manufacturing', values: [15, 20, 17, 13] },
          { label: 'Retail', values: [6, 10, 15, 16] },
          { label: 'Agriculture', values: [6, 3, 3, 2] },
          { label: 'Healthcare', values: [2, 5, 11, 16] },
        ],
      },
    ],
  },

  'cam21-t2-w': {
    paperPages: ['/papers/diagrams/cam21-t2-w.png'],
  },

  'cam21-t3-w': {
    paperPages: ['/papers/diagrams/cam21-t3-w.png'],
  },

  'cam21-t4-w': {
    charts: [
      {
        kind: 'pie',
        id: 'cam21-t4-library-users',
        title: 'Categories of library users',
        unit: '%',
        panels: [
          {
            slices: [
              { label: 'Full-time undergraduate', value: 44 },
              { label: 'Full-time postgraduate', value: 25 },
              { label: 'Part-time postgraduate', value: 16 },
              { label: 'Distance learning (all courses)', value: 8 },
              { label: 'Academic staff', value: 7 },
            ],
          },
        ],
      },
    ],
    tables: [
      {
        title: 'Library user satisfaction (%)',
        headers: ['', 'Very satisfied', 'Fairly satisfied', 'Not satisfied'],
        rows: [
          ['Library opening hours', 65, 35, 0],
          ['Helpfulness of staff', 95, 5, 0],
          ['Availability of books', 50, 40, 10],
          ['Availability of journals', 45, 35, 20],
          ['Reliability of wi-fi', 48, 33, 19],
        ],
      },
    ],
  },
};
