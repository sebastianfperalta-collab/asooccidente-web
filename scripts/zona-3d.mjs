// @ts-check
/**
 * Genera la zona industrial inventada del mapa 2.0.
 *
 * Entrada: src/data/osm-base.json (vías reales de OpenStreetMap, solo para no construir encima).
 * Además marca en src/data/osm-base.json los edificios reales que quedan dentro de un parque
 * (`oculto: true`); vuelva a ejecutarlo después de scripts/osm-zona.mjs.
 *
 * Salidas:
 *   - src/data/zona-3d.json  → GeoJSON con plataformas de parque, lotes, calles internas,
 *                              volúmenes de edificios (muros y techos), árboles y rutas de camiones.
 *   - src/data/empresas.json → empresas afiliadas inventadas con su lote y tipo de edificio.
 *
 * Todo es de relleno: nombres, ubicaciones y cifras son ficticios. La generación es determinista
 * (misma semilla → mismo resultado), así los cambios en el repositorio son revisables.
 *
 * Uso: node scripts/zona-3d.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';

const RAIZ = new URL('../src/data/', import.meta.url);

// ------------------------------------------------------------------ Utilidades
/** Generador pseudoaleatorio con semilla (mulberry32). */
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r = azar(80);
const entre = (a, b) => a + (b - a) * r();
const elegir = (lista) => lista[Math.floor(r() * lista.length)];
const redondear = (n, d = 6) => Math.round(n * 10 ** d) / 10 ** d;

/** Glorieta de Siberia: origen del sistema local en metros. */
const ORIGEN = { lng: -74.15633, lat: 4.75878 };
const M_LNG = 111320 * Math.cos((ORIGEN.lat * Math.PI) / 180);
const M_LAT = 110540;
/** @param {[number, number]} p metros → [lng, lat] */
const aGeo = ([x, y]) => [redondear(ORIGEN.lng + x / M_LNG), redondear(ORIGEN.lat + y / M_LAT)];
/** @param {number[]} c [lng, lat] → metros */
const aMetros = (c) => [(c[0] - ORIGEN.lng) * M_LNG, (c[1] - ORIGEN.lat) * M_LAT];

/** Distancia de un punto a un segmento. */
function distSeg(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

// ------------------------------------------------------------- Vías reales (obstáculos)
const base = JSON.parse(await readFile(new URL('osm-base.json', RAIZ), 'utf8'));
const MARGEN = { trunk: 48, primary: 38, secondary: 28, tertiary: 20, residential: 12 };
/** @type {{ a: number[], b: number[], m: number }[]} */
const segmentos = [];
for (const f of base.features) {
  const { capa, clase } = f.properties;
  if (capa !== 'via' || !(clase in MARGEN)) continue;
  const lineas =
    f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const linea of lineas) {
    const pts = linea.map(aMetros);
    if (!pts.some((p) => Math.hypot(p[0], p[1]) < 4500)) continue;
    for (let i = 1; i < pts.length; i++)
      segmentos.push({ a: pts[i - 1], b: pts[i], m: MARGEN[clase] });
  }
}
/** true si el punto queda lejos de toda vía real. */
const libre = (p, extra = 0) => segmentos.every((s) => distSeg(p, s.a, s.b) > s.m + extra);

// ---------------------------------------------------------------- Geometría local
/** Marco de un parque: centro, ángulo y ejes. */
function marco(cx, cy, ang) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  /** (u, v) del parque → metros */
  return (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
}
/** Rectángulo (u, v, ancho, fondo, giro extra) como anillo en [lng, lat]. */
function rect(T, u, v, w, d) {
  const anillo = [
    [u - w / 2, v - d / 2],
    [u + w / 2, v - d / 2],
    [u + w / 2, v + d / 2],
    [u - w / 2, v + d / 2],
    [u - w / 2, v - d / 2],
  ].map(([a, b]) => aGeo(T(a, b)));
  return [anillo];
}
function circulo(T, u, v, radio, lados = 20) {
  const anillo = [];
  for (let i = 0; i <= lados; i++) {
    const t = (i / lados) * Math.PI * 2;
    anillo.push(aGeo(T(u + Math.cos(t) * radio, v + Math.sin(t) * radio)));
  }
  return [anillo];
}

// --------------------------------------------------------------------- Catálogos
const SECTORES = [
  {
    id: 'alimentos',
    nombre: 'Alimentos y agroindustria',
    color: '#E55A24',
    icono: 'wheat',
    edificio: 'fabrica',
  },
  {
    id: 'quimica-plasticos',
    nombre: 'Química, plásticos y caucho',
    color: '#2A7F8E',
    icono: 'flask-conical',
    edificio: 'tanques',
  },
  {
    id: 'metalmecanica',
    nombre: 'Metalmecánica y electromecánica',
    color: '#4B5563',
    icono: 'cog',
    edificio: 'fabrica',
  },
  {
    id: 'logistica',
    nombre: 'Logística y distribución',
    color: '#E0A100',
    icono: 'truck',
    edificio: 'bodega',
  },
  {
    id: 'textil-empaques',
    nombre: 'Textil, empaques y manufactura',
    color: '#7A4E9C',
    icono: 'shirt',
    edificio: 'nave',
  },
  {
    id: 'salud-cuidado',
    nombre: 'Salud y cuidado personal',
    color: '#C23B5A',
    icono: 'heart-pulse',
    edificio: 'oficinas',
  },
  {
    id: 'servicios-ambiente',
    nombre: 'Servicios y ambiente',
    color: '#3F8A47',
    icono: 'recycle',
    edificio: 'tanques',
  },
];

/** Empresas afiliadas inventadas: [nombre, sector, subsector, descripción]. */
const AFILIADAS = [
  [
    'Molinos La Sabana',
    'alimentos',
    'Harinas y cereales',
    'Molienda de trigo y maíz para panaderías de la región.',
  ],
  [
    'Lácteos Altoverde',
    'alimentos',
    'Lácteos',
    'Procesamiento de leche, yogures y quesos frescos.',
  ],
  [
    'Panificadora Trigal',
    'alimentos',
    'Panadería industrial',
    'Pan empacado y productos horneados para grandes superficies.',
  ],
  [
    'Cafés del Occidente',
    'alimentos',
    'Café y bebidas',
    'Tostión y empaque de café de origen colombiano.',
  ],
  [
    'Polímeros Andinos',
    'quimica-plasticos',
    'Plásticos',
    'Inyección y soplado de envases plásticos.',
  ],
  [
    'Químicos Cordillera',
    'quimica-plasticos',
    'Químicos industriales',
    'Mezcla y distribución de químicos para limpieza industrial.',
  ],
  [
    'Cauchos Nimbus',
    'quimica-plasticos',
    'Caucho',
    'Piezas de caucho técnico para la industria automotriz.',
  ],
  [
    'Pinturas Arcoíris',
    'quimica-plasticos',
    'Pinturas',
    'Pinturas arquitectónicas e industriales a base de agua.',
  ],
  [
    'Aceros Sabana',
    'metalmecanica',
    'Estructuras metálicas',
    'Corte, doblez y soldadura de estructuras de acero.',
  ],
  [
    'Electromecánica Vértice',
    'metalmecanica',
    'Tableros eléctricos',
    'Diseño y ensamble de tableros y subestaciones.',
  ],
  [
    'Forjas del Puente',
    'metalmecanica',
    'Forja y mecanizado',
    'Mecanizado CNC de piezas de precisión.',
  ],
  [
    'Motores Cóndor',
    'metalmecanica',
    'Motores y bombas',
    'Reparación y fabricación de motores y bombas industriales.',
  ],
  [
    'Transportes Ruta 80',
    'logistica',
    'Transporte de carga',
    'Carga terrestre nacional con flota propia.',
  ],
  [
    'Centro de Distribución Ágora',
    'logistica',
    'Almacenamiento',
    'Bodegaje y preparación de pedidos para comercio electrónico.',
  ],
  [
    'Frío Express',
    'logistica',
    'Cadena de frío',
    'Almacenamiento refrigerado y distribución urbana.',
  ],
  [
    'Operadora Logística Kairos',
    'logistica',
    'Operación logística',
    'Logística de importación y nacionalización.',
  ],
  [
    'Empaques Origami',
    'textil-empaques',
    'Cartón corrugado',
    'Cajas y empaques de cartón a la medida.',
  ],
  ['Textiles Hilandina', 'textil-empaques', 'Textil', 'Tejido plano y acabados para dotaciones.'],
  [
    'Confecciones Lumbre',
    'textil-empaques',
    'Confección',
    'Ropa de trabajo y uniformes corporativos.',
  ],
  [
    'Etiquetas Prisma',
    'textil-empaques',
    'Etiquetas',
    'Impresión flexográfica de etiquetas y mangas.',
  ],
  [
    'Laboratorios Salvia',
    'salud-cuidado',
    'Farmacéutica',
    'Medicamentos genéricos de venta libre.',
  ],
  [
    'Cosméticos Brisa',
    'salud-cuidado',
    'Cosmética',
    'Cuidado personal y fragancias para marcas propias.',
  ],
  [
    'Dispositivos Médicos Aura',
    'salud-cuidado',
    'Dispositivos médicos',
    'Insumos hospitalarios desechables.',
  ],
  [
    'Ecoaguas',
    'servicios-ambiente',
    'Tratamiento de agua',
    'Plantas de tratamiento de aguas residuales industriales.',
  ],
  [
    'Reciclajes Ciclo Verde',
    'servicios-ambiente',
    'Aprovechamiento',
    'Recuperación de plástico, cartón y metal.',
  ],
  [
    'Energía Solar Zenit',
    'servicios-ambiente',
    'Energía',
    'Instalación de techos solares para naves industriales.',
  ],
  [
    'Seguridad Integral Atalaya',
    'servicios-ambiente',
    'Seguridad industrial',
    'Elementos de protección y señalización.',
  ],
  [
    'Maderas El Roble',
    'textil-empaques',
    'Estibas y madera',
    'Estibas y embalajes de madera certificada.',
  ],
];

/** Empresas de la zona que no hacen parte de la asociación (solo nombre y tipo de volumen). */
const NO_AFILIADAS = [
  'Bodegas San Mateo',
  'Distribuidora Orión',
  'Fundiciones Tauro',
  'Plásticos Mirador',
  'Logística Pegaso',
  'Industrias Calima',
  'Almacenes Delta',
  'Talleres El Ocaso',
  'Hielo Polar',
  'Cartones Andes',
  'Parque de Bodegas Ceiba',
  'Carrocerías Titán',
  'Vidrios Cristalia',
  'Muebles Nogal',
  'Concretos Basalto',
  'Lavandería Industrial Nube',
  'Bodega 21',
  'Bodega 34',
  'Bodega 47',
  'Granos Vega',
  'Envases Omega',
  'Recuperadora Sur',
  'Transportes Andariegos',
  'Cueros del Valle',
  'Bodega 58',
  'Repuestos Ignea',
  'Agroinsumos Pradera',
  'Tubos Columbia',
  'Gases Altamira',
  'Bodega 63',
];

/** Parques inventados: centro en metros respecto a la glorieta y ángulo de la grilla. */
const PARQUES = [
  {
    id: 'altos-siberia',
    corto: 'Altos de Siberia',
    nombre: 'Parque Empresarial Altos de Siberia',
    municipio: 'Cota',
    descripcion: 'Bodegas y oficinas junto a la Autopista Medellín.',
    c: [-1500, -350],
    ang: -0.72,
    w: 540,
    d: 290,
    lotes: 6,
  },
  {
    id: 'la-ceiba',
    corto: 'La Ceiba',
    nombre: 'Centro Logístico La Ceiba',
    municipio: 'Cota',
    descripcion: 'Centros de distribución con acceso directo a la Calle 80.',
    c: [-450, -650],
    ang: 0.74,
    w: 560,
    d: 300,
    lotes: 6,
  },
  {
    id: 'los-puentes',
    corto: 'Los Puentes',
    nombre: 'Parque Industrial Los Puentes',
    municipio: 'Cota',
    descripcion: 'Manufactura y transformación sobre la vía a Cota.',
    c: [250, 300],
    ang: 0.74,
    w: 540,
    d: 290,
    lotes: 6,
  },
  {
    id: 'el-cortijo',
    corto: 'El Cortijo',
    nombre: 'Distrito Industrial El Cortijo',
    municipio: 'Cota',
    descripcion: 'Naves de manufactura liviana y talleres.',
    c: [-500, 650],
    ang: -0.72,
    w: 470,
    d: 280,
    lotes: 5,
  },
  {
    id: 'occidente-80',
    corto: 'Occidente 80',
    nombre: 'Zona Logística Occidente 80',
    municipio: 'Funza',
    descripcion: 'Patios de carga y bodegas de gran formato.',
    c: [-150, -1650],
    ang: -0.72,
    w: 560,
    d: 300,
    lotes: 6,
  },
  {
    id: 'la-isla',
    corto: 'La Isla',
    nombre: 'Parque Empresarial La Isla',
    municipio: 'Funza',
    descripcion: 'Laboratorios, oficinas y plantas de servicios.',
    c: [-2200, -1500],
    ang: 0.74,
    w: 470,
    d: 280,
    lotes: 5,
  },
  {
    id: 'la-pradera',
    corto: 'La Pradera',
    nombre: 'Parque Industrial La Pradera',
    municipio: 'Funza',
    descripcion: 'Plantas químicas y de tratamiento ambiental.',
    c: [-1300, -2350],
    ang: -0.72,
    w: 540,
    d: 290,
    lotes: 6,
  },
];

// --------------------------------------------------------------- Ubicar parques
/** Mueve el parque en espiral hasta que su plataforma no toque ninguna vía real. */
/** Plataformas ya construidas (para no poner contexto encima). */
const ocupados = [];
/** true si el punto cae dentro de alguna plataforma (más un margen). */
const enParque = (q, margen = 30) =>
  ocupados.some(({ cx, cy, ang, w, d }) => {
    const dx = q[0] - cx;
    const dy = q[1] - cy;
    const u = dx * Math.cos(ang) + dy * Math.sin(ang);
    const v = -dx * Math.sin(ang) + dy * Math.cos(ang);
    return Math.abs(u) < w / 2 + margen && Math.abs(v) < d / 2 + margen;
  });

function ubicar(p) {
  const muestras = [];
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 6; j++) muestras.push([(-0.5 + i / 8) * p.w, (-0.5 + j / 6) * p.d]);
  for (let paso = 0; paso < 400; paso++) {
    const a = paso * 0.9;
    const radio = paso * 6;
    const cx = p.c[0] + Math.cos(a) * radio;
    const cy = p.c[1] + Math.sin(a) * radio;
    const T = marco(cx, cy, p.ang);
    if (muestras.every(([u, v]) => libre(T(u, v), 6))) return { cx, cy, T };
  }
  throw new Error(`No hay espacio libre para el parque ${p.id}`);
}

// ------------------------------------------------------- Volúmenes por tipo de edificio
/**
 * Partes de un edificio dentro de su lote (u a lo largo de la calle interna, v hacia el fondo).
 * Cada parte: { forma, u, v, w, d, radio, h, base, rol } con rol 'muro' | 'techo' | 'detalle'.
 */
function partes(tipo, L, P) {
  const lista = [];
  const caja = (u, v, w, d, h, rol = 'muro', base = 0) =>
    lista.push({ forma: 'rect', u, v, w, d, h, base, rol });
  const cil = (u, v, radio, h, rol = 'muro', base = 0) =>
    lista.push({ forma: 'circ', u, v, radio, h, base, rol });
  const techo = (u, v, w, d, h) => caja(u, v, w - 1.2, d - 1.2, h + 0.9, 'techo', h);
  if (tipo === 'bodega') {
    const w = L * 0.86;
    const d = P * 0.6;
    const h = entre(10, 13);
    caja(0, d / 2 + 6, w, d, h);
    techo(0, d / 2 + 6, w, d, h);
    for (let i = 0; i < 5; i++) caja(-w / 2 + w * (0.15 + i * 0.175), 4.5, 4.5, 3, 4.2, 'detalle');
  } else if (tipo === 'fabrica') {
    const w = L * 0.68;
    const d = P * 0.55;
    const h = entre(8, 10);
    caja(-L * 0.08, d / 2 + 8, w, d, h);
    techo(-L * 0.08, d / 2 + 8, w, d, h);
    caja(L * 0.33, 10, L * 0.24, 14, h + 6);
    techo(L * 0.33, 10, L * 0.24, 14, h + 6);
    cil(L * 0.3, d + 4, 2.2, entre(26, 32), 'detalle');
  } else if (tipo === 'tanques') {
    caja(-L * 0.24, 13, L * 0.38, 18, 8);
    techo(-L * 0.24, 13, L * 0.38, 18, 8);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const u = L * 0.02 + i * 13;
      for (const v of [14, 31]) {
        const h = entre(11, 15);
        cil(u, v, 5.6, h);
        cil(u, v, 4.7, h + 0.9, 'techo', h);
      }
    }
  } else if (tipo === 'oficinas') {
    caja(0, P * 0.3, L * 0.7, P * 0.42, 7);
    techo(0, P * 0.3, L * 0.7, P * 0.42, 7);
    const h = entre(26, 38);
    caja(-L * 0.12, P * 0.32, L * 0.32, P * 0.3, h);
    techo(-L * 0.12, P * 0.32, L * 0.32, P * 0.3, h);
  } else {
    // nave: dos módulos paralelos de altura distinta
    const h = entre(8, 11);
    caja(-L * 0.2, P * 0.36, L * 0.42, P * 0.58, h);
    techo(-L * 0.2, P * 0.36, L * 0.42, P * 0.58, h);
    caja(L * 0.24, P * 0.32, L * 0.4, P * 0.5, h - 2);
    techo(L * 0.24, P * 0.32, L * 0.4, P * 0.5, h - 2);
  }
  return lista;
}

// --------------------------------------------------------------------- Construcción
/** @type {any[]} */
const features = [];
const parques = [];
const empresas = [];
let fid = 1;
const add = (props, geometry) =>
  features.push({ type: 'Feature', id: fid++, properties: props, geometry });

// Reparto: cada parque recibe una mezcla de afiliadas y no afiliadas.
const colaAfiliadas = AFILIADAS.map((a, i) => ({ i, a }));
const colaNo = [...NO_AFILIADAS];
let idEmpresa = 1;

for (const p of PARQUES) {
  const { cx, cy, T } = ubicar(p);
  ocupados.push({ cx, cy, ang: p.ang, w: p.w, d: p.d });
  const geo = aGeo([cx, cy]);
  parques.push({
    id: p.id,
    nombre: p.nombre,
    corto: p.corto,
    municipio: p.municipio,
    descripcion: p.descripcion,
    lng: geo[0],
    lat: geo[1],
    caja: [aGeo(T(-p.w / 2, -p.d / 2)), aGeo(T(p.w / 2, p.d / 2))],
  });
  add(
    { capa: 'plataforma', parque: p.id },
    { type: 'Polygon', coordinates: rect(T, 0, 0, p.w, p.d) },
  );
  // Calle interna a lo largo del parque y dos accesos.
  const calle = [aGeo(T(-p.w / 2 + 6, 0)), aGeo(T(p.w / 2 - 6, 0))];
  add({ capa: 'calle', parque: p.id }, { type: 'LineString', coordinates: calle });
  add({ capa: 'ruta', parque: p.id }, { type: 'LineString', coordinates: calle });

  // Cupo de afiliadas proporcional al tamaño del parque; el resto de lotes, empresas vecinas.
  const totalLotes = PARQUES.reduce((n, q) => n + q.lotes * 2, 0);
  const cupo =
    p === PARQUES.at(-1)
      ? colaAfiliadas.length
      : Math.min(colaAfiliadas.length, Math.round((AFILIADAS.length * p.lotes * 2) / totalLotes));
  const indices = [...Array(p.lotes * 2).keys()].sort(() => r() - 0.5).slice(0, cupo);
  const lotesAfiliados = new Set(indices);
  const L = (p.w - 24) / p.lotes;
  const P = p.d / 2 - 14;
  let k = 0;
  for (const lado of [-1, 1]) {
    for (let i = 0; i < p.lotes; i++) {
      const uLote = -p.w / 2 + 12 + L * (i + 0.5);
      // Marco del lote: v crece desde la calle hacia el fondo del parque.
      const TL = (u, v) => T(uLote + u, lado * (9 + v));
      add(
        { capa: 'lote', parque: p.id },
        { type: 'Polygon', coordinates: rect(TL, 0, P / 2, L - 6, P) },
      );

      // ~45 % afiliadas; el resto, empresas vecinas que no hacen parte de la asociación.
      const esAfiliada = colaAfiliadas.length > 0 && lotesAfiliados.has(k);
      let props;
      let tipo;
      if (esAfiliada) {
        const { a } = colaAfiliadas.splice(
          Math.floor(r() * Math.min(4, colaAfiliadas.length)),
          1,
        )[0];
        const [nombre, sector, subsector, descripcion] = a;
        const s = SECTORES.find((x) => x.id === sector);
        tipo = s.edificio;
        const id = idEmpresa++;
        const centro = aGeo(TL(0, P * 0.45));
        empresas.push({
          id,
          nombre,
          sector,
          subsector,
          descripcion,
          municipio: p.municipio,
          direccion: `${p.nombre}, ${tipo === 'bodega' ? 'bodega' : 'lote'} ${lado < 0 ? 'A' : 'B'}${i + 1}`,
          lat: centro[1],
          lng: centro[0],
          sitioWeb: `https://${nombre
            .toLowerCase()
            .normalize('NFD')
            .replace(/[^a-z]/g, '')}.example`,
          empleados: Math.round(entre(25, 420) / 5) * 5,
          anioAfiliacion: Math.round(entre(2004, 2025)),
          parque: p.id,
          edificio: tipo,
        });
        props = { empresa: id, afiliada: true, sector, nombre };
      } else {
        tipo = elegir(['bodega', 'nave', 'fabrica', 'bodega', 'tanques']);
        props = {
          empresa: 0,
          afiliada: false,
          sector: '',
          nombre: colaNo.shift() ?? 'Bodega particular',
        };
      }
      for (const parte of partes(tipo, L - 8, P)) {
        const geom =
          parte.forma === 'rect'
            ? rect(TL, parte.u, parte.v, parte.w, parte.d)
            : circulo(TL, parte.u, parte.v, parte.radio);
        add(
          {
            capa: 'volumen',
            rol: parte.rol,
            h: redondear(parte.h, 1),
            base: redondear(parte.base, 1),
            ...props,
          },
          { type: 'Polygon', coordinates: geom },
        );
      }
      k++;
    }
  }
  // Árboles en el borde del parque (copa octogonal).
  for (let u = -p.w / 2 + 8; u <= p.w / 2 - 8; u += 16) {
    for (const v of [-p.d / 2 + 4, p.d / 2 - 4]) {
      if (r() < 0.2) continue;
      const h = entre(6, 9);
      add(
        { capa: 'arbol', h: redondear(h, 1), base: redondear(h * 0.35, 1) },
        { type: 'Polygon', coordinates: circulo(T, u + entre(-3, 3), v, entre(2.6, 3.6), 8) },
      );
    }
  }
}

// --------------------------------------------------------- Edificios reales (OSM)
// El contexto son los edificios reales de OpenStreetMap, levantados en volumen por el mapa.
// Los que caen dentro de un parque inventado se marcan `oculto` para no chocar con sus lotes.
let ocultos = 0;
for (const f of base.features) {
  if (f.properties.capa !== 'edificio') continue;
  const anillo =
    f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0];
  const centro = anillo
    .map(aMetros)
    .reduce((t, q) => [t[0] + q[0] / anillo.length, t[1] + q[1] / anillo.length], [0, 0]);
  if (enParque(centro, 15)) {
    f.properties.oculto = true;
    ocultos++;
  } else delete f.properties.oculto;
}
await writeFile(new URL('osm-base.json', RAIZ), `${JSON.stringify(base)}\n`);

// --------------------------------------------------------------------- Tráfico
// Vías reales por donde circulan los vehículos (sin vías de servicio).
// En doble calzada OSM dibuja cada calzada como una vía de un solo sentido, en el sentido de
// circulación: si hay otra vía principal paralela a 10–45 m, la vía se marca `sentido: 1`.
const DENSIDAD = new Set([
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'residential',
  'unclassified',
]);
const viasTrafico = [];
for (const f of base.features) {
  const { capa, clase } = f.properties;
  if (capa !== 'via' || !DENSIDAD.has(clase)) continue;
  const lineas =
    f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const linea of lineas) {
    const pts = linea.map(aMetros).filter((q) => Math.hypot(q[0], q[1]) < 2600);
    if (pts.length < 2) continue;
    let largo = 0;
    for (let i = 1; i < pts.length; i++)
      largo += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (largo >= 60) viasTrafico.push({ clase, pts });
  }
}
/** Rumbo medio de una polilínea (en radianes, módulo π). */
const rumbo = (pts) => Math.atan2(pts.at(-1)[1] - pts[0][1], pts.at(-1)[0] - pts[0][0]);
for (const via of viasTrafico) {
  let sentido = 0;
  if (via.clase === 'trunk' || via.clase === 'primary') {
    const medio = via.pts[Math.floor(via.pts.length / 2)];
    sentido = viasTrafico.some((otra) => {
      if (otra === via || (otra.clase !== 'trunk' && otra.clase !== 'primary')) return false;
      let dif = Math.abs(rumbo(otra.pts) - rumbo(via.pts)) % Math.PI;
      dif = Math.min(dif, Math.PI - dif);
      if (dif > 0.45) return false;
      let d = Infinity;
      for (let i = 1; i < otra.pts.length; i++)
        d = Math.min(d, distSeg(medio, otra.pts[i - 1], otra.pts[i]));
      return d > 10 && d < 45;
    })
      ? 1
      : 0;
  }
  add(
    { capa: 'trafico', clase: via.clase, sentido },
    { type: 'LineString', coordinates: via.pts.map(aGeo) },
  );
}

// Punto de partida de la cámara: el centro de los tres parques más cercanos a la glorieta.
const cercanos = [...parques]
  .sort((a, b) => Math.hypot(...aMetros([a.lng, a.lat])) - Math.hypot(...aMetros([b.lng, b.lat])))
  .slice(0, 3);
const portada = {
  lng: redondear(cercanos.reduce((t, p) => t + p.lng, 0) / cercanos.length),
  lat: redondear(cercanos.reduce((t, p) => t + p.lat, 0) / cercanos.length),
};

const zona = {
  portada,
  _aviso:
    'Zona industrial inventada para la propuesta: parques, empresas y edificios son de relleno. Las vías provienen de OpenStreetMap.',
  origen: ORIGEN,
  parques,
  type: 'FeatureCollection',
  features,
};
await writeFile(new URL('zona-3d.json', RAIZ), JSON.stringify(zona));

const directorio = JSON.parse(await readFile(new URL('empresas.json', RAIZ), 'utf8'));
directorio._aviso = 'Empresas y ubicaciones inventadas para la propuesta (contenido de relleno).';
directorio.sectores = SECTORES.map((s) => ({
  id: s.id,
  nombre: s.nombre,
  color: s.color,
  icono: s.icono,
}));
directorio.empresas = empresas;
await writeFile(new URL('empresas.json', RAIZ), `${JSON.stringify(directorio, null, 2)}\n`);

const tra = features.filter((f) => f.properties.capa === 'trafico').length;
const vol = features.filter((f) => f.properties.capa === 'volumen').length;
console.log(
  `Parques: ${parques.length} · afiliadas: ${empresas.length} · volúmenes: ${vol} · edificios OSM ocultos: ${ocultos} · vías con tráfico: ${tra}`,
);
