// Draws every card twice (light and dark) into profile/cards/ and writes README.md.
// Edit profile/config.json, then run: npm run render
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { Card, esc, tw, r2 } from './lib/svg.mjs';
import { litCells, textCols } from './lib/pixelfont.mjs';
import { icon } from './lib/icons.mjs';
import { avatarGrid, N as AV } from './lib/avatar.mjs';
import { loadData, rng, streaks, MONTHS, fmtRange, fmtNum } from './lib/data.mjs';

const ROOT = new URL('../', import.meta.url);
const at = (p) => new URL(p, ROOT);
const CARDS_DIR = 'profile/cards/';
const FULL = 1280;
const HALF = 630;

const config = JSON.parse(await readFile(at('profile/config.json'), 'utf8'));
const data = await loadData(at('profile/data/github.json'), config);
const avatar = await avatarGrid(fileURLToPath(at(`profile/${config.avatar?.file ?? 'avatar.jpg'}`)), config.avatar ?? {});
const streak = streaks(data.calendar.weeks);
const plural = (n, one, many) => `${fmtNum(n)} ${n === 1 ? one : many}`;

// ---------- text helpers ----------

function fit(str, size, maxW) {
  if (tw(str, size) <= maxW) return str;
  const chars = [...str];
  while (chars.length && tw(chars.join('') + '…', size) > maxW) chars.pop();
  return chars.join('').trimEnd() + '…';
}

function wrap(str, size, maxW, maxLines) {
  const lines = [];
  let line = '';
  for (const word of str.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (tw(next, size) <= maxW) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = fit(kept[maxLines - 1] + ' ' + lines[maxLines], size, maxW - tw('…', size) + 0.1);
    return kept;
  }
  return lines;
}

const sq = (x, y, s, fill, cls, rx = 3) =>
  `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(s)}" height="${r2(s)}" rx="${rx}" fill="${fill}"${cls ? ` class="${cls}"` : ''}/>`;

// ---------- 1. header ----------

function header(theme) {
  const c = new Card({
    width: FULL,
    height: 420,
    theme,
    period: 14,
    clearAt: 12,
    ripple: 0.2,
    title: `${config.fullName}: ${config.role}`,
    desc: `${config.location}. ${config.languages}.`,
  });
  const { th } = c;

  // Photo (or the shield) as a 40x40 grid.
  const ax = 40;
  const ay = 40;
  const cell = 340 / AV;
  let face = '';
  for (const p of avatar.cells) {
    const lvl = p[theme];
    const dist = Math.hypot(p.i - AV / 2 + 0.5, p.j - AV / 2 + 0.5) / (AV / Math.SQRT2);
    face += sq(ax + p.i * cell, ay + p.j * cell, cell - 1.6, lvl == null ? th.sq[0] : th.ramp7[lvl], c.anim('pop', 0.05 + dist * 1.1), 1.6);
  }
  c.add(face);

  // The name: a random contribution graph whose squares light up to spell it.
  const name = config.headerName.toUpperCase();
  const cols = textCols(name) + 2;
  const rows = 9;
  const gx = 430;
  const gy = 44;
  const step = Math.min(22, Math.floor(810 / cols));
  const size = step - 3;
  if (step < 12) console.warn(`"${name}" é longo para o cabeçalho. Use um nome curto ou iniciais.`);
  const lit = new Set(litCells(name).map(([x, y]) => `${x + 1},${y + 1}`));
  const rand = rng(config.username);
  let graph = '';
  let glow = '';
  let clip = '';
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const r = rand();
      // Mostly empty and faint, so the lit name stands out.
      const level = r < 0.62 ? 0 : r < 0.92 ? 1 : 2;
      const px = gx + x * step;
      const py = gy + y * step;
      graph += sq(px, py, size, th.sq[level], c.anim('pop', 0.05 + x * 0.018 + rand() * 0.15));
      if (lit.has(`${x},${y}`)) {
        glow += sq(px, py, size, th.sq[4], c.anim('lit', 1.1 + x * 0.035));
        clip += sq(px, py, size, '#000');
      }
    }
  }
  const gw = cols * step - 3;
  const gh = rows * step - 3;
  c.defs.push(
    `<clipPath id="name">${clip}</clipPath>`,
    `<linearGradient id="shine" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${th.shine}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
  );
  // A soft light sweeps across the name once it is lit.
  const s0 = 1.15 + cols * 0.035 + 0.3;
  const s1 = s0 + 1.1;
  c.css.push(
    `.sweep{opacity:0;animation:sweep ${c.period}s linear infinite}` +
      `@keyframes sweep{0%,${c.pct(s0)}{opacity:0;transform:translateX(0)}${c.pct(s0 + 0.1)}{opacity:1}${c.pct(s1 - 0.1)}{opacity:1}${c.pct(s1)},100%{opacity:0;transform:translateX(${gw + 200}px)}}`,
  );
  c.add(graph, glow, `<g clip-path="url(#name)"><rect class="sweep" x="${gx - 180}" y="${gy}" width="150" height="${gh}" fill="url(#shine)"/></g>`);

  const ty = gy + gh + 56;
  const lines = [
    [config.fullName, { size: 34, weight: 700 }, 0],
    [config.role, { size: 20, fill: th.accent }, 40],
    [config.location, { size: 18, fill: th.text2 }, 76],
    [config.languages, { size: 18, fill: th.text2 }, 107],
  ];
  lines.forEach(([str, opts, dy], k) => {
    c.add(`<g class="${c.anim('rise', s0 - 0.2 + k * 0.15)}">${c.text(fit(str, opts.size, FULL - 40 - gx), gx, ty + dy, opts)}</g>`);
  });
  return c;
}

// ---------- 2. about: a git log ----------

function about(theme) {
  const { commits, prompt, next } = config.about;
  const n = commits.length;
  const y0 = 156;
  const step = 48;
  const last = y0 + (n - 1) * step;
  const c = new Card({
    width: FULL,
    height: last + (next ? 100 : 56),
    theme,
    period: 13,
    clearAt: 11.2,
    title: 'Sobre mim',
    desc: commits.map((k) => `${k.message} (${k.date})`).join('. ') + (next ? `. ${next.replace(/^#\s*/, '')}` : ''),
  });
  const { th } = c;
  c.add(c.heading('sobre'));
  c.add(`<g class="${c.anim('fade', 0.2)}">${c.text('$', 40, 104, { size: 18, weight: 700, fill: th.accent })}${c.text(prompt, 62, 104, { size: 18, fill: th.text2 })}</g>`);

  const t0 = 0.45;
  const dt = 0.3;
  if (n > 1) c.add(`<rect x="62" y="${y0 - 7}" width="3" height="${last - y0}" fill="${th.sq[2]}" class="${c.anim('grow', t0, { inDur: (n - 1) * dt })}"/>`);
  commits.forEach((k, i) => {
    const y = y0 + i * step;
    const d = t0 + i * dt;
    const hash = createHash('sha1').update(k.message + k.date).digest('hex').slice(0, 7);
    c.add(sq(57, y - 13, 13, i === 0 ? th.sq[4] : th.sq[3], c.anim('pop', d)));
    let x = 96;
    let line = c.text(hash, x, y, { size: 20, fill: th.accent });
    x += tw(`${hash} `, 20);
    if (i === 0) {
      line += c.text('(HEAD -> main)', x, y, { size: 20, weight: 700 });
      x += tw('(HEAD -> main) ', 20);
    }
    const dateW = tw(k.date, 18) + 24;
    line += c.text(fit(k.message, 20, FULL - 40 - dateW - x), x, y, { size: 20 });
    line += c.text(k.date, FULL - 40, y, { size: 18, fill: th.text2, anchor: 'end' });
    c.add(`<g class="${c.anim('rise', d)}">${line}</g>`);
  });
  if (next) c.add(`<g class="${c.anim('fade', t0 + n * dt + 0.1)}">${c.text(fit(next, 18, FULL - 80), 40, last + 62, { size: 18, fill: th.text2 })}</g>`);
  return c;
}

// ---------- 3. stack ----------

function stack(theme) {
  const items = config.stack.slice(0, 16);
  const perRow = 8;
  const gap = 16;
  const m = 48;
  const tile = (FULL - 2 * m - (perRow - 1) * gap) / perRow;
  const top = 92;
  const rowsN = Math.ceil(items.length / perRow);
  const c = new Card({
    width: FULL,
    height: top + rowsN * (tile + gap) - gap + 44,
    theme,
    title: 'Stack',
    desc: items.map((s) => s.name).join(', '),
  });
  const { th } = c;
  c.add(c.heading('stack'));
  items.forEach((it, k) => {
    const x = m + (k % perRow) * (tile + gap);
    const y = top + Math.floor(k / perRow) * (tile + gap);
    c.add(
      `<g class="${c.anim('flip', 0.3 + k * 0.11)}">` +
        `<rect x="${r2(x)}" y="${y}" width="${r2(tile)}" height="${r2(tile)}" rx="12" fill="${th.sq[0]}" stroke="${th.border}"/>` +
        icon(it.icon, r2(x + tile / 2 - 24), y + 26, 48, th.text) +
        c.text(fit(it.name, 16, tile - 12), x + tile / 2, y + tile - 22, { size: 16, anchor: 'middle' }) +
        '</g>',
    );
  });
  return c;
}

// ---------- 4. stats ----------

function statItems() {
  const s = data.stats;
  return [
    ['commits', s.commits],
    ['PRs', s.pullRequests],
    ['issues', s.issues],
    ['estrelas', s.stars],
    ['repos', s.repos],
  ];
}

function stats(theme) {
  const items = statItems();
  const c = new Card({
    width: HALF,
    height: 420,
    theme,
    title: 'Números do GitHub',
    desc: (data.sample ? 'Dados de exemplo. ' : '') + items.map(([k, v]) => `${k}: ${v}`).join(', '),
  });
  const { th } = c;
  c.add(c.heading('números'));
  if (data.sample) c.add(c.sampleBadge());

  const max = Math.max(1, ...items.map(([, v]) => v));
  const maxRows = 10;
  const b = 18;
  const g = 4;
  const base = 344;
  const slot = 110;
  const x0 = 40;
  let ground = '';
  for (let x = x0; x + 8 <= HALF - 40; x += 11) ground += sq(x, base + 8, 8, th.sq[0], c.anim('pop', 0.05 + (x - x0) * 0.002), 2);
  c.add(ground);

  items.forEach(([label, v], t) => {
    // Log scale, so 3 issues still show next to 300 commits.
    const rowsN = v > 0 ? Math.max(1, Math.round((maxRows * Math.log10(v + 1)) / Math.log10(max + 1))) : 0;
    const tx = x0 + t * slot + (slot - (3 * b + 2 * g)) / 2;
    for (let r = 0; r < rowsN; r++) {
      const y = base - (r + 1) * (b + g) + g;
      const lvl = r < rowsN * 0.34 ? 4 : r < rowsN * 0.67 ? 3 : 2;
      let row = '';
      for (let k = 0; k < 3; k++) row += sq(tx + k * (b + g), y, b, th.sq[lvl]);
      c.add(`<g class="${c.anim('drop', 0.3 + t * 0.15 + r * 0.09)}">${row}</g>`);
    }
    const topY = base - rowsN * (b + g) + g;
    const cx = x0 + t * slot + slot / 2;
    c.add(`<g class="${c.anim('rise', 0.45 + t * 0.15 + rowsN * 0.09)}">${c.text(fmtNum(v), cx, topY - 12, { size: 20, weight: 700, anchor: 'middle' })}</g>`);
    c.add(`<g class="${c.anim('fade', 0.2 + t * 0.1)}">${c.text(label, cx, base + 46, { size: 16, fill: th.text2, anchor: 'middle' })}</g>`);
  });
  return c;
}

// ---------- 5. languages ----------

function languageRows() {
  const langs = [...data.languages].sort((a, b) => b.size - a.size);
  const total = langs.reduce((s, l) => s + l.size, 0);
  const rows = langs.slice(0, 5).map((l) => ({ name: l.name, size: l.size }));
  const rest = langs.slice(5).reduce((s, l) => s + l.size, 0);
  if (rest > 0) rows.push({ name: 'outras', size: rest, other: true });
  // Largest remainder, so the squares always add up to exactly 100.
  const raw = rows.map((r) => (total ? (r.size / total) * 100 : 0));
  const count = raw.map(Math.floor);
  let left = total ? 100 - count.reduce((a, b) => a + b, 0) : 0;
  raw
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        count[i]++;
        left--;
      }
    });
  return rows.map((r, i) => ({ ...r, pct: raw[i], squares: count[i] }));
}

const pctLabel = (p) => `${p.toFixed(1).replace('.', ',')}%`;

function languages(theme) {
  const rows = languageRows();
  const c = new Card({
    width: HALF,
    height: 420,
    theme,
    title: 'Linguagens',
    desc: (data.sample ? 'Dados de exemplo. ' : '') + rows.map((r) => `${r.name} ${pctLabel(r.pct)}`).join(', '),
  });
  const { th } = c;
  c.add(c.heading('linguagens'));
  if (data.sample) c.add(c.sampleBadge());

  const palette = [th.sq[4], th.sq[3], th.sq[2], th.sq[1], th.neutral[1]];
  const colorOf = (i) => (rows[i].other ? th.neutral[0] : palette[i]);
  const owner = [];
  rows.forEach((r, i) => {
    for (let n = 0; n < r.squares; n++) owner.push(i);
  });
  let grid = '';
  for (let q = 0; q < 100; q++) {
    const i = owner[q];
    grid += sq(40 + (q % 10) * 27, 96 + Math.floor(q / 10) * 27, 22, i == null ? th.sq[0] : colorOf(i), c.anim('pop', 0.3 + q * 0.022), 4);
  }
  c.add(grid);
  if (!rows.length) c.add(c.text('sem dados ainda', 340, 130, { size: 15, fill: th.text2 }));
  rows.forEach((r, i) => {
    const y = 124 + i * 36;
    c.add(
      `<g class="${c.anim('rise', 0.4 + i * 0.15)}">` +
        sq(340, y - 14, 16, colorOf(i), null, 3) +
        c.text(fit(r.name, 16, 150), 368, y, { size: 16 }) +
        c.text(pctLabel(r.pct), HALF - 40, y, { size: 16, weight: 700, anchor: 'end' }) +
        '</g>',
    );
  });
  return c;
}

// ---------- 6. streak ----------

function streakCard(theme) {
  const { weeks } = data.calendar;
  const { longest, current, total } = streak;
  const c = new Card({
    width: FULL,
    height: 400,
    theme,
    period: 15,
    clearAt: 12.6,
    title: 'Contribuições e sequência',
    desc:
      (data.sample ? 'Dados de exemplo. ' : '') +
      `${plural(total, 'contribuição', 'contribuições')} no último ano. Sequência atual: ${plural(current.len, 'dia', 'dias')}. Maior sequência: ${plural(longest.len, 'dia', 'dias')} (${fmtRange(longest.start, longest.end)}).`,
  });
  const { th } = c;
  c.add(c.heading('sequência'));
  if (data.sample) c.add(c.sampleBadge());

  const st = 20;
  const s = 16;
  const x0 = 120;
  const y0 = 120;
  const pos = new Map();
  const wd = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

  // Month and weekday labels.
  let lastLabel = -10;
  weeks.forEach((w, wi) => {
    const first = w.find((d) => d.date.endsWith('-01'));
    if (first && wi > 0 && wi - lastLabel >= 3) {
      c.add(c.text(MONTHS[Number(first.date.slice(5, 7)) - 1], x0 + wi * st, y0 - 12, { size: 13, fill: th.text2 }));
      lastLabel = wi;
    }
  });
  [
    ['seg', 1],
    ['qua', 3],
    ['sex', 5],
  ].forEach(([l, r]) => c.add(c.text(l, x0 - 10, y0 + r * st + 12, { size: 12, fill: th.text2, anchor: 'end' })));

  let graph = '';
  weeks.forEach((w, wi) => {
    for (const d of w) {
      const x = x0 + wi * st;
      const y = y0 + wd(d.date) * st;
      pos.set(d.date, [x, y]);
      graph += sq(x, y, s, th.sq[d.level], c.anim('pop', 0.15 + wi * 0.02 + wd(d.date) * 0.012));
    }
  });
  c.add(graph);

  // The longest streak lights up one day at a time.
  if (longest.len) {
    const days = streak.days.filter((d) => d.date >= longest.start && d.date <= longest.end);
    const stepT = Math.min(0.15, 2.4 / days.length);
    let lights = '';
    days.forEach((d, i) => {
      const [x, y] = pos.get(d.date);
      lights += `<rect x="${x + 0.75}" y="${y + 0.75}" width="${s - 1.5}" height="${s - 1.5}" rx="3" fill="${th.sq[4]}" stroke="${th.text}" stroke-width="1.5" class="${c.anim('lit', 1.6 + i * stepT)}"/>`;
    });
    c.add(lights);
  }

  // Legend: less -> more.
  const gEnd = x0 + weeks.length * st - 4;
  let legend = c.text('mais', gEnd, y0 + 7 * st + 26, { size: 13, fill: th.text2, anchor: 'end' });
  const lx = gEnd - tw('mais ', 13) - 5 * 16;
  for (let k = 0; k < 5; k++) legend += sq(lx + k * 16, y0 + 7 * st + 14, 12, th.sq[k], null, 2);
  legend += c.text('menos', lx - 8, y0 + 7 * st + 26, { size: 13, fill: th.text2, anchor: 'end' });
  c.add(`<g class="${c.anim('fade', 1.2)}">${legend}</g>`);

  // Three numbers along the bottom.
  const blocks = [
    [fmtNum(total), 'contribuições no último ano', `${fmtRange(streak.days[0]?.date, streak.days.at(-1)?.date)}`],
    [plural(current.len, 'dia', 'dias'), 'sequência atual', current.len ? fmtRange(current.start, current.end) : 'comece hoje'],
    [plural(longest.len, 'dia', 'dias'), 'maior sequência', fmtRange(longest.start, longest.end)],
  ];
  blocks.forEach(([big, label, sub], k) => {
    const x = x0 + k * 352;
    c.add(
      `<g class="${c.anim('rise', 0.5 + k * 0.15)}">` +
        c.text(big, x, 322, { size: 32, weight: 700, fill: k === 2 ? th.accent : th.text }) +
        c.text(label, x, 349, { size: 16, fill: th.text2 }) +
        c.text(sub, x, 372, { size: 15, fill: th.text2 }) +
        '</g>',
    );
  });
  return c;
}

// ---------- 7. certifications ----------

function certs(theme) {
  const groups = config.certifications ?? [];
  const pillH = 34;
  const size = 16;
  const left = 280;
  const right = FULL - 40;
  const layout = [];
  let y = 98;
  for (const g of groups) {
    let x = left;
    const pills = [];
    for (const item of g.items) {
      const label = fit(item, size, right - left - 46);
      const w = tw(label, size) + 46;
      if (x + w > right) {
        x = left;
        y += pillH + 12;
      }
      pills.push({ label, x, y, w });
      x += w + 12;
    }
    layout.push({ group: g.group, y0: pills[0]?.y ?? y, pills });
    y += pillH + 24;
  }
  const c = new Card({
    width: FULL,
    height: y + 12,
    theme,
    title: 'Certificações',
    desc: groups.map((g) => `${g.group}: ${g.items.join(', ')}`).join('. '),
  });
  const { th } = c;
  c.add(c.heading('certificações'));
  let n = 0;
  layout.forEach((g, gi) => {
    c.add(`<g class="${c.anim('rise', 0.25 + gi * 0.12)}">${c.text(fit(g.group, 15, left - 52), 40, g.y0 + 22, { size: 15, fill: th.text2 })}</g>`);
    for (const p of g.pills) {
      c.add(
        `<g class="${c.anim('pop', 0.35 + n++ * 0.07)}">` +
          `<rect x="${r2(p.x)}" y="${p.y}" width="${r2(p.w)}" height="${pillH}" rx="8" fill="${th.sq[0]}" stroke="${th.border}"/>` +
          sq(p.x + 14, p.y + 13, 8, th.sq[4], null, 2) +
          c.text(p.label, p.x + 32, p.y + 23, { size }) +
          '</g>',
      );
    }
  });
  return c;
}

// ---------- 8. projects ----------

function projectsHeading(theme) {
  const c = new Card({ width: FULL, height: 120, theme, title: 'Projetos', desc: 'Repositórios em destaque. Clique em um card para abrir.' });
  const { th } = c;
  c.add(c.heading('projetos'));
  c.add(`<g class="${c.anim('fade', 0.3)}">${c.text('repositórios em destaque · clique em um card para abrir', 86, 92, { size: 15, fill: th.text2 })}</g>`);
  const rand = rng(`${config.username}:projects`);
  let deco = '';
  for (let x = 0; x < 26; x++) {
    for (let y = 0; y < 3; y++) {
      const r = rand();
      deco += sq(FULL - 40 - 26 * 16 + x * 16 + 3, 36 + y * 16, 13, th.sq[r < 0.4 ? 0 : r < 0.7 ? 1 : r < 0.9 ? 2 : 3], c.anim('pop', 0.2 + x * 0.04 + y * 0.03), 2);
    }
  }
  c.add(deco);
  return c;
}

function project(p, k) {
  return (theme) => {
    const c = new Card({ width: HALF, height: 210, theme, title: p.name, desc: `${p.description} Linguagem: ${p.language}. ${p.tags.join(', ')}.` });
    const { th } = c;
    c.add(`<g class="${c.anim('pop', 0.1)}">${icon('custom:repo', 40, 36, 24, th.accent)}</g>`);
    // Long repo names get a smaller font before they get cut.
    const nameW = HALF - 76 - 40 - 76;
    const nameSize = Math.max(17, Math.min(22, Math.floor(nameW / ([...p.name].length * 0.6))));
    c.add(`<g class="${c.anim('rise', 0.15)}">${c.text(fit(p.name, nameSize, nameW), 76, 56, { size: nameSize, weight: 700, fill: th.accent })}</g>`);
    for (let i = 0; i < 4; i++) c.add(sq(HALF - 40 - (4 - i) * 15 + 3, 40, 12, th.sq[i + 1], c.anim('pop', 0.2 + i * 0.08 + k * 0.05), 2));
    wrap(p.description, 17, HALF - 80, 3).forEach((line, i) => {
      c.add(`<g class="${c.anim('rise', 0.3 + i * 0.1)}">${c.text(line, 40, 97 + i * 24, { size: 17 })}</g>`);
    });
    let x = 40;
    let foot = sq(x, 168, 12, th.sq[3], null, 2) + c.text(p.language, x + 20, 179, { size: 14, fill: th.text2 });
    c.add(`<g class="${c.anim('fade', 0.7)}">${foot}</g>`);
    x += 20 + tw(p.language, 14) + 18;
    p.tags.forEach((tag, i) => {
      const w = tw(tag, 13) + 20;
      if (x + w > HALF - 40) return;
      c.add(
        `<g class="${c.anim('pop', 0.8 + i * 0.1)}"><rect x="${r2(x)}" y="160" width="${r2(w)}" height="26" rx="6" fill="${th.sq[0]}" stroke="${th.border}"/>` +
          c.text(tag, x + 10, 178, { size: 13, fill: th.text2 }) +
          '</g>',
      );
      x += w + 8;
    });
    return c;
  };
}

// ---------- 9. links ----------

function link(l, k) {
  return (theme) => {
    const c = new Card({ width: 300, height: 90, theme, title: l.label, desc: `${l.label}: ${l.url.replace(/^mailto:/, '')}` });
    const { th } = c;
    c.add(`<g class="${c.anim('pop', 0.2 + k * 0.1)}">${icon(l.icon, 28, 29, 32, th.text)}</g>`);
    c.add(`<g class="${c.anim('rise', 0.3 + k * 0.1)}">${c.text(fit(l.label, 22, 140), 78, 53, { size: 22, weight: 700 })}</g>`);
    for (let i = 0; i < 3; i++) c.add(sq(300 - 28 - (3 - i) * 13 + 3, 40, 10, th.sq[i + 2], c.anim('pop', 0.45 + k * 0.1 + i * 0.08), 2));
    return c;
  };
}

// ---------- 10. footer ----------

function footer(theme) {
  const c = new Card({ width: FULL, height: 176, theme, title: 'git push origin main', desc: 'git push origin main. Everything up-to-date.' });
  const { th } = c;
  const cmd = 'git push origin main';
  c.add(c.text('$', 40, 60, { size: 20, weight: 700, fill: th.accent }));
  c.add(c.text(cmd, 64, 60, { size: 20 }));
  // A cover that slides off the command, one letter at a time.
  c.add(`<rect x="62" y="36" width="${r2(tw(cmd, 20) + 6)}" height="32" fill="${th.card}" class="${c.anim('uncover', 0.3, { inDur: 1, ease: `steps(${cmd.length})` })}"/>`);
  c.add(`<g class="${c.anim('fade', 1.4)}">${c.text('Writing objects:', 40, 106, { size: 18, fill: th.text2 })}</g>`);
  const n = 32;
  let bar = '';
  for (let i = 0; i < n; i++) bar += sq(232 + i * 18, 92, 14, th.sq[1 + Math.min(3, Math.floor((i / n) * 4))], c.anim('pop', 1.5 + i * 0.045), 2);
  c.add(bar);
  c.add(`<g class="${c.anim('fade', 1.5 + n * 0.045 + 0.1)}">${c.text(`100% (${n}/${n}), done.`, 232 + n * 18 + 12, 106, { size: 18, fill: th.text2 })}</g>`);
  c.add(`<g class="${c.anim('rise', 1.5 + n * 0.045 + 0.4)}">${c.text('Everything up-to-date', 40, 146, { size: 20, weight: 700, fill: th.accent })}</g>`);
  return c;
}

// ---------- write everything ----------

const lang = languageRows();
const st = data.stats;
const sampleNote = data.sample ? ' (dados de exemplo)' : '';
const cards = [
  { name: 'header', build: header, width: '100%', alt: `${config.fullName}: ${config.role}. ${config.location}.` },
  { name: 'about', build: about, width: '100%', alt: `Sobre mim, em forma de git log: ${config.about.commits.map((k) => `${k.message} (${k.date})`).join('; ')}.` },
  { name: 'stack', build: stack, width: '100%', alt: `Stack: ${config.stack.map((s) => s.name).join(', ')}.` },
  {
    name: 'stats',
    build: stats,
    width: '49%',
    pair: 'numbers',
    alt: `Números do GitHub${sampleNote}: ${st.commits} commits, ${st.pullRequests} PRs, ${st.issues} issues, ${st.stars} estrelas, ${st.repos} repositórios.`,
  },
  { name: 'languages', build: languages, width: '49%', pair: 'numbers', alt: `Linguagens${sampleNote}: ${lang.length ? lang.map((r) => `${r.name} ${pctLabel(r.pct)}`).join(', ') : 'sem dados ainda'}.` },
  {
    name: 'streak',
    build: streakCard,
    width: '100%',
    alt: `Contribuições${sampleNote}: ${fmtNum(streak.total)} no último ano, sequência atual de ${plural(streak.current.len, 'dia', 'dias')}, maior sequência de ${plural(streak.longest.len, 'dia', 'dias')}.`,
  },
  { name: 'certifications', build: certs, width: '100%', alt: `Certificações: ${(config.certifications ?? []).flatMap((g) => g.items).join(', ')}.` },
  { name: 'projects', build: projectsHeading, width: '100%', alt: 'Projetos em destaque.' },
  ...config.projects.slice(0, 4).map((p, k) => ({ name: `project-${k + 1}`, build: project(p, k), width: '49%', pair: 'projects', href: p.url, alt: `${p.name}: ${p.description}` })),
  ...config.links.slice(0, 4).map((l, k) => ({ name: `link-${k + 1}`, build: link(l, k), width: '23%', pair: 'links', href: l.url, alt: l.label })),
  { name: 'footer', build: footer, width: '100%', alt: 'git push origin main: Everything up-to-date.' },
];

await mkdir(at(CARDS_DIR), { recursive: true });
const written = new Set();
let bytes = 0;
for (const card of cards) {
  for (const theme of ['light', 'dark']) {
    const svg = await card.build(theme).render();
    const file = `${card.name}-${theme}.svg`;
    try {
      await sharp(Buffer.from(svg)).metadata(); // fails on any broken SVG
    } catch (err) {
      throw new Error(`${file} não é um SVG válido: ${err.message}`);
    }
    await writeFile(at(CARDS_DIR + file), svg);
    written.add(file);
    bytes += svg.length;
  }
}
// Remove cards that are no longer used (e.g. after removing a project).
for (const f of await readdir(at(CARDS_DIR))) if (f.endsWith('.svg') && !written.has(f)) await rm(at(CARDS_DIR + f));

const picture = (c) => {
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="${CARDS_DIR}${c.name}-dark.svg"><img src="${CARDS_DIR}${c.name}-light.svg" width="${c.width}" alt="${esc(c.alt)}"></picture>`;
  return c.href ? `<a href="${esc(c.href)}">${img}</a>` : img;
};
const blocks = [];
for (let i = 0; i < cards.length; i++) {
  const c = cards[i];
  if (c.pair) {
    const group = [];
    while (cards[i]?.pair === c.pair) group.push(cards[i++]);
    i--;
    blocks.push(`<p align="center">\n${group.map(picture).join('\n')}\n</p>`);
  } else blocks.push(`<p align="center">\n${picture(c)}\n</p>`);
}
const readme = `<!-- Gerado por profile/render.mjs. Para mudar algo, edite profile/config.json e rode npm run render. -->\n\n${blocks.join('\n\n')}\n`;
await writeFile(at('README.md'), readme);

console.log(`${written.size} cards (${(bytes / 1024).toFixed(0)} KB) em ${CARDS_DIR} e README.md escritos${data.sample ? ' com dados de exemplo' : ''}.`);
