# Conseguir y limpiar modelos

## Con código

Es lo mejor para piezas geométricas: pesa poco, sale con medidas exactas y se ve nítido de cerca. `demo.js`
construye un disipador entero así, con láminas instanciadas, tubos curvados y aspas alabeadas.

- Saca las medidas de la ficha del fabricante y trabaja siempre en la misma unidad.
- Modela lo que se ve de cerca y deja para la textura lo que solo se intuye.
- Lo que se repite va en una sola `InstancedMesh`.

## Con Tripo, a partir de una foto

Es como se hicieron muchas piezas del proyecto del que sale este motor, en [Tripo Studio](https://studio.tripo3d.ai), con «Image to 3D».

1. **La foto decide el resultado.** Una sola pieza, fondo blanco, sin cables ni tubos y sin nada que la tape.
   Las bombas con tubos salían con pegotes y hubo que repetirlas con fotos limpias.
2. **Ajustes que usamos:** modelo H3.5, HD o Ultra, PBR activado, textura 4K u 8K y unas 300.000 caras. Cada
   generación nos costó entre 65 y 80 créditos en diciembre de 2026.
3. **Si falla tres veces**, cambia de foto o baja de Ultra a HD.
4. **Guarda el original.** La versión ligera se saca de él todas las veces que haga falta.
5. **Prepáralo para la web:**

   ```bash
   npm run modelo -- original.glb pieza.glb
   npm run modelo -- original.glb pieza-ligera.glb --caras 12000 --textura 512
   ```

6. **Míralo de cerca** en `/?modelo=pieza.glb`.

Fallos habituales y su arreglo:

| Lo que ves | Causa y arreglo |
|---|---|
| Manchas oscuras, abolladuras, pellizcos en estrella | Normales viejas tras reducir. `glb-preparar.mjs` ya las rehace; en una malla ya reducida, `node tools/glb-normales.mjs entrada.glb salida.glb` |
| Un extremo que debería ser recto sale inclinado | `node tools/glb-enderezar-extremo.mjs entrada.glb salida.glb z min y`, y después `glb-normales.mjs` |
| Rótulos ilegibles o en espejo | Viene así de la textura. Tápalo con un plano y un rótulo propio |
| Se estira al ajustarlo a sus medidas | Está torcido dentro del archivo. Mide con `new T.Box3().setFromObject(modelo, true)` |
| Un objeto distinto al real | Medidas o foto equivocadas. Compara siempre con otra foto que no sea la que usaste |

Antes de publicar un modelo hecho con la foto de otro, comprueba que tienes derecho a usar esa foto y la marca que aparece.

## A partir de una tomografía o resonancia

La forma sale de la imagen médica, así que aquí la regla es la contraria: no se embellece la geometría.

1. Segmenta el órgano, los vasos y las lesiones por separado, por ejemplo con [3D Slicer](https://www.slicer.org).
   Lo tiene que revisar alguien con criterio clínico.
2. Exporta una malla por estructura, en milímetros y en el mismo sistema de coordenadas.
3. No uses `glb-preparar.mjs` ni suavizados. Reducir una malla mueve su superficie y puede borrar algo pequeño.
4. Pásala por `orient()` de `src/tejido.js`. Quita caras repetidas y corrige las que miran hacia dentro sin
   mover ningún vértice.
5. Comprueba izquierda y derecha contra la imagen original. Gira los ejes, nunca los reflejes.
6. Quita los metadatos del paciente de cualquier archivo antes de compartirlo.

En la escena, `organ()` va por fuera e `inner()` para vasos y lesiones:

```js
const organo = organ(orient(geometria), {relief: 0})   // relief: 0 deja la superficie tal como se midió
const vaso = new T.Mesh(orient(geometriaVaso), inner('#3a78de'))
motor.scene.add(organo, vaso)
motor.fit(organo)
organo.setVer(.6)          // 0 macizo, 1 translúcido
motor.shadowsDirty()
```

- Crea el motor con `stage: null, rays: false, dof: false`, para que ningún efecto tape datos.
- Si tienes el grosor por vértice, pásalo en `thin`: la luz atravesará las zonas finas.
- Para señalar una zona, `mark: {attribute, color}`.
- El color y la textura del tejido son decorado. Dilo en la página y pide que la revise quien valida el contenido médico.
- Para probar tus mallas sin escribir código: `/ejemplos/organo.html?ply=../capturas/organo.ply&dentro=../capturas/vaso.ply&ver=.5`.
  Git ignora la carpeta `capturas/`.
