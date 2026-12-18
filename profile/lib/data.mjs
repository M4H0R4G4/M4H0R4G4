// Loads the numbers fetched from GitHub, or sample numbers if there are none yet.
import { readFile } from 'node:fs/promises';

export async function loadData(file, config) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    return { ...data, sample: false };
  } catch {
    console.warn('Ainda sem profile/data/github.json: usando dados de exemplo (os cards avisam isso).');
    return sampleData(config);
  }
}

// Small seeded random generator, so the sample and the header graph never change between runs.
export function rng(seed) {
  let h = 1779033703;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (d) => d.toISOString().slice(0, 10);

function sampleData(config) {
  const rand = rng(config.username + ':sample');
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  // GitHub's graph: 53 columns, each a week starting on Sunday.
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - today.getUTCDay());
  const weeks = [];
  let total = 0;
  for (let d = new Date(start); d <= today; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() === 0) weeks.push([]);
    const busy = rand() < 0.55;
    const count = busy ? 1 + Math.floor(rand() * rand() * 12) : 0;
    total += count;
    weeks.at(-1).push({ date: iso(d), count, level: levelOf(count) });
  }
  return {
    sample: true,
    login: config.username,
    stats: { commits: 248, pullRequests: 16, issues: 9, stars: 12, repos: 14, followers: 8 },
    languages: [
      { name: 'Python', size: 640 },
      { name: 'HTML', size: 210 },
      { name: 'Shell', size: 70 },
      { name: 'CSS', size: 50 },
      { name: 'JavaScript', size: 30 },
    ],
    calendar: { total, weeks },
  };
}

const levelOf = (n) => (n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 9 ? 3 : 4);

export function streaks(weeks) {
  const days = weeks.flat();
  let longest = { len: 0, start: null, end: null };
  let run = 0;
  let runStart = null;
  for (const d of days) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run++;
      if (run > longest.len) longest = { len: run, start: runStart, end: d.date };
    } else run = 0;
  }
  // Today not done yet does not break the current streak.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  const current = { len: 0, start: null, end: days[i]?.date ?? null };
  while (i >= 0 && days[i].count > 0) {
    current.len++;
    current.start = days[i].date;
    i--;
  }
  if (!current.len) current.end = null;
  const total = days.reduce((s, d) => s + d.count, 0);
  return { longest, current, total, days };
}

export const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// "2026-03-12" -> "12 mar"
export function fmtDay(date, withYear = false) {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}

export function fmtRange(start, end) {
  if (!start) return 'sem dias seguidos ainda';
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return start === end ? fmtDay(start, true) : `${fmtDay(start, !sameYear)} – ${fmtDay(end, true)}`;
}

// 1234 -> "1.234"
export const fmtNum = (n) => n.toLocaleString('pt-BR');
