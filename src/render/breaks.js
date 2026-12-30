// The exposed concrete and reinforcing steel stay on the stationary edge of
// each broken panel. Local positions are deformed with the bridge in the GPU.
import * as THREE from 'three';
import { deckBaseY } from '../sim/constants.js';
import { rng } from '../sim/sim.js';
import { deckDepthMaterial, patchDeckMaterial } from './deckShader.js';

export function breakEdges(parent,route) {
  const opts={ qb:route==='qb', edge:true };
  const material = patches => patchDeckMaterial(new THREE.MeshStandardMaterial(patches),opts);
  const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
    material({ roughness: .98 }), 2600);
  const bar = new THREE.InstancedMesh(new THREE.CylinderGeometry(.024, .024, 1, 6),
    material({ color: 0x824731, metalness: .57, roughness: .61 }), 1450);
  const mat = new THREE.Matrix4(), up = new THREE.Vector3(0,1,0), q = new THREE.Quaternion();
  const size = new THREE.Vector3(), color = new THREE.Color();
  for (const mesh of [rock, bar]) {
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = deckDepthMaterial(opts);
    mesh.count = 0;
    parent.add(mesh);
  }
  rock.setColorAt(0, color);
  return {
    reset() { rock.count = bar.count = 0; },
    open(g) {
      const r = rng(2027 + g.id);
      function lip(x, s, dx, ds, metres, nx, ns) {
        for (let i = .03; i < metres; i += .085 + r() * .19) {
          const t = x + i * dx, z = s + i * ds;
          const p = new THREE.Vector3(t, (opts.qb ? 48 : deckBaseY(z)) - .085 + r() * .105, -z);
          const d = .052 + r() ** 1.7 * .24;
          q.setFromEuler(new THREE.Euler(r() * .75, r() * 3, r() * .6));
          mat.compose(p, q, size.set(d, .03 + r() * .095, d * (.52 + .76 * r())));
          rock.setMatrixAt(rock.count, mat);
          rock.setColorAt(rock.count++, color.setScalar(.048 + r() * .21));
          if (r() < .53) continue;
          p.y -= .12;
          const bend = new THREE.Vector3(nx + .27 * (r() - .5), (r() - .28) * 1.06, -ns + .28 * (r() - .5)).normalize();
          const len = .27 + r() * .65;
          q.setFromUnitVectors(up, bend);
          bar.setMatrixAt(bar.count++, mat.compose(p.addScaledVector(bend, len * .4), q, size.set(1, len, 1)));
        }
      }
      lip(g.t0, g.s0, 1, 0, g.t1-g.t0, 0, 1);
      lip(g.t0, g.s1, 1, 0, g.t1-g.t0, 0, -1);
      if (Math.abs(g.t0) < 13) lip(g.t0, g.s0, 0, 1, g.s1-g.s0, 1, 0);
      if (Math.abs(g.t1) < 13) lip(g.t1, g.s0, 0, 1, g.s1-g.s0, -1, 0);
      rock.instanceColor.needsUpdate = rock.instanceMatrix.needsUpdate = bar.instanceMatrix.needsUpdate = true;
    },
  };
}
