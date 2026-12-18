// Local preview: README.md in light and dark, at GitHub's README width.
// Run: npm run preview, then open http://localhost:4173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize, sep } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PORT = Number(process.env.PORT) || 4173;
const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.md': 'text/plain; charset=utf-8' };

// GitHub picks light or dark from your system setting; here both are forced side by side.
function variant(html, theme) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<picture><source media="\(prefers-color-scheme: dark\)" srcset="([^"]+)"><img src="([^"]+)"/g, (_, dark, light) => `<img src="${theme === 'dark' ? dark : light}"`)
    .replace(/<\/picture>/g, '');
}

async function page() {
  const md = await readFile(join(ROOT, 'README.md'), 'utf8');
  const col = (theme, label) => `<section class="${theme}"><h2>${label}</h2><div class="readme">${variant(md, theme)}</div></section>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prévia do perfil</title><style>
  body{margin:0;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:flex;flex-wrap:wrap;gap:0}
  section{flex:1 1 900px;padding:24px 0 48px}
  section h2{width:830px;margin:0 auto 16px;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
  .light{background:#fff;color:#1f2328}.dark{background:#0d1117;color:#e6edf3}
  .readme{width:830px;margin:0 auto}
  .readme p{margin:0 0 16px}.readme img{max-width:100%;vertical-align:middle}
  </style></head><body>${col('light', 'Tema claro')}${col('dark', 'Tema escuro')}</body></html>`;
}

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') {
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' });
      return res.end(await page());
    }
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT) || file.includes(`${sep}node_modules${sep}`)) throw new Error('fora do repo');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('não encontrado');
  }
}).listen(PORT, () => console.log(`Prévia em http://localhost:${PORT}`));
