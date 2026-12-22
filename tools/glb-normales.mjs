// node tools/glb-normales.mjs entrada.glb salida.glb [grados=40]
// Recalcula las normales de una malla reducida: suaves entre caras de menos de `grados` y
// aristas vivas por encima. simplify() conserva las normales de los vértices originales y
// deja manchas oscuras y "abolladuras" al sombrear. glb-preparar.mjs ya incluye este paso.
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {dequantize, weld, unweld, quantize} from '@gltf-transform/functions'
import {pathToFileURL} from 'node:url'

export async function recalcularNormales(doc, grados = 40) {
 const limit = Math.cos(grados * Math.PI / 180)
 await doc.transform(dequantize(), unweld())
 for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const P = prim.getAttribute('POSITION').getArray(), n = P.length / 3, F = n / 3, fn = new Float32Array(F * 3)
  for (let f = 0; f < F; f++) {
   const a = f * 9, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2]
   fn[f * 3] = uy * vz - uz * vy;fn[f * 3 + 1] = uz * vx - ux * vz;fn[f * 3 + 2] = ux * vy - uy * vx
  }
  let lo = Infinity, hi = -Infinity
  for (const v of P) {if (v < lo) lo = v;if (v > hi) hi = v}
  const q = 1e6 / (hi - lo || 1), groups = new Map()
  for (let i = 0; i < n; i++) {
   const k = Math.round(P[i * 3] * q) + ',' + Math.round(P[i * 3 + 1] * q) + ',' + Math.round(P[i * 3 + 2] * q)
   const g = groups.get(k)
   if (g) g.push(i);else groups.set(k, [i])
  }
  const N = new Float32Array(n * 3), len = f => Math.hypot(fn[f * 3], fn[f * 3 + 1], fn[f * 3 + 2]) || 1
  for (const g of groups.values()) for (const i of g) {
   const fi = i / 3 | 0, li = len(fi)
   let x = 0, y = 0, z = 0
   for (const j of g) {
    const fj = j / 3 | 0, d = (fn[fi * 3] * fn[fj * 3] + fn[fi * 3 + 1] * fn[fj * 3 + 1] + fn[fi * 3 + 2] * fn[fj * 3 + 2]) / (li * len(fj))
    if (d >= limit || fj === fi) {x += fn[fj * 3];y += fn[fj * 3 + 1];z += fn[fj * 3 + 2]}
   }
   const l = Math.hypot(x, y, z) || 1
   N[i * 3] = x / l;N[i * 3 + 1] = y / l;N[i * 3 + 2] = z / l
  }
  let acc = prim.getAttribute('NORMAL')
  if (!acc) {acc = doc.createAccessor().setType('VEC3').setBuffer(doc.getRoot().listBuffers()[0]);prim.setAttribute('NORMAL', acc)}
  acc.setArray(N)
  const t = prim.getAttribute('TANGENT')
  if (t) {prim.setAttribute('TANGENT', null);t.dispose()}
 }
 // Cuantizadas (KHR_mesh_quantization): sin esto el archivo crece un 60 %.
 await doc.transform(weld(), quantize({quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14}))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
 const [entrada, salida, grados = '40'] = process.argv.slice(2)
 const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(entrada)
 await recalcularNormales(doc, +grados)
 await io.write(salida, doc)
}
