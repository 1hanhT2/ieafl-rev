import type { WritingChartSpec } from '../charts/types';
import type { WritingTableData } from '../workspaceData';

export interface WritingVisualBundle {
  charts?: WritingChartSpec[];
  tables?: WritingTableData[];
}

/**
 * Structured chart and table visuals for HSGQG Writing Part 2 report tasks.
 * Keyed by `${paperId}:${partNumber}` (e.g. `'hsgqg-2017-18:2'`).
 * All figures are taken verbatim from `src/data/transcribed/hsgqg-*.json`.
 */
export const HSGQG_WRITING_VISUALS: Record<string, WritingVisualBundle> = {
  'hsgqg-2017-18:2': {
    tables: [
      {
        title: 'Sales of Five Car Brands in Part of World Market (2012–2016)',
        headers: ['Year', 'Toyota', 'Mercedes', 'Kia', 'Ford', 'Rolls-Royce'],
        rows: [
          ['2012', '14,800', '15,800', '18,500', '19,600', '15,100'],
          ['2013', '14,000', '11,700', '23,700', '17,600', '10,500'],
          ['2014', '14,500', '15,300', '27,300', '15,600', '7,600'],
          ['2015', '14,500', '17,400', '29,600', '22,400', '6,700'],
          ['2016', '14,500', '18,500', '32,500', '26,100', '5,400'],
        ],
      },
    ],
  },

  'hsgqg-2018-19:2': {
    charts: [
      {
        kind: 'pie',
        id: 'hsgqg-2018-19-info-sources',
        title: 'Sources of Information Used Weekly in Fantasia',
        subtitle: 'Proportion of time spent by age group (%)',
        unit: '%',
        panels: [
          {
            title: 'Young',
            slices: [
              { label: 'Internet', value: 56 },
              { label: 'TV', value: 16 },
              { label: 'Others', value: 15 },
              { label: 'Printed newspaper/magazine', value: 13 },
            ],
          },
          {
            title: 'Middle-aged',
            slices: [
              { label: 'Internet', value: 40 },
              { label: 'Others', value: 24 },
              { label: 'Printed newspaper/magazine', value: 20 },
              { label: 'TV', value: 16 },
            ],
          },
          {
            title: 'Retired',
            slices: [
              { label: 'TV', value: 38 },
              { label: 'Printed newspaper/magazine', value: 27 },
              { label: 'Others', value: 19 },
              { label: 'Internet', value: 16 },
            ],
          },
        ],
      },
    ],
  },

  'hsgqg-2019-20:2': {
    tables: [
      {
        title: 'Average Income and Spending by Age Groups (Fantasia, 2016)',
        headers: ['Age', 'Income', 'Spending'],
        rows: [
          ['31–40', '$36,321', '$39,752'],
          ['41–50', '$41,585', '$38,667'],
          ['51–60', '$50,846', '$41,891'],
          ['61–70', '$35,850', '$40,745'],
        ],
      },
      {
        title: 'Changes in Expenses by Age Groups (%)',
        headers: ['Age', 'Accommodation', 'Transportation', 'Health Care', 'Food, Entertainment & Others'],
        rows: [
          ['31–40', '34.1%', '28.5%', '10.6%', '26.8%'],
          ['41–50', '30.4%', '30.6%', '14.4%', '24.6%'],
          ['51–60', '25.3%', '29.2%', '23.8%', '21.7%'],
          ['61–70', '21.3%', '24.6%', '35.8%', '18.3%'],
        ],
      },
    ],
  },

  'hsgqg-2020-21:2': {
    charts: [
      {
        kind: 'bar',
        id: 'hsgqg-2020-21-learning-modes',
        title: 'Modes of Learning by Regions (Fantasy, 2030)',
        subtitle: 'Approximate bar readings from the original exam scan (%)',
        unit: '%',
        yMax: 80,
        categories: ['Urban', 'Suburban', 'Rural', 'Mountainous'],
        series: [
          { label: 'Online', values: [70, 60, 40, 17] },
          { label: 'TV', values: [7, 10, 14, 17] },
          { label: 'Radio', values: [3, 6, 7, 12] },
          { label: 'Face-to-face', values: [20, 25, 43, 61] },
        ],
      },
    ],
    tables: [
      {
        title: 'Proportions of Students Taking Online Learning by Level (2030)',
        headers: ['Region', 'Primary', 'Lower-secondary', 'Upper-secondary', 'Tertiary'],
        rows: [
          ['Urban region', '38%', '42%', '63%', '81%'],
          ['Mountainous region', '13%', '15%', '22%', '37%'],
        ],
      },
    ],
  },

  'hsgqg-2021-22:2': {
    tables: [
      {
        title: 'Number of Upper Secondary School Leavers Enrolling in Different Colleges',
        headers: ['Academic years', 'Education', 'Medicine', 'Law', 'Information Technology', 'Finance and Banking'],
        rows: [
          ['2014–2015', '2,392', '2,566', '1,560', '2,631', '1,120'],
          ['2015–2016', '2,376', '2,454', '2,040', '2,690', '1,640'],
          ['2016–2017', '2,385', '2,330', '1,483', '2,702', '2,204'],
          ['2017–2018', '2,389', '2,202', '2,218', '2,810', '2,640'],
        ],
      },
    ],
  },

  'hsgqg-2022-23:2': {
    tables: [
      {
        title: 'Annual Incomes by Educational Level in Fantasy (Thousand USD)',
        headers: [
          'Year',
          'Doctoral Degree',
          'Master Degree',
          'Bachelor Degree',
          'Vocational College Diploma',
          'Upper Secondary School Diploma',
        ],
        rows: [
          ['2018', 60, 50, 40, 35, 18],
          ['2019', 59, 49, 38, 36, 22],
          ['2020', 58, 48, 36, 38, 16],
          ['2021', 61, 50, 35, 45, 20],
        ],
        note: 'Unit: thousand USD per year.',
      },
    ],
  },

  'hsgqg-2023-24:2': {
    tables: [
      {
        title: 'School Attendance Rates (2007 vs. 2012)',
        headers: ['School Type', '2007 (%)', '2012 (%)'],
        rows: [
          ['Primary schools', 91, 98],
          ['Lower secondary schools', 83, 95],
          ['Higher secondary schools', 75, 95],
          ['Vocational schools', 71, 88],
        ],
      },
    ],
    charts: [
      {
        kind: 'pie',
        id: 'hsgqg-2023-24-attendance-causes',
        title: 'Causes of Poor School Attendance (2007 vs. 2012)',
        unit: '%',
        panels: [
          {
            title: '2007',
            slices: [
              { label: 'Both parents working', value: 40 },
              { label: 'Lack of school discipline', value: 25 },
              { label: 'Peer pressure', value: 15 },
              { label: 'Bullying', value: 15 },
              { label: 'Upbringing', value: 5 },
            ],
          },
          {
            title: '2012',
            slices: [
              { label: 'Both parents working', value: 53 },
              { label: 'Peer pressure', value: 19 },
              { label: 'Lack of school discipline', value: 16 },
              { label: 'Bullying', value: 7 },
              { label: 'Upbringing', value: 5 },
            ],
          },
        ],
      },
    ],
  },
};
