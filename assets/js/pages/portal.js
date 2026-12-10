// @ts-check
/** Panel del socio: resumen, Lisecop (licitaciones SECOP II), boletín, beneficios e información útil. */
import {
  cerrarSesion,
  guardarPreferencias,
  obtenerPreferencias,
  obtenerSesion,
} from '../modules/auth.js';
import { pintarBeneficios } from '../modules/beneficios.js';
import { PATHS } from '../config.js';
import { cargarIndustrias, cargarLicitaciones, cargarSocios } from '../modules/data.js';
import { el, icono, must } from '../modules/dom.js';
import {
  armarBoletin,
  describirCierre,
  filtrarLicitaciones,
  formatearValor,
  hidratar,
} from '../modules/licitaciones.js';

const FORMATO_FECHA = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });

/** @param {import('../modules/licitaciones.js').Licitacion} l @param {Map<string, import('../modules/data.js').Industria>} porId */
function tarjetaLicitacion(l, porId) {
  const industria = porId.get(l.industria);
  const urgente = l.diasRestantes <= 3;
  return el('article', { class: 'tender' }, [
    el('div', { class: 'tender__head' }, [
      el('span', { class: 'tender__ind' }, [
        icono(industria?.icono ?? 'briefcase', PATHS.sprite),
        industria?.nombre ?? l.industria,
      ]),
      el('span', { class: urgente ? 'tag tag--alert' : 'tag' }, [describirCierre(l.diasRestantes)]),
    ]),
    el('h3', { class: 'tender__title' }, [l.objeto]),
    el('p', { class: 'tender__entity' }, [`${l.entidad} · ${l.ciudad}`]),
    el('dl', { class: 'tender__facts' }, [
      el('div', {}, [el('dt', {}, ['Valor']), el('dd', {}, [formatearValor(l.valor)])]),
      el('div', {}, [el('dt', {}, ['Modalidad']), el('dd', {}, [l.modalidad])]),
      el('div', {}, [el('dt', {}, ['Cierre']), el('dd', {}, [FORMATO_FECHA.format(l.cierre)])]),
      el('div', {}, [el('dt', {}, ['UNSPSC']), el('dd', {}, [l.unspsc])]),
    ]),
    el(
      'a',
      {
        class: 'tender__link',
        href: 'https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index',
        target: '_blank',
        rel: 'noopener',
      },
      [`Ver proceso ${l.id} en SECOP II`, icono('external-link', PATHS.sprite)],
    ),
  ]);
}

export async function iniciarPortal() {
  const sesion = obtenerSesion();
  if (!sesion) {
    must('[data-sin-sesion]').hidden = false;
    return;
  }
  must('[data-portal]').hidden = false;
  must('[data-saludo]').textContent = `Hola, ${sesion.nombre.split(' ')[0]}`;
  must('[data-empresa-meta]').textContent = `${sesion.empresa} · ${sesion.correo}`;
  must('[data-salir]').addEventListener('click', () => {
    cerrarSesion();
    location.href = 'socios.html';
  });

  const [industrias, crudas, socios] = await Promise.all([
    cargarIndustrias(),
    cargarLicitaciones(),
    cargarSocios(),
  ]);
  const hoy = new Date();
  const licitaciones = crudas.map((c) => hidratar(c, hoy));
  const porId = new Map(industrias.map((i) => [i.id, i]));
  const prefs = obtenerPreferencias(sesion.industria);

  // --- Resumen ---
  const mias = licitaciones.filter((l) => prefs.industrias.includes(l.industria));
  const kpis = [
    {
      icono: 'file-search',
      valor: String(mias.length),
      texto: 'licitaciones abiertas en sus industrias',
    },
    {
      icono: 'clock',
      valor: String(mias.filter((l) => l.diasRestantes <= 5).length),
      texto: 'cierran en 5 días o menos',
    },
    {
      icono: 'circle-dollar-sign',
      valor: formatearValor(mias.reduce((s, l) => s + l.valor, 0)),
      texto: 'en procesos para su sector',
    },
    {
      icono: 'bell',
      valor: prefs.consentimiento
        ? prefs.frecuencia === 'diario'
          ? 'Diario'
          : 'Semanal'
        : 'Sin activar',
      texto: 'su boletín Lisecop',
    },
  ];
  must('[data-kpis]').replaceChildren(
    ...kpis.map((k) =>
      el('li', { class: 'kpi' }, [
        el('span', { class: 'kpi__icon' }, [icono(k.icono, PATHS.sprite)]),
        el('span', { class: 'kpi__value' }, [k.valor]),
        el('span', { class: 'kpi__label' }, [k.texto]),
      ]),
    ),
  );

  // --- Lisecop: filtros + lista ---
  const lista = must('[data-lis-lista]');
  const conteo = must('[data-lis-conteo]');
  const vacio = must('[data-lis-vacio]');
  const busqueda = /** @type {HTMLInputElement} */ (must('[data-lis-busqueda]'));
  const urgentes = /** @type {HTMLInputElement} */ (must('[data-lis-urgentes]'));
  const chips = must('[data-lis-chips]');
  const activas = new Set(prefs.industrias);

  function pintarLista() {
    const res = filtrarLicitaciones(licitaciones, {
      industrias: activas,
      texto: busqueda.value,
      soloUrgentes: urgentes.checked,
    });
    lista.replaceChildren(...res.map((l) => tarjetaLicitacion(l, porId)));
    conteo.textContent =
      res.length === 1 ? '1 licitación encontrada' : `${res.length} licitaciones encontradas`;
    vacio.hidden = res.length > 0;
  }
  chips.replaceChildren(
    ...industrias.map((i) => {
      const chip = el(
        'button',
        { type: 'button', class: 'chip', 'aria-pressed': String(activas.has(i.id)) },
        [icono(i.icono, PATHS.sprite), i.nombre],
      );
      chip.addEventListener('click', () => {
        if (activas.has(i.id)) activas.delete(i.id);
        else activas.add(i.id);
        chip.setAttribute('aria-pressed', String(activas.has(i.id)));
        pintarLista();
      });
      return chip;
    }),
  );
  busqueda.addEventListener('input', pintarLista);
  urgentes.addEventListener('change', pintarLista);
  pintarLista();

  // --- Boletín: formulario + vista previa ---
  const form = /** @type {HTMLFormElement} */ (must('[data-form-boletin]'));
  const checks = must('[data-bol-industrias]');
  const vista = must('[data-bol-vista]');
  const errorBol = must('[data-bol-error]');
  const okBol = must('[data-bol-ok]');
  must('[data-bol-correo]').textContent = sesion.correo;
  checks.replaceChildren(
    ...industrias.map((i) => {
      const input = el('input', { type: 'checkbox', name: 'industria', value: i.id });
      /** @type {HTMLInputElement} */ (input).checked = prefs.industrias.includes(i.id);
      return el('label', { class: 'check' }, [
        input,
        el('span', {}, [
          `${i.nombre} `,
          el('small', {}, [`(UNSPSC ${i.unspsc.map((u) => u.codigo).join(', ')})`]),
        ]),
      ]);
    }),
  );
  /** @type {HTMLInputElement} */ (form.elements.namedItem('consentimiento')).checked =
    prefs.consentimiento;
  for (const radio of form.querySelectorAll('input[name=frecuencia]')) {
    /** @type {HTMLInputElement} */ (radio).checked =
      /** @type {HTMLInputElement} */ (radio).value === prefs.frecuencia;
  }

  function leerFormulario() {
    const datos = new FormData(form);
    return {
      industrias: /** @type {string[]} */ (datos.getAll('industria')),
      frecuencia: /** @type {'diario' | 'semanal'} */ (
        datos.get('frecuencia') === 'diario' ? 'diario' : 'semanal'
      ),
      consentimiento: datos.get('consentimiento') === 'on',
    };
  }

  function pintarVista() {
    const p = leerFormulario();
    // La maqueta muestra una ventana semanal ampliada para que siempre haya contenido que enseñar.
    const { procesos, total } = armarBoletin(licitaciones, {
      industrias: p.industrias,
      frecuencia: 'semanal',
    });
    const filas = procesos
      .slice(0, 4)
      .map((l) =>
        el('li', { class: 'mail__item' }, [
          el('strong', {}, [l.objeto]),
          el('span', {}, [
            `${l.entidad} · ${formatearValor(l.valor)} · ${describirCierre(l.diasRestantes)}`,
          ]),
        ]),
      );
    vista.replaceChildren(
      el('div', { class: 'mail__bar' }, [
        icono('mail', PATHS.sprite),
        `Lisecop · boletín ${p.frecuencia}`,
      ]),
      el('div', { class: 'mail__body' }, [
        el('p', { class: 'mail__hello' }, [
          `Hola ${sesion.nombre.split(' ')[0]}, estas son las oportunidades de SECOP II para ${sesion.empresa}:`,
        ]),
        procesos.length === 0
          ? el('p', {}, ['Elija al menos una industria para ver el contenido del boletín.'])
          : el('ul', { class: 'mail__list' }, filas),
        procesos.length > 4
          ? el('p', { class: 'mail__more' }, [
              `y ${procesos.length - 4} más · ${formatearValor(total)} en total`,
            ])
          : null,
      ]),
    );
  }
  form.addEventListener('input', () => {
    okBol.hidden = true;
    pintarVista();
  });
  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const p = leerFormulario();
    if (p.industrias.length === 0 || !p.consentimiento) {
      errorBol.textContent =
        p.industrias.length === 0
          ? 'Elija al menos una industria.'
          : 'Para recibir el boletín debe autorizar el tratamiento de sus datos.';
      errorBol.hidden = false;
      okBol.hidden = true;
      return;
    }
    errorBol.hidden = true;
    guardarPreferencias(p);
    okBol.hidden = false;
  });
  pintarVista();

  // --- Beneficios, agenda y documentos ---
  pintarBeneficios(socios.beneficios);
  must('[data-agenda]').replaceChildren(
    ...socios.agenda.map((a) =>
      el('li', { class: 'agenda__item' }, [
        el('span', { class: 'agenda__date' }, [el('b', {}, [a.dia]), a.mes]),
        el('span', {}, [el('strong', {}, [a.titulo]), el('small', {}, [a.lugar])]),
      ]),
    ),
  );
  must('[data-documentos]').replaceChildren(
    ...socios.documentos.map((d) =>
      el('li', { class: 'doc-list__item doc-list__item--icon' }, [
        icono('file-text', PATHS.sprite),
        el('span', {}, [d.titulo, el('small', {}, [d.tipo])]),
      ]),
    ),
  );
}
