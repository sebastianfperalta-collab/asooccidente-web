// @ts-check
import { PATHS } from '../config.js';
import { el, icono } from './dom.js';

/**
 * Pinta las tarjetas de beneficios en cada contenedor [data-beneficios].
 * @param {{ icono: string, titulo: string, texto: string }[]} beneficios
 */
export function pintarBeneficios(beneficios) {
  for (const contenedor of document.querySelectorAll('[data-beneficios]')) {
    contenedor.replaceChildren(
      ...beneficios.map((b, i) =>
        el(
          'article',
          { class: `svc-card svc-card--texto${i === 0 ? ' svc-card--destacada' : ''}` },
          [
            el('span', { class: 'svc-card__mark', 'aria-hidden': 'true' }, [
              `Beneficio ${String(i + 1).padStart(2, '0')}`,
            ]),
            el('span', { class: 'svc-card__icon', 'aria-hidden': 'true' }, [
              icono(b.icono, PATHS.sprite),
            ]),
            el('h3', { class: 'svc-card__title' }, [b.titulo]),
            el('p', {}, [b.texto]),
            el('span', { class: 'svc-card__go', 'aria-hidden': 'true' }, [
              icono('arrow-right', PATHS.sprite),
            ]),
          ],
        ),
      ),
    );
  }
}
