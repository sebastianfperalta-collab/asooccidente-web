# ASOOCCIDENTE — Propuesta de rediseño web

Propuesta de rediseño de [asooccidente.co](https://asooccidente.co/) con un **mapa interactivo de las
empresas afiliadas**, todas ubicadas en una misma zona industrial de la Sabana de Occidente.

> **Contenido de relleno.** Empresas, cifras, noticias, teléfonos y coordenadas son ficticios o
> aproximados. Ver [Pendientes antes de publicar](#pendientes-antes-de-publicar).

## Inicio rápido

Requisitos: Node.js 20 o superior.

```bash
npm install     # instala herramientas de desarrollo y la librería de mapas
npm start       # genera dist/ y lo sirve en http://localhost:4173
```

Otros comandos: `npm run build` · `npm test` · `npm run lint` · `npm run format`.

> El sitio debe servirse por HTTP (no abrir los HTML con doble clic): el mapa carga datos con `fetch`.

## Estructura

```
src/
  pages/            Una página = un archivo HTML con front-matter (title, description, nav, page)
  partials/         layout.html (plantilla), header.html, footer.html
  assets/
    css/            Capas: 00-settings (tokens) · 10-base · 20-layout · 30-components · 40-utilities
    js/             main.js (entrada) · config.js · modules/ (lógica) · pages/ (orquestación por página)
    img/ fonts/     Logotipo del manual de marca y Patua One (WOFF2 autoalojada)
  data/             empresas.json (directorio) · zona-3d.json (zona industrial inventada) · osm-base.json (vías de OSM)
scripts/            build.mjs (generador estático sin dependencias) · serve.mjs (servidor local)
tests/              Pruebas unitarias con el test runner de Node (node --test)
dist/               Resultado generado (no se edita a mano)
```

## Decisiones de diseño y técnicas

| Tema          | Decisión                                                                                                     | Motivo                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Marca         | Naranja `#E55A24`, negro `#201815`, Patua One (títulos) y Helvetica/Arial (texto)                            | Manual corporativo de ASOOCCIDENTE                                 |
| Contraste     | Texto negro sobre botones naranja; naranja oscuro `#B43B0A` para texto/enlaces sobre blanco                  | El blanco sobre `#E55A24` no alcanza 4.5:1 (WCAG AA)               |
| Stack         | HTML + CSS + JavaScript (módulos ES) sin framework                                                           | Sitio institucional: simple, rápido, fácil de revisar              |
| Mapa          | MapLibre GL JS + estilo Positron de OpenFreeMap                                                              | Sin API key, clustering nativo, filtros fluidos y estilo ajustable |
| Datos         | Solo en `src/data/*.json`, nunca incrustados en JS                                                           | Un CMS o API puede reemplazarlos sin tocar la lógica               |
| Accesibilidad | La lista de empresas es equivalente al mapa; filtros con `aria-pressed`; conteo con `aria-live`              | WCAG 2.2 AA: el mapa no es la única vía a la información           |
| Rendimiento   | El mapa se carga al acercarse a la sección (IntersectionObserver) y la librería se importa de forma diferida | Las páginas sin mapa no pagan su peso                              |

## Convenciones de código

- **HTML:** semántico, un `<h1>` por página, landmarks, enlace "Saltar al contenido", sin estilos ni scripts en línea.
- **CSS:** nomenclatura BEM (`bloque__elemento--modificador`), capas con `@layer`, valores solo desde tokens, mobile-first, sin `!important` (dos excepciones justificadas con comentario).
- **JavaScript:** módulos pequeños de una responsabilidad; funciones puras separadas del DOM; JSDoc en todo lo exportado y `// @ts-check`; sin `innerHTML` con datos externos; errores de red gestionados con mensaje visible.
- **Formato y calidad:** Prettier, ESLint y Stylelint (`npm run lint`); pruebas con `npm test`.

## Cómo agregar o editar una empresa

1. Abrir `src/data/empresas.json` y añadir un objeto en `empresas` (copiar uno existente).
2. `sector` debe ser el `id` de alguno de los `sectores` definidos en el mismo archivo.
3. En la propuesta, empresas y lotes se generan con `node scripts/zona-3d.mjs` (lista `AFILIADAS`), que asigna el lote, el edificio y las coordenadas. Con datos reales, `lat`/`lng` van en grados decimales (WGS84).
4. Ejecutar `npm run build`. El mapa, la lista, los filtros y el conteo se actualizan solos.

## Pendientes antes de publicar

- Reemplazar empresas, cifras, noticias, teléfonos y correos de relleno por datos oficiales.
- Confirmar con la asociación el polígono real de la zona industrial y los municipios que cubre; las coordenadas actuales son aproximadas.
- Obtener el logosímbolo en vectorial (SVG): el manual solo contiene una imagen de mapa de bits.
- Sustituir las miniaturas de noticias por fotografías reales (con `alt` descriptivo).
- Definir el servicio de teselas para producción y revisar sus términos (OpenFreeMap es comunitario; plan B: PMTiles autoalojado).
- Conectar el formulario de contacto a un servicio de envío y publicar la política de datos personales.
- Añadir fuentes de respaldo y validar con lector de pantalla (la auditoría automática no cubre todo).

## Licencias

MapLibre GL JS (BSD-3-Clause). Datos de mapa © colaboradores de OpenStreetMap. Patua One (SIL OFL 1.1).
La marca y el logotipo pertenecen a ASOOCCIDENTE.

## Portal de socios y Lisecop (fase 2)

Páginas nuevas: `socios.html` (acceso + "cómo funciona" + beneficios + preguntas) y `portal.html` (panel del socio).
Todo el portal es una **maqueta de front-end** con datos de ejemplo en `src/data/` (`licitaciones.json`, `industrias.json`, `socios.json`).

| Pieza                                                   | Archivo                              |
| ------------------------------------------------------- | ------------------------------------ |
| Sesión de demostración (sessionStorage, sin contraseña) | `modules/auth.js`                    |
| Lógica pura de licitaciones y boletín (con pruebas)     | `modules/licitaciones.js`            |
| Pantallas                                               | `pages/socios.js`, `pages/portal.js` |
| Iconos (sprite generado en el build)                    | `scripts/icons.mjs`                  |

### Del demo a producción: boletín con SECOP II

El navegador no puede enviar correos ni guardar secretos, por eso la parte real necesita un servicio propio:

1. **Fuente**: API de datos abiertos de SECOP II en datos.gov.co (Socrata, dataset `p6dx-8zbt`), consultada con SoQL
   (`$where` por fecha de publicación y `codigo_principal_de_categoria like 'V1.50%'` según los segmentos UNSPSC de `industrias.json`).
   El _app token_ se guarda solo en el servidor.
2. **Tarea programada** (cron diario/semanal) que consulta, elimina duplicados por `id_del_proceso` y cruza con las suscripciones.
3. **Suscripciones**: industrias, frecuencia y consentimiento de tratamiento de datos (Ley 1581 de 2012), con baja en cada correo.
4. **Envío** con un proveedor de correo transaccional; la plantilla es la vista previa del panel.
5. **Autenticación real** (reemplaza `auth.js`) y datos servidos por una API propia con la misma forma que `licitaciones.json`.

### Atribuciones

- Iconos: [Lucide](https://lucide.dev) (licencia ISC). Pueden sustituirse por Flaticon cambiando solo la fuente de `scripts/icons.mjs`.
- Datos de contratación (en producción): Colombia Compra Eficiente (ANCP), licencia CC BY-SA 4.0.

## Fase 3 — Imagen, efectos y mapa v2

- **Fotografía de relleno** (`src/assets/img/fotos/`): descargadas de Magnific (licencia gratuita, requiere atribución al autor/Magnific si se publican). Son provisionales: sustituir por fotos reales de las empresas.
- **Tipografía**: solo Patua One (títulos) y Helvetica/Arial (texto), según el manual de identidad. Sin efectos sobre el logotipo.
- **Efectos** (`30-components/ui-efectos.css`, `modules/efectos.js`): vidrio, capas de sombra, paralaje del hero, aparición al desplazarse (respeta `prefers-reduced-motion`).
- **Mapa v2**: plano ilustrado con la X de la Calle 80 / vía Bogotá–Tenjo cruzándose en el Puente de Siberia y siete parques industriales (`src/data/parques.json`, posiciones referenciales). Filtro dentro del mapa (texto, sector, parque); al elegir una empresa la cámara se acerca, el resto baja de opacidad y se despliega un panal hexagonal con su información.

## Fase 4 — Tarjetas y sistema de diseño

- `30-components/cards-ui.css`: familias `.svc-card` (servicio: icono circular, marca de agua vertical, botón flecha) y `.media-card` (foto con corte diagonal, insignia circular, botón "Ver más"). Animación común: aparición escalonada (`[data-reveal]`), elevación, zoom de foto, giro de icono.
- `src/pages/sistema-diseno.html` + `design-system.css`: documentación viva de tokens (color, tipografía, espaciado, radios, sombras), controles, tarjetas, iconos y movimiento.
- Se retiró el teaser de Lisecop del inicio; el contenido de las tarjetas proviene del sitio original (con relleno donde faltaba).

### Datos reales de OpenStreetMap

`data-fuente/zona-occidente.osm` (extracción de OSM, © colaboradores de OpenStreetMap, ODbL) se convierte con `node scripts/osm-zona.mjs` en `src/data/osm-base.json` (vías, edificios, verde y agua), la base del mapa.

### Pulido de interfaz (fase 4)

Encabezados de páginas internas alineados al contenedor, tarjetas unificadas (`.svc-card`/`.media-card`) en todas las páginas, banner de afiliación unificado (`banner.css`), mapa real como vista principal y color de `.eyebrow` controlado por la variable `--eyebrow-color`.

## Versión 2.0 — Un solo mapa en 3D

La v1 (mapa ilustrado + mapa real con selector) queda guardada aparte (`asooccidente-web-v1.zip`). En la 2.0 hay un único mapa:

- **Escena** (`modules/zona-mapa.js`, estilo en `modules/map-style.js`): MapLibre sobre las vías reales de OSM, en tonos claros. Siete parques inventados con lotes, calle interna, árboles y volúmenes básicos por tipo de edificio (bodega con muelles, fábrica con chimenea, tanques, oficinas, nave).
- **Afiliadas y vecinas:** las 28 afiliadas llevan el techo del color de su sector y un pin; las empresas vecinas que no hacen parte de la asociación quedan en gris (al hacer clic, aviso con invitación a afiliarse).
- **Portada:** la cámara entra desde la vista general hasta el corazón de la zona (glorieta de Siberia) y gira despacio hasta que la persona toca el mapa; alrededor de los parques se levantan en volumen los edificios reales de OpenStreetMap (los que quedan bajo un parque inventado se ocultan) y el horizonte se funde con neblina.
- **Tráfico simulado:** carros, furgones, tractomulas y buses recorren las vías reales en su carril, a velocidad constante por carril (no se montan unos sobre otros). En doble calzada circulan en un solo sentido con dos carriles. De lejos, el flujo naranja resume el movimiento y se desvanece al acercarse. Todo se detiene con _reducir movimiento_ y fuera de pantalla; solo se dibujan los vehículos visibles.
- **Interacción heredada del ilustrado:** filtro dentro del mapa, vuelo a un parque al hacer clic, vuelo en 3D al edificio con el panal hexagonal, "Mi selección", Escape para cerrar. Controles: acercar, alejar, girar, 2D/3D y ver toda la zona. De lejos se ven los rótulos de parque; al acercarse, los pines.
- **Datos:** `node scripts/zona-3d.mjs` genera `zona-3d.json` y `empresas.json` de forma determinista y evita construir encima de las vías reales. Pruebas de coherencia en `tests/zona.test.mjs`.
