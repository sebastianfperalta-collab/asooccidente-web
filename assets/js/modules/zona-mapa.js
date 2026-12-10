// @ts-check
/**
 * Mapa 2.0 de la zona industrial: un único mapa real (MapLibre sobre vías de OpenStreetMap) con
 * la interacción y el lenguaje visual del antiguo mapa ilustrado.
 *
 * Escena
 *  - Volúmenes básicos por tipo de edificio (bodega, fábrica, tanques, oficinas, nave), árboles
 *    y patios. Las afiliadas llevan el techo del color de su sector; las empresas vecinas que no
 *    hacen parte de la asociación quedan en gris.
 *  - Portada animada: vuelo de entrada y giro lento de la cámara.
 *  - Tráfico simulado en todas las vías reales (carros, furgones, tractomulas y buses en su
 *    carril) y flujo de carga animado sobre las vías principales.
 *
 * Interacción
 *  - Filtro dentro del mapa (texto, sector y parque): lo que no coincide pierde el color.
 *  - Clic en un parque o en su rótulo: la cámara vuela a ese parque.
 *  - Clic en una afiliada (pin o edificio): vuelo en 3D al edificio, el resto se apaga y se
 *    despliega el panal hexagonal con su información. Escape lo cierra.
 *  - Controles: acercar, alejar, girar, vista 2D/3D y volver a toda la zona.
 * Los pines son botones reales (foco de teclado); la lista de la página es la alternativa accesible.
 */
import { PATHS } from '../config.js';
import { COLORES, estiloBase } from './map-style.js';
import { el, icono, prefersReducedMotion } from './dom.js';
import { filtrarEmpresas } from './filters.js';

const SPRITE = PATHS.sprite;
/** Ancho mínimo (px) del mapa para poner el panal al lado y no debajo. */
const ANCHO_LATERAL = 560;
const PITCH_3D = 55;
const BEARING_INICIAL = -20;
/** Encuadre de portada: cerca, inclinado y girando despacio sobre el corazón de la zona. */
const PORTADA = { zoom: 15.25, pitch: 62, bearing: -32 };
/** Grados por segundo del giro automático de la portada. */
const GIRO_PORTADA = 2.2;
const COLOR_MURO = '#ffffff';
const COLOR_MURO_VECINO = '#eceff3';
const COLOR_TECHO_VECINO = '#d7dde5';
const COLOR_APAGADO = '#e4e8ee';
let contador = 0;

/**
 * @typedef {Object} EstadoFiltros
 * @property {string} texto
 * @property {Set<string>} sectores
 * @property {Set<string>} parques
 */

/**
 * @typedef {Object} MapController
 * @property {(empresas: import('./data.js').Empresa[], estado?: EstadoFiltros) => void} setEmpresas
 * @property {(id: number) => void} seleccionar
 * @property {() => void} verZonaCompleta
 */

/**
 * @typedef {Object} OpcionesMapaZona
 * @property {import('./data.js').Sector[]} sectores
 * @property {import('./data.js').Empresa[]} empresas
 * @property {import('./data.js').ZonaIndustrial} zona
 * @property {boolean} [gestosCooperativos]  No captura la rueda del ratón (mapas incrustados).
 * @property {(id: number) => void} [onSeleccion]
 * @property {(filtros: EstadoFiltros) => void} [onFiltros]  La persona filtró desde el mapa.
 * @property {(mensaje: string) => void} [onEstado]
 */

/** Carga la hoja de estilos de MapLibre una sola vez. */
function cargarHojaDeEstilos() {
  if (document.querySelector('link[data-maplibre]')) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = el('link', { rel: 'stylesheet', href: PATHS.maplibreCss, 'data-maplibre': '' });
    link.addEventListener('load', () => resolve(undefined));
    link.addEventListener('error', () => reject(new Error('No se pudo cargar el CSS del mapa')));
    document.head.append(link);
  });
}

/**
 * Recorrido de un camión: puntos en metros locales y distancias acumuladas.
 * @param {number[][]} coords  [lng, lat]
 * @param {number} lat0
 */
function prepararRuta(coords, lat0) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const pts = coords.map(([x, y]) => [x * kx, y * ky]);
  const acumulado = [0];
  for (let i = 1; i < pts.length; i++)
    acumulado.push(
      acumulado[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
    );
  return { pts, acumulado, largo: acumulado.at(-1) ?? 0, kx, ky };
}

/**
 * Polígono de un rectángulo orientado (en [lng, lat]).
 * @param {{ kx: number, ky: number }} ruta
 * @param {number[]} centro  metros
 * @param {number} ang
 * @param {number} largo
 * @param {number} ancho
 */
function caja(ruta, centro, ang, largo, ancho) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const esquinas = [
    [-largo / 2, -ancho / 2],
    [largo / 2, -ancho / 2],
    [largo / 2, ancho / 2],
    [-largo / 2, ancho / 2],
    [-largo / 2, -ancho / 2],
  ];
  return [
    esquinas.map(([u, v]) => [
      (centro[0] + u * c - v * s) / ruta.kx,
      (centro[1] + u * s + v * c) / ruta.ky,
    ]),
  ];
}

/**
 * Crea el mapa de la zona industrial dentro del contenedor.
 * @param {HTMLElement} contenedor
 * @param {OpcionesMapaZona} opciones
 * @returns {Promise<MapController>}
 */
export async function crearMapaZona(contenedor, opciones) {
  const { sectores, empresas, zona, onEstado } = opciones;
  const sectoresPorId = new Map(sectores.map((s) => [s.id, s]));
  const empresasPorId = new Map(empresas.map((e) => [e.id, e]));
  const parquesPorId = new Map(zona.parques.map((p) => [p.id, p]));
  const animar = !prefersReducedMotion();
  const n = ++contador;

  // ------------------------------------------------------------------ Estructura
  const lienzo = el('div', { class: 'zona__lienzo' });
  const raiz = el('div', { class: 'iso zona' }, [lienzo]);
  contenedor.replaceChildren(raiz);

  const [maplibregl] = await Promise.all([import(PATHS.maplibre), cargarHojaDeEstilos()]);

  /** Caja que encierra todos los parques. */
  const limitesZona = zona.parques.reduce(
    (b, p) => [
      Math.min(b[0], p.caja[0][0], p.caja[1][0]),
      Math.min(b[1], p.caja[0][1], p.caja[1][1]),
      Math.max(b[2], p.caja[0][0], p.caja[1][0]),
      Math.max(b[3], p.caja[0][1], p.caja[1][1]),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
  const holgura = 0.03;
  const map = new maplibregl.Map({
    container: lienzo,
    style: estiloBase(),
    bounds: /** @type {any} */ (limitesZona),
    fitBoundsOptions: { padding: 40 },
    pitch: animar ? 20 : PORTADA.pitch,
    bearing: BEARING_INICIAL,
    maxPitch: 72,
    minZoom: 12.5,
    maxZoom: 19,
    maxBounds: [
      [limitesZona[0] - holgura, limitesZona[1] - holgura],
      [limitesZona[2] + holgura, limitesZona[3] + holgura],
    ],
    cooperativeGestures: opciones.gestosCooperativos ?? false,
    attributionControl: { compact: true },
    canvasContextAttributes: { antialias: true },
  });
  map
    .getCanvas()
    .setAttribute(
      'aria-label',
      'Mapa en 3D de la zona industrial. Cada pin es una empresa afiliada; también puede usar la lista.',
    );

  let cargado = false;
  map.on('error', (evento) => {
    if (cargado) console.warn('Aviso del mapa:', evento.error);
    else onEstado?.('No se pudo cargar el mapa. Use la lista de empresas.');
  });
  await new Promise((resolve) => map.on('load', resolve));
  cargado = true;
  const portada = {
    ...PORTADA,
    center: /** @type {[number, number]} */ ([zona.portada.lng, zona.portada.lat]),
  };

  // --------------------------------------------------------------------- Capas
  map.setLight({ anchor: 'map', color: '#ffffff', intensity: 0.42, position: [1.4, 200, 35] });
  map.addSource('zona', { type: 'geojson', data: /** @type {any} */ (zona) });
  const capa = (/** @type {string} */ nombre) => ['==', ['get', 'capa'], nombre];

  map.addLayer({
    id: 'z-plataforma',
    type: 'fill',
    source: 'zona',
    filter: capa('plataforma'),
    paint: {
      'fill-color': [
        'case',
        ['boolean', ['feature-state', 'hover'], false],
        '#fbe9df',
        ['boolean', ['feature-state', 'vacio'], false],
        '#eef1f4',
        '#e6ebf1',
      ],
    },
  });
  map.addLayer({
    id: 'z-plataforma-borde',
    type: 'line',
    source: 'zona',
    filter: capa('plataforma'),
    paint: {
      'line-color': [
        'case',
        ['boolean', ['feature-state', 'hover'], false],
        COLORES.flujo,
        '#c8d2dd',
      ],
      'line-width': 1.5,
      'line-dasharray': [3, 2],
    },
  });
  map.addLayer({
    id: 'z-lote',
    type: 'fill',
    source: 'zona',
    filter: capa('lote'),
    paint: { 'fill-color': '#f6f8fa', 'fill-outline-color': '#dbe2ea' },
  });
  map.addLayer({
    id: 'z-calle-borde',
    type: 'line',
    source: 'zona',
    filter: capa('calle'),
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': COLORES.viaBorde,
      'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 3, 18, 26],
    },
  });
  map.addLayer({
    id: 'z-calle',
    type: 'line',
    source: 'zona',
    filter: capa('calle'),
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': COLORES.via,
      'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 2, 18, 22],
    },
  });

  // Edificios reales de OpenStreetMap en volumen (sin los que quedan bajo un parque inventado).
  map.addLayer({
    id: 'z-contexto',
    type: 'fill-extrusion',
    source: 'base',
    filter: ['all', ['==', ['get', 'capa'], 'edificio'], ['!', ['has', 'oculto']]],
    paint: {
      'fill-extrusion-color': '#f4f6f9',
      'fill-extrusion-height': ['coalesce', ['get', 'h'], 6],
      'fill-extrusion-base': 0,
      'fill-extrusion-vertical-gradient': true,
    },
  });

  // Volúmenes: el color se recalcula según filtros, selección y hover (ver pintarVolumenes).
  map.addLayer({
    id: 'z-volumen',
    type: 'fill-extrusion',
    source: 'zona',
    filter: capa('volumen'),
    paint: {
      'fill-extrusion-color': COLOR_MURO,
      'fill-extrusion-height': ['get', 'h'],
      'fill-extrusion-base': ['get', 'base'],
      'fill-extrusion-vertical-gradient': true,
      'fill-extrusion-opacity': 1,
    },
  });
  map.addLayer({
    id: 'z-arbol',
    type: 'fill-extrusion',
    source: 'zona',
    filter: capa('arbol'),
    minzoom: 13.5,
    paint: {
      'fill-extrusion-color': '#a9cf9b',
      'fill-extrusion-height': ['get', 'h'],
      'fill-extrusion-base': ['get', 'base'],
    },
  });
  // Vehículos (ver iniciarTrafico): cada parte trae su color, altura y base.
  map.addSource('vehiculos', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });
  map.addLayer({
    id: 'z-vehiculo',
    type: 'fill-extrusion',
    source: 'vehiculos',
    minzoom: 13.8,
    paint: {
      'fill-extrusion-color': ['get', 'color'],
      'fill-extrusion-height': ['get', 'h'],
      'fill-extrusion-base': ['get', 'base'],
    },
  });

  // ------------------------------------------------------- Estado de filtros y color
  /** @type {EstadoFiltros} */
  const filtros = { texto: '', sectores: new Set(), parques: new Set() };
  /** @type {Set<number>} */
  let visibles = new Set(empresas.map((e) => e.id));
  /** @type {number | null} */
  let activo = null;
  /** @type {number | null} */
  let encima = null;

  const colorSector = /** @type {any} */ (['match', ['get', 'sector']]);
  for (const s of sectores) colorSector.push(s.id, s.color);
  colorSector.push(COLORES.flujo);

  /** Recalcula el color de muros y techos. */
  function pintarVolumenes() {
    const encendidas = activo !== null ? [activo] : [...visibles];
    const esEncendida = ['in', ['get', 'empresa'], ['literal', encendidas]];
    const esTecho = ['==', ['get', 'rol'], 'techo'];
    const atenuarVecinas = activo !== null;
    map.setPaintProperty('z-volumen', 'fill-extrusion-color', [
      'case',
      ['!', ['get', 'afiliada']],
      atenuarVecinas ? COLOR_APAGADO : ['case', esTecho, COLOR_TECHO_VECINO, COLOR_MURO_VECINO],
      ['!', esEncendida],
      ['case', esTecho, COLOR_APAGADO, '#f3f5f8'],
      esTecho,
      colorSector,
      ['==', ['get', 'empresa'], encima ?? -1],
      '#ffe9dd',
      COLOR_MURO,
    ]);
    map.setPaintProperty('z-arbol', 'fill-extrusion-color', atenuarVecinas ? '#dfe8dc' : '#a9cf9b');
    map.setPaintProperty(
      'z-contexto',
      'fill-extrusion-color',
      atenuarVecinas ? '#eef1f4' : '#f4f6f9',
    );
  }

  // --------------------------------------------------------------------- Pines
  /** @type {Map<number, { marcador: any, boton: HTMLButtonElement }>} */
  const pines = new Map();
  for (const empresa of empresas) {
    const sector = sectoresPorId.get(empresa.sector);
    const boton = /** @type {HTMLButtonElement} */ (
      el('button', {
        type: 'button',
        class: 'zpin',
        'aria-label': `${empresa.nombre}, ${sector?.nombre ?? empresa.sector}. Ver información`,
        'data-empresa': String(empresa.id),
      })
    );
    boton.style.setProperty('--sector', sector?.color ?? COLORES.flujo);
    const cabeza = el('span', { class: 'zpin__cabeza', 'aria-hidden': 'true' }, [
      icono(sector?.icono ?? 'factory', SPRITE),
    ]);
    boton.append(cabeza, el('span', { class: 'zpin__tallo', 'aria-hidden': 'true' }));
    boton.addEventListener('click', (e) => {
      e.stopPropagation();
      seleccionar(empresa.id);
    });
    boton.addEventListener('pointerenter', () => mostrarEtiqueta(empresa.nombre, boton));
    boton.addEventListener('focus', () => mostrarEtiqueta(empresa.nombre, boton));
    boton.addEventListener('pointerleave', ocultarEtiqueta);
    boton.addEventListener('blur', ocultarEtiqueta);
    const marcador = new maplibregl.Marker({ element: boton, anchor: 'bottom' })
      .setLngLat([empresa.lng, empresa.lat])
      .addTo(map);
    pines.set(empresa.id, { marcador, boton });
  }

  // Rótulos de parques (HTML: no requieren fuentes externas).
  /** @type {Map<string, HTMLButtonElement>} */
  const rotulos = new Map();
  for (const parque of zona.parques) {
    const afiliadasParque = empresas.filter((e) => e.parque === parque.id).length;
    const boton = /** @type {HTMLButtonElement} */ (
      el('button', { type: 'button', class: 'zparque', title: `Acercar a ${parque.nombre}` }, [
        el('span', { class: 'zparque__nombre' }, [parque.corto]),
        el('span', { class: 'zparque__municipio' }, [`${afiliadasParque} afiliadas`]),
      ])
    );
    boton.addEventListener('click', (e) => {
      e.stopPropagation();
      entrarEnParque(parque.id);
    });
    new maplibregl.Marker({ element: boton, anchor: 'center' })
      .setLngLat([parque.lng, parque.lat])
      .addTo(map);
    rotulos.set(parque.id, boton);
  }

  // ------------------------------------------------------- Controles e interfaz
  /** @param {string} accion @param {string} nombreIcono @param {string} rotulo */
  const boton = (accion, nombreIcono, rotulo) => {
    const b = el('button', {
      type: 'button',
      class: 'iso__boton',
      'data-accion': accion,
      'aria-label': rotulo,
      title: rotulo,
    });
    b.append(icono(nombreIcono, SPRITE));
    return b;
  };
  const botonVista = el(
    'button',
    {
      type: 'button',
      class: 'iso__boton zona__vista',
      'data-accion': 'vista',
      'aria-pressed': 'true',
      title: 'Alternar vista 2D / 3D',
    },
    ['3D'],
  );
  const controles = el(
    'div',
    { class: 'iso__controles', role: 'group', 'aria-label': 'Controles del mapa' },
    [
      boton('acercar', 'plus', 'Acercar'),
      boton('alejar', 'minus', 'Alejar'),
      boton('girar', 'rotate-ccw', 'Girar la vista'),
      botonVista,
      boton('restablecer', 'maximize-2', 'Ver toda la zona'),
    ],
  );
  const etiqueta = el('div', { class: 'iso__etiqueta', hidden: true, 'aria-hidden': 'true' });
  const panal = el('div', {
    class: 'iso__panal',
    hidden: true,
    tabindex: '-1',
    role: 'dialog',
    'aria-label': 'Información de la empresa',
  });
  const volver = el('button', { type: 'button', class: 'iso__volver', hidden: true }, [
    '← Ver toda la zona',
  ]);
  const seleccionPanel = el('aside', {
    class: 'iso__seleccion',
    hidden: true,
    'aria-label': 'Mi selección de empresas',
  });
  const vecina = el('div', { class: 'zona__vecina', hidden: true, role: 'status' });
  const leyenda = el('div', { class: 'zona__leyenda', 'aria-hidden': 'true' }, [
    el('span', { class: 'zona__muestra zona__muestra--afiliada' }),
    'Afiliada',
    el('span', { class: 'zona__muestra' }),
    'No afiliada',
  ]);

  // Filtro dentro del mapa
  const idPanel = `zona-filtros-${n}`;
  const botonFiltrar = el(
    'button',
    { type: 'button', class: 'iso__filtrar', 'aria-expanded': 'false', 'aria-controls': idPanel },
    [icono('filter', SPRITE), 'Filtrar el mapa'],
  );
  const insignia = el('span', { class: 'iso__insignia', hidden: true });
  botonFiltrar.append(insignia);
  const resultado = el('p', { class: 'iso__resultado', role: 'status' });
  const campoTexto = /** @type {HTMLInputElement} */ (
    el('input', {
      type: 'search',
      class: 'form__control',
      id: `${idPanel}-texto`,
      autocomplete: 'off',
      placeholder: 'Empresa, sector o dirección',
    })
  );
  const chipsSector = el('div', { class: 'chips', role: 'group', 'aria-label': 'Sector' });
  const chipsParque = el('div', {
    class: 'chips',
    role: 'group',
    'aria-label': 'Parque industrial',
  });
  const limpiar = el('button', { type: 'button', class: 'button button--small button--ghost' }, [
    'Limpiar filtros',
  ]);
  const panelFiltros = el('div', { class: 'iso__filtros-panel', id: idPanel, hidden: true }, [
    el('div', { class: 'form__field' }, [
      el('label', { class: 'form__label', for: `${idPanel}-texto` }, ['Buscar']),
      campoTexto,
    ]),
    el('div', {}, [el('p', { class: 'form__label' }, ['Sector']), chipsSector]),
    el('div', {}, [el('p', { class: 'form__label' }, ['Parque industrial']), chipsParque]),
    limpiar,
  ]);
  const barraFiltros = el('div', { class: 'iso__filtros' }, [
    el('div', { class: 'iso__filtros-barra' }, [botonFiltrar, resultado]),
    panelFiltros,
  ]);
  raiz.append(controles, barraFiltros, etiqueta, panal, volver, seleccionPanel, vecina, leyenda);

  /**
   * @param {HTMLElement} contenedorChips
   * @param {{ id: string, nombre: string, color?: string, total: number }[]} items
   * @param {Set<string>} activos
   */
  function pintarChips(contenedorChips, items, activos) {
    contenedorChips.replaceChildren(
      ...items.map((item) => {
        const hijos = [];
        if (item.color) {
          const punto = el('span', { class: 'chip__dot', 'aria-hidden': 'true' });
          punto.style.setProperty('--dot', item.color);
          hijos.push(punto);
        }
        hijos.push(item.nombre, el('span', { class: 'chip__total' }, [String(item.total)]));
        const chip = el(
          'button',
          { type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-id': item.id },
          hijos,
        );
        chip.addEventListener('click', () => {
          if (activos.has(item.id)) activos.delete(item.id);
          else activos.add(item.id);
          aplicarFiltros(true);
        });
        return chip;
      }),
    );
  }
  /** @param {string} clave @param {(e: import('./data.js').Empresa) => string} campo */
  const contar = (clave, campo) => empresas.filter((e) => campo(e) === clave).length;
  pintarChips(
    chipsSector,
    sectores.map((s) => ({ ...s, total: contar(s.id, (e) => e.sector) })),
    filtros.sectores,
  );
  pintarChips(
    chipsParque,
    zona.parques.map((p) => ({ id: p.id, nombre: p.nombre, total: contar(p.id, (e) => e.parque) })),
    filtros.parques,
  );

  function pintarEstadoFiltros() {
    for (const [cont, activos] of /** @type {const} */ ([
      [chipsSector, filtros.sectores],
      [chipsParque, filtros.parques],
    ]))
      for (const chip of cont.querySelectorAll('.chip'))
        chip.setAttribute('aria-pressed', String(activos.has(chip.getAttribute('data-id') ?? '')));
    if (campoTexto.value !== filtros.texto) campoTexto.value = filtros.texto;
    const total = filtros.sectores.size + filtros.parques.size + (filtros.texto ? 1 : 0);
    insignia.textContent = String(total);
    insignia.hidden = total === 0;
    limpiar.hidden = total === 0;
    resultado.textContent = `${visibles.size} de ${empresas.length} afiliadas`;
  }

  /** Aplica la visibilidad a pines, volúmenes y plataformas. */
  function pintarVisibles() {
    for (const [id, { boton: b }] of pines) b.hidden = !visibles.has(id);
    const conEmpresas = new Set(empresas.filter((e) => visibles.has(e.id)).map((e) => e.parque));
    for (const f of zona.features)
      if (f.properties.capa === 'plataforma')
        map.setFeatureState(
          { source: 'zona', id: f.id },
          { vacio: !conEmpresas.has(f.properties.parque) },
        );
    for (const [id, r] of rotulos) r.classList.toggle('is-vacio', !conEmpresas.has(id));
    if (activo !== null && !visibles.has(activo)) cerrarPanal();
    pintarVolumenes();
    pintarEstadoFiltros();
  }

  /** @param {boolean} deUsuario */
  function aplicarFiltros(deUsuario) {
    visibles = new Set(filtrarEmpresas(empresas, filtros).map((e) => e.id));
    pintarVisibles();
    if (!deUsuario) return;
    opciones.onFiltros?.({
      texto: filtros.texto,
      sectores: new Set(filtros.sectores),
      parques: new Set(filtros.parques),
    });
    if (filtros.parques.size === 1) entrarEnParque([...filtros.parques][0]);
  }
  campoTexto.addEventListener('input', () => {
    filtros.texto = campoTexto.value;
    aplicarFiltros(true);
  });
  limpiar.addEventListener('click', () => {
    filtros.texto = '';
    filtros.sectores.clear();
    filtros.parques.clear();
    aplicarFiltros(true);
  });
  botonFiltrar.addEventListener('click', () => {
    const abrir = botonFiltrar.getAttribute('aria-expanded') !== 'true';
    botonFiltrar.setAttribute('aria-expanded', String(abrir));
    panelFiltros.hidden = !abrir;
  });

  // -------------------------------------------------------------------- Cámara
  const duracion = (/** @type {number} */ ms) => (animar ? ms : 0);

  /** @param {string} id */
  function entrarEnParque(id) {
    const parque = parquesPorId.get(id);
    if (!parque) return;
    detenerOrbita();
    cerrarPanal(false);
    map.fitBounds(/** @type {any} */ (parque.caja), {
      padding: 60,
      pitch: PITCH_3D + 5,
      bearing: map.getBearing(),
      maxZoom: 17,
      duration: duracion(1400),
    });
  }

  function verZonaCompleta() {
    cerrarPanal(false);
    map.fitBounds(/** @type {any} */ (limitesZona), {
      padding: 40,
      pitch: PITCH_3D,
      bearing: BEARING_INICIAL,
      duration: duracion(1200),
    });
  }

  controles.addEventListener('click', (evento) => {
    const accion = /** @type {HTMLElement} */ (evento.target)
      .closest('[data-accion]')
      ?.getAttribute('data-accion');
    if (accion === 'acercar') map.zoomIn({ duration: duracion(300) });
    if (accion === 'alejar') map.zoomOut({ duration: duracion(300) });
    if (accion === 'girar') map.easeTo({ bearing: map.getBearing() - 45, duration: duracion(600) });
    if (accion === 'restablecer') verZonaCompleta();
    if (accion === 'vista') {
      const en3d = map.getPitch() > 5;
      map.easeTo({ pitch: en3d ? 0 : PITCH_3D, duration: duracion(700) });
      botonVista.textContent = en3d ? '2D' : '3D';
      botonVista.setAttribute('aria-pressed', String(!en3d));
    }
  });
  volver.addEventListener('click', verZonaCompleta);
  // De lejos se ven los parques; al acercarse aparecen los pines y se retiran los rótulos.
  const pintarDistancia = () => {
    const z = map.getZoom();
    raiz.classList.toggle('zona--lejos', z < 14.4);
    raiz.classList.toggle('zona--cerca', z > 15.7);
  };
  map.on('zoom', pintarDistancia);
  pintarDistancia();
  map.on('moveend', () => {
    volver.hidden = activo !== null || map.getZoom() < portada.zoom + 1.2;
  });

  // ------------------------------------------------- Hover y clic sobre la escena
  /** @type {number | string | null} */
  let parqueEncima = null;
  map.on('mousemove', (e) => {
    const [vol] = map.queryRenderedFeatures(e.point, { layers: ['z-volumen'] });
    const [plat] = vol ? [] : map.queryRenderedFeatures(e.point, { layers: ['z-plataforma'] });
    const nuevoEncima = vol?.properties.afiliada ? Number(vol.properties.empresa) : null;
    if (nuevoEncima !== encima) {
      encima = nuevoEncima;
      pintarVolumenes();
    }
    const idParque = plat?.id ?? null;
    if (idParque !== parqueEncima) {
      if (parqueEncima !== null)
        map.setFeatureState({ source: 'zona', id: parqueEncima }, { hover: false });
      if (idParque !== null && activo === null)
        map.setFeatureState({ source: 'zona', id: idParque }, { hover: true });
      parqueEncima = idParque;
    }
    map.getCanvas().style.cursor = vol || plat ? 'pointer' : '';
    if (vol && activo === null) {
      const texto = vol.properties.afiliada
        ? vol.properties.nombre
        : `${vol.properties.nombre} · no afiliada`;
      mostrarEtiquetaEn(texto, e.point.x, e.point.y - 12);
    } else ocultarEtiqueta();
  });
  map.on('mouseout', () => {
    ocultarEtiqueta();
    if (encima !== null) {
      encima = null;
      pintarVolumenes();
    }
  });
  map.on('click', (e) => {
    const [vol] = map.queryRenderedFeatures(e.point, { layers: ['z-volumen'] });
    if (vol?.properties.afiliada) return seleccionar(Number(vol.properties.empresa));
    if (vol) return mostrarVecina(vol.properties.nombre);
    const [plat] = map.queryRenderedFeatures(e.point, { layers: ['z-plataforma'] });
    if (plat && activo === null) entrarEnParque(plat.properties.parque);
  });

  /** @param {string} nombre */
  function mostrarVecina(nombre) {
    vecina.replaceChildren(
      el('strong', {}, [nombre]),
      el('span', {}, ['Empresa de la zona que aún no hace parte de ASOOCCIDENTE.']),
      el('a', { href: 'afiliacion.html' }, ['Invitarla a afiliarse →']),
    );
    vecina.hidden = false;
    clearTimeout(Number(vecina.dataset.temporizador));
    vecina.dataset.temporizador = String(setTimeout(() => (vecina.hidden = true), 5000));
  }

  /** @param {string} texto @param {number} x @param {number} y */
  function mostrarEtiquetaEn(texto, x, y) {
    etiqueta.textContent = texto;
    etiqueta.style.left = `${x}px`;
    etiqueta.style.top = `${y}px`;
    etiqueta.hidden = false;
  }
  /** @param {string} texto @param {HTMLElement} ancla */
  function mostrarEtiqueta(texto, ancla) {
    if (activo !== null) return;
    const caja = raiz.getBoundingClientRect();
    const p = ancla.getBoundingClientRect();
    mostrarEtiquetaEn(texto, p.left - caja.left + p.width / 2, p.top - caja.top - 6);
  }
  function ocultarEtiqueta() {
    etiqueta.hidden = true;
  }

  // ---------------------------------------------- "Mi selección" y panal de información
  /** @type {Set<number>} */
  const seleccion = new Set();
  function pintarSeleccion() {
    seleccionPanel.hidden = seleccion.size === 0;
    for (const [id, { boton: b }] of pines) b.classList.toggle('is-elegido', seleccion.has(id));
    const filas = [...seleccion].map((id) => {
      const quitar = el(
        'button',
        {
          type: 'button',
          class: 'iso__quitar',
          'aria-label': `Quitar ${empresasPorId.get(id)?.nombre}`,
        },
        ['×'],
      );
      quitar.addEventListener('click', () => alternarSeleccion(id));
      return el('li', {}, [el('span', {}, [empresasPorId.get(id)?.nombre ?? '']), quitar]);
    });
    const contactar = el('button', { type: 'button', class: 'button button--small' }, [
      'Solicitar contacto',
    ]);
    const aviso = el('p', { class: 'iso__aviso', role: 'status', hidden: true }, [
      'Solicitud enviada (demostración).',
    ]);
    contactar.addEventListener('click', () => (aviso.hidden = false));
    seleccionPanel.replaceChildren(
      el('h3', { class: 'iso__seleccion-titulo' }, [`Mi selección (${seleccion.size})`]),
      el('ul', {}, filas),
      contactar,
      aviso,
    );
  }
  /** @param {number} id */
  function alternarSeleccion(id) {
    if (seleccion.has(id)) seleccion.delete(id);
    else seleccion.add(id);
    pintarSeleccion();
    if (activo === id) pintarPanal(id);
  }

  /**
   * @param {string} posicion
   * @param {string} nombreIcono
   * @param {string} valor
   * @param {string} rotulo
   * @param {HTMLElement} [interactivoEl]
   */
  function celda(posicion, nombreIcono, valor, rotulo, interactivoEl) {
    const hex = interactivoEl ?? el('div', {});
    hex.classList.add('celda__hex');
    hex.append(
      icono(nombreIcono, SPRITE),
      el('span', { class: 'celda__valor' }, [valor]),
      el('span', { class: 'celda__rotulo' }, [rotulo]),
    );
    return el('li', { class: `celda celda--${posicion}` }, [hex]);
  }

  /** @param {number} id */
  function pintarPanal(id) {
    const empresa = empresasPorId.get(id);
    if (!empresa) return;
    const sector = sectoresPorId.get(empresa.sector);
    const enSeleccion = seleccion.has(id);
    const cerrar = el(
      'button',
      { type: 'button', class: 'iso__cerrar', 'aria-label': 'Cerrar y volver al mapa' },
      ['×'],
    );
    cerrar.addEventListener('click', () => cerrarPanal());
    const enlace = el('a', {
      href: empresa.sitioWeb,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': `Sitio web de ${empresa.nombre} (se abre en una pestaña nueva)`,
    });
    const agregar = el('button', {
      type: 'button',
      'aria-pressed': String(enSeleccion),
      'aria-label': enSeleccion ? 'Quitar de mi selección' : 'Agregar a mi selección',
    });
    agregar.addEventListener('click', () => alternarSeleccion(id));
    const parque = parquesPorId.get(empresa.parque);
    panal.style.setProperty('--sector', sector?.color ?? COLORES.flujo);
    panal.replaceChildren(
      el('header', { class: 'panal__cab' }, [
        el('div', {}, [
          el('h3', { class: 'panal__titulo', id: `panal-titulo-${n}-${id}` }, [empresa.nombre]),
          el('p', { class: 'panal__lugar' }, [empresa.direccion]),
        ]),
        cerrar,
      ]),
      el('ul', { class: 'panal__celdas' }, [
        celda(
          'centro',
          sector?.icono ?? 'factory',
          (sector?.nombre ?? '').split(/,| y /)[0],
          'sector',
        ),
        celda('nw', 'users', String(empresa.empleados), 'empleados'),
        celda('ne', 'calendar', String(empresa.anioAfiliacion), 'afiliada desde'),
        celda('e', 'map-pin', parque?.municipio ?? empresa.municipio, 'municipio'),
        celda('se', 'external-link', 'Visitar', 'sitio web', enlace),
        celda(
          'sw',
          enSeleccion ? 'check' : 'plus',
          enSeleccion ? 'En mi lista' : 'Agregar',
          'a mi selección',
          agregar,
        ),
        celda('w', 'briefcase', empresa.subsector, 'actividad'),
      ]),
      el('p', { class: 'panal__descripcion' }, [empresa.descripcion]),
    );
    panal.setAttribute('aria-labelledby', `panal-titulo-${n}-${id}`);
    panal.removeAttribute('aria-label');
  }

  /** @type {{ center: any, zoom: number, pitch: number, bearing: number } | null} */
  let camaraPrevia = null;

  /** @param {boolean} [volverCamara] */
  function cerrarPanal(volverCamara = true) {
    if (activo === null) return;
    const previo = activo;
    activo = null;
    panal.hidden = true;
    raiz.classList.remove('iso--enfoque');
    for (const { boton: b } of pines.values()) b.classList.remove('is-activo');
    pintarVolumenes();
    const previa = camaraPrevia;
    camaraPrevia = null;
    if (volverCamara && previa)
      map.easeTo({
        ...previa,
        padding: { top: 0, right: 0, bottom: 0, left: 0 },
        duration: duracion(1000),
      });
    else map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 });
    pines.get(previo)?.boton.focus({ preventScroll: true });
  }

  /** @param {number} id */
  function seleccionar(id) {
    const empresa = empresasPorId.get(id);
    const pin = pines.get(id);
    if (!empresa || !pin || pin.boton.hidden) return;
    detenerOrbita();
    if (activo === null)
      camaraPrevia = {
        center: map.getCenter(),
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      };
    activo = id;
    ocultarEtiqueta();
    vecina.hidden = true;
    for (const [otro, { boton: b }] of pines) b.classList.toggle('is-activo', otro === id);
    raiz.classList.add('iso--enfoque');
    pintarVolumenes();
    pintarPanal(id);
    const lateral = raiz.clientWidth >= ANCHO_LATERAL;
    raiz.dataset.disposicion = lateral ? 'lateral' : 'inferior';
    panal.hidden = false;
    volver.hidden = true;
    opciones.onSeleccion?.(id);
    const hueco = lateral
      ? { top: 40, bottom: 40, left: 20, right: panal.offsetWidth + 40 }
      : { top: 20, bottom: panal.offsetHeight + 20, left: 20, right: 20 };
    map.flyTo({
      center: [empresa.lng, empresa.lat],
      zoom: 17.4,
      pitch: 62,
      bearing: map.getBearing() + (animar ? 25 : 0),
      padding: hueco,
      duration: duracion(1800),
      essential: false,
    });
  }

  raiz.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (activo !== null) cerrarPanal();
    else if (botonFiltrar.getAttribute('aria-expanded') === 'true') {
      botonFiltrar.setAttribute('aria-expanded', 'false');
      panelFiltros.hidden = true;
      botonFiltrar.focus();
    }
  });

  // ---------------------------------------------------------- Portada animada
  // Entrada: de la vista general a la portada; luego la cámara gira despacio hasta que la
  // persona toca el mapa.
  let orbitando = false;
  const detenerOrbita = () => {
    orbitando = false;
  };
  for (const tipo of ['mousedown', 'touchstart', 'wheel', 'keydown'])
    raiz.addEventListener(tipo, detenerOrbita, { passive: true });
  if (animar) {
    map.flyTo({ ...portada, duration: 4200, curve: 1.3, essential: false });
    map.once('moveend', () => {
      if (activo !== null) return;
      orbitando = true;
      let previo = performance.now();
      const girar = (/** @type {number} */ ahora) => {
        if (!orbitando) return;
        const dt = Math.min(0.1, (ahora - previo) / 1000);
        previo = ahora;
        if (enPantalla && !document.hidden) map.setBearing(map.getBearing() + GIRO_PORTADA * dt);
        requestAnimationFrame(girar);
      };
      requestAnimationFrame(girar);
    });
  } else map.jumpTo(portada);

  // ---------------------------------------------------------------- Tráfico
  let enPantalla = true;
  new IntersectionObserver(([entrada]) => (enPantalla = entrada.isIntersecting)).observe(raiz);
  if (animar) iniciarTrafico();

  /**
   * Simula el tráfico: vehículos que recorren cada vía real en ambos sentidos, en su carril,
   * a velocidad constante por carril (así no se adelantan ni se montan unos sobre otros).
   */
  function iniciarTrafico() {
    const lat0 = zona.origen.lat;
    /** Mezcla y ritmo por clase de vía: separación (m), velocidad (m/s) y desplazamiento del carril (m). */
    const RITMO = {
      trunk: { sep: 42, vel: 22, carril: 3.6, mezcla: 'carga' },
      primary: { sep: 55, vel: 17, carril: 3.2, mezcla: 'carga' },
      secondary: { sep: 95, vel: 12, carril: 3, mezcla: 'urbana' },
      tertiary: { sep: 120, vel: 10, carril: 3, mezcla: 'urbana' },
      unclassified: { sep: 170, vel: 8, carril: 2.6, mezcla: 'urbana' },
      residential: { sep: 220, vel: 7, carril: 2.4, mezcla: 'urbana' },
      interna: { sep: 140, vel: 5, carril: 2.2, mezcla: 'interna' },
    };
    const MEZCLAS = {
      carga: ['mula', 'mula', 'mula', 'carro', 'carro', 'carro', 'furgon', 'furgon', 'bus'],
      urbana: ['carro', 'carro', 'carro', 'carro', 'furgon', 'furgon', 'mula'],
      interna: ['mula', 'furgon', 'montacargas'],
    };
    const COLORES_CARRO = [
      '#ffffff',
      '#ffffff',
      '#d9dee5',
      '#e55a24',
      '#201815',
      '#7d93ab',
      '#ffffff',
    ];
    /**
     * Partes de cada vehículo (u: desplazamiento a lo largo, l: largo, w: ancho, h: alto, b: base).
     * @type {Record<string, (color: string) => { u: number, l: number, w: number, h: number, b: number, color: string }[]>}
     */
    const MODELOS = {
      carro: (c) => [
        { u: 0, l: 4.3, w: 1.9, h: 1.25, b: 0.3, color: c },
        { u: -0.3, l: 2.3, w: 1.7, h: 1.95, b: 1.25, color: '#55657a' },
      ],
      furgon: (c) => [
        { u: -0.6, l: 4.8, w: 2.2, h: 2.7, b: 0.35, color: '#ffffff' },
        { u: 2.3, l: 1.3, w: 2.1, h: 2.1, b: 0.35, color: c },
      ],
      mula: (c) => [
        {
          u: -1.8,
          l: 11.5,
          w: 2.6,
          h: 4.2,
          b: 0.7,
          color: c === '#ffffff' ? '#eef1f5' : '#ffffff',
        },
        { u: 5.5, l: 2.7, w: 2.5, h: 3.5, b: 0.45, color: c === '#ffffff' ? COLORES.flujo : c },
      ],
      bus: () => [
        { u: 0, l: 12, w: 2.6, h: 3.1, b: 0.45, color: '#2a7f8e' },
        { u: 0, l: 11.4, w: 2.4, h: 3.5, b: 3.1, color: '#ffffff' },
      ],
      montacargas: () => [
        { u: 0, l: 2.4, w: 1.3, h: 1.6, b: 0.2, color: COLORES.flujo },
        { u: 1.5, l: 0.6, w: 1.2, h: 2.6, b: 0.2, color: '#4b5563' },
      ],
    };

    /** @type {{ ruta: ReturnType<typeof prepararRuta>, pos: number, vel: number, dir: number, carril: number, i: number, partes: ReturnType<typeof MODELOS.carro> }[]} */
    const vehiculos = [];
    let semilla = 7;
    const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    for (const f of zona.features) {
      const { capa: c, clase } = f.properties;
      if (c !== 'trafico' && c !== 'ruta') continue;
      const ritmo = RITMO[c === 'ruta' ? 'interna' : clase] ?? RITMO.residential;
      const ruta = prepararRuta(/** @type {any} */ (f.geometry).coordinates, lat0);
      // Doble calzada: un solo sentido y dos carriles; si no, un carril por sentido.
      const unSentido = f.properties.sentido === 1;
      const carriles = unSentido
        ? [
            { dir: 1, carril: -1.8, factor: 0.9 },
            { dir: 1, carril: 1.8, factor: 1.12 },
          ]
        : [
            { dir: 1, carril: ritmo.carril, factor: 1 },
            { dir: -1, carril: ritmo.carril, factor: 1 },
          ];
      for (const { dir, carril, factor } of carriles) {
        const vel = ritmo.vel * factor * (0.9 + azar() * 0.2);
        const cantidad = Math.max(1, Math.floor(ruta.largo / ritmo.sep));
        for (let k = 0; k < cantidad; k++) {
          const tipo = MEZCLAS[ritmo.mezcla][Math.floor(azar() * MEZCLAS[ritmo.mezcla].length)];
          const color = COLORES_CARRO[Math.floor(azar() * COLORES_CARRO.length)];
          vehiculos.push({
            ruta,
            // Reparto con algo de irregularidad, pero sin solapes (separación mínima de 18 m).
            pos: (k * ruta.largo) / cantidad + azar() * Math.max(0, ruta.largo / cantidad - 18),
            vel,
            dir,
            carril,
            i: 1,
            partes: MODELOS[tipo](color),
          });
        }
      }
    }

    const pasosFlujo = [
      [0, 4, 3],
      [0.5, 4, 2.5],
      [1, 4, 2],
      [1.5, 4, 1.5],
      [2, 4, 1],
      [2.5, 4, 0.5],
      [3, 4, 0],
      [0, 0.5, 3, 3.5],
      [0, 1, 3, 3],
      [0, 1.5, 3, 2.5],
      [0, 2, 3, 2],
      [0, 2.5, 3, 1.5],
      [0, 3, 3, 1],
      [0, 3.5, 3, 0.5],
    ];
    let ultimo = performance.now();
    let pasoFlujo = 0;
    let acumuladoFlujo = 0;
    const origen = /** @type {any} */ (map.getSource('vehiculos'));

    /** @param {number} ahora */
    function cuadro(ahora) {
      requestAnimationFrame(cuadro);
      const dt = Math.min(0.1, (ahora - ultimo) / 1000);
      if (dt < 1 / 40 || !enPantalla || document.hidden) return;
      ultimo = ahora;
      acumuladoFlujo += dt;
      if (acumuladoFlujo > 0.07) {
        acumuladoFlujo = 0;
        pasoFlujo = (pasoFlujo + 1) % pasosFlujo.length;
        map.setPaintProperty('flujo', 'line-dasharray', pasosFlujo[pasoFlujo]);
      }
      // Todos avanzan siempre; solo se dibujan los que están en pantalla y con zoom suficiente.
      for (const v of vehiculos) {
        v.pos += v.vel * dt;
        if (v.pos > v.ruta.largo) {
          v.pos -= v.ruta.largo;
          v.i = 1;
        }
      }
      if (map.getZoom() < 13.8) return;
      const vista = map.getBounds();
      const [oeste, sur, este, norte] = [
        vista.getWest(),
        vista.getSouth(),
        vista.getEast(),
        vista.getNorth(),
      ];
      const features = [];
      for (const v of vehiculos) {
        const { pts, acumulado, largo } = v.ruta;
        const s = v.dir > 0 ? v.pos : largo - v.pos;
        // Segmento actual (búsqueda incremental: el vehículo solo avanza).
        if (v.dir > 0) {
          while (v.i < acumulado.length - 1 && acumulado[v.i] < s) v.i++;
        } else {
          v.i = Math.min(v.i, acumulado.length - 1);
          if (v.i <= 1 || acumulado[v.i - 1] > s) v.i = acumulado.length - 1;
          while (v.i > 1 && acumulado[v.i - 1] > s) v.i--;
        }
        const i = v.i;
        const t = (s - acumulado[i - 1]) / (acumulado[i] - acumulado[i - 1] || 1);
        const [a, b] = [pts[i - 1], pts[i]];
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + (v.dir < 0 ? Math.PI : 0);
        const cx = a[0] + (b[0] - a[0]) * t + Math.sin(ang) * v.carril;
        const cy = a[1] + (b[1] - a[1]) * t - Math.cos(ang) * v.carril;
        const lng = cx / v.ruta.kx;
        const lat = cy / v.ruta.ky;
        if (lng < oeste || lng > este || lat < sur || lat > norte) continue;
        for (const p of v.partes)
          features.push({
            type: 'Feature',
            properties: { color: p.color, h: p.h, base: p.b },
            geometry: {
              type: 'Polygon',
              coordinates: caja(
                v.ruta,
                [cx + Math.cos(ang) * p.u, cy + Math.sin(ang) * p.u],
                ang,
                p.l,
                p.w,
              ),
            },
          });
      }
      origen.setData({ type: 'FeatureCollection', features });
    }
    requestAnimationFrame(cuadro);
  }

  pintarVisibles();

  return {
    setEmpresas(lista, estado) {
      visibles = new Set(lista.map((e) => e.id));
      if (estado) {
        filtros.texto = estado.texto;
        filtros.sectores.clear();
        estado.sectores.forEach((id) => filtros.sectores.add(id));
        filtros.parques.clear();
        estado.parques.forEach((id) => filtros.parques.add(id));
      }
      pintarVisibles();
    },
    seleccionar,
    verZonaCompleta,
  };
}
