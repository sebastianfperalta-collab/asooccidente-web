import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describirConteo, filtrarEmpresas, normalizar } from '../src/assets/js/modules/filters.js';
import { esEmpresaValida } from '../src/assets/js/modules/data.js';
import { markCurrentNav, parseFrontMatter, render } from '../scripts/build.mjs';

const empresas = [
  {
    id: 1,
    nombre: 'Logística Aurelio',
    sector: 'logistica',
    subsector: 'Logística',
    descripcion: 'Bodegaje',
    municipio: 'Mosquera',
    parque: 'siberia',
    lat: 1,
    lng: 1,
  },
  {
    id: 2,
    nombre: 'Plásticos Tornelia',
    sector: 'quimica-plasticos',
    subsector: 'Plásticos',
    descripcion: 'Inyección',
    municipio: 'Funza',
    parque: 'zol',
    lat: 1,
    lng: 1,
  },
];

test('normalizar quita tildes y mayúsculas', () => {
  assert.equal(normalizar('  Logística '), 'logistica');
});

test('filtrarEmpresas busca sin importar tildes', () => {
  assert.deepEqual(
    filtrarEmpresas(empresas, { texto: 'LOGISTICA' }).map((e) => e.id),
    [1],
  );
});

test('filtrarEmpresas combina texto y sectores; sin sectores devuelve todos', () => {
  assert.equal(filtrarEmpresas(empresas, {}).length, 2);
  assert.equal(filtrarEmpresas(empresas, { sectores: new Set(['quimica-plasticos']) }).length, 1);
  assert.equal(
    filtrarEmpresas(empresas, { texto: 'mosquera', sectores: new Set(['quimica-plasticos']) })
      .length,
    0,
  );
});

test('describirConteo usa singular y plural', () => {
  assert.equal(describirConteo(0), 'No se encontraron empresas');
  assert.equal(describirConteo(1), '1 empresa encontrada');
  assert.equal(describirConteo(5), '5 empresas encontradas');
});

test('esEmpresaValida rechaza registros incompletos', () => {
  assert.equal(esEmpresaValida(empresas[0]), true);
  assert.equal(esEmpresaValida({ id: 1, nombre: 'x', sector: 'a', lat: 'no', lng: 1 }), false);
});

test('build: front-matter, parciales y menú activo', () => {
  const { meta, body } = parseFrontMatter('---\ntitle: Hola\nnav: inicio\n---\n<p>x</p>');
  assert.equal(meta.title, 'Hola');
  assert.equal(body, '<p>x</p>');
  assert.equal(render('{{> a}}|{{title}}', { title: 'T' }, { a: 'P:{{title}}' }), 'P:T|T');
  assert.match(markCurrentNav('<a data-nav="inicio" href="x">', 'inicio'), /aria-current="page"/);
});

test('filtrarEmpresas filtra por parque y combina con sector', () => {
  assert.deepEqual(
    filtrarEmpresas(/** @type {any} */ (empresas), { parques: new Set(['zol']) }).map((e) => e.id),
    [2],
  );
  assert.equal(
    filtrarEmpresas(/** @type {any} */ (empresas), {
      parques: new Set(['zol']),
      sectores: new Set(['logistica']),
    }).length,
    0,
  );
});
