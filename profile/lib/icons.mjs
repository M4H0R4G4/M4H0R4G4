// Logos from simple-icons, plus simple line icons for anything it doesn't have.
import * as si from 'simple-icons';

const BY_SLUG = new Map(
  Object.values(si)
    .filter((x) => x && x.slug && x.path)
    .map((x) => [x.slug, x]),
);

// 24x24 line icons, drawn with a stroke.
const CUSTOM = {
  sysmon: 'M3 4h18v12H3z M8 20h8 M12 16v4 M6.5 10s2-3 5.5-3 5.5 3 5.5 3-2 3-5.5 3-5.5-3-5.5-3z M12 9v2',
  mitre: 'M3 3h5v5H3z M9.5 3h5v5h-5z M16 3h5v5h-5z M3 9.5h5v5H3z M9.5 9.5h5v5h-5z M16 9.5h5v5h-5z M3 16h5v5H3z M9.5 16h5v5h-5z M16 16h5v5h-5z',
  windows: 'M3 5.5l7.5-1v7H3z M13 4.2L21 3v8.5h-8z M3 13h7.5v6.5l-7.5-1z M13 13h8v8l-8-1.2z',
  cloud: 'M7 18h10.5a3.5 3.5 0 0 0 .4-7A6 6 0 0 0 6.3 9.6 4.2 4.2 0 0 0 7 18z',
  osint: 'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M3 10.5h15 M10.5 3c1.9 2 2.9 4.5 2.9 7.5s-1 5.5-2.9 7.5c-1.9-2-2.9-4.5-2.9-7.5s1-5.5 2.9-7.5z M16 16l5 5',
  network: 'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M5 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M19 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M12 7v5 M12 12l-5.6 5.4 M12 12l5.6 5.4',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c2.5 2.5 3.6 5.5 3.6 9s-1.1 6.5-3.6 9c-2.5-2.5-3.6-5.5-3.6-9S9.5 5.5 12 3z',
  linkedin: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8 11v5 M8 8v.01 M12 16v-5 M16 16v-3a2 2 0 0 0-4 0',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M3 6l9 7 9-7',
  repo: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3 M9 7h6',
  box: 'M4 4h16v16H4z M8 8h8v8H8z',
};

/** Draws `name` ("python" or "custom:mitre") at x, y in a size x size box. */
export function icon(name, x, y, size, color) {
  const sc = size / 24;
  const slug = name.replace(/^custom:/, '');
  const wrap = (inner) => `<g transform="translate(${x} ${y}) scale(${sc})">${inner}</g>`;
  if (!name.startsWith('custom:')) {
    const ic = BY_SLUG.get(slug);
    if (ic) return wrap(`<path d="${ic.path}" fill="${color}"/>`);
    console.warn(`simple-icons não tem "${slug}": desenhando um ícone simples.`);
  }
  const d = CUSTOM[slug] ?? CUSTOM.box;
  return wrap(`<path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`);
}
