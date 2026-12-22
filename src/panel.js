// Panel de ajustes en vivo (Tweakpane). Cárgalo solo con ?debug=1.
import {Pane} from '../vendor/tweakpane.min.js'

export function openPanel(motor, ribbons) {
 const {T, lights, tune, scene, renderer} = motor, pane = new Pane({title: 'Ajustes gráficos'}), redraw = () => motor.request(28)
 Object.assign(pane.element.parentElement.style, {width: '300px', zIndex: 9999, maxHeight: 'calc(100dvh - 20px)', overflowY: 'auto'})
 const slide = (f, o, k, label, min, max, step = .01) => f.addBinding(o, k, {label, min, max, step}).on('change', redraw)
 const luz = pane.addFolder({title: 'Luz'})
 slide(luz, lights.key, 'intensity', 'Principal', 0, 8);slide(luz, lights.rim, 'intensity', 'Contraluz', 0, 8);slide(luz, lights.fill, 'intensity', 'Relleno', 0, 3)
 slide(luz, lights.lamp, 'intensity', 'Lámpara', 0, 14);slide(luz, scene, 'environmentIntensity', 'Reflejos HDRI', 0, 1.5);slide(luz, motor.haze, 'value', 'Polvo en la luz', 0, 2)
 const mat = pane.addFolder({title: 'Materiales'})
 slide(mat, tune.rough, 'value', 'Rugosidad ×', .3, 2);slide(mat, tune.bump, 'value', 'Relieve ×', 0, 3);slide(mat, motor.aoPower, 'value', 'Oclusión', 0, 3)
 if (ribbons) {
  const f = pane.addFolder({title: 'Cintas'})
  slide(f, motor.overlayMix, 'value', 'Mezcla', 0, 1);slide(f, ribbons.opacity, 'value', 'Densidad', 0, 1.5);slide(f, ribbons.width, 'value', 'Grosor', .3, 4)
  slide(f, ribbons.spread, 'value', 'Apertura', 0, 40);slide(f, ribbons.turbulence, 'value', 'Turbulencia', 0, 4)
 }
 const cam = pane.addFolder({title: 'Cámara'})
 slide(cam, renderer, 'toneMappingExposure', 'Exposición', .3, 2.5)
 cam.addBinding(renderer, 'toneMapping', {label: 'Curva', options: {Neutral: T.NeutralToneMapping, ACES: T.ACESFilmicToneMapping, AgX: T.AgXToneMapping}}).on('change', () => {motor.pipeline.needsUpdate = true;redraw()})
 slide(cam, motor.blur, 'value', 'Desenfoque', 0, 6);slide(cam, motor.glow, 'value', 'Resplandor', 0, 1.5)
 cam.addBinding(motor, 'quality', {label: 'Calidad', options: {auto: 'auto', alta: 'high', normal: 'normal', media: 'mid', ahorro: 'eco'}}).on('change', e => motor.setQuality(e.value))
 return pane
}
