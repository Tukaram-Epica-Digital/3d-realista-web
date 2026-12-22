# Instrucciones para la IA

Este repositorio es un motor de render y una guía. Tu trabajo es llevar esa calidad a otro proyecto.

1. Lee `docs/guia.md` entero antes de escribir código, y `docs/motor.md` antes de tocar `src/motor.js`.
   Si el objeto es un órgano o una malla médica, lee también `docs/modelos.md`.
2. Arranca la demo y haz una captura antes de cambiar nada: `npm run capturas -- --salida /tmp/antes`.
3. Usa `src/` tal cual. No reescribas el posprocesado desde cero.
4. Mira la imagen después de cada cambio: captura, abre el PNG, compáralo con el anterior y corrige.
   Casi ningún fallo de render da error en consola.
5. Cambia un valor cada vez. Para tantear, `?debug=1` o `--js "demo.motor.lights.key.intensity=5"`.
6. Usa three.js 0.188.0 y una sola copia en la página. Con `WebGPURenderer` los materiales se escriben en
   TSL: `onBeforeCompile`, `ShaderMaterial` y `EffectComposer` no funcionan.
7. Si la malla representa datos reales (una tomografía, una pieza medida), no la deformes, no la
   simplifiques y no inventes detalle que pueda leerse como dato.
8. No subas a este repositorio mallas, cortes ni datos de pacientes.
