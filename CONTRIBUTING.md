# Guía para contribuir

1. Cree una rama por cambio y mantenga los commits pequeños, con mensaje en imperativo.
2. Antes de abrir una revisión ejecute `npm run lint && npm test && npm run build`.
3. Checklist de revisión de código:
   - [ ] HTML válido, un `<h1>`, landmarks y enlace "Saltar al contenido".
   - [ ] Sin estilos ni scripts en línea; sin `!important` nuevo.
   - [ ] Clases BEM y valores tomados de los tokens (`00-settings/tokens.css`).
   - [ ] JS: módulos pequeños, JSDoc en exportaciones, sin `innerHTML` con datos, errores de red gestionados.
   - [ ] Datos solo en `src/data/*.json`.
   - [ ] Funciona con teclado (foco visible, Esc cierra el menú) y el mapa tiene alternativa en lista.
   - [ ] Contraste AA, sin desplazamiento horizontal a 320 px, `prefers-reduced-motion` respetado.
   - [ ] Imágenes con `alt` (o `alt=""` si son decorativas) y dimensiones.
