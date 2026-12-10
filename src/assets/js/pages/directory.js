// @ts-check
/**
 * Página "Nuestras empresas": búsqueda + filtros por sector + lista + mapa sincronizados.
 * La lista es la fuente de verdad accesible; el mapa es una vista complementaria.
 */
import { cargarDirectorio, cargarZona } from '../modules/data.js';
import { must } from '../modules/dom.js';
import { describirConteo, filtrarEmpresas } from '../modules/filters.js';
import { cuandoSeaVisible } from '../modules/lazy.js';
import { marcarActiva, renderizarLista } from '../modules/list.js';
import { crearMapaZona } from '../modules/zona-mapa.js';
import { crearChips } from '../modules/chips.js';

export async function iniciarDirectorio() {
  const raiz = must('[data-directory]');
  const lista = must('[data-lista]', raiz);
  const conteo = must('[data-conteo]', raiz);
  const vacio = must('[data-vacio]', raiz);
  const buscador = /** @type {HTMLInputElement} */ (must('[data-busqueda]', raiz));
  const chips = must('[data-chips]', raiz);
  const limpiar = must('[data-limpiar]', raiz);
  const estado = must('[data-estado-mapa]', raiz);

  const { sectores, empresas } = await cargarDirectorio();
  const sectoresPorId = new Map(sectores.map((s) => [s.id, s]));
  /** @type {Set<string>} */
  const sectoresActivos = new Set();
  /** @type {Set<string>} */
  const parquesActivos = new Set();
  /** @type {import('../modules/zona-mapa.js').MapController | null} */
  let mapa = null;
  /** @type {import('../modules/data.js').Empresa[]} */
  let visibles = empresas;

  /** @param {number} id */
  const verEnMapa = (id) => {
    raiz.dataset.view = 'mapa'; // En móvil, cambia a la vista del mapa
    syncVistas();
    mapa?.seleccionar(id);
    marcarActiva(lista, id);
  };

  function actualizar() {
    visibles = filtrarEmpresas(empresas, {
      texto: buscador.value,
      sectores: sectoresActivos,
      parques: parquesActivos,
    });
    renderizarLista(lista, visibles, sectoresPorId, verEnMapa);
    conteo.textContent = describirConteo(visibles.length);
    vacio.hidden = visibles.length > 0;
    limpiar.hidden =
      sectoresActivos.size === 0 && parquesActivos.size === 0 && buscador.value === '';
    for (const chip of chips.querySelectorAll('[data-sector]'))
      chip.setAttribute(
        'aria-pressed',
        String(sectoresActivos.has(chip.getAttribute('data-sector') ?? '')),
      );
    mapa?.setEmpresas(visibles, estadoFiltros());
  }

  /** Estado de los filtros de la página, que el mapa refleja en sus propios controles. */
  const estadoFiltros = () => ({
    texto: buscador.value,
    sectores: sectoresActivos,
    parques: parquesActivos,
  });
  crearChips(chips, sectores, sectoresActivos, actualizar);
  buscador.addEventListener('input', actualizar);
  limpiar.addEventListener('click', () => {
    buscador.value = '';
    sectoresActivos.clear();
    parquesActivos.clear();
    actualizar();
    buscador.focus();
  });

  // Alternador lista/mapa (solo visible en pantallas pequeñas)
  const botonesVista = raiz.querySelectorAll('[data-vista]');
  function syncVistas() {
    for (const b of botonesVista) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-vista') === raiz.dataset.view));
    }
  }
  for (const b of botonesVista) {
    b.addEventListener('click', () => {
      raiz.dataset.view = b.getAttribute('data-vista') ?? 'lista';
      syncVistas();
      if (raiz.dataset.view === 'mapa') window.dispatchEvent(new Event('resize'));
    });
  }
  syncVistas();
  actualizar();

  // Mapa 2.0 (zona industrial en 3D): se carga al acercarse a la sección.
  const capaMapa = must('[data-mapa]', raiz);
  cuandoSeaVisible(capaMapa, async () => {
    try {
      mapa = await crearMapaZona(capaMapa, {
        sectores,
        empresas,
        zona: await cargarZona(),
        onSeleccion: (id) => marcarActiva(lista, id),
        // Filtros hechos desde el mapa: la lista y los chips de la página se ajustan a ellos.
        onFiltros: (f) => {
          buscador.value = f.texto;
          sectoresActivos.clear();
          f.sectores.forEach((id) => sectoresActivos.add(id));
          parquesActivos.clear();
          f.parques.forEach((id) => parquesActivos.add(id));
          actualizar();
        },
        onEstado: (mensaje) => {
          estado.textContent = mensaje;
          estado.hidden = false;
        },
      });
      mapa.setEmpresas(visibles, estadoFiltros());
    } catch (error) {
      console.error(error);
      estado.textContent = 'No se pudo cargar el mapa. La lista de empresas sigue disponible.';
      estado.hidden = false;
    }
  });
}
