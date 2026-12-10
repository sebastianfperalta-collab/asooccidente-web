// @ts-check
/**
 * Utilidades mínimas de DOM. Se construye siempre con nodos/textContent (nunca innerHTML)
 * para que los datos externos no puedan inyectar HTML.
 */

/**
 * Crea un elemento con atributos y hijos.
 * @param {string} tag
 * @param {Record<string, string | boolean | undefined>} [attrs]  `class`, `hidden`, `data-*`, etc.
 * @param {(Node | string | null | undefined)[]} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(child);
  }
  return node;
}

/**
 * Obtiene un elemento obligatorio o lanza un error claro (falla rápido en desarrollo).
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {HTMLElement}
 */
export function must(selector, root = document) {
  const node = root.querySelector(selector);
  if (!(node instanceof HTMLElement)) throw new Error(`No se encontró "${selector}" en el DOM`);
  return node;
}

/** @returns {boolean} true si la persona pidió reducir el movimiento. */
export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Icono del sprite SVG (assets/img/icons.svg). Decorativo: lleva aria-hidden.
 * @param {string} nombre  Id del símbolo (ver scripts/icons.mjs).
 * @param {string} href    URL del sprite (PATHS.sprite).
 * @returns {SVGSVGElement}
 */
export function icono(nombre, href) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const uso = document.createElementNS(SVG_NS, 'use');
  uso.setAttribute('href', `${href}#${nombre}`);
  svg.append(uso);
  return svg;
}
