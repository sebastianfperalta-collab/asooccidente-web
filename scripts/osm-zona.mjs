/**
 * Convierte la extracción de OpenStreetMap (data-fuente/zona-occidente.osm) en la base
 * cartográfica del mapa (vías, edificios, verde y agua). Después de cambiarla, regenere la zona
 * inventada con scripts/zona-3d.mjs, que evita construir encima de las vías.
 * Uso: node scripts/osm-zona.mjs [archivo.osm]
 * Genera:
 *  - src/data/osm-base.json: base cartográfica propia (vías, edificios, verde, agua, industrial).
 * Datos © colaboradores de OpenStreetMap (ODbL).
 */
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'src/data/osm-base.json';
const VIAS_BASE = new Set([
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'service',
]);
const VERDE = new Set([
  'grass',
  'meadow',
  'park',
  'forest',
  'scrub',
  'recreation_ground',
  'pitch',
  'garden',
]);

const ENTRADA = process.argv[2] ?? 'data-fuente/zona-occidente.osm';

const xml = readFileSync(ENTRADA, 'utf8');
/** @type {Map<string, [number, number]>} */
const nodos = new Map();
for (const m of xml.matchAll(/<node id="(\d+)"[^>]*? lat="([\d.-]+)" lon="([\d.-]+)"/g)) {
  nodos.set(m[1], [Number(m[3]), Number(m[2])]);
}

const redondear = (/** @type {[number, number]} */ [x, y]) => [
  Math.round(x * 1e5) / 1e5,
  Math.round(y * 1e5) / 1e5,
];

/** @type {object[]} */
const base = [];
const cerrado = (/** @type {number[][]} */ c) =>
  c.length > 3 && c[0][0] === c.at(-1)?.[0] && c[0][1] === c.at(-1)?.[1];
const nivelesAAltura = (/** @type {Record<string,string>} */ t) =>
  Number(t['building:levels'])
    ? Number(t['building:levels']) * 3
    : t.building === 'industrial' || t.building === 'warehouse'
      ? 10
      : 6;
for (const m of xml.matchAll(/<way id="\d+"[^>]*>([\s\S]*?)<\/way>/g)) {
  const cuerpo = m[1];
  const refs = [...cuerpo.matchAll(/<nd ref="(\d+)"/g)].map((r) => r[1]);
  const tags = Object.fromEntries(
    [...cuerpo.matchAll(/<tag k="([^"]+)" v="([^"]*)"/g)].map((t) => [t[1], t[2]]),
  );
  const coords = refs
    .map((r) => nodos.get(r))
    .filter(Boolean)
    .map(redondear);
  if (coords.length < 2) continue;
  const poligono = cerrado(coords);
  if (VIAS_BASE.has(tags.highway)) {
    base.push({
      type: 'Feature',
      properties: { capa: 'via', clase: tags.highway, nombre: tags.name ?? '' },
      geometry: { type: 'LineString', coordinates: coords },
    });
  } else if (poligono && tags.building) {
    base.push({
      type: 'Feature',
      properties: { capa: 'edificio', h: nivelesAAltura(tags) },
      geometry: { type: 'Polygon', coordinates: [coords] },
    });
  } else if (
    poligono &&
    (VERDE.has(tags.landuse) || VERDE.has(tags.leisure) || VERDE.has(tags.natural))
  ) {
    base.push({
      type: 'Feature',
      properties: { capa: 'verde' },
      geometry: { type: 'Polygon', coordinates: [coords] },
    });
  } else if (poligono && (tags.natural === 'water' || tags.landuse === 'reservoir')) {
    base.push({
      type: 'Feature',
      properties: { capa: 'agua' },
      geometry: { type: 'Polygon', coordinates: [coords] },
    });
  } else if (tags.waterway === 'river' || tags.waterway === 'stream') {
    base.push({
      type: 'Feature',
      properties: { capa: 'rio' },
      geometry: { type: 'LineString', coordinates: coords },
    });
  } else if (poligono && tags.landuse === 'industrial') {
    base.push({
      type: 'Feature',
      properties: { capa: 'industrial' },
      geometry: { type: 'Polygon', coordinates: [coords] },
    });
  }
}

writeFileSync(BASE, `${JSON.stringify({ type: 'FeatureCollection', features: base })}\n`);
console.log(`${base.length} elementos base → ${BASE}`);
