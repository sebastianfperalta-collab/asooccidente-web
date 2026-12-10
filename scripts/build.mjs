// @ts-check
/**
 * Generador del sitio estático (sin dependencias externas).
 *
 * Qué hace:
 *  1. Lee cada página de `src/pages/*.html` (con front-matter simple `clave: valor`).
 *  2. La envuelve en `src/partials/layout.html` y resuelve los parciales {{> nombre}}.
 *  3. Concatena los CSS de `src/assets/css/**` en orden alfabético -> `dist/assets/css/main.css`.
 *  4. Copia JS, imágenes, fuentes y datos tal cual, y la librería de mapas desde node_modules.
 *
 * Por qué existe: evita duplicar cabecera/pie en cada página manteniendo HTML plano y revisable.
 */
import { construirSprite } from './icons.mjs';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');

/** Dominio de producción; se usa solo para canonical/sitemap. */
const SITE_URL = 'https://asooccidente.co';

/**
 * @typedef {Object} Page
 * @property {Record<string, string>} meta  Front-matter de la página.
 * @property {string} body                  HTML del contenido.
 * @property {string} file                  Nombre de salida, p. ej. "index.html".
 */

/**
 * Separa el front-matter (`---` ... `---`) del cuerpo.
 * @param {string} source
 * @returns {{ meta: Record<string, string>, body: string }}
 */
export function parseFrontMatter(source) {
  const match = source.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error('La página no tiene front-matter');
  /** @type {Record<string, string>} */
  const meta = {};
  for (const line of match[1].split('\n')) {
    const idx = line.indexOf(':');
    if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return { meta, body: match[2] };
}

/**
 * Sustituye {{clave}} por su valor y {{> parcial}} por el contenido del parcial.
 * @param {string} template
 * @param {Record<string, string>} values
 * @param {Record<string, string>} partials
 */
export function render(template, values, partials) {
  return template
    .replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, name) => {
      if (!(name in partials)) throw new Error(`Parcial inexistente: ${name}`);
      return render(partials[name], values, partials);
    })
    .replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, key) => values[key] ?? '');
}

/**
 * Marca con aria-current="page" el enlace del menú cuya clave coincide con la página.
 * @param {string} html
 * @param {string} navKey
 */
export function markCurrentNav(html, navKey) {
  return html.replace(new RegExp(`(<a [^>]*data-nav="${navKey}")`, 'g'), '$1 aria-current="page"');
}

/** @param {string} dir @returns {Promise<string[]>} */
async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? listFiles(join(dir, e.name)) : [join(dir, e.name)])),
  );
  return nested.flat().sort();
}

async function buildCss() {
  const files = (await listFiles(join(SRC, 'assets/css'))).filter((f) => f.endsWith('.css'));
  const chunks = await Promise.all(
    files.map(async (f) => `/* === ${relative(SRC, f)} === */\n${await readFile(f, 'utf8')}`),
  );
  await mkdir(join(DIST, 'assets/css'), { recursive: true });
  await writeFile(join(DIST, 'assets/css/main.css'), chunks.join('\n'));
}

async function copyAssets() {
  await cp(join(SRC, 'assets/js'), join(DIST, 'assets/js'), { recursive: true });
  await cp(join(SRC, 'assets/img'), join(DIST, 'assets/img'), { recursive: true });
  await cp(join(SRC, 'assets/fonts'), join(DIST, 'assets/fonts'), { recursive: true });
  await cp(join(SRC, 'data'), join(DIST, 'data'), { recursive: true });
  await construirSprite(ROOT, join(DIST, 'assets/img/icons.svg'));

  // Librería de mapas autoalojada: versión fijada por package-lock.json.
  const vendor = join(DIST, 'assets/vendor/maplibre-gl');
  await mkdir(vendor, { recursive: true });
  const lib = join(ROOT, 'node_modules/maplibre-gl/dist');
  for (const f of [
    'maplibre-gl.mjs',
    'maplibre-gl-shared.mjs',
    'maplibre-gl-worker.mjs',
    'maplibre-gl.css',
  ]) {
    await cp(join(lib, f), join(vendor, f));
  }
  await cp(join(SRC, 'robots.txt'), join(DIST, 'robots.txt'));
}

async function buildPages() {
  const layout = await readFile(join(SRC, 'partials/layout.html'), 'utf8');
  /** @type {Record<string, string>} */
  const partials = {};
  for (const f of await readdir(join(SRC, 'partials'))) {
    partials[f.replace(/\.html$/, '')] = await readFile(join(SRC, 'partials', f), 'utf8');
  }
  const pageFiles = (await readdir(join(SRC, 'pages'))).filter((f) => f.endsWith('.html'));
  /** @type {string[]} */
  const urls = [];
  for (const file of pageFiles) {
    const { meta, body } = parseFrontMatter(await readFile(join(SRC, 'pages', file), 'utf8'));
    for (const key of ['title', 'description', 'nav', 'page']) {
      if (!meta[key]) throw new Error(`${file}: falta "${key}" en el front-matter`);
    }
    const canonical = file === 'index.html' ? `${SITE_URL}/` : `${SITE_URL}/${file}`;
    const html = markCurrentNav(
      render(layout, { ...meta, content: body, canonical }, partials),
      meta.nav,
    );
    await writeFile(join(DIST, file), html);
    urls.push(canonical);
  }
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${u}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
  await writeFile(join(DIST, 'sitemap.xml'), sitemap);
}

async function main() {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  await Promise.all([buildCss(), copyAssets(), buildPages()]);
  console.log('Sitio generado en dist/');
}

// Solo ejecuta el build cuando se invoca directamente (permite importar las funciones en pruebas).
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
