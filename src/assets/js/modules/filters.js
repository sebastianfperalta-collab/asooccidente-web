// @ts-check
/** Lógica pura de filtrado: sin DOM, fácil de probar. */

/**
 * Normaliza texto para comparar sin tildes ni mayúsculas.
 * @param {string} texto
 * @returns {string}
 */
export function normalizar(texto) {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtra empresas por texto libre, sectores y parques seleccionados.
 * Un conjunto vacío significa "todos".
 * @param {import('./data.js').Empresa[]} empresas
 * @param {{ texto?: string, sectores?: Set<string>, parques?: Set<string> }} filtros
 * @returns {import('./data.js').Empresa[]}
 */
export function filtrarEmpresas(
  empresas,
  { texto = '', sectores = new Set(), parques = new Set() } = {},
) {
  const consulta = normalizar(texto);
  return empresas.filter((empresa) => {
    if (sectores.size > 0 && !sectores.has(empresa.sector)) return false;
    if (parques.size > 0 && !parques.has(empresa.parque)) return false;
    if (!consulta) return true;
    const pajar = normalizar(
      [
        empresa.nombre,
        empresa.subsector,
        empresa.descripcion,
        empresa.municipio,
        empresa.direccion,
      ].join(' '),
    );
    return pajar.includes(consulta);
  });
}

/**
 * Texto para anunciar el resultado a lectores de pantalla.
 * @param {number} total
 * @returns {string}
 */
export function describirConteo(total) {
  if (total === 0) return 'No se encontraron empresas';
  return total === 1 ? '1 empresa encontrada' : `${total} empresas encontradas`;
}
