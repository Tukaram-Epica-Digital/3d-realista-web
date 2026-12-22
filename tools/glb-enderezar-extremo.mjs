// node tools/glb-enderezar-extremo.mjs entrada.glb salida.glb [eje=z] [lado=min] [altura=y]
// Endereza un extremo que Tripo dejó inclinado (p. ej. la parte trasera de las GPU
// blower Max-Q, que en la realidad es recta). Mide, por franjas de `altura`, dónde
// acaba la malla en ese extremo, ajusta una recta y desplaza los vértices del extremo
// hasta el plano del punto más saliente. El desplazamiento se desvanece en una franja
// corta (~6 % del largo) para no deformar lo que hay más adentro (la turbina).
// Después hay que rehacer las normales con tools/glb-normales.mjs.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dequantize,quantize} from '@gltf-transform/functions';
const [inp,out,ax='z',side='min',hax='y']=process.argv.slice(2);
const A='xyz'.indexOf(ax),Hh='xyz'.indexOf(hax),sg=side==='min'?1:-1;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const doc=await io.read(inp);
await doc.transform(dequantize());
for(const mesh of doc.getRoot().listMeshes())for(const prim of mesh.listPrimitives()){
 const acc=prim.getAttribute('POSITION'),P=acc.getArray().slice(),n=P.length/3;
 let lo=Infinity,hi=-Infinity,hlo=Infinity,hhi=-Infinity;
 for(let i=0;i<n;i++){const v=P[i*3+A]*sg,h=P[i*3+Hh];lo=Math.min(lo,v);hi=Math.max(hi,v);hlo=Math.min(hlo,h);hhi=Math.max(hhi,h)}
 const len=hi-lo,near=lo+len*.15,B=24,bin=new Array(B).fill(Infinity),bh=(hhi-hlo)/B;
 // Borde del extremo por franjas de altura (solo vértices del 15 % final).
 for(let i=0;i<n;i++){const v=P[i*3+A]*sg;if(v>near)continue;const b=Math.min(B-1,((P[i*3+Hh]-hlo)/bh)|0);bin[b]=Math.min(bin[b],v)}
 // Recta por mínimos cuadrados con las franjas que de verdad llegan al extremo.
 const pts=bin.map((v,b)=>[hlo+(b+.5)*bh,v]).filter(([,v])=>v<lo+len*.1);
 const m=pts.length,sh=pts.reduce((s,p)=>s+p[0],0)/m,sv=pts.reduce((s,p)=>s+p[1],0)/m;
 const k=pts.reduce((s,p)=>s+(p[0]-sh)*(p[1]-sv),0)/pts.reduce((s,p)=>s+(p[0]-sh)**2,0),edge=h=>Math.max(lo,sv+k*(h-sh));
 const D1=len*.015,D2=len*.06;let moved=0,maxd=0;
 for(let i=0;i<n;i++){const v=P[i*3+A]*sg,e=edge(P[i*3+Hh]),d=v-e;if(d>=D2)continue;
  const w=d<=D1?1:1-(d-D1)/(D2-D1),dv=(lo-e)*w;if(!dv)continue;P[i*3+A]=(v+dv)*sg;moved++;maxd=Math.max(maxd,-dv)}
 acc.setArray(P);
 console.log(`${mesh.getName()||'malla'}: pendiente ${k.toFixed(3)}, ${moved} vértices movidos, hasta ${(maxd/len*100).toFixed(1)} % del largo`);
}
await doc.transform(quantize({quantizePosition:16,quantizeNormal:10,quantizeTexcoord:14}));
await io.write(out,doc);
