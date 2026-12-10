// @ts-check
/**
 * Punto de entrada. Mejora progresivamente: el sitio funciona sin JS y esto añade interacción.
 * Cada página declara su módulo con <body data-page="...">.
 */
import { iniciarNavegacion } from './modules/nav.js';
import { iniciarAparicion, iniciarParalaje } from './modules/efectos.js';

document.documentElement.classList.add('js');
iniciarNavegacion();
iniciarAparicion();
iniciarParalaje();

switch (document.body.dataset.page) {
  case 'inicio': {
    const { iniciarInicio } = await import('./pages/home.js');
    iniciarInicio();
    break;
  }
  case 'empresas': {
    const { iniciarDirectorio } = await import('./pages/directory.js');
    await iniciarDirectorio();
    break;
  }
  case 'socios': {
    const { iniciarSocios } = await import('./pages/socios.js');
    await iniciarSocios();
    break;
  }
  case 'portal': {
    const { iniciarPortal } = await import('./pages/portal.js');
    await iniciarPortal();
    break;
  }
  default:
    break;
}
