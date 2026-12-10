// @ts-check
/**
 * Estilo cartográfico del mapa 2.0: base clara (gris azulado y blanco) sobre la que destacan los
 * volúmenes de la zona industrial y los acentos naranja de la marca.
 * No hay teselas ni glifos externos: la base se dibuja con data/osm-base.json (vías reales de
 * OpenStreetMap) y los rótulos son elementos HTML, así el mapa carga igual sin conexión.
 */
import { PATHS } from '../config.js';

/** Paleta del mapa (un solo lugar para ajustar el aspecto). */
export const COLORES = {
  fondo: '#eef2f6',
  verde: '#dfe9dc',
  agua: '#d3e4ef',
  viaBorde: '#d3dbe4',
  via: '#ffffff',
  viaPrincipal: '#fdfaf8',
  flujo: '#e55a24',
};

/**
 * Ancho de vía según clase y zoom. MapLibre exige que la interpolación por zoom sea la
 * expresión de más alto nivel, así que el `match` por clase va dentro de cada parada.
 * @param {[number, number]} principal  [ancho z12, ancho z18] de troncales/primarias
 * @param {[number, number]} secundaria
 * @param {[number, number]} local
 * @returns {any}
 */
export const ancho = (principal, secundaria, local) => [
  'interpolate',
  ['exponential', 1.6],
  ['zoom'],
  ...[
    [11, 0.33],
    [12, 1],
    [18, null],
  ].flatMap(([z, f]) => [
    z,
    [
      'match',
      ['get', 'clase'],
      ['trunk', 'primary'],
      f === null ? principal[1] : principal[0] * f,
      ['secondary', 'tertiary'],
      f === null ? secundaria[1] : secundaria[0] * f,
      f === null ? local[1] : local[0] * f,
    ],
  ]),
];

/** @returns {import('maplibre-gl').StyleSpecification} */
export function estiloBase() {
  return {
    version: 8,
    // Cielo y neblina: con la cámara inclinada el horizonte se funde en blanco azulado.
    sky: {
      'sky-color': '#e4ecf5',
      'horizon-color': '#f5f8fb',
      'fog-color': '#eef2f6',
      'sky-horizon-blend': 0.7,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.45,
      'atmosphere-blend': 0,
    },
    sources: {
      base: {
        type: 'geojson',
        data: PATHS.osmBase,
        attribution: '© colaboradores de OpenStreetMap',
      },
    },
    layers: [
      { id: 'fondo', type: 'background', paint: { 'background-color': COLORES.fondo } },
      {
        id: 'verde',
        type: 'fill',
        source: 'base',
        filter: ['==', ['get', 'capa'], 'verde'],
        paint: { 'fill-color': COLORES.verde },
      },
      {
        id: 'agua',
        type: 'fill',
        source: 'base',
        filter: ['==', ['get', 'capa'], 'agua'],
        paint: { 'fill-color': COLORES.agua },
      },
      {
        id: 'rio',
        type: 'line',
        source: 'base',
        filter: ['==', ['get', 'capa'], 'rio'],
        paint: { 'line-color': COLORES.agua, 'line-width': 2 },
      },
      {
        id: 'vias-borde',
        type: 'line',
        source: 'base',
        filter: ['==', ['get', 'capa'], 'via'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORES.viaBorde, 'line-width': ancho([8, 40], [5, 20], [2, 9]) },
      },
      {
        id: 'vias',
        type: 'line',
        source: 'base',
        filter: ['==', ['get', 'capa'], 'via'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'match',
            ['get', 'clase'],
            ['trunk', 'primary'],
            COLORES.viaPrincipal,
            COLORES.via,
          ],
          'line-width': ancho([6, 36], [3.5, 16], [1.2, 6.5]),
        },
      },
      {
        // Separador de carriles en las vías principales.
        id: 'vias-eje',
        type: 'line',
        source: 'base',
        minzoom: 14,
        filter: [
          'all',
          ['==', ['get', 'capa'], 'via'],
          ['match', ['get', 'clase'], ['trunk', 'primary'], true, false],
        ],
        paint: { 'line-color': COLORES.viaBorde, 'line-width': 1, 'line-dasharray': [4, 4] },
      },
      {
        // Flujo de carga animado (ver animarFlujo en zona-mapa.js).
        id: 'flujo',
        type: 'line',
        source: 'base',
        filter: [
          'all',
          ['==', ['get', 'capa'], 'via'],
          ['match', ['get', 'clase'], ['trunk', 'primary'], true, false],
        ],
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': COLORES.flujo,
          // Se desvanece al acercarse: de cerca el tráfico lo cuentan los vehículos.
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.8, 15.5, 0.35, 16.5, 0],
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 17, 3.2],
          'line-dasharray': [0, 4, 3],
        },
      },
    ],
  };
}
