// World frame helpers: ENU metres (x east, y north) <-> three.js (X east, Y up, Z south).
import * as THREE from 'three';
export let WORLD = null;
export function setWorld(w) { WORLD = w; }
export const enuToWorld = (x, y, h = 0, out = new THREE.Vector3()) => out.set(x, h, -y);
// Bridge-local frame: local X = lateral t (east), local Y = up, local -Z = along-axis s (north).
export function bridgeFrame(c, u) {
  const g = new THREE.Group();
  g.position.set(c[0], 0, -c[1]);
  g.rotation.y = Math.atan2(-u[0], u[1]);
  g.updateMatrixWorld(true);
  return g;
}
export function bridgeToWorld(c, u, s, t, y, out = new THREE.Vector3()) {
  // s along u, t along e = (u.y, -u.x)
  const x = c[0] + s * u[0] + t * u[1], yy = c[1] + s * u[1] - t * u[0];
  return out.set(x, y, -yy);
}
