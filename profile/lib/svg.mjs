// Shared pieces for every card: colours, text, the embedded font and the
// build / hold / clear animation loop.
import { readFile } from 'node:fs/promises';
import subsetFont from 'subset-font';

const FONT_DIR = new URL('../../node_modules/@fontsource/jetbrains-mono/files/', import.meta.url);

export const THEMES = {
  light: {
    name: 'light',
    card: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    text2: '#7A5E5A',
    sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    neutral: ['#D9C3BD', '#BBA19B'],
    shine: 0.6,
  },
  dark: {
    name: 'dark',
    card: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    text2: '#A98F8B',
    sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    neutral: ['#4A3533', '#6B5350'],
    shine: 0.5,
  },
};

// Strongest square colour: used for accents and highlighted text.
for (const t of Object.values(THEMES)) {
  t.accent = t.sq[4];
  // 7 shades for the avatar, weakest to strongest.
  t.ramp7 = ramp(t.sq[1], t.sq[4], 7, t.sq[3]);
}

function ramp(from, to, n, mid) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    out.push(t < 0.5 ? mix(from, mid, t * 2) : mix(mid, to, (t - 0.5) * 2));
  }
  return out;
}

export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const c = [16, 8, 0].map((s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// JetBrains Mono: every glyph is 0.6em wide.
export const tw = (str, size) => [...String(str)].length * size * 0.6;
export const r2 = (n) => Math.round(n * 100) / 100;

// How each animated thing looks while hidden and once built.
const TYPES = {
  pop: { hidden: 'opacity:0;transform:scale(.2)', shown: 'opacity:1;transform:scale(1)', origin: 'center', inDur: 0.35, ease: 'cubic-bezier(.2,.9,.3,1.3)' },
  fade: { hidden: 'opacity:0', shown: 'opacity:1', inDur: 0.5, ease: 'ease-out' },
  rise: { hidden: 'opacity:0;transform:translateY(14px)', shown: 'opacity:1;transform:translateY(0)', inDur: 0.45, ease: 'cubic-bezier(.2,.8,.3,1)' },
  drop: { hidden: 'opacity:0;transform:translateY(-70px)', shown: 'opacity:1;transform:translateY(0)', inDur: 0.45, ease: 'cubic-bezier(.3,1.4,.5,1)' },
  flip: { hidden: 'opacity:0;transform:scaleX(0)', shown: 'opacity:1;transform:scaleX(1)', origin: 'center', inDur: 0.45, ease: 'cubic-bezier(.2,.8,.3,1)' },
  grow: { hidden: 'transform:scaleY(0)', shown: 'transform:scaleY(1)', origin: '50% 0', inDur: 1, ease: 'linear' },
  lit: { hidden: 'opacity:0', shown: 'opacity:1', inDur: 0.25, ease: 'ease-out' },
  // A cover that slides away to reveal what is under it (typing effect).
  uncover: { hidden: 'transform:scaleX(1)', shown: 'transform:scaleX(0)', origin: '100% 50%', inDur: 0.9, ease: 'linear', base: 'transform:scaleX(0)' },
};

const fontCache = new Map();
function fontBuffer(weight) {
  if (!fontCache.has(weight)) {
    fontCache.set(weight, readFile(new URL(`jetbrains-mono-latin-${weight}-normal.woff2`, FONT_DIR)));
  }
  return fontCache.get(weight);
}

async function fontFace(weight, chars) {
  if (!chars.size) return '';
  const sub = await subsetFont(await fontBuffer(weight), [...chars].sort().join(''), { targetFormat: 'woff2' });
  return `@font-face{font-family:JBM;font-weight:${weight};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
}

export class Card {
  /**
   * period: seconds for one build, hold, clear loop.
   * clearAt: when the clear starts. ripple: how much of each delay carries over
   * into the clear, so it clears in the same order it was built.
   */
  constructor({ width, height, theme, title, desc, period = 12, clearAt, ripple = 0.15 }) {
    Object.assign(this, { width, height, title, desc, period, ripple });
    this.clearAt = clearAt ?? period - 1.8;
    this.th = THEMES[theme];
    this.parts = [];
    this.defs = [];
    this.css = [];
    this.chars = { 400: new Set(), 700: new Set() };
    this.anims = new Map();
  }

  add(...s) {
    this.parts.push(...s);
    return this;
  }

  text(str, x, y, { size = 16, weight = 400, fill = this.th.text, anchor, cls, opacity } = {}) {
    for (const ch of String(str)) this.chars[weight].add(ch);
    const a = [`x="${r2(x)}"`, `y="${r2(y)}"`, `font-size="${size}"`, `fill="${fill}"`];
    if (weight !== 400) a.push(`font-weight="${weight}"`);
    if (anchor) a.push(`text-anchor="${anchor}"`);
    if (cls) a.push(`class="${cls}"`);
    if (opacity != null) a.push(`opacity="${opacity}"`);
    return `<text ${a.join(' ')}>${esc(str)}</text>`;
  }

  // Returns a class name that runs `type` starting `delay` seconds into the loop.
  anim(type, delay, { inDur, ease } = {}) {
    const t = TYPES[type];
    if (!t) throw new Error(`Unknown animation ${type}`);
    const d = Math.round(Math.max(0, delay) * 20) / 20; // 0.05s buckets
    const i = inDur ?? t.inDur;
    const e = ease ?? t.ease;
    const key = `${type}|${d}|${i}|${e}`;
    if (!this.anims.has(key)) this.anims.set(key, { name: `a${this.anims.size.toString(36)}`, t, d, i, e });
    return this.anims.get(key).name;
  }

  pct(sec) {
    return `${r2(Math.max(0, Math.min(100, (sec / this.period) * 100)))}%`;
  }

  animCss() {
    const T = this.period;
    let css = '';
    for (const { name, t, d, i, e } of this.anims.values()) {
      const out = Math.min(this.clearAt + d * this.ripple, T - 0.45);
      if (d + i >= out) throw new Error(`Animation at ${d}s does not finish before the clear at ${out}s`);
      const start = [...new Set(['0%', this.pct(d)])].join(',');
      css += `@keyframes ${name}{${start}{${t.hidden};animation-timing-function:${e}}${this.pct(d + i)},${this.pct(out)}{${t.shown};animation-timing-function:ease-in}${this.pct(out + 0.3)},100%{${t.hidden}}}`;
      css += `.${name}{animation:${name} ${T}s infinite;${t.base ? t.base + ';' : ''}${t.origin ? `transform-box:fill-box;transform-origin:${t.origin}` : ''}}`;
    }
    return css;
  }

  // Small square mark and a lowercase title, top left of a card.
  heading(label, { x = 40, y = 58, size = 22 } = {}) {
    const { sq } = this.th;
    let s = '';
    [1, 2, 3, 4].forEach((lvl, k) => {
      s += `<rect x="${x + k * 9}" y="${y - 15}" width="7" height="7" rx="1.5" fill="${sq[lvl]}" class="${this.anim('pop', 0.05 + k * 0.06)}"/>`;
      s += `<rect x="${x + k * 9}" y="${y - 6}" width="7" height="7" rx="1.5" fill="${sq[4 - k]}" class="${this.anim('pop', 0.1 + k * 0.06)}"/>`;
    });
    s += `<g class="${this.anim('rise', 0.1)}">${this.text(label, x + 46, y, { size, weight: 700 })}</g>`;
    return s;
  }

  // Shown on cards that are still using sample numbers.
  sampleBadge(label = 'dados de exemplo') {
    const size = 14;
    const w = tw(label, size) + 24;
    const x = this.width - 32 - w;
    return `<g class="${this.anim('fade', 0.2)}"><rect x="${r2(x)}" y="34" width="${r2(w)}" height="28" rx="14" fill="none" stroke="${this.th.accent}" stroke-dasharray="4 3"/>${this.text(label, x + w / 2, 53, { size, fill: this.th.accent, anchor: 'middle' })}</g>`;
  }

  async render() {
    const fonts = (await Promise.all([400, 700].map((w) => fontFace(w, this.chars[w])))).join('');
    const style =
      fonts +
      'text{font-family:JBM,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}' +
      this.animCss() +
      this.css.join('') +
      '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';
    const { width: W, height: H, th } = this;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">` +
      `<title id="title">${esc(this.title)}</title><desc id="desc">${esc(this.desc)}</desc>` +
      `<style>${style}</style>` +
      (this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '') +
      `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" fill="${th.card}" stroke="${th.border}"/>` +
      this.parts.join('') +
      '</svg>\n'
    );
  }
}
