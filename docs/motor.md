# El motor, a fondo

## Uso mínimo

```js
// rutas desde la raíz del repositorio
import * as T from './src/three.js'
import {createMotor} from './src/motor.js'
import {finish, box, upgrade} from './src/materiales.js'

const motor = await createMotor({
  container: document.getElementById('visor'),   // con tamaño propio
  hdri: 'hdri/studio_small_09_1k.hdr',
  stage: 'taller',                               // 'taller' | 'estudio' | null
  onReady() { /* quitar la pantalla de carga */ },
  onFrame(dt) { return false /* true mientras algo se mueva */ },
  onFail(err) { /* recargar con forceWebGL, o mostrar una imagen fija */ },
})
const caja = new T.Mesh(box(.2, .1, .1, .006), finish('aluminio'))
caja.castShadow = caja.receiveShadow = true
motor.scene.add(caja)                            // o upgrade((await new T.GLTFLoader().loadAsync(url)).scene)
motor.fit(caja)                                  // imprescindible: escala luces, sombras, AO y plató
```

- **Hasta que llamas a `fit()` no se dibuja nada.** Así puedes cargar el modelo con calma.
- **Se dibuja a demanda.** Si cambias algo fuera de `onFrame`, llama a `motor.request(28)`. Con `OrbitControls`, en su evento `change`.
- **Sombras:** están congeladas por rendimiento. Si mueves una pieza, `motor.shadowsDirty()`; si se mueve siempre, `liveShadows: true`.
- **Sin efectos que no quieras:** `rays: false` y `dof: false` en `createMotor` quitan los rayos de luz y el desenfoque.
- **Al desmontar** (React, Vue, cambio de ruta): `motor.dispose()`. `createMotor` es asíncrono: si el componente se desmonta antes de que acabe, llama a `dispose()` en cuanto resuelva. En Next.js, solo en el cliente.
- **Con npm:** `npm i three@0.188.0`, pon en `src/three.js` el contenido de `tools/three-entry.mjs` y borra `vendor/three.webgpu.min.js`. Nunca dos copias de three en la misma página. Fija la versión: los efectos de `three/addons/tsl` cambian entre versiones.
- **Paisajes o escenas que se recorren:** `stage: null` y `turntable: false`, con tu suelo y tu fondo. `fit()` cubre con sombra un radio de 1,75 veces el objeto que le pases; para mundos grandes harán falta sombras en cascada, que no están incluidas.

## Cómo se construye cada fotograma

El orden importa; está en `buildPipeline()`.

1. **Prepase**: normales, velocidad y profundidad, sin objetos transparentes.
2. **GTAO** (oclusión ambiental) con filtrado temporal. Entra por `builtinAOContext`, así que oscurece solo la luz ambiental. Multiplicar la AO sobre la imagen final ensucia las zonas con luz directa.
3. **Escena** con luces, sombras y reflejos HDRI, sin MSAA.
4. **Rayos de luz** (`godrays`) a media resolución, con desenfoque bilateral.
5. **TRAA**: antialiasing temporal. Es lo que limpia bordes finos, rejillas y el ruido de la AO.
6. **Desenfoque** de cámara, centrado en el objeto.
7. **Capa de cintas o partículas**, después de TRAA para que no deje estelas fantasma, y tapada a mano con la profundidad.
8. **Resplandor** solo por encima de 0,95, y viñeta.
9. **Curva de tono** y paso a sRGB, que los hace `RenderPipeline`.

## De dónde sale el realismo, por orden de importancia

1. **Una luz principal dominante y lateral** (4,4 contra 0,55 y 0,7 de las otras) con sombra de 4096. Si todo está igual de iluminado, parece plástico.
2. **Reflejos de un HDRI de estudio real**, con intensidad baja (0,23). Es lo que hace creíble el metal.
3. **Cantos redondeados** (`box()`). La arista es lo que coge el brillo.
4. **Rugosidad que varía** (`grain`). Ninguna superficie real es uniforme.
5. **Contacto con el suelo**: sombra, AO y reflejo borroso que crece en ángulo rasante.
6. **Metal o no metal**: `metalness` de 0,85 a 1 para metal desnudo y 0 a 0,1 para pintura y plástico. Los valores intermedios, solo para chapa con pintura fina.
7. **Colores base sin luz pintada**: nada de degradados ni sombras dentro de la textura de color.
8. **Geometría de verdad** en lo que se ve de cerca. Las láminas de un disipador, modeladas e instanciadas, ganan a cualquier textura.

## Valores de partida

Se ajustaron mirando capturas de un objeto de 370 de radio. `fit()` los multiplica por `radio / 370`, así que sirven en metros o en milímetros.

| Qué | Valor | Si lo subes |
|---|---|---|
| Luz principal / relleno / contraluz | 4,4 / 0,55 / 0,7 | Más relleno aplana la imagen |
| `environmentIntensity` | 0,23 con este HDRI | Lavado, negros grises |
| Exposición | 1,12 | Quema los blancos. Con objetos blancos, 0,8 |
| AO: radio / grosor / potencia | 26 / 12 / 1,35 | Halos oscuros |
| Sombra: `bias` / `normalBias` / `radius` | −0,0005 / 1 / 3,2 | La sombra se despega del objeto |
| Desenfoque | 2,2 | Efecto maqueta |
| Resplandor: fuerza / umbral | 0,16 / 0,95 | Aspecto de videojuego antiguo |

**Curva de tono:** `Neutral` conserva blancos y colores de marca. `ACES` da más contraste de cine, pero apaga las texturas fotográficas.

## Calidad y rendimiento

| Escalón | Píxeles | Sombra | AO | Rayos y desenfoque | Reflejo del suelo |
|---|---|---|---|---|---|
| `high` | ×2 | 4096 | entera | sí | sí |
| `normal` | ×1,5 | 4096 | media | sí | sí |
| `mid` | ×1,15 | 2048 | media | no | sí |
| `eco` | ×1 | 1024 | media | no | no |

- En `auto` empieza en `high` (en táctil, `normal`) y baja un escalón si no llega a 40 FPS.
- Antes de `onReady` hay un **rodaje**: dibuja detrás de tu pantalla de carga hasta que va fluido. Tapa la compilación de shaders y los cambios de calidad. Tope de 15 segundos, o unos 10 más por cada bajada de calidad.
- **Imagen fija a máxima calidad:** `motor.setQuality('high')`, `const png = await motor.still(32)` y luego `motor.resume()`.
- **Comparte los nodos TSL entre materiales.** Un grafo por material llevó la escena de origen a casi 400 programas y a congelar la página. Lo propio de cada acabado va en `userData` y propiedades, como en `surface()`.

## Errores que ya costaron tiempo

- **Imagen negra sin ningún error:** `motor.show('escena')`, y así con `normales`, `oclusion`, `luz`, `estable`, `enfoque`, `capa`, `resplandor` y `final`. El primer paso que salga negro es el culpable.
- **La capa de cintas tapa todo de negro:** falta `renderer.setClearColor(0x000000, 0)`.
- **Bordes dentados en reposo:** se dejó de dibujar antes de tiempo. TRAA necesita unos 28 fotogramas quietos. Además, `useSubpixelCorrection` debe ser `false`.
- **No sirven** `EffectComposer`, `ShaderMaterial`, `RawShaderMaterial` ni `onBeforeCompile` con `WebGPURenderer`. Hay que pasarlos a TSL.
- **Pantalla en negro al perder la GPU:** escucha `device.lost`, también con motivo `destroyed`. El motor ya lo hace y avisa por `onFail`.
- **El lienzo WebGPU se lee solo en la misma tarea en que se dibuja.** Para capturas usa `still()`, no `canvas.toDataURL()` más tarde.
- **El grano «nada» sobre un objeto que se mueve:** usa `moving: true` en su material.
- **Cristal:** `glass()` evita `transmission`, que obliga a dibujar la escena otra vez. La malla, sin `castShadow`.
- **WebGPU exige HTTPS** o `localhost`.
- **`EXT_meshopt_compression`, KTX2 o Draco** en un GLB necesitan su decodificador, que no está incluido.
