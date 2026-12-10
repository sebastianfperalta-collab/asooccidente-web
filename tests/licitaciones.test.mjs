import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  armarBoletin,
  describirCierre,
  filtrarLicitaciones,
  formatearValor,
  hidratar,
} from '../src/assets/js/modules/licitaciones.js';

const hoy = new Date(2026, 11, 9);
const crudo = (extra) => ({
  id: 'X',
  industria: 'alimentos',
  entidad: 'Alcaldía',
  objeto: 'Víveres',
  modalidad: 'Mínima cuantía',
  unspsc: '50',
  valor: 1e8,
  ciudad: 'Funza',
  publicadoHace: 1,
  cierraEn: 3,
  ...extra,
});

test('hidratar convierte desplazamientos en fechas', () => {
  const l = hidratar(crudo({}), hoy);
  assert.equal(l.cierre.getDate(), 12);
  assert.equal(l.publicado.getDate(), 8);
});

test('filtrarLicitaciones filtra por industria y texto y ordena por cierre', () => {
  const lista = [
    hidratar(crudo({ id: 'A', cierraEn: 9 }), hoy),
    hidratar(crudo({ id: 'B', cierraEn: 2 }), hoy),
    hidratar(crudo({ id: 'C', industria: 'logistica', objeto: 'Bodegaje' }), hoy),
  ];
  assert.deepEqual(
    filtrarLicitaciones(lista, { industrias: new Set(['alimentos']), texto: '' }).map((l) => l.id),
    ['B', 'A'],
  );
  assert.deepEqual(
    filtrarLicitaciones(lista, { industrias: new Set(), texto: 'bodega' }).map((l) => l.id),
    ['C'],
  );
  assert.deepEqual(
    filtrarLicitaciones(lista, { industrias: new Set(), texto: '', soloUrgentes: true }).map(
      (l) => l.id,
    ),
    ['B', 'C'],
  );
});

test('formatearValor usa millones o miles de millones', () => {
  assert.equal(formatearValor(420_000_000), '$420 millones');
  assert.equal(formatearValor(1_250_000_000), '$1,3 mil millones');
});

test('describirCierre redacta el plazo', () => {
  assert.equal(describirCierre(0), 'Cierra hoy');
  assert.equal(describirCierre(1), 'Cierra mañana');
  assert.equal(describirCierre(6), 'Cierra en 6 días');
});

test('armarBoletin respeta industrias y ventana de publicación', () => {
  const ahora = new Date();
  const lista = [
    hidratar(crudo({ id: 'A', publicadoHace: 1 }), ahora),
    hidratar(crudo({ id: 'B', publicadoHace: 6 }), ahora),
    hidratar(crudo({ id: 'C', industria: 'logistica', publicadoHace: 0 }), ahora),
  ];
  assert.deepEqual(
    armarBoletin(lista, { industrias: ['alimentos'], frecuencia: 'diario' }).procesos.map(
      (l) => l.id,
    ),
    ['A'],
  );
  assert.deepEqual(
    armarBoletin(lista, { industrias: ['alimentos'], frecuencia: 'semanal' })
      .procesos.map((l) => l.id)
      .sort(),
    ['A', 'B'],
  );
});
