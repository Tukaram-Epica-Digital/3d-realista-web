// Plató: el suelo barnizado que refleja el objeto y el fondo.
//  'taller'  banco de nogal, pared cálida y paneles perforados con lámpara.
//  'estudio' suelo gris pulido sobre degradado de fotografía de producto.
// Medidas en la escala de referencia (objeto de 370 de radio); motor.fit() lo escala.
import * as T from './three.js'
import {tune, unit} from './materiales.js'
const {texture, uniform, float, vec2, vec3, color, mix, smoothstep, clamp, dot, pow, length, normalize, luminance, positionWorld, positionLocal, cameraPosition, screenUV,
 mx_noise_float, bumpMap, reflector} = T.TSL

function paint(w, h, draw, repeat) {
 const c = document.createElement('canvas');c.width = w;c.height = h
 draw(c.getContext('2d'), w, h)
 const t = new T.CanvasTexture(c)
 t.colorSpace = T.SRGBColorSpace;t.anisotropy = 8
 if (repeat) t.wrapS = t.wrapT = repeat
 return t
}
// Nogal por fórmula: veta ondulada, estrías por fila y tres juntas entre tablas.
const walnut = () => paint(1500, 650, (g, w, h) => {
 const img = g.createImageData(w, h), p = img.data
 let seed = 13
 const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647
 for (let y = 0; y < h; y++) {
  const streak = (rng() - .5) * 8
  for (let x = 0; x < w; x++) {
   const v = y + Math.sin(x * .006 + y * .028) * 4.5 + Math.cos(x * .018 + y * .12) * .55 + Math.sin(x * .003 + y * .024) * 8
   const k = (y * w + x) * 4, t = 18 * Math.sin(v * .07) + 6 * Math.sin(v * .71) + 6 * Math.sin(v * 2) + 7 * Math.cos(v * 3.1) + streak + 13 * rng() + 8 * Math.cos(v * .22)
   p[k] = 107 + t;p[k + 1] = 64 + t * .7;p[k + 2] = 41 + t * .54;p[k + 3] = 255
  }
 }
 g.putImageData(img, 0, 0)
 for (const y of [125, 302, 535]) {g.fillStyle = '#24130dbb';g.fillRect(0, y, w, 2);g.fillStyle = '#c9a67766';g.fillRect(0, y + 2, w, 1)}
}, T.MirroredRepeatWrapping)
const pegboard = () => paint(800, 760, (g, w, h) => {
 g.fillStyle = '#36353a';g.fillRect(0, 0, w, h)
 const dot = (x, y, r, c) => {g.fillStyle = c;g.beginPath();g.arc(x, y, r, 0, 7);g.fill()}
 for (let y = 27; y < h - 17; y += 30) for (let x = 26; x < w - 16; x += 30) {dot(x, y + 1.6, 6, '#666561');dot(x, y, 6, '#121318')}
})

export function buildStage({kind = 'taller', reflections = true} = {}) {
 const group = new T.Group(), shop = kind === 'taller', textures = []
 const floorMat = new T.MeshPhysicalNodeMaterial({metalness: 0, clearcoat: shop ? .55 : 0, clearcoatRoughness: .22})
 const mirror = reflections ? reflector({resolutionScale: .5, bounces: false, generateMipmaps: true}) : null
 const fresnel = pow(float(1).sub(clamp(dot(normalize(cameraPosition.sub(positionWorld)), vec3(0, 1, 0)), 0, 1)), 3)
 const spot = positionWorld.div(unit)
 let ripple = float(0)
 if (shop) {
  const wood = walnut();textures.push(wood)
  const veins = texture(wood, positionLocal.xy.div(vec2(1500, 866)))
  floorMat.colorNode = veins.rgb.mul(.5)
  floorMat.roughnessNode = float(.44).sub(luminance(veins.rgb).mul(.35)).add(mx_noise_float(spot.mul(.006)).mul(.08))
  floorMat.normalNode = bumpMap(luminance(veins.rgb), tune.bump.mul(.7))
  ripple = luminance(veins.rgb).sub(.3).mul(.012)
 } else {
  // El suelo se funde con el fondo a lo lejos: sin línea de horizonte.
  const fade = smoothstep(700, 2300, length(positionLocal.xy))
  floorMat.colorNode = mix(color('#2a3039'), color('#0b111b'), fade)
  floorMat.roughnessNode = float(.6).add(mx_noise_float(spot.mul(.012)).mul(.06))
  floorMat.transparent = true;floorMat.opacityNode = fade.oneMinus()
 }
 if (mirror) {
  // Barniz: el reflejo se ondula con la veta y se emborrona (mipmap) sin perder el contacto.
  mirror.uvNode = mirror.uvNode.add(vec2(ripple, mx_noise_float(spot.mul(.02)).mul(.004)))
  floorMat.emissiveNode = mirror.level(float(1.6)).rgb.mul(fresnel.mul(.7).add(.1))
 }
 const floor = new T.Mesh(shop ? new T.PlaneGeometry(5200, 2600) : new T.CircleGeometry(2400, 96), floorMat)
 floor.rotation.x = -Math.PI / 2;floor.position.z = shop ? 580 : 0;floor.receiveShadow = true
 if (mirror) floor.add(mirror.target)
 group.add(floor)

 if (shop) {
  const wallMat = new T.MeshStandardNodeMaterial({roughness: .95, metalness: 0})
  wallMat.colorNode = color('#5b4d44').mul(mx_noise_float(positionLocal.mul(.006)).mul(.18).add(.9))
  const wall = new T.Mesh(new T.PlaneGeometry(5200, 2600), wallMat)
  wall.position.set(0, 1100, -742);wall.receiveShadow = true;group.add(wall)
  const peg = pegboard();textures.push(peg)
  const pegMat = new T.MeshStandardNodeMaterial({roughness: .5, metalness: .35, map: peg})
  pegMat.normalNode = bumpMap(luminance(texture(peg).rgb), float(1.6))
  const frame = new T.MeshStandardNodeMaterial({color: '#1a1b1d', roughness: .5, metalness: .4})
  for (const s of [-2, -1, 0, 1]) {
   const m = new T.Mesh(new T.BoxGeometry(790, 760, 20), [frame, frame, frame, frame, pegMat, frame])
   m.position.set(s * 806 + 403, 395, -700);m.castShadow = m.receiveShadow = true;group.add(m)
  }
 }
 return {group, floor, mirror,
  background: shop ? null : mix(color('#33435a'), color('#0b111b'), smoothstep(0, .75, length(screenUV.sub(.5)))),
  dispose() {
   group.traverse(n => {if (n.isMesh) {n.geometry.dispose();for (const m of [n.material].flat()) m.dispose()}})
   for (const t of textures) t.dispose()
   mirror?.dispose()
  }}
}
