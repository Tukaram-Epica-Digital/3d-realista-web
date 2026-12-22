// Cintas de flujo (aire, energía, humo estilizado…): tú mueves unos cientos de guías en
// la CPU y la GPU dibuja alrededor de cada una un mechón de cintas finas con remolino.
//
// Uso, en createMotor():  overlay: (q, depth, motor) => buildRibbons({strands: q.strands, depth, pixel: motor.renderer.getPixelRatio()})
// y en onFrame():         motor.overlay.update(guias, dt)
// Cada guía es {history: [[x, y, z, calor 0..1], …], fade: 0..1}. `history` son sus
// últimas posiciones, la más nueva al final. Un salto grande se toma como nacer de nuevo.
import * as T from './three.js'
import {unit} from './materiales.js'
const {Fn, uniform, float, int, ivec2, vec2, vec3, vec4, clamp, mix, max, min, floor, pow, smoothstep, select, hash, varying, length,
 textureLoad, instanceIndex, positionGeometry, cameraProjectionMatrix, cameraViewMatrix, screenSize, screenUV, perspectiveDepthToViewZ, cameraNear,
 cameraFar, mx_noise_vec3, sRGBTransferEOTF} = T.TSL

const POINTS = 16, SEGMENTS = 10
export const ribbons = {opacity: uniform(.26), width: uniform(.62), length: uniform(1), turbulence: uniform(1), glow: uniform(1.15), spread: uniform(11), clock: uniform(0)}
// Azul frío → naranja caliente (valores sRGB). Cámbiala por la paleta de tu proyecto.
const palette = h => sRGBTransferEOTF(clamp(vec3(
 select(h.lessThan(.5), h.mul(390).add(45), float(255)),
 select(h.lessThan(.5), h.mul(103).add(172), h.sub(.5).mul(-284).add(224)),
 select(h.lessThan(.5), float(255), h.sub(.5).mul(-439).add(240))).div(255), 0, 1))
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
function trail(p) {
 const h = p.history, now = h.at(-1), t = p.trail ??= [], last = t.at(-1), U = unit.value
 if (!last || far(last, now) > 45 * U) {t.length = 0;for (const q of h.slice(-POINTS, -1)) t.push([...q])}
 else if (far(last, now) >= 9 * U * ribbons.length.value) {if (t.length >= POINTS - 1) t.shift();t.push([...now])}
 return t
}

export function buildRibbons({strands, depth, pixel = 1, rows = 1200}) {
 const data = new Float32Array((POINTS + 1) * rows * 4), tex = new T.DataTexture(data, POINTS + 1, rows, T.RGBAFormat, T.FloatType)
 tex.minFilter = tex.magFilter = T.NearestFilter;tex.needsUpdate = true
 const count = uniform(1), scene = new T.Scene(), {clock, turbulence, width, spread, glow, opacity} = ribbons
 const row = int(instanceIndex).mod(int(count)), strand = int(instanceIndex).div(int(count)), lead = strand.equal(0)
 const at = (col, r) => textureLoad(tex, ivec2(col, r))
 const mat = new T.MeshBasicNodeMaterial({transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, premultipliedAlpha: true})
 const across = positionGeometry.x.mul(2), along = positionGeometry.y.add(.5)
 const viewZ = varying(float(0), 'vRibbonZ'), tint = varying(vec4(0), 'vRibbonTint')
 mat.vertexNode = Fn(() => {
  const meta = at(int(POINTS), row).toVar(), n = meta.x, fade = meta.y, seed = meta.z
  const id = float(strand).mul(7.13).add(seed.mul(1000)).toVar(), r1 = hash(id), r2 = hash(id.add(31.7)), r3 = hash(id.add(77.1)), r4 = hash(id.add(131.9))
  // Cada cinta recorre un tramo algo distinto de la historia.
  const start = r4.mul(.45).mul(select(lead, float(0), float(1))), last = max(n.sub(1), 1)
  const pick = Fn(([s]) => {
   const f = clamp(s, 0, 1).mul(last), i = min(floor(f), last.sub(1)), a = at(int(i), row), b = at(int(i.add(1)), row)
   return mix(a, b, f.sub(i))
  })
  const s = mix(start, float(1), along).toVar(), step = float(1 / SEGMENTS)
  const A = pick(s).toVar(), B = pick(s.add(step)).toVar(), Z = pick(s.sub(step)).toVar()
  const dir = vec3(r1, r2, r3).sub(.5).mul(2).mul(select(lead, float(0), spread))
  const swirl = p => mx_noise_vec3(p.div(unit).mul(.022).add(vec3(r1.mul(3), clock.mul(.3), r2.mul(3)))).mul(9).mul(turbulence)
  const place = p => vec4(p.add(dir.add(swirl(p).mul(select(lead, float(.3), float(1)))).mul(unit)), 1)
  const vp = cameraViewMatrix.mul(place(A.xyz)).toVar()
  const c = cameraProjectionMatrix.mul(vp).toVar(), c1 = cameraProjectionMatrix.mul(cameraViewMatrix.mul(place(B.xyz))).toVar(), c0 = cameraProjectionMatrix.mul(cameraViewMatrix.mul(place(Z.xyz))).toVar()
  const d = c1.xy.div(c1.w).sub(c0.xy.div(c0.w)).mul(screenSize).toVar(), l = max(length(d), .001)
  const side = select(l.greaterThan(.01), vec2(d.y.negate(), d.x).div(l), vec2(0))
  // Grosor en píxeles, no en milímetros: finas de cerca y de lejos.
  c.xy.addAssign(side.mul(across).mul(width.mul(pixel).mul(select(lead, float(1.5), float(1)))).div(screenSize).mul(2).mul(c.w))
  viewZ.assign(vp.z)
  const body = along.mul(along).mul(.86).add(.08).mul(smoothstep(1, .93, along))
  tint.assign(vec4(palette(clamp(A.w.sub(r3.mul(.22).mul(A.w)), 0, 1)), body.mul(fade).mul(select(n.lessThan(2), float(0), float(1)))))
  return c
 })()
 // Se oculta tras la escena comparando con la profundidad del prepase.
 const seen = Fn(() => {
  const z = perspectiveDepthToViewZ(depth.sample(screenUV).r, cameraNear, cameraFar)
  return smoothstep(-2, 4, viewZ.sub(z).div(unit))
 })()
 mat.colorNode = tint.rgb.mul(glow)
 // Con menos cintas por guía, cada una se ve algo más.
 mat.opacityNode = pow(max(0, float(1).sub(across.mul(across))), 1.4).mul(tint.a).mul(seen).mul(opacity).mul(Math.sqrt(10 / strands))
 const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 1, SEGMENTS), mat)
 mesh.frustumCulled = false;mesh.count = 1;mesh.visible = false
 scene.add(mesh)
 return {scene, mesh,
  update(list, dt = 0) {
   clock.value += dt
   let r = 0
   for (let k = 0; k < list.length && r < rows; k++) {
    const p = list[k], hist = p.history
    if (hist.length < 2) continue
    const path = trail(p)
    if (!(p.fade > 0)) continue
    const n = path.length + 1, o = r * (POINTS + 1) * 4
    for (let i = 0; i < n; i++) data.set(path[i] ?? hist.at(-1), o + i * 4)
    data.set([n, p.fade, (k * .6180339887) % 1, 0], o + POINTS * 4)
    r++
   }
   mesh.visible = r > 0
   if (!r) return
   count.value = r;mesh.count = r * strands;tex.needsUpdate = true
  },
  dispose() {mesh.geometry.dispose();mat.dispose();tex.dispose()},
 }
}
