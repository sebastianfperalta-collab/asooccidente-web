// @ts-check
/**
 * Ejecuta `accion` la primera vez que `elemento` está cerca del viewport.
 * Sirve para cargar el mapa (pesado) solo cuando la persona llega a él.
 * @param {Element} elemento
 * @param {() => void} accion
 */
export function cuandoSeaVisible(elemento, accion) {
  if (!('IntersectionObserver' in window)) {
    accion();
    return;
  }
  const observador = new IntersectionObserver(
    (entradas) => {
      if (entradas.some((e) => e.isIntersecting)) {
        observador.disconnect();
        accion();
      }
    },
    { rootMargin: '300px' },
  );
  observador.observe(elemento);
}
