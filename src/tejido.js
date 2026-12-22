// Tejido orgánico: órganos, vasos y piel húmeda, en TSL.
//
// Un órgano convence por cuatro cosas: película húmeda (clearcoat), color que no es
// uniforme, relieve muy fino y luz que atraviesa los bordes finos. Aquí están las cuatro.
//
// `ver` funde el órgano de macizo (0) a velo translúcido (1) para enseñar lo de dentro.
// Macizo recibe sombras y oclusión; translúcido no, porque deja de escribir profundidad.
import * as T from './three.js'
import {unit, tune} from './materiales.js'
const {uniform, float, vec3, attribute, clamp, mix, pow, abs, dot, smoothstep, bumpMap, positionLocal, normalView, positionViewDirection,
 mx_noise_float, mx_fractal_noise_float, mx_worley_noise_float} = T.TSL

const cache = {}
// Los nodos de ruido se comparten entre todos los tejidos: menos programas que compilar.
function noise() {
 if (cache.wide) return cache
 const at = positionLocal.div(unit)
 cache.wide = mx_fractal_noise_float(at.mul(.011), 3)
 cache.cells = mx_worley_noise_float(at.mul(.13))
 cache.fine = mx_noise_float(at.mul(.32))
 return cache
}

// Devuelve un grupo con la malla lista (cara trasera y delantera) y setVer(0..1).
//  color / deep   tono claro y tono profundo de las manchas
//  glow           color de la luz que atraviesa el tejido
//  thin           atributo 0..1 con lo fino que es el órgano en cada vértice (canal r), o null.
//                 Sale de los datos, no se inventa: ver docs/modelos.md
//  mark           {attribute, color}: zona señalada, atributo 0..1 por vértice
//  relief         relieve decorativo; 0 si la superficie debe leerse tal como es
export function organ(geometry, {color = '#7a3026', deep = '#5e211b', glow = '#ff5a3a', thin = null, mark = null, relief = .5, wet = .85} = {}) {
 const {wide, cells, fine} = noise(), ver = uniform(0), dim = uniform(0)
 const slim = thin ? attribute(thin, 'vec3').x : float(0), marked = mark ? smoothstep(.35, .65, attribute(mark.attribute, 'float')) : float(0)
 const markColor = uniform(new T.Color(mark?.color ?? '#ffffff'))
 const rim = pow(float(1).sub(abs(dot(positionViewDirection, normalView))), 2.6)
 const make = side => {
  const mat = new T.MeshSSSNodeMaterial({metalness: 0, clearcoat: wet, clearcoatRoughness: .2, ior: 1.4, side})
  const tone = mix(uniform(new T.Color(deep)), uniform(new T.Color(color)), smoothstep(-.45, .4, wide)).mul(cells.mul(.22).add(.86))
  mat.colorNode = mix(tone, markColor, marked.mul(.6))
  mat.roughnessNode = clamp(float(.46).add(wide.mul(.1)).add(fine.mul(.05)).mul(tune.rough), .08, 1)
  mat.clearcoatRoughnessNode = clamp(float(.2).add(wide.mul(.1)), .06, 1)
  if (relief) mat.normalNode = bumpMap(cells.mul(.7).add(fine.mul(.2)).mul(unit), tune.bump.mul(relief))
  // Luz que atraviesa: fuerte en los bordes finos, casi nada en el centro.
  const light = uniform(new T.Color(glow))
  mat.thicknessColorNode = light.mul(slim.mul(.7).add(.12))
  mat.thicknessDistortionNode = float(.25);mat.thicknessAmbientNode = float(.05);mat.thicknessAttenuationNode = float(.35);mat.thicknessPowerNode = float(3);mat.thicknessScaleNode = float(2.5)
  // En modo velo el volumen lo dibujan el canto y las zonas finas.
  const veil = light.mul(slim.mul(rim.mul(.5).add(.2)).add(rim.mul(.35)).add(.03))
  mat.emissiveNode = mix(veil, markColor.mul(rim.mul(.6).add(.25)), marked.mul(.75)).mul(ver)
  mat.opacityNode = mix(float(1), clamp(mix(.14, .9, rim).add(slim.mul(.1)).add(marked.mul(.1)), 0, 1).mul(dim.mul(-.45).add(1)), ver)
  return mat
 }
 const group = new T.Group(), back = new T.Mesh(geometry, make(T.BackSide)), front = new T.Mesh(geometry, make(T.FrontSide))
 back.renderOrder = 3;front.renderOrder = 4
 group.add(back, front)
 group.userData = {ver, dim, markColor}
 // Llama a motor.shadowsDirty() después: la sombra cambia al pasar de macizo a velo.
 group.setVer = v => {
  ver.value = v
  const solid = v < .005
  back.visible = !solid
  if (front.material.transparent === solid || !front.userData.ready) for (const m of [back, front]) {
   m.material.transparent = !solid;m.material.depthWrite = solid;m.material.needsUpdate = true
   m.castShadow = solid && m === front;m.receiveShadow = solid
  }
  front.userData.ready = true
 }
 group.setVer(0)
 return group
}

// Lo que va dentro: vasos, conductos, lesiones. Macizo y húmedo; el color es un dato, así
// que apenas varía. `selfLight` lo mantiene legible detrás del velo.
export function inner(color, {rough = .4, wet = .5, selfLight = .06} = {}) {
 const mat = new T.MeshPhysicalNodeMaterial({color, metalness: 0, roughness: rough, clearcoat: wet, clearcoatRoughness: .2, ior: 1.4})
 mat.emissive.set(color);mat.emissiveIntensity = selfLight
 return mat
}

// Mallas de segmentación (marching cubes, 3D Slicer…): quita las caras repetidas que se anulan
// y, si las caras miran hacia dentro, les da la vuelta. En velo no se nota; en macizo se ve el
// interior del órgano, como si estuviera hueco. No mueve ningún vértice.
export function orient(geometry) {
 const index = geometry.index?.array ?? Uint32Array.from({length: geometry.attributes.position.count}, (_, i) => i), p = geometry.attributes.position, seen = new Map()
 for (let i = 0; i < index.length; i += 3) {
  const v = [index[i], index[i + 1], index[i + 2]], k = v.indexOf(Math.min(...v)), turn = v[(k + 1) % 3] < v[(k + 2) % 3] ? 1 : -1, id = [...v].sort((a, b) => a - b).join()
  const face = seen.get(id)
  if (!face) seen.set(id, {v, net: turn})
  else if ((face.net += turn) && Math.sign(face.net) === turn) face.v = v
 }
 const out = []
 let volume = 0
 for (const {v: [a, b, c], net} of seen.values()) if (net) {
  out.push(a, b, c)
  volume += p.getX(a) * (p.getY(b) * p.getZ(c) - p.getZ(b) * p.getY(c)) + p.getY(a) * (p.getZ(b) * p.getX(c) - p.getX(b) * p.getZ(c)) + p.getZ(a) * (p.getX(b) * p.getY(c) - p.getY(b) * p.getX(c))
 }
 if (volume < 0) for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [out[i + 2], out[i + 1]]
 geometry.setIndex(out);geometry.computeVertexNormals()
 return geometry
}
