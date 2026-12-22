// Motor de render: three.js WebGPURenderer + TSL.
//
// Arranque, escalones de calidad, posprocesado, encuadre y bucle de fotogramas.
// Tú pones los objetos en `motor.scene`, llamas a `motor.fit(objeto)` y ya está.
//
// Los valores se ajustaron con un objeto de 370 de radio (un PC en milímetros).
// `unit` traduce esos números a tu escena: fit() lo calcula con el radio de tu
// objeto, así que da igual que trabajes en metros, en milímetros o en unidades raras.
import * as T from './three.js'
import {unit, tune} from './materiales.js'
import {buildStage} from './plato.js'
const {pass, mrt, normalView, velocity, uniform, vec4, float, screenUV, builtinAOContext, smoothstep, length, packNormalToRGB, unpackRGBToNormal, sample, color} = T.TSL

const REF = 370
export const TIERS = {
 high: {dpr: 2, strands: 16, shadow: 4096, ao: 1, rays: true, dof: true, mirror: true},
 normal: {dpr: 1.5, strands: 10, shadow: 4096, ao: .5, rays: true, dof: true, mirror: true},
 mid: {dpr: 1.15, strands: 6, shadow: 2048, ao: .5, rays: false, dof: false, mirror: true},
 eco: {dpr: 1, strands: 3, shadow: 1024, ao: .5, rays: false, dof: false, mirror: false},
}
const LOWER = {high: 'normal', normal: 'mid', mid: 'eco'}

// Opciones:
//  container   elemento con tamaño propio donde se inserta el lienzo
//  hdri        URL del .hdr de reflejos
//  quality     'auto' (baja sola si no llega a 40 FPS) | 'high' | 'normal' | 'mid' | 'eco'
//  stage       'taller' | 'estudio' | null (sin plató: pon tu propio suelo y fondo)
//  turntable   true: plató y luces giran con la cámara, como si el objeto estuviera
//              en una plataforma. false: mundo fijo, para escenas que se recorren.
//  rays, dof  false para no calcular nunca los rayos de luz o el desenfoque
//  liveShadows true si se mueven objetos que proyectan sombra (recalcula cada fotograma)
//  toneMapping T.NeutralToneMapping conserva blancos y texturas; T.ACESFilmicToneMapping, más cine
//  overlay(q, depth, motor) → {scene, additive, dispose} capa de partículas o cintas (ver cintas.js)
//  onFrame(dt, motor)  se llama antes de cada fotograma; devuelve true si algo se mueve
//  onStep(nombre, 0..1) onReady() onFail(error) onSlow(fps)
export async function createMotor(opts) {
 const {container, stage: stageKind = 'taller', turntable = true, liveShadows = false} = opts
 const canvas = document.createElement('canvas')
 canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'
 container.append(canvas)
 // antialias:false a propósito: del suavizado se encarga TRAA, y el MSAA encima solo cuesta.
 const renderer = new T.WebGPURenderer({canvas, antialias: false, alpha: false, powerPreference: 'high-performance', forceWebGL: !!opts.forceWebGL})
 let env
 try {
  await renderer.init()
  env = await new T.HDRLoader().loadAsync(opts.hdri)
 } catch (err) {canvas.remove();renderer.dispose();throw err}
 env.mapping = T.EquirectangularReflectionMapping
 renderer.toneMapping = opts.toneMapping ?? T.NeutralToneMapping
 renderer.toneMappingExposure = opts.exposure ?? 1.12
 renderer.shadowMap.enabled = true;renderer.shadowMap.type = T.PCFShadowMap

 // Transparente: la capa de cintas se compone por su alfa. Con el fondo opaco taparía la escena.
 renderer.setClearColor(0x000000, 0)

 const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .1, 100), pivot = new T.Group()
 scene.environment = env;scene.environmentIntensity = .23
 // Tres luces y una lámpara. La principal manda; las demás solo despegan el objeto del fondo.
 const key = new T.DirectionalLight('#fff3e2', 4.4), fill = new T.DirectionalLight('#dfe8ff', .55), rim = new T.DirectionalLight('#d5e2ff', .7)
 const hemi = new T.HemisphereLight('#ffffff', '#6f6259', .12), lamp = new T.SpotLight('#ffb873', stageKind === 'taller' ? 5.5 : 0, 0, .75, 1, 0)
 key.castShadow = true;key.shadow.bias = -.0005;key.shadow.radius = 3.2;key.shadow.autoUpdate = liveShadows
 pivot.add(key, key.target, fill, fill.target, rim, rim.target, lamp, lamp.target)
 scene.add(pivot, hemi)

 const M = {T, canvas, renderer, scene, camera, pivot, lights: {key, fill, rim, hemi, lamp}, tune, target: new T.Vector3(), radius: REF,
  backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2', quality: opts.quality ?? 'auto', tier: '', fps: 0, frames: 0, open: false, failed: false,
  haze: uniform(.4), blur: uniform(2.2), glow: uniform(.16), focusAt: uniform(1), focusRange: uniform(1), overlayMix: uniform(1),
  aoPower: uniform(1.35), aoRadius: uniform(1), aoThickness: uniform(1), rayDensity: uniform(1)}
 let disposed = false, stage = null, auto = null, w = 0, h = 0, px = 0, busy = false, settle = 0, last = 0, yaw = null, fitted = false

 // ---------------------------------------------------------------- fallos ---
 // La página no destruye el dispositivo, así que cualquier pérdida es un fallo, también
 // con motivo 'destroyed': Chrome lo da cuando es él quien cierra la conexión.
 let leaving = false
 const hide = () => {leaving = true}, show = () => {leaving = false}
 addEventListener('pagehide', hide);addEventListener('pageshow', show)
 const fail = err => {if (M.failed || disposed) return;M.failed = true;console.error(err);opts.onFail?.(err)}
 const lost = info => {
  if (leaving) return addEventListener('pageshow', () => lost(info), {once: true})
  fail(Error('GPU perdida: ' + info.message))
 }
 renderer.backend.device?.lost?.then(lost)
 canvas.addEventListener('webglcontextlost', () => lost({message: 'contexto WebGL'}))

 // ------------------------------------------------------------- calidad ---
 const touch = matchMedia('(pointer:coarse)').matches
 const wanted = () => M.quality !== 'auto' ? M.quality : auto ?? (touch ? 'normal' : 'high')
 function applyTier() {
  const name = wanted()
  if (name === M.tier) return false
  M.tier = name;M.q = TIERS[name]
  if (stageKind) {
   if (stage) {pivot.remove(stage.group);stage.dispose()}
   stage = M.stage = buildStage({kind: stageKind, reflections: M.q.mirror})
   Object.assign(stage.floor.material, {envMap: env, envMapIntensity: M.q.mirror ? .055 : .12})
   pivot.add(stage.group);placeStage()
   if (stage.background) scene.backgroundNode = stage.background
  }
  const s = key.shadow
  if (s.mapSize.x !== M.q.shadow) {s.mapSize.set(M.q.shadow, M.q.shadow);s.map?.dispose();s.map = null}
  s.needsUpdate = true
  buildPipeline()
  w = 0
  return true
 }
 M.setQuality = q => {M.quality = q;auto = null;M.request(28)}

 // -------------------------------------------------------- posprocesado ---
 // Prepase (normales, velocidad, profundidad) → GTAO, que atenúa solo la luz ambiental
 // → escena → rayos de luz en el polvo → TRAA → desenfoque del fondo → capa de
 // partículas → resplandor → viñeta. La curva de tono la aplica RenderPipeline al final.
 function buildPipeline() {
  const q = M.q
  M.pipeline?.dispose();M.overlay?.dispose()
  const pre = pass(scene, camera)
  pre.transparent = false
  pre.setMRT(mrt({output: vec4(packNormalToRGB(normalView), 1), velocity}))
  const depth = pre.getTextureNode('depth'), normal = sample(at => unpackRGBToNormal(pre.getTextureNode('output').sample(at)))
  const beauty = pass(scene, camera), gtao = T.ao(depth, normal, camera)
  gtao.resolutionScale = q.ao;gtao.radius = M.aoRadius;gtao.thickness = M.aoThickness;gtao.samples.value = 16;gtao.useTemporalFiltering = true
  beauty.contextNode = builtinAOContext(gtao.getTextureNode().sample(screenUV).r.pow(M.aoPower))
  const image = beauty.getTextureNode('output')
  let lit = image
  if (q.rays && opts.rays !== false) {
   const rays = T.godrays(depth, camera, key)
   rays.density = M.rayDensity;rays.maxDensity.value = .34;rays.distanceAttenuation.value = 1.2;rays.raymarchSteps.value = 40;rays.resolutionScale = .5
   const soft = T.bilateralBlur(rays.getTextureNode(), null, 5, .2)
   lit = vec4(image.rgb.add(soft.r.mul(color('#ffd9ab')).mul(M.haze).mul(.22)), 1)
  }
  const stable = T.traa(lit, depth, pre.getTextureNode('velocity'), camera)
  // Con la corrección subpíxel, los bordes finos en reposo quedan dentados.
  stable.useSubpixelCorrection = false
  const sharp = q.dof && opts.dof !== false ? T.dof(stable, pre.getViewZNode(), M.focusAt, M.focusRange, M.blur) : stable
  M.overlay = opts.overlay?.(q, depth, M)
  let out = sharp.rgb
  if (M.overlay) {
   // Va después de TRAA (no deja estelas fantasma) y se tapa sola con `depth`.
   const top = pass(M.overlay.scene, camera).getTextureNode('output')
   out = M.overlay.additive ? out.add(top.rgb.mul(M.overlayMix)) : out.mul(float(1).sub(top.a.mul(M.overlayMix))).add(top.rgb.mul(M.overlayMix))
  }
  const bloom = T.bloom(vec4(out, 1), .16, .55, .95);bloom.strength = M.glow
  const edge = smoothstep(.95, .32, length(screenUV.sub(.5).mul(1.12)))
  M.pipeline = new T.RenderPipeline(renderer)
  M.pipeline.outputNode = vec4(out.add(bloom.rgb).mul(edge.mul(.42).add(.58)), 1)
  M.passes = [pre, beauty]
  // Para depurar una imagen negra o rara: motor.show('luz') enseña solo ese paso.
  M.steps = {normales: pre.getTextureNode('output'), oclusion: gtao.getTextureNode().r, escena: image, luz: lit, estable: stable, enfoque: sharp, capa: out, final: M.pipeline.outputNode, resplandor: bloom}
 }
 M.show = name => {const n = M.steps[name];M.pipeline.outputNode = name === 'final' ? n : name === 'oclusion' ? vec4(n, n, n, 1) : vec4(n.rgb, 1);M.pipeline.needsUpdate = true;M.request(28)}
 // Compila los materiales cediendo el hilo entre uno y otro, sin congelar la página.
 async function warm() {
  busy = true
  try {
   opts.onStep?.('materiales', 0);await M.passes[1].compileAsync(renderer)
   opts.onStep?.('materiales', .6);await M.passes[0].compileAsync(renderer)
   opts.onStep?.('materiales', 1)
  } catch (err) {console.warn('Precompilación', err)} finally {busy = false}
 }

 // ------------------------------------------------------------- encuadre ---
 const box = new T.Box3(), ball = new T.Sphere(), size = new T.Vector3()
 let ground = 0
 function placeStage() {
  if (!stage) return
  stage.group.scale.setScalar(unit.value)
  stage.group.position.set(0, ground - M.target.y, 0)
 }
 // Ajusta luces, sombras, oclusión, niebla, grano y plató al tamaño de `object`.
 // Llámalo tras añadirlo y si cambia mucho de tamaño. moveCamera:false respeta tu cámara.
 M.fit = (object, {moveCamera = true, yaw: at = -.62, pitch = .22, margin = 1.12} = {}) => {
  box.setFromObject(object);box.getBoundingSphere(ball);box.getSize(size)
  const r = M.radius = ball.radius, U = unit.value = r / REF
  M.target.copy(ball.center);ground = box.min.y
  pivot.position.copy(ball.center)
  key.position.set(-.8, 1, .85).multiplyScalar(r * 2.65);fill.position.set(700, 60, 900).multiplyScalar(U);rim.position.set(760, 620, -900).multiplyScalar(U)
  lamp.position.set(-250, 1150 - 260, -330).multiplyScalar(U);lamp.target.position.set(-60, 330 - 260, -742).multiplyScalar(U)
  const s = key.shadow, c = s.camera
  c.left = c.bottom = -r * 1.75;c.right = c.top = r * 1.75;c.near = r * .8;c.far = r * 7.3;c.updateProjectionMatrix()
  s.normalBias = U;s.needsUpdate = true
  M.aoRadius.value = 26 * U;M.aoThickness.value = 12 * U;M.rayDensity.value = .00055 / U;M.focusRange.value = r * 2.5
  if (moveCamera) {
   const half = Math.min(camera.fov / 2, Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect)) * 180 / Math.PI) * Math.PI / 180
   const d = r * margin / Math.sin(half)
   camera.position.set(Math.sin(at) * Math.cos(pitch), Math.sin(pitch), Math.cos(at) * Math.cos(pitch)).multiplyScalar(d).add(M.target)
   camera.lookAt(M.target)
  }
  camera.near = r * .1;camera.far = r * 40;camera.updateProjectionMatrix()
  placeStage();yaw = null;fitted = true
  M.request(28)
 }
 M.shadowsDirty = () => {key.shadow.needsUpdate = true;M.request(28)}
 function prepare() {
  // Hasta el primer fit() no se dibuja: con la escena vacía no hay mapa de sombras, y los
  // rayos de luz se compilan mal si el modelo se carga después.
  if (!fitted) return false
  const cw = container.clientWidth, ch = container.clientHeight
  if (cw < 2 || ch < 2) return false
  const changed = applyTier(), ratio = Math.min(devicePixelRatio || 1, M.q.dpr)
  if (w !== cw || h !== ch || px !== ratio) {
   w = cw;h = ch;px = M.pixel = ratio
   camera.aspect = w / h;camera.updateProjectionMatrix()
   renderer.setPixelRatio(px);renderer.setSize(w, h, false)
  }
  camera.updateMatrixWorld()
  M.focusAt.value = camera.position.distanceTo(M.target)
  if (turntable) {
   const y = Math.atan2(camera.position.x - M.target.x, camera.position.z - M.target.z)
   if (y !== yaw) {yaw = y;pivot.rotation.y = y;scene.environmentRotation.set(0, y + 2.5, 0);key.shadow.needsUpdate = true}
  }
  return !changed || 'nuevo'
 }

 // ---------------------------------------------------------- fotogramas ---
 // Se dibuja solo cuando hace falta. request(n) pide al menos n fotogramas más: en
 // reposo TRAA y GTAO necesitan unos 28 para asentarse.
 let raf = 0, manual = false, waiting = false, marks = []
 M.request = (n = 1) => {settle = Math.max(settle, n);if (!raf && !manual && !disposed) raf = requestAnimationFrame(render)}
 function draw(dt) {
  const state = prepare()
  if (!state) return null
  const moving = opts.onFrame?.(dt, M)
  M.pipeline.render();M.frames++
  return {moving, fresh: state === 'nuevo'}
 }
 function render(now) {
  raf = 0
  if (M.failed || disposed || manual || document.hidden) return
  if (busy || waiting) {raf = requestAnimationFrame(render);return}
  const began = performance.now(), dt = last ? Math.min(.1, (now - last) / 1000) : 0
  last = now
  let done
  try {
   // Tras montar o cambiar de escalón, compilar antes de dibujar.
   if (prepare() === 'nuevo') {warm();raf = requestAnimationFrame(render);return}
   done = draw(dt)
  } catch (err) {return fail(err)}
  if (!done) return
  if (!M.open) {warmup(began);return}
  pace(now)
  if (done.moving) settle = Math.max(settle, 28)
  if (settle-- > 0) {if (!raf) raf = requestAnimationFrame(render)} else {settle = 0;last = 0}
 }
 // Rodaje: con tu pantalla de carga puesta se dibuja de verdad hasta que los fotogramas
 // salen seguidos y la calidad está elegida. Entonces llama a onReady(). Tope: 15 s.
 const CALM = 4, SAMPLE = 24
 let calm = 0, best = 1e9, times = [], limit = 0
 const open = () => {if (M.open || disposed) return;M.open = true;clearTimeout(limit);marks = [];opts.onReady?.();M.request(28)}
 async function warmup(began) {
  limit ||= setTimeout(open, 15000)
  if (calm < CALM) {
   // Los fotogramas que compilan tardan mucho más: se espera a que la GPU acabe cada uno.
   waiting = true
   try {await renderer.backend.device?.queue?.onSubmittedWorkDone()} catch {}
   waiting = false
   const ms = performance.now() - began
   best = Math.min(best, ms);calm = ms < Math.max(90, best * 1.5) ? calm + 1 : 0;times = []
   opts.onStep?.('rodaje', calm / CALM * .4)
  } else {
   times.push(began);opts.onStep?.('rodaje', .4 + .6 * Math.min(1, times.length / SAMPLE))
   if (times.length > SAMPLE) {
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b), mean = (times.at(-1) - times[0]) / gaps.length
    const next = M.quality === 'auto' && mean > 25 && LOWER[M.tier]
    if (next) {auto = next;calm = 0;best = 1e9;clearTimeout(limit);limit = setTimeout(open, 10000)}
    else if (gaps.at(-2) < Math.max(60, mean * 2)) open()
    else times.shift()
   }
  }
  if (!raf && !manual && !disposed) raf = requestAnimationFrame(render)
 }
 // Automático: baja un escalón si no llega a 40 FPS dos medidas seguidas.
 let slow = 0, low = 0
 function pace(now) {
  if (marks.length && now - marks.at(-1) > 700) marks = []
  marks.push(now);if (marks.length > 61) marks.shift()
  if (marks.length < 21) return
  M.fps = (marks.length - 1) * 1000 / (now - marks[0])
  if (M.quality !== 'auto' || marks.length < 45) return
  if (M.fps < 40) {
   if (++low < 2) {marks = [];return}
   low = 0
   const next = LOWER[M.tier]
   if (next) {auto = next;marks = []}
   else if (M.fps < 18 && ++slow > 90) {slow = -1e9;opts.onSlow?.(M.fps)}
  } else slow = low = 0
 }
 // Imagen fija: para el bucle, dibuja n fotogramas quietos para que TRAA converja y
 // devuelve un PNG. Es lo que usa tools/capturas.mjs; resume() vuelve al modo normal.
 M.still = async (n = 32) => {
  manual = true;cancelAnimationFrame(raf);raf = 0
  while (busy || waiting) await new Promise(ok => setTimeout(ok, 50))
  if (prepare() === 'nuevo') await warm()
  let blob
  for (let i = 0; i < n; i++) {
   // Cada fotograma en su propio requestAnimationFrame: three avanza ahí su contador interno.
   blob = await new Promise((ok, no) => requestAnimationFrame(() => {
    try {
     if (!draw(0)) return no(Error('Falta motor.fit(objeto) o el contenedor no tiene tamaño'))
     // El lienzo WebGPU solo se puede leer en la misma tarea en que se dibuja.
     if (i === n - 1) canvas.toBlob(ok, 'image/png');else ok()
    } catch (err) {no(err)}
   }))
   await renderer.backend.device?.queue?.onSubmittedWorkDone()
  }
  return blob
 }
 M.resume = () => {manual = false;last = 0;M.request(28)}

 const watch = new ResizeObserver(() => M.request(28))
 watch.observe(container)
 const visible = () => {if (!document.hidden) {marks = [];last = 0;M.request(28)}}
 document.addEventListener('visibilitychange', visible)
 // Para React, Vue y demás: llámalo al desmontar.
 M.dispose = () => {
  disposed = true;cancelAnimationFrame(raf);clearTimeout(limit);watch.disconnect()
  document.removeEventListener('visibilitychange', visible);removeEventListener('pagehide', hide);removeEventListener('pageshow', show)
  M.pipeline?.dispose();M.overlay?.dispose();stage?.dispose();env.dispose();key.shadow.map?.dispose();renderer.dispose();canvas.remove()
 }
 return M
}
