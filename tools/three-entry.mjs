// Entrada de vendor/three.webgpu.min.js (three r188: WebGPURenderer + TSL + efectos).
// Para regenerarlo:
//   npm i three@0.188.0 esbuild
//   npx esbuild tools/three-entry.mjs --bundle --minify --format=esm --legal-comments=none --outfile=vendor/three.webgpu.min.js
export * from 'three/webgpu'
export * as TSL from 'three/tsl'
export {ao} from 'three/addons/tsl/display/GTAONode.js'
export {traa} from 'three/addons/tsl/display/TRAANode.js'
export {bloom} from 'three/addons/tsl/display/BloomNode.js'
export {dof} from 'three/addons/tsl/display/DepthOfFieldNode.js'
export {godrays} from 'three/addons/tsl/display/GodraysNode.js'
export {bilateralBlur} from 'three/addons/tsl/display/BilateralBlurNode.js'
export {toCreasedNormals, mergeGeometries, mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
export {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
export {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
export {OrbitControls} from 'three/addons/controls/OrbitControls.js'
export {PLYLoader} from 'three/addons/loaders/PLYLoader.js'
