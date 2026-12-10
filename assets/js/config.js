// @ts-check
/**
 * Configuración central del front-end. Cambiar aquí, no en los módulos.
 */

/** Rutas relativas a este archivo (dist/assets/js/config.js). */
export const PATHS = {
  empresas: new URL('../../data/empresas.json', import.meta.url).href,
  osmBase: new URL('../../data/osm-base.json', import.meta.url).href,
  zona: new URL('../../data/zona-3d.json', import.meta.url).href,
  industrias: new URL('../../data/industrias.json', import.meta.url).href,
  licitaciones: new URL('../../data/licitaciones.json', import.meta.url).href,
  socios: new URL('../../data/socios.json', import.meta.url).href,
  sprite: new URL('../img/icons.svg', import.meta.url).href,
  maplibre: new URL('../vendor/maplibre-gl/maplibre-gl.mjs', import.meta.url).href,
  maplibreCss: new URL('../vendor/maplibre-gl/maplibre-gl.css', import.meta.url).href,
};
