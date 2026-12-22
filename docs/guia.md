# De cero a un 3D realista

El orden importa. Una textura magnífica con mala luz sigue pareciendo plástico, así que la luz va antes que el detalle.

## 1. Reúne referencias

Busca de tres a cinco fotos reales del objeto con buena luz: una general, una de cerca y una a contraluz.
Tenlas abiertas todo el rato. Se compara contra la foto, no contra la versión anterior, porque cualquier
cambio parece una mejora si no hay referencia.

Apunta tres cosas de cada foto: de dónde viene la luz principal, cómo de nítidos son los brillos y qué
partes son más oscuras de lo que recordabas.

## 2. Elige cómo hacer el modelo

| Si el objeto es… | Hazlo con… |
|---|---|
| Geométrico y con medidas conocidas | Código (`box()`, tubos, extrusiones, instancias) |
| Complejo y solo tienes fotos | Tripo, imagen a 3D, y después limpieza |
| Un órgano o una pieza escaneada | La segmentación o el escáner, sin retocar la forma |

Los pasos de cada uno están en [modelos.md](modelos.md).

## 3. Colócalo en el motor

Copia `src/`, `vendor/` y `hdri/` a tu proyecto. Añade el objeto a `motor.scene` y llama a
`motor.fit(objeto)`. Esa llamada ajusta luces, sombras, oclusión y cámara a su tamaño, en metros o en milímetros.
El ejemplo mínimo está en [motor.md](motor.md).

## 4. Ajusta la luz con todo en gris

Pon un gris neutro al objeto (`#808080`, rugosidad 0,5) y no pases de aquí hasta que se entienda el volumen.

1. **Principal** (`lights.key`): lateral y dominante. Es la que da sombra.
2. **Contraluz** (`lights.rim`): separa el objeto del fondo. En tejido es la que atraviesa los bordes.
3. **Relleno** (`lights.fill`): el mínimo para que las sombras no sean un agujero negro.
4. **HDRI** (`scene.environmentIntensity`): solo para reflejos. Si ilumina la escena, aplana.

| | Metal y plástico | Tejido húmedo |
|---|---|---|
| Principal / relleno / contraluz | 4,4 / 0,55 / 0,7 | 3,4 / 0,7 / 2,6 |
| HDRI | 0,23 | 0,40 |
| Desenfoque y rayos | sí | no: tapan información |

### Qué HDRI usar

- `studio_small_09`: el de serie. Ventanas de luz definidas y negros limpios.
- `studio_small_03` y `photo_studio_01`: alternativas para comparar. Probamos los tres y nos quedamos con el primero.

Hay más en [Poly Haven](https://polyhaven.com/hdris/studio), gratis y sin atribución obligatoria. Con 1K basta
para reflejos. Al cambiar de HDRI hay que volver a ajustar su intensidad, porque cada uno trae un brillo distinto.

## 5. Pon los materiales

- Empieza por un acabado de `finish()` o por `organ()` y cambia solo el color.
- **Metal o no metal.** `metalness` va casi siempre a 0 o cerca de 1. En medio queda gris sucio.
- **Nada es uniforme.** El motor ya varía rugosidad y tono con `grain`. Entre 0,05 y 0,18 se nota sin parecer suciedad.
- **Los cantos se redondean** con `box()`. Una arista perfecta delata el ordenador.
- **El color va sin luz.** Una textura con sombras o brillos pintados se contradice con la luz de la escena.
- **Cristal** con `glass()` y **tejido** con `organ()`. Los dos evitan `transmission`, que obliga a dibujar la escena otra vez.

### Por qué un tejido parece tejido

`src/tejido.js` suma cuatro capas: una película húmeda encima, dos tonos mezclados sin patrón visible, un
relieve muy fino y luz que atraviesa las zonas delgadas. La última es la que más cambia el resultado: sin
ella un órgano parece cerámica.

## 6. Captura, mira y corrige

Es el paso que más calidad da y el que más se salta.

```bash
npm run capturas -- --salida /tmp/antes
# cambia una sola cosa
npm run capturas -- --salida /tmp/despues
```

Para otra página, `--pagina ejemplos/organo.html`. Las cámaras son fijas, así que las dos carpetas se comparan
imagen a imagen. Revisa siempre lo mismo:

- ¿Se entiende el volumen si entornas los ojos?
- ¿Hay contacto con el suelo, o el objeto flota?
- ¿Los brillos siguen la forma, o hay manchas? Las manchas suelen ser normales mal calculadas.
- ¿Algo quema a blanco o se pierde en negro?
- ¿Se ve igual de bien por detrás y de cerca?

## 7. Haz que vaya fluido

- Deja la calidad en `auto`: baja sola si no llega a 40 FPS.
- Mantén puesta tu pantalla de carga hasta `onReady()`, que espera a que el movimiento sea fluido.
- Unas 50.000 caras por objeto protagonista van bien. Para muchas copias, `InstancedMesh` y una versión de 12.000.
- Pruébalo en un móvil modesto de verdad. Un ordenador de trabajo no te avisa de nada.
- Ten un plan para quien no pueda verlo: `onFail()` y una imagen fija, que sale de `motor.still()`.

## Lista antes de publicar

- [ ] Comparado con las fotos, desde cuatro ángulos.
- [ ] Probado en un móvil real, en Safari y con `?webgl=1`.
- [ ] Respeta `prefers-reduced-motion`.
- [ ] Se maneja con teclado y tiene un texto alternativo.
- [ ] Llama a `motor.dispose()` al salir de la página.
- [ ] Están los archivos de licencia de `vendor/` y `hdri/`.
