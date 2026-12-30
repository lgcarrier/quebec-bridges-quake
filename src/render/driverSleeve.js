import * as THREE from 'three';
import { group, mesh, V } from './trim.js';

const { sin, cos, PI, exp } = Math;
const { smoothstep } = THREE.MathUtils;
const tau = 2 * PI;
const ridge = x => exp(-x*x);

// One swatch per textile, shared by both arms. The cuff's stocking stitch runs
// along the ribs. The twill's lockstitches follow the UVs of the folded hem.
function fabric(knit) {
  const n = knit ? 128 : 512;
  const bytes = new Uint8ClampedArray(n*n*4);
  let seed = 881;
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const noise = ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296)-.5;
    let v = 179 + noise*68;
    if (knit) {
      const yarn = cos(x*PI/4);
      v += 39*cos(y*PI/4 - 2.2*Math.abs(yarn)) + 27*yarn;
    } else {
      v += 23*cos((x+y)*PI/2) + 18*cos((x-y)*PI/4);
      const distance = Math.abs(Math.abs(y-40)-11.5);
      if (distance <= 1.5) v *= distance < 1.5 && x%8 < 6 ? 1.44 : .51;
    }
    const i = 4*(x+n*y);
    bytes[i] = bytes[i+1] = bytes[i+2] = v;
    bytes[i+3] = 255;
  }
  const map = new THREE.DataTexture(new Uint8Array(bytes.buffer), n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    color: knit ? 0x414448 : 0x394742, vertexColors:true, map, bumpMap:map,
    bumpScale:knit ? .00032 : .00022, roughness:knit ? .89 : .73, envMapIntensity:.32,
  });
}

// Sample the cloth in millimetres, from the hand towards the elbow. Preserve
// separate texture coordinates but weld the normals at the underarm seam.
function panel(parent, material, rows, n, sample, closed = true) {
  const p=[], colors=[], uv=[], index=[];
  for (const [i,row] of rows.entries()) for (let j=0; j<=n; j++) {
    const [x,y,z,u,v,shade] = sample(row,j/n);
    p.push(.001*x,.001*y,.001*z);
    colors.push(shade,shade,shade);
    uv.push(u,v);
    if (i && j) {
      const k = p.length/3-1;
      index.push(k-n-2,k-1,k-n-1, k-n-1,k-1,k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const normal = geo.attributes.normal;
  if (closed) for (let i=0; i<normal.count; i+=n+1) {
    const avg = V().fromBufferAttribute(normal,i).add(V().fromBufferAttribute(normal,i+n)).normalize();
    avg.toArray(normal.array,i*3);
    avg.toArray(normal.array,(i+n)*3);
  }
  mesh(parent,material,geo).receiveShadow = true;
}

let ribbing, twill;
export function driverSleeve(parent,m,s) {
  const coat = group(parent);
  ribbing ??= fabric(true);
  twill ??= fabric(false);

  // The turned edge returns inside the glove so no daylight is visible
  // between the elliptical wrist and the elastic, even at steering lock.
  const cuff = [[4,24,.17],[1,28,.39],[0,31,.72],[.7,33,.94],[2.4,34,1],
    [6,34.4,.96],[13,35.3,.89],[19,36.7,.72],[24,38,.32],[33,39,.14]];
  panel(coat,ribbing,cuff,160,([d,w,ao],u)=>{
    const phase = (u-.5)*tau;
    const a = phase+.028*sin(phase*3-.12*d+s)+d*.002;
    const rib = cos(phase*40);
    const r = w+.52*rib+.54*sin(a*4+s)+.38*cos(a*7+.22*d);
    const edge = 1.45*sin(a*2+s)+.7*cos(5*a);
    return [sin(a)*r,-d-edge,cos(a)*(r-6.8),u*10,d/24,ao*(.83+.23*rib)];
  });

  // A narrow facing gathers the shell. Higher up, folds fan diagonally
  // from the fastening and break up over the muscle belly.
  const shell = [[30,32,.13],[25,37,.27],[24,40,.63],[24.7,43,.95],[26.5,44,1],
    [28.5,43.6,.83],[31,44,1],[40,44.7,1],[49,45,1],[51.5,44.4,.78],
    [54,45.6,1],[55.6,45.2,.76],[56.2,43.5,.35],[58,44.3,.54]];
  // Concentrate rings around the tight folds beside the cuff.
  for (let d=60; d<=260; d+=d<108 ? 3 : d<148 ? 5 : 7) {
    shell.push([d,45 + 9*smoothstep(d,57,74) + 15*smoothstep(d,63,211) - 4*smoothstep(d,200,260),1]);
  }
  // Continue around the elbow and back towards the seat. This part enters
  // the camera's field when looking down at the raised arm at full lock.
  for (let d=262; d<=490; d+=12) shell.push([d,65+9*smoothstep(d,258,360),1]);
  function point(d,w,a) {
    const pull = smoothstep(d,56,78);
    const seam = 2.6*sin(a+s*.31)+1.6*sin(3*a+.42*s)+.66*cos(6*a);
    const pinch = .82*cos(5*a+s+.018*d)+.49*sin(9*a-.054*d);
    const fold = (d-84-18*sin(a+.61*s)-9*cos(2*a))/8;
    const tuck = (d-123+31*sin(a-.48*s)-12*sin(2*a))/10;
    const slack = (d-192-33*cos(a+.37*s))/15;
    const pleat = pull*(4*ridge(fold+1.32)-5*ridge(fold)+3.6*ridge(tuck+1.27)
      -6*ridge(tuck)+3*ridge(slack-1.1)-5*ridge(slack)+2*pinch);
    const radius = w+pinch+pleat;
    const depth = radius-5+pull*2.6;
    const bend = ridge((d-172)/81);
    const elbow = Math.max(0,d-198);
    const arc = Math.min(elbow/165,.58);
    const tail = elbow-arc*165;
    const h = depth*cos(a)+5*bend;
    const y = -Math.min(198,d) - (165-h)*sin(arc) - tail*cos(arc);
    const z = 165*(1-cos(arc)) + h*cos(arc) + tail*sin(arc);
    return [radius*sin(a)+3*bend,y-seam,z,1+.044*pleat];
  }
  panel(coat,twill,shell,56,([d,w,ao],u)=>{
    const [x,y,z,light] = point(d,w,(u-.5)*tau);
    return [x,y,z,2*u,d/512,light*ao];
  });

  // The adjustable tab is cut on the same surface as the facing. Its rolled
  // edge sinks into the shell and a shallow gunmetal snap clamps it down.
  const tab = [[26,-.5,.25],[26.6,1.8,.58],[28,2.8,.92],[32,3,.88],
    [40,3,.84],[48,3,.88],[52,2.8,.92],[53.4,1.8,.58],[54,-.5,.25]];
  panel(coat,twill,tab,30,([d,h,ao],u)=>{
    const a = .08+1.77*u + .14*ridge(u/.2)*((d-40)/14)**4;
    const edge = smoothstep(u,0,.045)*(1-smoothstep(u,.91,1));
    const [x,y,z] = point(d,44.7+.055*(d-40)+(h+.85)*edge-.85,a);
    return [x,y,z,u*.56,d/512,ao*(.35+.65*edge)];
  },false);
  const profile = [[6,-1.6],[6.5,-.2],[6.6,.65],[6.2,1.45],[5.7,1.65],
    [5.4,1.32],[4.95,1.4],[4.6,1.78],[2,2],[0,2.05]];
  const snap = new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r*.001,h*.001)),28);
  const angle = .403;
  const [x,y,z] = point(40,47.7,angle);
  mesh(coat,m.darkMetal,snap,x*.001,y*.001,z*.001,PI/2,0,-angle).receiveShadow = true;
  return coat;
}
