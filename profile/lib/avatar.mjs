// Turns profile/avatar.jpg into a 40x40 grid of shades.
// Each cell gets a strength from 0 (weakest) to 6 (strongest) per theme,
// or null for the plain background, which is drawn as an empty square.
import { existsSync } from 'node:fs';
import sharp from 'sharp';

export const N = 40;

export async function avatarGrid(file, opts = {}) {
  if (!file || !existsSync(file)) {
    console.warn(`Sem foto em ${file}: desenhando um escudo de pixels. Coloque profile/avatar.jpg para usar seu rosto.`);
    return { kind: 'shield', cells: shield() };
  }
  // Apply the EXIF rotation first so the crop works on what you see.
  let img = sharp(await sharp(file).rotate().toBuffer());
  const { width: W, height: H } = await img.metadata();
  if (opts.crop) {
    // crop: { left, top, size } as fractions of the photo, e.g. { "left": 0.2, "top": 0.05, "size": 0.6 }
    const side = Math.round(Math.min(W, H) * opts.crop.size);
    const left = Math.min(W - side, Math.max(0, Math.round(W * opts.crop.left)));
    const top = Math.min(H - side, Math.max(0, Math.round(H * opts.crop.top)));
    img = img.extract({ left, top, width: side, height: side });
  }
  const { data } = await img
    .resize(N, N, { fit: 'cover', position: opts.crop ? 'centre' : sharp.strategy.attention })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgb = (k) => [data[k * 3], data[k * 3 + 1], data[k * 3 + 2]].map((v) => v / 255);
  const px = [];
  for (let k = 0; k < N * N; k++) {
    const [r, g, b] = rgb(k);
    px.push({ rgb: [r, g, b], lum: 0.2126 * r + 0.7152 * g + 0.0722 * b, sat: Math.max(r, g, b) - Math.min(r, g, b), bg: false });
  }

  // Background: take the usual colour along the photo's edge and flood fill
  // inwards through everything close to it. A plain backdrop of any colour
  // becomes empty squares, and light spots inside the face are kept.
  const onEdge = (k) => k % N === 0 || k % N === N - 1 || k < N || k >= N * (N - 1);
  const edge = px.filter((_, k) => onEdge(k));
  const med = [0, 1, 2].map((c) => edge.map((p) => p.rgb[c]).sort((a, b) => a - b)[edge.length >> 1]);
  const dist = (p) => Math.hypot(p.rgb[0] - med[0], p.rgb[1] - med[1], p.rgb[2] - med[2]);
  const tol = opts.backgroundTolerance ?? 0.12;
  if (edge.filter((p) => dist(p) < tol).length > edge.length * 0.4) {
    const queue = [];
    px.forEach((p, k) => onEdge(k) && dist(p) < tol && queue.push(k));
    for (const k of queue) px[k].bg = true;
    while (queue.length) {
      const k = queue.pop();
      const i = k % N;
      for (const n of [i > 0 && k - 1, i < N - 1 && k + 1, k - N, k + N]) {
        if (n === false || n < 0 || n >= N * N || px[n].bg || dist(px[n]) >= tol) continue;
        px[n].bg = true;
        queue.push(n);
      }
    }
  } else {
    // Busy edge: fall back to treating near white as background.
    const bgLum = opts.background ?? 0.86;
    for (const p of px) p.bg = p.lum > bgLum && p.sat < 0.18;
  }

  // Shade by brightness, stretched so the darkest and lightest parts of the
  // figure use the full range of 7 shades.
  const lums = px.filter((p) => !p.bg).map((p) => p.lum).sort((a, b) => a - b);
  const lo = lums[Math.floor(lums.length * 0.02)] ?? 0;
  const hi = lums[Math.floor(lums.length * 0.98)] ?? 1;
  const cells = px.map((p, k) => {
    const i = k % N;
    const j = Math.floor(k / N);
    if (p.bg) return { i, j, light: null, dark: null };
    const level = Math.max(0, Math.min(6, Math.floor(((p.lum - lo) / Math.max(0.01, hi - lo)) * 7))); // 0 darkest .. 6 lightest
    // Light mode: dark hair and eyes get the strongest red.
    // Dark mode: flipped, so light skin glows and the face still reads.
    // flipInDark: false keeps dark = strong in both, better for dark silhouettes.
    return { i, j, light: 6 - level, dark: opts.flipInDark === false ? 6 - level : level };
  });
  return { kind: 'photo', cells };
}

// Fallback when there is no photo: a shield with a keyhole.
function shield() {
  const inside = (i, j) => {
    if (i < 0 || j < 0 || i >= N || j >= N) return false;
    const u = (i + 0.5) / N;
    const v = (j + 0.5) / N;
    const x = Math.abs(u - 0.5);
    if (v < 0.09 || v > 0.94) return false;
    const half = v <= 0.5 ? 0.38 : 0.38 * Math.pow(1 - (v - 0.5) / 0.44, 0.7);
    return x <= half;
  };
  // Distance in cells to the nearest outside cell.
  const depth = (i, j) => {
    for (let r = 1; r < 6; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) === r && !inside(i + di, j + dj)) return r;
        }
      }
    }
    return 6;
  };
  const keyhole = (i, j) => {
    const u = (i + 0.5) / N;
    const v = (j + 0.5) / N;
    return Math.hypot(u - 0.5, v - 0.42) < 0.08 || (Math.abs(u - 0.5) < 0.04 && v > 0.42 && v < 0.66);
  };
  const cells = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      let s = null;
      if (inside(i, j) && !keyhole(i, j)) {
        const d = depth(i, j);
        const noise = ((i * 7 + j * 13) % 5 === 0 ? -1 : 0) + ((i * 11 + j * 3) % 7 === 0 ? 1 : 0);
        if (d <= 2) s = 6;
        else if (d === 3) s = 1;
        else s = Math.max(1, Math.min(5, (i < N / 2 ? 4 : 2) + noise + (j < N * 0.3 ? 1 : 0)));
      }
      cells.push({ i, j, light: s, dark: s });
    }
  }
  return cells;
}
