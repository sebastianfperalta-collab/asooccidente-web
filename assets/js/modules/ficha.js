// @ts-check
import { el } from './dom.js';

/**
 * Construye el contenido de la ficha emergente (DOM, no HTML en cadena).
 * @param {import('./data.js').Empresa} empresa
 * @param {import('./data.js').Sector | undefined} sector
 * @returns {HTMLElement}
 */
export function crearFicha(empresa, sector) {
  return el('div', { class: 'map-popup' }, [
    el('h3', { class: 'map-popup__title' }, [empresa.nombre]),
    el('p', { class: 'map-popup__meta' }, [
      `${sector?.nombre ?? empresa.sector} · ${empresa.municipio}`,
    ]),
    el('p', {}, [empresa.descripcion]),
    el('p', { class: 'map-popup__meta' }, [empresa.direccion]),
    el('a', { href: empresa.sitioWeb, rel: 'noopener noreferrer', target: '_blank' }, [
      'Visitar sitio web',
    ]),
  ]);
}
