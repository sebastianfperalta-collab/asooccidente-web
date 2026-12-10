// @ts-check
/**
 * Efectos de página: aparición al desplazarse y paralaje suave del hero.
 * Respeta prefers-reduced-motion y no hace nada si el navegador no soporta IntersectionObserver.
 */

const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Muestra los elementos [data-reveal] cuando entran en pantalla, escalonados por --i. */
export function iniciarAparicion() {
  const elementos = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('[data-reveal]')]);
  if (reducido() || !('IntersectionObserver' in window)) {
    elementos.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  elementos.forEach((el, indice) => el.style.setProperty('--i', String(indice % 4)));
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue;
        entrada.target.classList.add('is-visible');
        observador.unobserve(entrada.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );
  elementos.forEach((el) => observador.observe(el));
}

/** Desplaza la foto del hero más despacio que el contenido (variable CSS --py). */
export function iniciarParalaje() {
  const hero = document.querySelector('.hero--foto');
  if (!(hero instanceof HTMLElement) || reducido()) return;
  let pendiente = false;
  window.addEventListener(
    'scroll',
    () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => {
        hero.style.setProperty('--py', String(Math.min(window.scrollY, 700) * 0.25));
        pendiente = false;
      });
    },
    { passive: true },
  );
}
