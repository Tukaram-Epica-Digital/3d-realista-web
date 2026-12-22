// Demo: un disipador inventado sobre el banco, con todos los materiales y el aire.
//   ?modelo=ruta.glb   carga tu modelo en vez del disipador
//   ?plato=estudio     fondo de fotografía de producto
//   ?calidad=high|normal|mid|eco   ?webgl=1 (respaldo WebGL2)   ?debug=1 (panel)
//   ?escala=1000       la misma escena en milímetros: tiene que verse igual
import * as T from './src/three.js'
import {createMotor} from './src/motor.js'
import {finish, glow, pane, box, upgrade} from './src/materiales.js'
import {buildRibbons, ribbons} from './src/cintas.js'

const q = new URLSearchParams(location.search), load = document.getElementById('carga'), K = +(q.get('escala') ?? 1)
let controls, rotor, guides = []
const ORDER = {materiales: [0, .7], rodaje: [.7, 1]}
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

const start = forceWebGL => createMotor({
 container: document.getElementById('visor'), hdri: 'hdri/studio_small_09_1k.hdr', forceWebGL,
 quality: q.get('calidad') ?? 'auto', stage: q.get('plato') ?? 'taller',
 overlay: q.has('modelo') ? null : (tier, depth, m) => buildRibbons({strands: tier.strands, depth, pixel: Math.min(devicePixelRatio, tier.dpr)}),
 onStep(name, part) {const [a, b] = ORDER[name];load.lastElementChild.style.transform = `scaleX(${a + (b - a) * part})`},
 onReady() {load.classList.add('fuera')},
 onFrame(dt, m) {
  controls?.update()
  if (!rotor) return false
  if (still) {m.overlay?.update(guides);return false}
  rotor.rotation.z -= dt * 9
  wind(dt);m.overlay?.update(guides, dt)
  return true
 },
 onFail() {
  // La GPU se ha caído: una recarga con WebGL2; si vuelve a fallar, aviso.
  if (sessionStorage.fallo) {load.classList.remove('fuera');load.firstElementChild.textContent = 'Este equipo no puede mostrar el 3D.';return}
  sessionStorage.fallo = 1;location.reload()
 },
})
let motor
try {motor = await start(q.has('webgl') || !!sessionStorage.fallo)} catch (err) {
 console.error(err);load.firstElementChild.textContent = 'Este navegador no puede mostrar el 3D.';throw err
}

const object = q.has('modelo') ? upgrade((await new T.GLTFLoader().loadAsync(q.get('modelo'))).scene) : cooler()
motor.scene.add(object)
motor.fit(object)
if (!q.has('modelo')) for (let i = 0; i < 80; i++) wind(1 / 20)
controls = new T.OrbitControls(motor.camera, motor.canvas)
controls.target.copy(motor.target);controls.enableDamping = true;controls.enablePan = false
controls.minDistance = motor.radius * 1.5;controls.maxDistance = motor.radius * 8;controls.maxPolarAngle = Math.PI * .495
controls.addEventListener('change', () => motor.request(28))
if (q.get('debug') === '1') (await import('./src/panel.js')).openPanel(motor, rotor && ribbons)
window.demo = {motor, controls, object, ribbons}

// ----------------------------------------------- objeto de muestra (metros) ---
function cooler() {
 const g = new T.Group(), add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
  const m = new T.Mesh(geo, mat);m.position.set(x, y, z);m.castShadow = m.receiveShadow = true;parent.add(m);return m
 }
 add(box(.17, .016, .13, .004), finish('chapaPintada'), 0, .008, 0)
 add(box(.17, .003, .004, .001), glow('#ff7a24', 3), 0, .0125, .0655).castShadow = false
 add(box(.05, .014, .05, .002), finish('cromo'), 0, .023, 0)
 // Láminas: una sola malla instanciada.
 const fins = new T.InstancedMesh(box(.13, .0007, .05, .0002), finish('lamina'), 38), at = new T.Matrix4()
 for (let i = 0; i < 38; i++) fins.setMatrixAt(i, at.makeTranslation(0, .05 + i * .0031, 0))
 fins.castShadow = fins.receiveShadow = true;g.add(fins)
 add(box(.134, .004, .054, .0015), finish('lacado', {color: '#c33b12'}), 0, .17, 0)
 for (const s of [-1, 1]) for (const [k, x] of [.022, .037, .052].entries()) {
  const z = (k - 1) * .013, path = new T.CatmullRomCurve3([[.004, .024], [x * .6, .025], [x, .036], [x, .06], [x, .176]].map(([a, b]) => new T.Vector3(a * s, b, z)))
  add(new T.TubeGeometry(path, 64, .003, 16), finish('cobre'))
  add(new T.SphereGeometry(.003, 20, 12), finish('cobre'), x * s, .176, z)
 }
 // Ventilador: marco con canto biselado y aspas alabeadas.
 const r = .056, h = .06, s = new T.Shape([[-h, -h], [h, -h], [h, h], [-h, h]].map(p => new T.Vector2(...p))), hole = new T.Path()
 hole.absarc(0, 0, r + .001, 0, Math.PI * 2, true);s.holes.push(hole)
 const fan = new T.Group();fan.position.set(0, .108, .0395);g.add(fan)
 add(new T.ExtrudeGeometry(s, {depth: .021, bevelEnabled: true, bevelSize: .0008, bevelThickness: .0008, bevelSegments: 3, curveSegments: 64}).translate(0, 0, -.0105), finish('plasticoNegro'), 0, 0, 0, fan)
 rotor = new T.Group();fan.add(rotor)
 const blade = finish('plasticoSatinado', {color: '#8f4a2a', moving: true}).clone();blade.side = T.DoubleSide
 add(blades(r - .001, .017, 9), blade, 0, 0, 0, rotor)
 add(new T.CylinderGeometry(.0175, .0175, .016, 56).rotateX(Math.PI / 2), finish('plasticoSatinado', {moving: true}), 0, 0, 0, rotor)
 add(new T.TorusGeometry(.013, .0005, 8, 56), finish('cromo', {moving: true}), 0, 0, .008, rotor)
 // Las aspas giran: su sombra no se recalcula, así que no la proyectan.
 rotor.traverse(n => {n.castShadow = false})
 const cover = pane(box(.004, .15, .12, .001));cover.position.set(.083, .092, 0);g.add(cover)
 g.scale.setScalar(K)
 return g
}
function blades(r, hub, count) {
 const pos = [], idx = [], nu = 12, nv = 10
 for (let b = 0; b < count; b++) {
  const base = pos.length / 3
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
   const s = i / nu, t = j / nv - .5, rad = hub + (r - hub) * s, pitch = .78 * (1 - .45 * s), wide = .034 * (.72 + .5 * Math.sin(Math.PI * Math.min(1, s * .8 + .12)))
   const ang = b / count * 2 * Math.PI - .42 * s * s + wide * t * Math.cos(pitch) / rad
   pos.push(rad * Math.cos(ang), rad * Math.sin(ang), -wide * t * Math.sin(pitch) + (1 - 4 * t * t) * .0016)
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {const a = base + i * (nv + 1) + j;idx.push(a, a + 1, a + nv + 2, a, a + nv + 2, a + nv + 1)}
 }
 const g = new T.BufferGeometry()
 g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));g.setIndex(idx);g.computeVertexNormals()
 return g
}
// Guías del aire: entran por el ventilador, cruzan las láminas y salen calientes.
function wind(dt) {
 while (guides.length < 130) guides.push({history: [], age: 9, life: Math.random() * 2, fade: 0})
 for (const p of guides) {
  p.age += dt
  if (p.age > p.life) {
   const a = Math.random() * 6.283, r = .018 + Math.sqrt(Math.random()) * .036
   Object.assign(p, {x: Math.cos(a) * r, y: .108 + Math.sin(a) * r, z: .15 - Math.random() * .02, age: 0, life: 1.3 + Math.random() * .6, history: [], trail: []})
  }
  const inside = p.z < .06 && p.z > -.03, swirl = p.z > .03 ? 1.6 : 0, dx = p.x, dy = p.y - .108
  p.x += (-dy * swirl + dx * (p.z < -.03 ? .8 : 0)) * dt;p.y += (dx * swirl + (p.z < -.03 ? .05 : 0)) * dt;p.z -= (inside ? .13 : .17) * dt
  const heat = Math.max(0, Math.min(1, (.03 - p.z) / .06)) * .95
  p.history.push([p.x * K, p.y * K, p.z * K, heat]);if (p.history.length > 16) p.history.shift()
  p.fade = Math.min(1, p.age * 5, (p.life - p.age) * 5)
 }
}
