import { regionMouths } from './bridgeStations.js';
// Plowed snow follows the same 4 m panel centres as the running surface.
// Duplicate the rows at each cut so a fallen section can't leave a white
// ribbon across the hole. The inner ridge stays inside the slush band.
import * as THREE from 'three';
import { BARRIER_IN, BARRIER_OUT } from '../sim/constants.js';
import { rampMouths } from './approaches.js';
import { patchDeckMaterial } from './deckShader.js';

function noise(s) {
  const h = Math.sin(s * 13.425 + 2.93) * 1829.4;
  return h - Math.floor(h);
}

export function plowedShoulders(parent, tex, height, qb, start, end, spec) {
  const mat = patchDeckMaterial(new THREE.MeshStandardMaterial({
    map: tex.snow_02_diff, normalMap: tex.snow_02_nor,
    normalScale: new THREE.Vector2(.92, .92), roughness: .9,
    vertexColors: true,
  }), { panel:true, qb });
  const lines = [];
  for (const side of qb ? [1] : [-1, 1]) {
    lines.push({ base:side * BARRIER_OUT, dir:-side, inner:false, mouths:spec ? regionMouths(spec,side) : rampMouths(qb,side) },
      { base:spec?.id==='jc' ? -6.97 : side * BARRIER_IN, dir:side, inner:true, mouths:[] });
  }
  // From the wall towards the travelled way. Dark, granular slush at the
  // toe, brighter wind-packed snow on the crest and salt-grey plow cuts.
  const profile = [[-.18,.24,.38], [.06,.88,.78], [.31,1,1], [.54,.69,.55], [.79,.31,.41], [1,-.14,.24]];
  const step = .5, stride = profile.length;
  for (let first = Math.floor(start/4)*4; first < end; first += 192) {
    const pos=[], color=[], uv=[], panel=[], indices=[];
    for (const {base,dir,inner,mouths} of lines) {
      const phase = base * 13.5;
      for (let s = first; s < Math.min(first+192, end); s += 4) {
        if (mouths.some(([a,b])=>s+4>a && s<b)) continue;
        const y0 = height(s), y1 = height(s+4);
        for (let i = 0; i <= 4/step; ++i) {
          const at = s + i*step, root = pos.length/3;
          const p = at + phase;
          const plow = .66 + .18*Math.sin(.39*p) + .16*Math.sin(.87*p) + .13*Math.sin(.113*p);
          const chunk = noise(p*3.41);
          const width = (inner ? .245 : .84) * (.32 + .68*plow + .21*(chunk-.5));
          const rise = (inner ? .13 : .295) * plow * (.72 + .53*noise(p));
          for (let j = 0; j < stride; ++j) {
            const [f,h,shade] = profile[j];
            const grit = noise(p*2.378+j);
            const t = base + dir*width*(f + (grit-.5)*.116);
            const y = y0 + (y1-y0)*i*step/4 + rise*h*(.72+.56*grit);
            pos.push(t,y,-at);
            uv.push(t*.94 + .09*chunk, at*.61);
            const c = shade*(.6+.48*grit+.14*chunk);
            const dirty = (1-shade)*.17;
            color.push(c*(.99+dirty),c,c*(1.08-dirty*1.8));
            panel.push(s+2,Math.sign(base)*(inner ? (spec?.id==='jc'?5.45:qb?1.15:1.125) : (qb ? 13.17 : 13.6)));
            if (!i || j===stride-1) continue;
            const a=root+j-stride,b=a+1;
            if (dir>0) indices.push(a,b,a+stride,b,b+stride,a+stride);
            else indices.push(a,a+stride,b,b,a+stride,b+stride);
          }
        }
      }
    }
    const g=new THREE.BufferGeometry();
    for(const [name,data,n] of [['position',pos,3],['color',color,3],['uv',uv,2],['aPanel',panel,2]])
      g.setAttribute(name,new THREE.Float32BufferAttribute(data,n));
    g.setIndex(indices);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g,mat);
    mesh.name='Plowed shoulders';
    mesh.receiveShadow=true;
    parent.add(mesh);
  }
}
