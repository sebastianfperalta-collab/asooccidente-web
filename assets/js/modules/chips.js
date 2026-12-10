// @ts-check
import { el } from './dom.js';

/**
 * Pinta los botones de filtro por sector. Cada chip es un botón de dos estados (aria-pressed)
 * y lleva el nombre del sector en texto: el color nunca es el único portador de significado.
 * @param {HTMLElement} contenedor
 * @param {import('./data.js').Sector[]} sectores
 * @param {Set<string>} activos  Se modifica en sitio.
 * @param {() => void} alCambiar
 */
export function crearChips(contenedor, sectores, activos, alCambiar) {
  const botones = sectores.map((sector) => {
    const punto = el('span', { class: 'chip__dot', 'aria-hidden': 'true' });
    punto.style.setProperty('--dot', sector.color);
    const boton = el(
      'button',
      { type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-sector': sector.id },
      [punto, sector.nombre],
    );
    boton.addEventListener('click', () => {
      if (activos.has(sector.id)) activos.delete(sector.id);
      else activos.add(sector.id);
      alCambiar();
    });
    return boton;
  });
  contenedor.replaceChildren(...botones);
}
