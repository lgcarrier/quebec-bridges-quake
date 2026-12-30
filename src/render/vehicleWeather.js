// Close-range tailpipe condensation and the thinner, faster wakes from tires.
// A shared billboard batch uses the absolute simulation clock, even after a seek.
import * as T from 'three';
import { TYPES, rng } from '../sim/sim.js';
import { gpu } from './backend.js';

const MAX = 768;

function mistMap() {
  const size = 96, rand = rng(39149), data = new Uint8Array(size * size);
  const clouds = Array.from({length: 58}, () => {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * .68;
    return [Math.sin(a)*d, Math.cos(a)*d, 1/(.017 + .085*rand()), .08+rand()*.26];
  });
  for (let j=0; j<size; j++) for (let i=0; i<size; i++) {
    const x=(i+.5)*2/size-1, y=(j+.5)*2/size-1, falloff=Math.max(0,1-x*x-y*y);
    let coverage=.42*falloff;
    for(const [u,v,k,power] of clouds) coverage += power*Math.exp(-((x-u)**2+(y-v)**2)*k);
    data[j*size+i]=Math.min(255,255*coverage*falloff*(.88+.12*rand()));
  }
  const t = new T.DataTexture(data,size,size,T.RedFormat);
  t.minFilter=T.LinearMipmapLinearFilter; t.magFilter=T.LinearFilter;
  t.generateMipmaps=true; t.needsUpdate=true;
  return t;
}

function wakeMaterial(map) {
  if (gpu) return gpu.wakeMaterial(map);
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{uMist:{value:map}},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aPlace, aWake;
      varying vec2 vCorner;
      varying vec4 vTint;
      void main() {
        vec4 mv=modelViewMatrix*vec4(aPlace.xyz,1.);
        float c=cos(aWake.y), s=sin(aWake.y);
        mv.xy+=mat2(c,s,-s,c)*(position.xy*vec2(aPlace.w,aWake.x));
        gl_Position=projectionMatrix*mv;
        vCorner=uv;
        vTint=vec4(mix(vec3(.415,.454,.51),vec3(.978,.901,.834),aWake.w),
                   aWake.z*smoothstep(.4,1.78,-mv.z));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D uMist;
      varying vec2 vCorner;
      varying vec4 vTint;
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(vTint.rgb,vTint.a*texture2D(uMist,vCorner).r);
      }`,
  });
}

export function vehicleWeather(parent) {
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
  const stream=()=>new T.InstancedBufferAttribute(new Float32Array(MAX*4),4).setUsage(T.DynamicDrawUsage);
  const place=stream(), wake=stream();
  geometry.setAttribute('aPlace',place); geometry.setAttribute('aWake',wake);
  const mesh=new T.Mesh(geometry,wakeMaterial(mistMap()));
  mesh.name='Vapour and tire spray'; mesh.frustumCulled=false;
  mesh.renderOrder=2;
  parent.add(mesh);
  let n=0, clock=0;
  const point=new T.Vector3();

  function puff(transform,x,y,z,drift,w,h,angle,opacity,lit) {
    if (n===MAX) return;
    point.set(x,y,z).applyMatrix4(transform);
    place.setXYZW(n,point.x+drift,point.y,point.z,w);
    wake.setXYZW(n++,h,angle,opacity,lit);
  }

  function emit(transform,type,id,distance,velocity,lateral,gear) {
    if (distance>44 || n>=MAX) return;
    const speed=Math.max(0,velocity);
    const amount=1-T.MathUtils.smoothstep(distance,28,44);
    const trailer=type==='semi', heavy=trailer||type==='bus';
    const {len,wid}=TYPES[type];
    const spread=Math.min(1,speed/17);
    // Use lane coordinates even when the other bridge is in the camera's frame.
    const shoulder=T.MathUtils.clamp(Math.abs(lateral)-9.8,0,3.4);
    const gust=.57+.17*Math.sin(clock*1.84+lateral*.3);
    const tire=gear.track, rear=gear.axles.at(-1);
    const pulse=.83+.18*Math.sin(clock*4.23+id*.943)+.08*Math.cos(clock*6.69+id*.3);
    for(let k=0; k<2; k++) {
      const side=k*2-1, seed=id*.72463+k*.43;
      const single=type==='bus'||type==='pickup'||type==='van';
      if(!single||!k) {
        const xPipe=side*(trailer ? 1.163 : wid*.32);
        const yPipe=trailer ? 3.905 : heavy ? .57 : single ? .238 : type==='sedan'||type==='hatch' ? .237 : .309;
        const zPipe=trailer ? -len*.5+4.488 : len*.5+.049;
        // Condensation hangs near idling exhausts and thins as the car moves.
        for(let j=0; j<7; ++j) {
          const u=(clock*(1.22+.0575*(id%5))+seed+j/7)%1;
          const curl=j*2.4+seed*11+clock*3.1, size=(.24+u*(heavy?1.4:.98));
          const a=.136*pulse*(1-.66*spread)*amount*Math.sin(Math.PI*Math.sqrt(u))*(single?1.45:1);
          puff(transform,xPipe+Math.sin(curl)*u*.155,
            yPipe+u*(trailer?1.36:.22)+u*u*.28+Math.cos(curl)*u*.069,
            zPipe+u*((trailer ? .17 : .92)+speed*.245),gust*u*u,
            size*1.25,size,curl*.37,a,.84+.12*Math.sin(curl));
        }
      }
      if(speed<1.5) continue;
      const wet=(.64+.11*Math.sin(.68*transform.elements[14]+seed)+shoulder*.32);
      const power=amount*wet*spread;
      for(let j=0;j<10;j++) {
        const u=(clock*3.24+seed+j*.1)%1, turn=seed*53+j*13.67;
        const extent=(.18+.93*u)*(heavy?1.3:1);
        const rise=u*(1.34-u)*(.37+.17*Math.sin(turn));
        puff(transform,side*(tire+.38*u+u*.18*Math.cos(turn)),.077+rise*spread,
          rear+.18+u*(.36+speed*.214),gust*.14*u,
          extent,extent*.64,side*.33+.18*Math.sin(turn),power*.167*Math.sin(Math.PI*u),.14);
        // Wet grit follows short arcs, distinct from the fine aerosol.
        if(j<6 && distance<25) {
          const v=u*(1-u);
          puff(transform,side*(tire+.51*u),.039+v*(.43+.51*Math.abs(Math.sin(turn)))*spread,
            rear+.17+speed*u*.18,gust*u*.07,.026+.021*v,.051+.051*v,
            -.58*side,power*.85*v,1);
        }
      }
    }
  }

  return {
    emit,
    begin(time){ clock=time; n=0; },
    end(){
      mesh.visible=n>0; geometry.instanceCount=n;
      if(n) place.needsUpdate=wake.needsUpdate=true;
    },
  };
}
