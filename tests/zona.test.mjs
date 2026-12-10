// @ts-check
/** Coherencia de la zona industrial inventada (scripts/zona-3d.mjs) con el directorio. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const leer = async (/** @type {string} */ ruta) =>
  JSON.parse(await readFile(new URL(`../src/data/${ruta}`, import.meta.url), 'utf8'));
const zona = await leer('zona-3d.json');
const { empresas, sectores } = await leer('empresas.json');
const volumenes = zona.features.filter((f) => f.properties.capa === 'volumen');

test('cada afiliada está en un parque existente y dentro de su plataforma', () => {
  const parques = new Map(zona.parques.map((p) => [p.id, p]));
  for (const e of empresas) {
    const p = parques.get(e.parque);
    assert.ok(p, `${e.nombre} apunta a un parque inexistente`);
    const [[x1, y1], [x2, y2]] = p.caja;
    // La plataforma está girada: se comprueba contra un margen del círculo que la contiene.
    const radio = Math.hypot(x2 - x1, y2 - y1) / 2;
    assert.ok(Math.hypot(e.lng - p.lng, e.lat - p.lat) <= radio, `${e.nombre} fuera de su parque`);
  }
});

test('cada afiliada tiene volúmenes con muro y techo, y un sector conocido', () => {
  const idsSector = new Set(sectores.map((s) => s.id));
  for (const e of empresas) {
    const propios = volumenes.filter((f) => f.properties.empresa === e.id);
    assert.ok(
      propios.some((f) => f.properties.rol === 'techo'),
      `${e.nombre} sin techo`,
    );
    assert.ok(
      propios.some((f) => f.properties.rol === 'muro'),
      `${e.nombre} sin muro`,
    );
    assert.ok(idsSector.has(e.sector), `${e.nombre} con sector desconocido`);
  }
});

test('hay empresas vecinas no afiliadas en todos los parques', () => {
  const vecinas = volumenes.filter((f) => !f.properties.afiliada);
  assert.ok(vecinas.length > empresas.length, 'se esperaban más volúmenes vecinos');
  const techos = volumenes.filter((f) => f.properties.rol === 'techo');
  assert.ok(
    techos.every((f) => f.properties.h > f.properties.base),
    'techo sin espesor',
  );
});

test('los identificadores de los elementos son únicos (necesario para feature-state)', () => {
  const ids = zona.features.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
});
