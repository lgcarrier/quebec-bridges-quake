// Airborne crystals live in world space. A continuous integral of the
// wind sets their positions; its derivative sets the short exposure streak.
import * as THREE from 'three';
import { gpu } from './backend.js';
import { SUN_DIR } from './atmosphere.js';
import { fragmentRandom } from '../sim/shards.js';
import { PL, QB_ROAD, roadHeight } from '../sim/constants.js';

export function snowfall(scene) {
  const count = 4200, random = fragmentRandom(74235);
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
  const seeds = Float32Array.from({length:count*4}, () => random());
  geo.setAttribute('seed',new THREE.InstancedBufferAttribute(seeds,4));
  geo.instanceCount = count;
  const wind = new THREE.Vector4();
  const material = gpu ? gpu.flurryMaterial(wind) : new THREE.ShaderMaterial({
    uniforms: { air: {value:wind} }, transparent:true, depthWrite:false,
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform vec4 air;
      varying vec2 q;
      varying float opacity;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        float t=air.z, scale=.8+.65*seed.w;
        float phase=t*(.7+seed.y)+seed.z*31.;
        float sink=.71+.84*seed.w;
        vec3 box=vec3(70.,25.,70.);
        vec3 p=seed.xyz*box+vec3(sin(phase)*.55,-t*sink+.27*cos(phase),.46*cos(phase));
        p.xz+=scale*air.xy;
        p=mod(p-cameraPosition+.5*box,box)-.5*box;
        vec3 v=mat3(viewMatrix)*p;
        vec2 flow=(mat3(viewMatrix)*vec3(air.w*scale+.44*cos(phase),-sink,-.4*air.w*scale)).xy;
        vec2 u=normalize(flow+vec2(.0001));
        float w=.028+.044*seed.w;
        q=position.xy*2.;
        v.xy+=position.x*u*(w+.027*length(flow))+position.y*vec2(-u.y,u.x)*w;
        opacity=(.27+.46*seed.w)*smoothstep(1.65,4.,-v.z)*
          (1.-smoothstep(.64,1.,max(abs(p.y)*.08,max(abs(p.x),abs(p.z))/35.)));
        gl_Position=projectionMatrix*vec4(v,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 q;
      varying float opacity;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float k=max(0.,1.-dot(q,q));
        gl_FragColor=vec4(1.14,1.1,1.04,k*k*opacity);
      }`,
  });
  const snow = new THREE.Mesh(geo,material);
  snow.name = 'Windborne snow';
  snow.frustumCulled = false;
  snow.renderOrder = 11;
  scene.add(snow);
  return t => {
    const gust = t*1.85 + 1.22*Math.sin(t*.76) + .24*Math.sin(t*1.87);
    const speed = 1.85 + .9272*Math.cos(t*.76) + .4488*Math.cos(t*1.87);
    wind.set(1.5*gust,-.6*gust,t,1.5*speed);
  };
}

// One depth-tested batch of soft, overlapping ribbons. They start in the
// open bays between the steel posts and follow the true local solar vector.
// A shallow camera cut or a look down the river must not reveal a flat card.
export function winterShafts(parent, route) {
  const qb = route === 'qb', random = fragmentRandom(qb ? 319 : 119);
  const sun = SUN_DIR.clone().applyQuaternion(parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  const x0 = qb ? -13.4-QB_ROAD.offset : -14.6;
  const p = [], samples = [], indices = [];
  function ribbon(s,h,width,amount,length) {
    const i = p.length/3;
    for (let along=0; along<=1; along++) for (const edge of [-1,1]) {
      const dx = along*length;
      const y = roadHeight(route,s)+h+dx*sun.y/sun.x;
      p.push(x0+dx,y+edge*width*(1.+along*.25),-s+dx*sun.z/sun.x);
      samples.push(along,edge,amount);
    }
    indices.push(i,i+1,i+2,i+1,i+3,i+2);
  }
  const stations = [0];
  const interval = (start,end,n) => {
    for (let i=1; i<=n; i++) stations.push(start+(end-start)*i/n);
  };
  if (qb) {
    interval(0,97.5,6); interval(97.5,274.5,10); interval(274.5,426.9,9);
  } else {
    interval(0,PL.tower,18); interval(PL.tower,PL.anch,10);
  }
  for (const direction of [-1,1]) for (let k=1; k<stations.length; k++) {
    const a=stations[k-1], b=stations[k];
    if (!qb && k<17 && random()<.63) continue;
    const s=direction*(a+(b-a)*(.28+.4*random()));
    const y=4.1+3.9*random(), brightness=(qb ? .136 : .058)*(.33+.84*random());
    const len = 22+random()*10;
    ribbon(s,y,1.9,brightness*.36,len);
    ribbon(s-.84,y-.31,.47+random()*.7,brightness,len*.91);
    ribbon(s+.59,y+.74,.22+random()*.34,brightness*.64,len*.72);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('sampleRay',new THREE.Float32BufferAttribute(samples,3));
  geo.setIndex(indices);
  const mat = gpu ? gpu.shaftMaterial() : new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide,
    forceSinglePass:true, blending:THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 sampleRay;
      varying vec4 light;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 mv=modelViewMatrix*vec4(position,1.);
        light=vec4(sampleRay,-mv.z);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 light;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float k=1.-light.y*light.y;
        float f=smoothstep(3.,14.,light.w)*(1.-smoothstep(33.,104.,light.w));
        float d=smoothstep(0.,.16,light.x)*(1.-smoothstep(.22,1.,light.x));
        gl_FragColor=vec4(1.,.56,.26,f*k*k*d*light.z);
      }`,
  });
  const mesh = new THREE.Mesh(geo,mat);
  mesh.name = 'Sunlit air between truss bays';
  mesh.renderOrder = 8;
  parent.add(mesh);
}
