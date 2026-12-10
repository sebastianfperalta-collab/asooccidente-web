// @ts-check
/**
 * Lógica pura de Lisecop: convierte los procesos de SECOP II en tarjetas filtrables y arma el boletín.
 *
 * En producción los datos llegan de un servicio propio que consulta la API de datos abiertos de SECOP II
 * (datos.gov.co, dataset p6dx-8zbt). Aquí se leen de data/licitaciones.json con la misma forma, de modo
 * que el cambio de fuente no toca la interfaz.
 */

const MS_DIA = 86_400_000;

/**
 * @typedef {Object} Licitacion
 * @property {string} id           Id del proceso en SECOP II.
 * @property {string} industria
 * @property {string} entidad
 * @property {string} objeto
 * @property {string} modalidad
 * @property {string} unspsc       Código UNSPSC principal.
 * @property {number} valor        Precio base en COP.
 * @property {string} ciudad
 * @property {Date} publicado
 * @property {Date} cierre
 * @property {number} diasRestantes
 */

/**
 * Convierte los desplazamientos de la maqueta en fechas reales respecto a "hoy".
 * @param {{ publicadoHace: number, cierraEn: number } & Record<string, any>} crudo
 * @param {Date} hoy
 * @returns {Licitacion}
 */
export function hidratar(crudo, hoy) {
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return {
    id: crudo.id,
    industria: crudo.industria,
    entidad: crudo.entidad,
    objeto: crudo.objeto,
    modalidad: crudo.modalidad,
    unspsc: crudo.unspsc,
    valor: crudo.valor,
    ciudad: crudo.ciudad,
    publicado: new Date(base.getTime() - crudo.publicadoHace * MS_DIA),
    cierre: new Date(base.getTime() + crudo.cierraEn * MS_DIA),
    diasRestantes: crudo.cierraEn,
  };
}

/**
 * @param {Licitacion[]} lista
 * @param {{ industrias: Set<string>, texto: string, soloUrgentes?: boolean }} filtros
 * @returns {Licitacion[]}  Ordenadas por cierre más próximo.
 */
export function filtrarLicitaciones(lista, { industrias, texto, soloUrgentes = false }) {
  const q = texto.trim().toLowerCase();
  return lista
    .filter((l) => industrias.size === 0 || industrias.has(l.industria))
    .filter((l) => !soloUrgentes || l.diasRestantes <= 5)
    .filter(
      (l) =>
        q === '' || `${l.objeto} ${l.entidad} ${l.ciudad} ${l.modalidad}`.toLowerCase().includes(q),
    )
    .sort((a, b) => a.cierre.getTime() - b.cierre.getTime());
}

/** @param {number} valor Pesos colombianos. */
export function formatearValor(valor) {
  if (valor >= 1_000_000_000)
    return `$${(valor / 1_000_000_000).toFixed(1).replace('.', ',')} mil millones`;
  return `$${Math.round(valor / 1_000_000).toLocaleString('es-CO')} millones`;
}

/** @param {number} dias */
export function describirCierre(dias) {
  if (dias <= 0) return 'Cierra hoy';
  if (dias === 1) return 'Cierra mañana';
  return `Cierra en ${dias} días`;
}

/**
 * Selecciona lo que entra al boletín: procesos de las industrias elegidas, publicados dentro de la ventana.
 * @param {Licitacion[]} lista
 * @param {{ industrias: string[], frecuencia: 'diario' | 'semanal' }} prefs
 */
export function armarBoletin(lista, { industrias, frecuencia }) {
  const ventana = frecuencia === 'diario' ? 1 : 7;
  const elegidas = new Set(industrias);
  // Se compara por días de calendario: la hora del día no debe cambiar a qué ventana pertenece un proceso.
  const hoy = new Date();
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
  const procesos = lista
    .filter((l) => elegidas.has(l.industria))
    .filter((l) => {
      const p = l.publicado;
      const inicioPub = new Date(p.getFullYear(), p.getMonth(), p.getDate()).getTime();
      const hace = Math.round((inicioHoy - inicioPub) / MS_DIA);
      return hace <= ventana;
    })
    .sort((a, b) => a.cierre.getTime() - b.cierre.getTime());
  const total = procesos.reduce((suma, l) => suma + l.valor, 0);
  return { ventana, procesos, total };
}
