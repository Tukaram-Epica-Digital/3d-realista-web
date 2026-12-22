#!/usr/bin/env node
// Banco de capturas: abre la página con cámaras fijas y guarda un PNG por vista, para
// comparar antes y después de tocar luces o materiales. Necesita `npm i playwright`.
//   node tools/capturas.mjs --salida /tmp/antes [--url "?plato=estudio"] [--ancho 1600 --alto 1000]
//                           [--escala 2] [--fotogramas 32] [--solo general,detalle]
//                           [--pagina ejemplos/organo.html]
//                           [--js "demo.motor.lights.key.intensity=6"]
// Por defecto dibuja en la CPU (SwiftShader), que va en cualquier máquina pero es muy lento:
// conviene --ancho 800 --alto 500 --fotogramas 16. Con tarjeta gráfica, añade --gpu.
// CHROMIUM=/ruta usa un navegador ya instalado. La página debe exponer window.demo = {motor, controls}.
import {createServer} from 'node:http'
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {join, extname, resolve, dirname, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
const {chromium} = createRequire(import.meta.url)('playwright')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2)
const opt = (name, def) => {const i = args.indexOf('--' + name);return i < 0 ? def : args[i + 1]}
const out = resolve(opt('salida', 'capturas')), only = opt('solo', '').split(',').filter(Boolean)
// Vistas: giro, inclinación y distancia (1 = encuadre completo).
const VIEWS = {general: [-.62, .22, 1], frontal: [0, .12, 1], trasera: [2.6, .3, 1], detalle: [-.45, .3, .5]}
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary'}
const server = createServer(async (req, res) => {
 const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = resolve(ROOT, '.' + (path === '/' ? '/index.html' : path))
 if (!file.startsWith(ROOT + sep)) return res.writeHead(403).end()
 try {const body = await readFile(file);res.writeHead(200, {'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream'}).end(body)} catch {res.writeHead(404).end()}
})
await new Promise(ok => server.listen(0, '127.0.0.1', ok))
await mkdir(out, {recursive: true})
// Sin GPU, el lienzo WebGPU solo se puede crear si ANGLE y Vulkan van también por SwiftShader.
const SOFT = ['--use-gl=angle', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader', '--disable-vulkan-surface']
const browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist', ...(args.includes('--gpu') ? [] : SOFT)]})
let bad = 0
try {
 const page = await browser.newPage({viewport: {width: +opt('ancho', 1600), height: +opt('alto', 1000)}, deviceScaleFactor: +opt('escala', 1), reducedMotion: 'reduce'})
 page.on('pageerror', e => {bad++;console.error('Error en la página:', e.message)})
 page.on('console', m => {if (['error', 'warning'].includes(m.type())) console.warn(m.type() + ':', m.text().slice(0, 600))})
 const extra = new URLSearchParams(opt('url', ''));if (!extra.has('calidad')) extra.set('calidad', 'high')
 await page.goto(`http://127.0.0.1:${server.address().port}/${opt('pagina', '')}?${extra}`)
 await page.waitForFunction(() => window.demo, null, {timeout: 300000})
 console.log('Motor:', await page.evaluate(() => demo.motor.backend))
 if (opt('js')) await page.evaluate(code => {(0, eval)(code)}, opt('js'))
 for (const [name, view] of Object.entries(VIEWS)) {
  if (only.length && !only.includes(name)) continue
  const began = Date.now()
  const png = await page.evaluate(async ([[yaw, pitch, zoom], n]) => {
   const {motor, controls} = demo
   // still() antes de mover la cámara: para el bucle y espera a lo pendiente.
   await motor.still(1)
   demo.full ??= motor.camera.position.distanceTo(motor.target)
   motor.camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(demo.full * zoom).add(motor.target)
   motor.camera.lookAt(motor.target);controls.update()
   const blob = await motor.still(n)
   return new Promise(ok => {const r = new FileReader();r.onload = () => ok(r.result.split(',')[1]);r.readAsDataURL(blob)})
  }, [view, +opt('fotogramas', 32)])
  await writeFile(join(out, name + '.png'), Buffer.from(png, 'base64'))
  console.log(`✓ ${name}.png · ${((Date.now() - began) / 1000).toFixed(0)} s`)
 }
} finally {await browser.close();server.close()}
process.exit(bad ? 1 : 0)
