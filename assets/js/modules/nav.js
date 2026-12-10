// @ts-check
import { must } from './dom.js';

/**
 * Menú móvil: botón que muestra/oculta la navegación. Sin JS, la navegación queda siempre visible.
 */
export function iniciarNavegacion() {
  const boton = must('.site-nav__toggle');
  const nav = must('#menu-principal');

  /** @param {boolean} abierto */
  const fijar = (abierto) => {
    boton.setAttribute('aria-expanded', String(abierto));
    nav.dataset.open = String(abierto);
  };
  fijar(false);

  boton.addEventListener('click', () => fijar(boton.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && boton.getAttribute('aria-expanded') === 'true') {
      fijar(false);
      boton.focus();
    }
  });
}
