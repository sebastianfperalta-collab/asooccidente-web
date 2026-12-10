// @ts-check
/**
 * Sesión de demostración del portal de socios.
 *
 * IMPORTANTE: esto es una maqueta. No hay contraseñas ni servidor; la "sesión" solo vive en el
 * navegador (sessionStorage) para poder mostrar el recorrido completo. En producción este módulo
 * se reemplaza por autenticación real (ver README → "Del demo a producción").
 */

const CLAVE_SESION = 'asoc.sesion';
const CLAVE_PREFS = 'asoc.boletin';

/**
 * @typedef {Object} Sesion
 * @property {string} nombre
 * @property {string} empresa
 * @property {string} correo
 * @property {string} industria  Id de la industria principal.
 */

/**
 * @typedef {Object} PreferenciasBoletin
 * @property {string[]} industrias
 * @property {'diario' | 'semanal'} frecuencia
 * @property {boolean} consentimiento  Autorización de tratamiento de datos (Ley 1581 de 2012).
 */

/**
 * @param {Storage} almacen
 * @param {string} clave
 */
function leer(almacen, clave) {
  try {
    const crudo = almacen.getItem(clave);
    return crudo ? JSON.parse(crudo) : null;
  } catch {
    return null;
  }
}

/** @returns {Sesion | null} */
export function obtenerSesion() {
  return leer(sessionStorage, CLAVE_SESION);
}

/** @param {Sesion} sesion */
export function iniciarSesion(sesion) {
  try {
    sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
  } catch {
    /* Almacenamiento bloqueado: el portal sigue mostrando la pantalla de acceso. */
  }
}

export function cerrarSesion() {
  try {
    sessionStorage.removeItem(CLAVE_SESION);
  } catch {
    /* Nada que limpiar. */
  }
}

/**
 * @param {string} industriaPrincipal
 * @returns {PreferenciasBoletin}
 */
export function obtenerPreferencias(industriaPrincipal) {
  return (
    leer(localStorage, CLAVE_PREFS) ?? {
      industrias: [industriaPrincipal],
      frecuencia: 'semanal',
      consentimiento: false,
    }
  );
}

/** @param {PreferenciasBoletin} prefs */
export function guardarPreferencias(prefs) {
  try {
    localStorage.setItem(CLAVE_PREFS, JSON.stringify(prefs));
  } catch {
    /* Las preferencias solo se pierden al cerrar; no es crítico en la maqueta. */
  }
}
