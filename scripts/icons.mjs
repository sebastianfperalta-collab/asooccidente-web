/**
 * Genera el sprite SVG de iconos (dist/assets/img/icons.svg) a partir de Lucide (licencia ISC).
 * Para cambiar de librería (p. ej. Flaticon) basta con reemplazar la fuente de estos SVG:
 * el resto del sitio solo conoce el id del símbolo (<use href="…/icons.svg#nombre">).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const ICONOS = [
  // Interfaz
  'plus',
  'minus',
  'rotate-ccw',
  'arrow-right',
  'check',
  'x',
  'search',
  'menu',
  'chevron-down',
  'external-link',
  'download',
  'lock',
  'log-out',
  'user',
  'mail',
  'phone',
  'bell',
  'send',
  'eye',
  'settings',
  'calendar',
  'clock',
  'map-pin',
  'maximize-2',
  'filter',
  'sparkles',
  'shield-check',
  // Sectores
  'factory',
  'wheat',
  'flask-conical',
  'cog',
  'truck',
  'shirt',
  'heart-pulse',
  'recycle',
  // Portal y beneficios
  'layout-dashboard',
  'file-text',
  'newspaper',
  'building-2',
  'handshake',
  'graduation-cap',
  'scale',
  'megaphone',
  'badge-percent',
  'users',
  'landmark',
  'trending-up',
  'briefcase',
  'file-search',
  'inbox',
  'list-checks',
  'bookmark',
  'circle-dollar-sign',
];

/** @param {string} raiz Carpeta del proyecto. @param {string} destino Ruta del sprite. */
export async function construirSprite(raiz, destino) {
  const simbolos = [];
  for (const nombre of ICONOS) {
    const svg = await readFile(
      join(raiz, 'node_modules/lucide-static/icons', `${nombre}.svg`),
      'utf8',
    );
    const interior = svg
      .replace(/^[\s\S]*?<svg[^>]*>/, '')
      .replace(/<\/svg>\s*$/, '')
      .trim();
    simbolos.push(
      `<symbol id="${nombre}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${interior}</symbol>`,
    );
  }
  const sprite = `<svg xmlns="http://www.w3.org/2000/svg">\n${simbolos.join('\n')}\n</svg>\n`;
  await writeFile(destino, sprite);
}
