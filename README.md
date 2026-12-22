# 3D realista en la web

Un motor de render WebGPU, HDRI, materiales, herramientas para preparar modelos y una guía para
combinarlos. Sirve para enseñar un objeto con aspecto real en el navegador: un producto, una pieza o un órgano.

| Objeto duro | Tejido (forma inventada) | El mismo, por dentro |
|---|---|---|
| ![Disipador sobre un banco de nogal](docs/referencia/general.png) | ![Órgano macizo](docs/referencia/organo-macizo.png) | ![Órgano translúcido con vasos](docs/referencia/organo-velo.png) |

## Empezar

Hace falta Node 20 o superior.

```bash
npm install
npm run dev
```

- `http://localhost:3000/`: disipador de muestra. Con `?modelo=ruta.glb`, tu modelo. Con `?plato=estudio`, fondo de producto.
- `http://localhost:3000/ejemplos/organo.html`: tejido húmedo, con un mando que va de macizo a translúcido.
- Añade `?debug=1` a cualquiera para mover luces y materiales en vivo, o `?webgl=1` para ver el respaldo sin WebGPU.

La página tiene que abrirse desde `localhost` o HTTPS. Con doble clic en el archivo no funciona.

## Por dónde seguir

1. **[Guía: de cero a un 3D realista](docs/guia.md).** El método completo, en orden.
2. **[Conseguir y limpiar modelos](docs/modelos.md).** Código, Tripo o tomografía, y cómo aligerarlos.
3. **[El motor, a fondo](docs/motor.md).** Uso, valores, calidad automática y errores conocidos.

Si lo vas a trabajar con una IA, ábrele la carpeta entera: `CLAUDE.md` y `AGENTS.md` ya le dicen cómo usarla.

## Qué hay en cada sitio

| Ruta | Qué es |
|---|---|
| `src/motor.js` | Arranque, luces, sombras, posprocesado, calidad automática e imagen fija |
| `src/materiales.js` | Metales, plásticos, cristal, luces LED, cantos redondeados y `upgrade()` para GLB |
| `src/tejido.js` | Órganos, vasos y piel húmeda; `orient()` para mallas de tomografía |
| `src/plato.js` | Banco de nogal con reflejo y fondo de estudio |
| `src/cintas.js` | Flujo de aire o energía en la GPU |
| `src/panel.js` | Panel de ajustes en vivo |
| `hdri/` | Tres estudios de Poly Haven en 1K |
| `tools/capturas.mjs` | Capturas con cámaras fijas, para comparar antes y después |
| `tools/glb-preparar.mjs` | Aligera un GLB: caras, normales y texturas |
| `tools/glb-normales.mjs`, `tools/glb-enderezar-extremo.mjs` | Arreglos sueltos para mallas de IA |
| `vendor/` | three.js r188 y Tweakpane empaquetados |

## Qué está comprobado

En Chromium y sin tarjeta gráfica: las dos demos en WebGPU, la del órgano también en WebGL2, la carga de
un GLB y de mallas PLY, y la preparación de un modelo de Tripo (de 294.258 a 49.996 caras y de 22,4 a 1,9 MB).

Sin comprobar aquí: los FPS en una tarjeta real, y Safari y Firefox. Mídelo en los equipos de tus visitantes.

## Licencias

- three.js y Tweakpane: MIT (`vendor/*.LICENSE`).
- HDRI de Poly Haven: CC0, dominio público (`hdri/LICENSE.txt`).
- El resto del código y la guía: MIT (`LICENSE`).
