// Órgano INVENTADO por fórmula, con vasos y esferas dentro. No es anatomía ni sale de
// ningún paciente: sirve para probar los materiales de src/tejido.js.
//   ?ver=0..1   macizo o velo     ?ply=ruta.ply   tu malla (y opcional ?dentro=a.ply,b.ply)
//   ?calidad= ?webgl=1 ?debug=1   como en la demo principal
import * as T from '../src/three.js'
import {createMotor} from '../src/motor.js'
import {organ, inner, orient} from '../src/tejido.js'

const q = new URLSearchParams(location.search), slider = document.getElementById('ver'), load = document.getElementById('carga')
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
let controls, shown = +(q.get('ver') ?? 0), goal = shown
slider.value = shown

const motor = await createMotor({
 container: document.getElementById('visor'), hdri: '../hdri/studio_small_09_1k.hdr', stage: null, rays: false, dof: false, forceWebGL: q.has('webgl'), quality: q.get('calidad') ?? 'auto',
 onReady() {load.classList.add('fuera')},
 onFail() {load.classList.remove('fuera');load.textContent = 'Este equipo no puede mostrar el 3D.'},
 onFrame(dt) {
  controls?.update()
  if (shown === goal) return false
  shown = still || Math.abs(goal - shown) < .01 ? goal : shown + (goal - shown) * Math.min(1, dt * 8)
  body.setVer(shown);motor.shadowsDirty()
  return true
 },
}).catch(err => {load.textContent = 'Este navegador no puede mostrar el 3D.';throw err})

// Luz para tejido: principal cálida, contraluz fuerte que atraviesa los bordes, más reflejo
// de estudio que en un objeto metálico, y sin rayos ni desenfoque, que tapan datos.
const {TSL} = T, {lights, scene} = motor
scene.backgroundNode = TSL.mix(TSL.color('#33203f'), TSL.color('#1d1026'), TSL.smoothstep(0, .7, TSL.length(TSL.screenUV.sub(.5))))
lights.key.intensity = 3.4;lights.rim.intensity = 2.6;lights.rim.color.set('#ffd6c4');lights.fill.intensity = .7;lights.hemi.intensity = .25
scene.environmentIntensity = .4
motor.glow.value = .06

const root = new T.Group(), ply = q.get('ply')
const geometry = ply ? await loadPly(ply) : invented()
const body = organ(geometry, {thin: geometry.hasAttribute('color') ? 'color' : null})
root.add(body)
const add = (geo, mat) => {const m = new T.Mesh(geo, mat);m.castShadow = m.receiveShadow = true;root.add(m);return m}
if (ply) for (const [i, url] of (q.get('dentro') ?? '').split(',').filter(Boolean).entries()) add(await loadPly(url), inner(['#6a48c7', '#3a78de', '#2350c0', '#6f9a4a'][i % 4]))
else {
 const tube = (points, r, mat) => add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), 80, r, 20), mat)
 const blue = inner('#3a78de'), violet = inner('#6a48c7')
 tube([[.1, -.5, -.1], [.12, 0, -.14], [.08, .5, -.12]], .075, inner('#2350c0'))
 tube([[.09, .3, -.12], [-.2, .2, -.02], [-.5, 0, .06], [-.72, -.16, .06]], .036, blue)
 tube([[.09, .32, -.12], [.3, .2, -.02], [.62, .12, 0]], .03, blue)
 tube([[0, -.42, .12], [-.12, -.22, .1], [-.36, -.18, .1], [-.6, -.3, .06]], .034, violet)
 tube([[-.1, -.24, .1], [.16, -.06, .1], [.4, .02, .05]], .026, violet)
 const spot = inner('#ffd9c9', {selfLight: .25})
 for (const [x, y, z, r] of [[-.5, .2, .1, .07], [-.62, -.3, .08, .045], [-.2, .02, .16, .055], [.45, .16, .05, .04], [-.35, -.06, -.1, .05]]) add(new T.SphereGeometry(r, 48, 32), spot).position.set(x, y, z)
}
scene.add(root)
body.setVer(shown)
motor.fit(root, {yaw: .28, pitch: .14, margin: 1.05})

controls = new T.OrbitControls(motor.camera, motor.canvas)
controls.target.copy(motor.target);controls.enableDamping = true;controls.enablePan = false
controls.minDistance = motor.radius * 1.4;controls.maxDistance = motor.radius * 8
controls.addEventListener('change', () => motor.request(28))
slider.addEventListener('input', () => {goal = +slider.value;motor.request(28)})
if (q.get('debug') === '1') (await import('../src/panel.js')).openPanel(motor)
window.demo = {motor, controls, object: root, body}

async function loadPly(url) {
 const g = await new T.PLYLoader().loadAsync(url)
 // Tomografía en milímetros (x derecha→izquierda, y hacia delante, z hacia la cabeza): se gira, sin
 // espejo, para verla de frente. Comprueba los ejes de tu exportación: un órgano en espejo es un error grave.
 g.applyMatrix4(new T.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1))
 return orient(g)
}
// Una cuña lisa con dos lóbulos. El atributo color.r guarda lo fina que es cada zona.
function invented() {
 let g = new T.IcosahedronGeometry(1, 70);g.deleteAttribute('uv');g.deleteAttribute('normal');g = T.mergeVertices(g, 1e-5)
 const p = g.attributes.position, thin = new Float32Array(p.count * 3), smooth = (a, b, x) => {const t = Math.min(1, Math.max(0, (x - a) / (b - a)));return t * t * (3 - 2 * t)}
 for (let i = 0; i < p.count; i++) {
  const x = p.getX(i), y = p.getY(i), z = p.getZ(i), taper = 1 - .62 * smooth(-.3, 1, x), low = smooth(.1, -1, y)
  const wave = Math.sin(x * 5 + y * 3) * .012 + Math.sin(y * 7 - x * 2) * .008, notch = Math.exp(-(((x - .16) / .09) ** 2)) * .16 * low
  p.setXYZ(i, x * 1.02, (y * .66 * taper + .2 * smooth(-.4, 1, x)) * (1 - notch), z * .46 * taper * (1 - .55 * low) + wave - low * .05)
  thin.fill(Math.min(1, smooth(.35, 1, x) * .5 + smooth(.45, 1, -y) * .7), i * 3, i * 3 + 3)
 }
 g.setAttribute('color', new T.BufferAttribute(thin, 3));g.computeVertexNormals()
 return g
}
