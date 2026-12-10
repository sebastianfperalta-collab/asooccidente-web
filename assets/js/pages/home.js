// @ts-check
/** Inicio: mapa 2.0 incrustado que se carga al acercarse a la sección. */
import { cargarDirectorio, cargarZona } from '../modules/data.js';
import { must, el } from '../modules/dom.js';
import { cuandoSeaVisible } from '../modules/lazy.js';
import { crearMapaZona } from '../modules/zona-mapa.js';

export function iniciarInicio() {
  const capa = must('[data-mapa]');
  const estado = must('[data-estado-mapa]');
  const leyenda = must('[data-leyenda]');

  cuandoSeaVisible(capa, async () => {
    try {
      const [{ sectores, empresas }, zona] = await Promise.all([cargarDirectorio(), cargarZona()]);
      leyenda.replaceChildren(
        ...sectores.map((s) => {
          const punto = el('span', { class: 'chip__dot', 'aria-hidden': 'true' });
          punto.style.setProperty('--dot', s.color);
          return el('li', { class: 'chip' }, [punto, s.nombre]);
        }),
      );
      await crearMapaZona(capa, { sectores, empresas, zona, gestosCooperativos: true });
    } catch (error) {
      console.error(error);
      estado.textContent = 'No se pudo cargar el mapa. Visite la página Nuestras empresas.';
      estado.hidden = false;
    }
  });
}
