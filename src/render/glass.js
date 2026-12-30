import * as THREE from 'three';
import { gpu } from './backend.js';
import { PANE, fragmentRandom } from '../sim/shards.js';

const RES = 768, TAU = Math.PI * 2;
// Pairs of dark cavities and bright bevels sit on opposite sides of the
// fractures. Radial splits fan out, while hoop fractures terminate against
// their two nearest splits. Use a separate seed per actual contact.
function drawFracture(ctx, hit) {
  const r = fragmentRandom(hit.seed);
  ctx.setTransform(1, 0, 0, 1, RES / 2, RES / 2);
  ctx.clearRect(-RES / 2, -RES / 2, RES, RES);
  ctx.lineJoin = 'round';
  const point = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];
  function fissure(path, width, alpha) {
    ctx.beginPath();
    for (const p of path) ctx.lineTo(...p);
    ctx.strokeStyle = 'rgba(3,7,11,' + alpha + ')';
    ctx.lineWidth = width * 1.9; ctx.stroke();
    ctx.strokeStyle = 'rgba(193,226,238,' + alpha * .92 + ')';
    ctx.lineWidth = width; ctx.stroke();
    for (let j = 1; j < path.length; j++) if (r() > .42) {
      ctx.beginPath();ctx.moveTo(...path[j - 1]);ctx.lineTo(...path[j]);
      ctx.strokeStyle = 'rgba(255,250,218,' + alpha + ')';
      ctx.lineWidth = width * (.5 + .8 * r()); ctx.stroke();
    }
  }

  const n = Math.floor(11 + hit.strength * 6), offset = r() * TAU;
  const spokes = [];
  for (let i = 0; i < n; i++) {
    const a = offset + (i + .58 * r()) * TAU / n;
    const length = 60 + 305 * r() ** 1.4;
    const path = [point(a, 5)];
    let angle = a;
    const width = 1.2 + r() * 2.5;
    for (let d = 10; d < length;) {
      angle += (r() - .5) * Math.min(.15, 10 / d);
      const p = point(angle, d);
      path.push(p);
      if (r() < .17 && d > 20) {
        const fork = [p];
        let b = angle + (r() > .5 ? 1 : -1) * (.28 + r() * .6);
        const len = Math.min(350 - d, 5 + r() ** 2 * 115);
        for (let j = 3; j < len; j += 2 + r() * 11) {
          b += (r() - .5) * .17;
          fork.push([p[0] + Math.cos(b) * j, p[1] + Math.sin(b) * j]);
        }
        fissure(fork, .7 + r() * .8, .38 + .46 * r());
      }
      d += 3 + r() * Math.min(22, d * .5);
    }
    spokes.push(path);
    const cut = Math.floor(path.length * .5);
    fissure(path.slice(0, cut + 1), width, .86);
    fissure(path.slice(cut), width * .56, .64);
  }
  const along = (spoke, distance) => {
    for (let j = 1; j < spoke.length; j++) {
      const b = spoke[j], y = Math.hypot(...b);
      if (y < distance) continue;
      const a = spoke[j - 1], x = Math.hypot(...a);
      const t = (distance - x) / (y - x);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
  };
  for (let i = 0; i < n; i++) {
    const a = spokes[i], b = spokes[(i + 1) % n];
    let prev = [a[0], b[0]];
    for (let d = 8 + r() * 6; d < 156; d *= 1.25 + r() * .52) {
      const l = along(a, d), h = along(b, d * (.84 + .4 * r()));
      if (!l || !h) break;
      if (d > 30 && r() < d / 150) continue;
      const m = [(l[0] + h[0]) * .5 + r() * 5 - 2.5, (l[1] + h[1]) * .5 + r() * 5 - 2.5];
      const arc = [l, m, h];
      if (r() < .64) {
        ctx.fillStyle = r() < .68 ? 'rgba(183,225,248,' + (.03 + 5 * r() / d) + ')' :
          'rgba(9,21,32,' + (.02 + 4 * r() / d) + ')';
        ctx.beginPath();
        for (const p of [...prev, h, m, l]) ctx.lineTo(...p);
        ctx.fill();
      }
      fissure(arc, 1.1 + r() * 2.1, Math.min(.95, .47 + 7 / d));
      prev = arc;
    }
  }
  // Powdered glass and small scalloped reflections at the impact pit.
  for (let i = 0; i < 145; i++) {
    const [x, y] = point(r() * TAU, 3 + 70 * r() ** 3.5), d = 1 + 4 * r();
    ctx.fillStyle = r() < .28 ? '#192229cd' : '#d9f2ffdb';
    ctx.beginPath();ctx.moveTo(x, y);ctx.lineTo(x + d, y + r() * d);ctx.lineTo(x - d, y - d);ctx.fill();
  }
}

function makeDecal() {
  const c = document.createElement('canvas'); c.width = c.height = RES;
  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  const material = gpu ? gpu.impactMaterial(map) : new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      atlas: { value: map }, age: { value: 0 },
      centre: { value: new THREE.Vector2() }, size: { value: 1 },
      dimensions: { value: new THREE.Vector2(PANE.width, PANE.height) },
    },
    vertexShader: /* glsl */ `
      varying vec2 impactUV;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){
        impactUV=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 impactUV;
      uniform sampler2D atlas;
      uniform vec2 centre, dimensions;
      uniform float age, size;
      #include <logdepthbuf_pars_fragment>
      void main() {
        vec2 uv=centre+impactUV*size/dimensions;
        if(any(greaterThan(abs(uv-.5),vec2(.5))))discard;
        float radius=length(impactUV);
        float travel=smoothstep(-.08,.015,age*3.3-radius);
        vec4 mark=texture2D(atlas,impactUV+.5);
        float flare=exp(-radius*17.-age*18.);
        float opacity=clamp(mark.a*travel*.89+flare,0.,1.);
        if(opacity<.008)discard;
        #include <logdepthbuf_fragment>
        vec3 tint=mark.rgb*mark.rgb*1.45+vec3(2.1,1.85,1.6)*flare;
        gl_FragColor=vec4(tint,opacity);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1,1), material);
  mesh.name = 'Laminated glass impact';
  mesh.renderOrder = 31;
  return { mesh, map, g: c.getContext('2d'), uniforms: material.uniforms };
}

// Local UVs in the pane run from the left wiper to the upper right corner.
// The crack lives behind the mirror and never moves with the camera or HUD.
export class Windshield {
  constructor(cockpit) {
    this.root = new THREE.Group(); this.root.name = "Laminated windscreen";
    this.root.position.set(0, PANE.up, -PANE.forward);
    this.root.rotation.x = PANE.pitch;
    this.pool = [];
    cockpit.add(this.root);
  }
  decal(index) {
    if (!this.pool[index]) {
      const d = this.pool[index] = makeDecal();
      this.root.add(d.mesh);
    }
    return this.pool[index];
  }
  update(S) {
    const count = S.glass?.length || 0;
    for (let i = 0; i < count; i++) {
      const d = this.decal(i);
      const h = S.glass[i];
      d.mesh.visible = true;
      if (d.hit !== h) {
        d.hit = h;
        drawFracture(d.g, h); d.map.needsUpdate = true;
        const radius = .23 + .65 * h.strength;
        d.mesh.scale.set(radius, radius, 1);
        d.mesh.position.set((h.u - .5) * PANE.width, (h.v - .5) * PANE.height, .001 + i * .0001);
        d.uniforms.centre.value.set(h.u, h.v); d.uniforms.size.value = radius;
      }
      d.uniforms.age.value = Math.max(0, S.time - h.time);
    }
    for (let i = count; i < this.pool.length; i++) this.pool[i].mesh.visible = false;
  }
}
