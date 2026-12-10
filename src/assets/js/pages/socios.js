// @ts-check
/** Página "Portal de socios": acceso de demostración + contenido informativo. */
import { pintarBeneficios } from '../modules/beneficios.js';
import { iniciarSesion, obtenerSesion } from '../modules/auth.js';
import { cargarDirectorio, cargarIndustrias, cargarSocios } from '../modules/data.js';
import { el, must } from '../modules/dom.js';

export async function iniciarSocios() {
  const form = /** @type {HTMLFormElement} */ (must('[data-form-acceso]'));
  const select = /** @type {HTMLSelectElement} */ (must('[data-select-empresa]'));
  const error = must('[data-error]');

  const [{ empresas }, industrias, socios] = await Promise.all([
    cargarDirectorio(),
    cargarIndustrias(),
    cargarSocios(),
  ]);
  pintarBeneficios(socios.beneficios);

  select.replaceChildren(
    el('option', { value: '' }, ['Seleccione su empresa']),
    ...[...empresas]
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((e) => el('option', { value: String(e.id) }, [e.nombre])),
  );

  must('[data-reentrada]').hidden = obtenerSesion() === null;

  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const datos = new FormData(form);
    const nombre = String(datos.get('nombre') ?? '').trim();
    const correo = String(datos.get('correo') ?? '').trim();
    const empresa = empresas.find((e) => String(e.id) === datos.get('empresa'));
    if (!nombre || !empresa || !/^\S+@\S+\.\S+$/.test(correo)) {
      error.textContent = 'Complete su nombre, elija su empresa y escriba un correo válido.';
      error.hidden = false;
      return;
    }
    const industria = industrias.find((i) => i.id === empresa.sector)?.id ?? industrias[0].id;
    iniciarSesion({ nombre, empresa: empresa.nombre, correo, industria });
    location.href = 'portal.html';
  });
}
