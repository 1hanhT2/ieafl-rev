import { dateKey } from './examCalendar';
import { computeExamForecast, type ExamForecast } from './examScoring';

function renderProgressChart(kind: 'baseline' | 'activity', label: string, plot: string) {
  const id = `ws-progress-${kind}`;
  const width = kind === 'baseline' ? 260 : 350;
  const fadeWidth = kind === 'baseline' ? 260 : 190;

  return `
    <svg class="ws-progress-chart ws-progress-chart-${kind}" viewBox="0 0 ${width} 120"
      preserveAspectRatio="${kind === 'baseline' ? 'none' : 'xMidYMid meet'}" role="img" aria-labelledby="${id}-title">
      <title id="${id}-title">${label}</title>
      <defs>
        <filter id="${id}-blur" x="-15%" y="-35%" width="135%" height="170%">
          <feGaussianBlur stdDeviation="3"/>
        </filter>
        <linearGradient id="${id}-soft-edge" gradientUnits="userSpaceOnUse" x1="0" x2="${fadeWidth}">
          <stop offset="0" stop-color="white" stop-opacity=".24"/>
          <stop offset=".27" stop-color="white" stop-opacity=".66"/>
          <stop offset=".52" stop-color="white" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="${id}-clear-edge" gradientUnits="userSpaceOnUse" x1="0" x2="${fadeWidth}">
          <stop offset=".25" stop-color="white" stop-opacity="0"/>
          <stop offset=".49" stop-color="white"/>
        </linearGradient>
        <mask id="${id}-soft-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="120">
          <rect width="${width}" height="120" fill="url(#${id}-soft-edge)"/>
        </mask>
        <mask id="${id}-clear-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="120">
          <rect width="${width}" height="120" fill="url(#${id}-clear-edge)"/>
        </mask>
        <g id="${id}-plot">${plot}</g>
      </defs>
      <g mask="url(#${id}-soft-mask)"><use href="#${id}-plot" filter="url(#${id}-blur)"/></g>
      <use href="#${id}-plot" mask="url(#${id}-clear-mask)"/>
    </svg>`;
}

export function renderBaselineChart(forecast: ExamForecast) {
  const { config, currentScore, examAttempts } = forecast;
  const scores: number[] = [];

  if (currentScore !== null) {
    const attempts = examAttempts.map(({ attempt }) => attempt)
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
    // Use the same cumulative baseline as the headline for up to eight recent snapshots.
    for (let count = Math.max(1, attempts.length - 7); count < attempts.length; count++) {
      const score = computeExamForecast(forecast.examId, attempts.slice(0, count), null).currentScore;
      if (score !== null) scores.push(score);
    }
    scores.push(currentScore);
  }

  const y = (score: number) => {
    const ratio = (score - config.min) / (config.max - config.min);
    return (100 - 74 * Math.max(0, Math.min(1, ratio))).toFixed(1);
  };
  const line = scores.map((score, i) =>
    `${(i * 248 / Math.max(1, scores.length - 1)).toFixed(1)} ${y(score)}`
  ).join(' ');
  const label = currentScore === null ? 'No baseline history yet'
    : scores.length === 1 ? `Baseline: ${config.formatScore(currentScore)}`
      : `Recent baseline history: ${scores.map(config.formatScore).join(', ')}`;

  return renderProgressChart('baseline', label, `
    <path class="ws-progress-chart-grid" d="M0 26H248 M0 63H248 M0 100H248"/>
    ${scores.length > 1 ? `
      <path class="ws-progress-chart-area" d="M${line}V100H0Z"/>
      <path class="ws-progress-chart-line" d="M${line}"/>` : ''}
    ${currentScore === null ? '' : `<circle class="ws-progress-chart-point" cx="248" cy="${y(currentScore)}" r="4"/>`}`);
}

export function renderAttemptHeatmap(attempts: ExamForecast['examAttempts'], now = new Date()) {
  const weeks = 25;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(today);
  const weekday = (today.getDay() + 6) % 7;
  start.setDate(today.getDate() - (weeks - 1) * 7 - weekday);
  const counts = new Map<string, number>();

  for (const { attempt } of attempts) {
    const date = new Date(attempt.createdAtMs);
    if (date >= start && date <= now) {
      const key = dateKey(date);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const date = new Date(start);
  const cells: string[] = [];
  for (let i = 0; date <= today; i++) {
    const count = counts.get(dateKey(date)) ?? 0;
    cells.push(`<rect class="ws-progress-day" data-level="${Math.min(count, 4)}" x="${Math.floor(i / 7) * 14}"
      y="${13 + (i % 7) * 14}" width="11" height="11" rx="1.5"/>`);
    date.setDate(date.getDate() + 1);
  }

  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const label = `Daily activity over ${weeks} calendar weeks: ${total} ${total === 1 ? 'attempt' : 'attempts'} on ${counts.size} ${counts.size === 1 ? 'day' : 'days'}`;
  return renderProgressChart('activity', label, cells.join(''));
}
