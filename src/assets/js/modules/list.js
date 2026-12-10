// @ts-check
import { el } from './dom.js';

const CLASE_ACTIVA = 'company--active';

/**
 * Crea la tarjeta de una empresa. Es la alternativa accesible al mapa: contiene la misma información.
 * @param {import('./data.js').Empresa} empresa
 * @param {import('./data.js').Sector | undefined} sector
 * @param {(id: number) => void} onVerEnMapa
 * @returns {HTMLElement}
 */
function crearTarjeta(empresa, sector, onVerEnMapa) {
  const botonMapa = el('button', { type: 'button', class: 'button button--small button--ghost' }, [
    'Ver en el mapa',
    el('span', { class: 'visually-hidden' }, [` ${empresa.nombre}`]),
  ]);
  botonMapa.addEventListener('click', () => onVerEnMapa(empresa.id));

  const sitio = el(
    'a',
    {
      class: 'button button--small button--ghost',
      href: empresa.sitioWeb,
      rel: 'noopener noreferrer',
      target: '_blank',
    },
    [
      'Sitio web',
      el('span', { class: 'visually-hidden' }, [` de ${empresa.nombre} (se abre en otra pestaña)`]),
    ],
  );

  const punto = el('span', { class: 'chip__dot', 'aria-hidden': 'true' });
  punto.style.setProperty('--dot', sector?.color ?? '#201815');

  return el('article', { class: 'company', 'data-empresa': String(empresa.id) }, [
    el('h3', { class: 'company__name' }, [empresa.nombre]),
    el('p', { class: 'company__meta' }, [
      el('span', { class: 'company__sector' }, [punto, sector?.nombre ?? empresa.sector]),
      el('span', {}, [empresa.municipio]),
    ]),
    el('p', {}, [empresa.descripcion]),
    el('p', { class: 'company__meta' }, [`${empresa.direccion} · ${empresa.empleados} empleados`]),
    el('div', { class: 'company__actions' }, [botonMapa, sitio]),
  ]);
}

/**
 * Dibuja la lista de empresas dentro de `contenedor`.
 * @param {HTMLElement} contenedor
 * @param {import('./data.js').Empresa[]} empresas
 * @param {Map<string, import('./data.js').Sector>} sectoresPorId
 * @param {(id: number) => void} onVerEnMapa
 */
export function renderizarLista(contenedor, empresas, sectoresPorId, onVerEnMapa) {
  contenedor.replaceChildren(
    ...empresas.map((e) => crearTarjeta(e, sectoresPorId.get(e.sector), onVerEnMapa)),
  );
}

/**
 * Resalta una tarjeta y la trae a la vista.
 * @param {HTMLElement} contenedor
 * @param {number | null} id
 */
export function marcarActiva(contenedor, id) {
  for (const tarjeta of contenedor.querySelectorAll(`.${CLASE_ACTIVA}`)) {
    tarjeta.classList.remove(CLASE_ACTIVA);
  }
  if (id === null) return;
  const tarjeta = contenedor.querySelector(`[data-empresa="${id}"]`);
  if (!(tarjeta instanceof HTMLElement)) return;
  tarjeta.classList.add(CLASE_ACTIVA);
  tarjeta.scrollIntoView({ block: 'nearest' });
}
