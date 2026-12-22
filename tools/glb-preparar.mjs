// Deja un GLB pesado (Tripo, escáner, CAD) listo para la web, en un paso:
//   node tools/glb-preparar.mjs entrada.glb salida.glb [--caras 50000] [--textura 2048] [--grados 40]
// Suelda, reduce, recalcula normales, pasa texturas a WebP y cuantiza.
// Versión ligera para escenas con muchas copias: --caras 12000 --textura 512
// No la uses con mallas médicas: reducir mueve la superficie (ver docs/modelos.md).
import {stat} from 'node:fs/promises'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {dedup, dequantize, prune, simplify, textureCompress, weld} from '@gltf-transform/functions'
import {MeshoptSimplifier} from 'meshoptimizer'
import sharp from 'sharp'
import {recalcularNormales} from './glb-normales.mjs'

const [entrada, salida, ...args] = process.argv.slice(2)
if (!salida) {console.error('Uso: node tools/glb-preparar.mjs entrada.glb salida.glb [--caras 50000] [--textura 2048] [--grados 40]');process.exit(1)}
const opt = (name, def) => {const i = args.indexOf('--' + name);return i < 0 ? def : +args[i + 1]}
const caras = opt('caras', 50000), lado = opt('textura', 2048)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(entrada)
const contar = () => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0)
const mb = async f => ((await stat(f)).size / 1e6).toFixed(1) + ' MB'

const antes = contar()
await doc.transform(dequantize(), dedup(), weld())
if (antes > caras) await doc.transform(simplify({simplifier: MeshoptSimplifier, ratio: caras / antes, error: .01}))
await recalcularNormales(doc, opt('grados', 40))
await doc.transform(textureCompress({encoder: sharp, targetFormat: 'webp', resize: [lado, lado], quality: 85}), prune())
await io.write(salida, doc)
console.log(`${antes | 0} → ${contar() | 0} caras · ${await mb(entrada)} → ${await mb(salida)}`)
