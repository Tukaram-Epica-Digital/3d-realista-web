// Materiales físicos con desgaste, relieve y juntas oscuras, escritos en TSL.
//
// Regla de oro: todos comparten los MISMOS nodos. Lo propio de cada acabado va en
// propiedades del material (color, rugosidad, userData…). three.js reutiliza el
// programa cuando el grafo es idéntico; con un grafo por material, la escena de
// origen compilaba casi 400 programas y congelaba la página al arrancar.
import * as T from './three.js'
const {uniform, float, vec3, vec4, clamp, smoothstep, mx_noise_float, bumpMap, materialRoughness, materialColor, materialReference,
 luminance, positionWorld, positionLocal, normalView, positionViewDirection, dot, pow, abs} = T.TSL

export const unit = uniform(1)            // lo fija motor.fit()
export const tune = {bump: uniform(1), rough: uniform(1)}

const own = k => materialReference('userData.' + k, 'float')
function graph(position) {
 const at = position.div(unit)
 const wide = mx_noise_float(at.mul(.021)), fine = mx_noise_float(at.mul(vec3(.05, 1.1, .4)))
 // Huellas, polvo y cepillado: sin esto la chapa parece plástico recién salido del CAD.
 const worn = materialRoughness.add(wide.mul(own('grain')).mul(.3)).add(fine.mul(own('grain')).mul(.16))
 // Lo oscuro de la textura son huecos y juntas: refleja menos.
 const crevice = smoothstep(0, .12, luminance(materialColor.rgb)).oneMinus().mul(own('dark'))
 return {
  plain: clamp(worn.mul(tune.rough), .06, 1), mapped: clamp(worn.add(crevice).mul(tune.rough), .06, 1),
  tone: vec4(materialColor.rgb.mul(wide.mul(own('grain')).mul(.16).add(1)), materialColor.a),
 }
}
// 'mundo' da un grano continuo entre piezas; 'local' va pegado al objeto si este se mueve.
const GRAPH = {world: graph(positionWorld), local: graph(positionLocal)}
const relief = bumpMap(luminance(materialReference('map', 'texture').rgb), tune.bump.mul(own('bump')))

// grain: variación de rugosidad y tono (0,05–0,18). bump: relieve sacado de la propia
// textura de color (0,5–2; solo si no hay normalMap). dark: juntas oscuras mates (0–0,3).
export function surface(mat, {grain = .08, bump = 0, dark = 0, moving = false} = {}) {
 Object.assign(mat.userData, {grain, bump, dark})
 const g = GRAPH[moving ? 'local' : 'world']
 mat.roughnessNode = mat.map ? g.mapped : g.plain
 mat.colorNode = g.tone
 if (bump && mat.map && !mat.normalMap) mat.normalNode = relief
 return mat
}

// Acabados probados. Metal de verdad: metal ≥ .85. Pintura y plástico: metal 0.
export const FINISH = {
 zinc: {color: '#a9adb1', metal: .92, rough: .43, grain: .16}, aluminio: {color: '#b4b8bc', metal: .95, rough: .33, grain: .12},
 cromo: {color: '#c3c6ca', metal: .95, rough: .22, grain: .04}, cobre: {color: '#d98b5f', metal: 1, rough: .26, grain: .06},
 laton: {color: '#cf9a68', metal: 1, rough: .3, grain: .06}, lamina: {color: '#b9b2a8', metal: 1, rough: .28, grain: .08},
 chapaPintada: {color: '#2f3034', metal: .55, rough: .42, grain: .14}, plasticoNegro: {color: '#0f1013', metal: 0, rough: .52, grain: .1},
 plasticoSatinado: {color: '#1c1d21', metal: .1, rough: .36, grain: .08}, blancoSatinado: {color: '#e8eaec', metal: 0, rough: .42, grain: .07},
 goma: {color: '#141416', metal: 0, rough: .62, grain: .05}, lacado: {color: '#0a9fd0', metal: 0, rough: .34, clear: .6, grain: .04},
}
const cache = new Map()
export function finish(name, over = {}) {
 const id = name + JSON.stringify(over)
 if (cache.has(id)) return cache.get(id)
 const f = {...FINISH[name], ...over}, mat = f.clear ? new T.MeshPhysicalNodeMaterial() : new T.MeshStandardNodeMaterial()
 mat.color.set(f.color);mat.metalness = f.metal;mat.roughness = f.rough;mat.name = name
 if (f.clear) {mat.clearcoat = f.clear;mat.clearcoatRoughness = .18}
 surface(mat, f)
 cache.set(id, mat)
 return mat
}
// Luz propia (LED, pantalla). Por encima de 1 entra en el resplandor.
export function glow(color, power = 2.2) {
 const mat = new T.MeshStandardNodeMaterial({color: '#0a0a0a', roughness: .3, metalness: 0})
 mat.emissive.set(color);mat.emissiveIntensity = power
 return mat
}
// Cristal templado: casi invisible de frente, espejo de canto. Sin `transmission`, que
// obliga a dibujar la escena otra vez. La malla debe llevar castShadow = false.
export function glass({tint = '#0b1016', opacity = 1} = {}) {
 const mat = new T.MeshPhysicalNodeMaterial({color: tint, metalness: 0, roughness: .03, ior: 1.52, transparent: true, depthWrite: false, side: T.FrontSide, envMapIntensity: 1.6})
 const facing = pow(float(1).sub(abs(dot(positionViewDirection, normalView))), 3)
 mat.opacityNode = clamp(facing.mul(.62).add(.05).mul(opacity), 0, .85)
 return mat
}
export const pane = (geometry, options) => {const m = new T.Mesh(geometry, glass(options));m.renderOrder = 2;return m}

// Caja con canto redondeado. El canto es lo que coge los brillos: una arista viva
// perfecta delata el CAD más que cualquier material.
export const box = (w, h, d, radius = Math.min(w, h, d) * .12) => new T.RoundedBoxGeometry(w, h, d, 4, Math.min(radius, Math.min(w, h, d) * .49))

// Prepara un modelo cargado (GLB…): materiales de nodos con desgaste, sombras y anisotropía.
export function upgrade(root, {grain = .08, bump = 0, dark = .12, moving = false} = {}) {
 const done = new Map()
 const convert = src => {
  if (done.has(src)) return done.get(src)
  let mat = src
  if (src.isMeshStandardMaterial && !src.isNodeMaterial) {
   mat = src.isMeshPhysicalMaterial ? new T.MeshPhysicalNodeMaterial() : new T.MeshStandardNodeMaterial()
   for (const k of Object.keys(src)) {
    if (k === 'uuid' || k === 'type' || k === 'defines' || k === 'userData' || !(k in mat)) continue
    const v = src[k]
    if (v?.isColor || v?.isVector2 || v?.isEuler) mat[k].copy(v);else mat[k] = v
   }
   // Getters de MeshPhysicalMaterial, que no salen en Object.keys.
   if (src.isMeshPhysicalMaterial) for (const k of ['clearcoat', 'transmission', 'sheen', 'iridescence', 'anisotropy', 'dispersion']) mat[k] = src[k]
   mat.userData = {...src.userData}
   if (!src.transparent && !src.transmission) surface(mat, {grain, bump, dark: mat.map ? dark : 0, moving})
  }
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) if (mat[k]) mat[k].anisotropy = 8
  done.set(src, mat)
  return mat
 }
 root.traverse(n => {
  if (!n.isMesh) return
  n.material = Array.isArray(n.material) ? n.material.map(convert) : convert(n.material)
  const clear = [n.material].flat().every(m => m.transparent || m.transmission > 0)
  n.castShadow = !clear;n.receiveShadow = true
 })
 return root
}
