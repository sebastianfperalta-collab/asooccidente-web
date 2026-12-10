// @ts-check
import { PATHS } from '../config.js';

/**
 * @typedef {Object} Sector
 * @property {string} id
 * @property {string} nombre
 * @property {string} color  Hexadecimal.
 * @property {string} icono  Nombre del icono en el sprite (assets/img/icons.svg).
 */

/**
 * @typedef {Object} Empresa
 * @property {number} id
 * @property {string} nombre
 * @property {string} sector      Id de {@link Sector}.
 * @property {string} subsector
 * @property {string} descripcion
 * @property {string} municipio
 * @property {string} direccion
 * @property {number} lat
 * @property {number} lng
 * @property {string} sitioWeb
 * @property {number} empleados
 * @property {number} anioAfiliacion
 * @property {string} parque       Id de {@link Parque} donde está la empresa.
 * @property {'bodega' | 'fabrica' | 'tanques' | 'oficinas' | 'nave'} edificio  Tipo de volumen en el mapa.
 */

/**
 * @typedef {Object} Parque
 * @property {string} id
 * @property {string} nombre
 * @property {string} corto  Nombre breve para el rótulo del mapa.
 * @property {string} municipio
 * @property {string} descripcion
 * @property {number} lat
 * @property {number} lng
 * @property {[[number, number], [number, number]]} caja  Esquinas opuestas [lng, lat] de la plataforma.
 */

/**
 * Zona industrial del mapa: GeoJSON con plataformas, lotes, calles, volúmenes, árboles y rutas
 * (generado por scripts/zona-3d.mjs), más la lista de parques.
 * @typedef {GeoJSON.FeatureCollection & { parques: Parque[], origen: { lat: number, lng: number } }} ZonaIndustrial
 */

/**
 * @typedef {Object} Directorio
 * @property {Sector[]} sectores
 * @property {Empresa[]} empresas
 */

/**
 * Descarga un JSON y falla con un mensaje legible si algo sale mal.
 * @param {string} url
 * @returns {Promise<any>}
 */
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo cargar ${url} (${response.status})`);
  return response.json();
}

/**
 * Comprueba que una empresa tenga la forma esperada. Los datos vendrán de un CMS/API en
 * producción, así que se valida en el borde en lugar de confiar en ellos.
 * @param {any} empresa
 * @returns {empresa is Empresa}
 */
export function esEmpresaValida(empresa) {
  return (
    typeof empresa?.id === 'number' &&
    typeof empresa.nombre === 'string' &&
    typeof empresa.sector === 'string' &&
    Number.isFinite(empresa.lat) &&
    Number.isFinite(empresa.lng)
  );
}

/**
 * Carga el directorio de empresas y descarta registros inválidos.
 * @returns {Promise<Directorio>}
 */
export async function cargarDirectorio() {
  const data = await fetchJson(PATHS.empresas);
  const empresas = (data.empresas ?? []).filter(esEmpresaValida);
  return { sectores: data.sectores ?? [], empresas };
}

/** @returns {Promise<ZonaIndustrial>} Zona industrial en 3D (parques, edificios y rutas). */
export function cargarZona() {
  return fetchJson(PATHS.zona);
}

/**
 * @typedef {Object} Industria
 * @property {string} id
 * @property {string} nombre
 * @property {string} icono
 * @property {{ codigo: string, nombre: string }[]} unspsc  Segmentos UNSPSC asociados.
 */

/** @returns {Promise<Industria[]>} */
export async function cargarIndustrias() {
  return (await fetchJson(PATHS.industrias)).industrias;
}

/** @returns {Promise<any[]>} Procesos de ejemplo con la forma de SECOP II. */
export async function cargarLicitaciones() {
  return (await fetchJson(PATHS.licitaciones)).licitaciones;
}

/** @returns {Promise<{ beneficios: any[], agenda: any[], documentos: any[] }>} */
export function cargarSocios() {
  return fetchJson(PATHS.socios);
}
