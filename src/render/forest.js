// Five original winter crown projections. Close to the driving corridor the
// crossed fans have depth and bend with the wind. Distant crowns use 4 tris.
import * as THREE from 'three';
import { gpu } from './backend.js';

export function loadCanopies() {
  const loader = new THREE.TextureLoader();
  return Promise.all(['spruce', 'hardwoods'].map(name => loader.loadAsync('assets/' + name + '.webp')));
}

// Atlas bounds in pixels, measured trunk centre, model width and height (metres).
const trees = [
  [15, 267, 503, 5.2, 11.5], [518, 775, 1016, 5.9, 11.8], [1049, 1287, 1526, 5.4, 11.2],
  [9, 432, 863, 8.8, 10.2], [892, 1190, 1526, 6.8, 10.8],
];

function crown(id, near) {
  const [u0, center, u1, width, height] = trees[id];
  const P = [], N = [], U = [], indices = [];
  const count = near ? 3 : 2, rows = near ? 4 : 1, cols = near ? 4 : 1;
  for (let k = 0; k < count; k++) {
    const a = Math.PI * k / count, cos = Math.cos(a), sin = Math.sin(a);
    const scale = 1 - k * .056;
    for (let row = 0; row <= rows; row++) for (let col = 0; col <= cols; col++) {
      const v = row / rows, u = col / cols;
      const uv = u < .5 ? u0 + (center-u0)*2*u : center + (u1-center)*(u*2-1);
      const s = (u - .5) * scale;
      const x = width * s, z = near ? .29 * width * s * Math.sin(6*v+3*k) : 0;
      const y = height * v * (1 - k * .032);
      const p = P.length / 3;
      P.push(x*cos-z*sin, y, z*cos+x*sin);
      N.push(s*cos, .34 + .39*v, s*sin);
      U.push(uv / 1536, v);
      if (row && col) {
        const q = p - 1 - cols;
        indices.push(q-1, q, p-1, q, p, p-1);
      }
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(P,3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(N,3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(U,2));
  geom.setIndex(indices);
  return geom;
}

// Match terrain.js's triangles, including the 16 m ring. Bilinear height can
// suspend the roots several metres above a steep diagonal on the riverbanks.
function ground(hf, x, y) {
  const cell = Math.max(Math.abs(x),Math.abs(y)) < 2048 ? 8 : 16;
  const x0 = Math.floor(x / cell)*cell, y0 = Math.ceil(y / cell)*cell;
  const dx = (x-x0)/cell, dy = (y0-y)/cell, diag = 1-dx-dy;
  const b = hf.sample(x0+cell,y0), c = hf.sample(x0,y0-cell);
  return diag >= 0
    ? diag*hf.sample(x0,y0) + dx*b + dy*c
    : -diag*hf.sample(x0+cell,y0-cell) + (1-dy)*b + (1-dx)*c;
}

function foliage(map, time, near) {
  if (gpu) return gpu.foliageMaterial(map, time, near);
  const mat = new THREE.MeshLambertMaterial({
    map, side:THREE.DoubleSide, alphaTest:.34,
  });
  mat.customProgramCacheKey = () => near ? 'spruce-near' : 'spruce-far';
  mat.onBeforeCompile = sh => {
    // Orient lighting outwards on both sides of each branch fan.
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .34;')
      .replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;');
    if (near) {
      sh.uniforms.uWindTime = time;
      sh.vertexShader = 'uniform float uWindTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        float phase = dot(instanceMatrix[3].xz, vec2(.051, .084));
        float wind = sin(uWindTime*1.46 + phase) + .35 * sin(uWindTime*3.72 + phase*1.71);
        transformed.xz += vec2(.00046,.00022) * wind * position.y * position.y;
      `);
    }
  };
  return mat;
}

export function buildForest(group, world, hf, buffer, textures, quality, time, onRoad, extra) {
  const data = new DataView(buffer), [cx,cy] = world.pl.c, [ux,uy] = world.pl.u;
  const sets = Array.from({length:10}, () => []);
  const random = i => (Math.imul(2654435761, i) >>> 0) / 4294967296;
  for (let i = 0; i < buffer.byteLength; i += 6) {
    const x = data.getInt16(i,true) * .25, y = data.getInt16(i+2,true) * .25;
    const h = ground(hf,x,y);
    if (h < 1.25 || onRoad(x,y)) continue;
    const bare = data.getUint8(i+4), size = data.getUint8(i+5) / 100;
    const along = (x-cx)*ux + (y-cy)*uy, lateral = (x-cx)*uy - (y-cy)*ux;
    const distance = Math.hypot(Math.min(Math.abs(lateral),Math.abs(lateral-197)), Math.max(0,Math.abs(along)-690));
    const near = distance < (quality === 1 ? 72 : 175);
    const variant = bare ? 3 + Math.floor(2*random(i)) : Math.floor(3*random(i));
    sets[variant + (near ? 5 : 0)].push({ x, y, h, size, i });
    // Low regrowth on the shoulder side of nearby stands, never on the approach.
    if (distance < 80 && Math.abs(along)>485) {
      for (let j=1; j<=3; j++) {
        const seed = i*13 + j*497;
        const offset = (j-2)*5.7 + random(seed)*2.4;
        const depth = Math.sign(lateral)*(1.1+random(seed*7)*3.8);
        const tx = x + ux*offset + uy*depth, ty = y + uy*offset - ux*depth;
        const groundY = ground(hf,tx,ty);
        if (groundY>4 && !onRoad(tx,ty) && Math.abs(groundY-h)<3) sets[5 + (j === 2 ? 3 : 2)].push({
          x:tx, y:ty, h:groundY, size:size*(.18 + .31*random(seed*41)), i:seed,
        });
      }
    }
  }
  // Distant and intermediate infill shares the four-triangle forest batches.
  for (let i=0; i<extra.length; i+=4) {
    const x=extra[i],y=extra[i+1],bare=extra[i+2],size=extra[i+3],h=ground(hf,x,y);
    if(h<1.25)continue;
    const key=bare?3+Math.floor(2*random(i)):Math.floor(3*random(i));
    sets[key].push({ x, y, h, size, i:i+buffer.byteLength });
  }
  const materials = textures.map(tex => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
    return [foliage(tex,time,false),foliage(tex,time,true)];
  });
  const m4 = new THREE.Matrix4(), tint = new THREE.Color(), scale = new THREE.Vector3();
  for (let key = 0; key < sets.length; key++) {
    const actors = sets[key], variant = key%5, near = key>=5;
    if (!actors.length) continue;
    const mesh = new THREE.InstancedMesh(crown(variant,near), materials[+(variant>=3)][+near], actors.length);
    mesh.name = (near ? 'Roadside ' : 'Forest ') + variant;
    const bend = gpu && near ? new THREE.InstancedBufferAttribute(new Float32Array(3 * actors.length), 3) : null;
    if (bend) mesh.geometry.setAttribute('bend', bend);
    actors.forEach(({x,y,h,size,i},index) => {
      const width = size * (.91 + .19 * random(i*17));
      const height = size * (.92 + .13 * random(i*37));
      m4.makeRotationY(random(i*53)*Math.PI*2);
      m4.scale(scale.set(width,height,width));
      m4.setPosition(x,h-.28*height,-y);
      mesh.setMatrixAt(index,m4);
      if (bend) {
        // Transform this tree's wind direction once, using the same scale and rotation as its branches.
        const e = m4.elements;
        bend.setXYZ(index, e[0]*.00046 + e[8]*.00022, e[2]*.00046 + e[10]*.00022, x*.051 - y*.084);
      }
      const light = .61 + .48 * random(i*69);
      mesh.setColorAt(index,tint.setRGB(light,light,light*(.92 + .17*random(i*83))));
    });
    mesh.castShadow = near && quality >= 2;
    mesh.receiveShadow = near;
    group.add(mesh);
  }
}
