// Run with node tests/suspension.mjs. All distances are in bridge-local metres.
import assert from 'node:assert/strict';
import { Group, Matrix4, Scene, Vector3 } from 'three';
import { PL, deckBaseY, deckDisp, quakeIntensity } from '../src/sim/constants.js';
import { createSim } from '../src/sim/sim.js';
import { buildSuspension, cableY, CABLE_T, hangerS } from '../src/render/pl.js';
import { moveCablePoint } from '../src/render/deckShader.js';
import { FX } from '../src/render/fx.js';

const bridge = new Group(), v = (...args) => new Vector3(...args);
const { hangerIndex, hangers } = buildSuspension(bridge, new Proxy({}, { get: () => null }));
const truss = bridge.getObjectByName('PL truss'), cable = bridge.getObjectByName('PL main cables');
const close = (a,b,label) => assert.ok(a.distanceTo(b)<.001, label+' at '+b.toArray());
const matrix = new Matrix4(), posts = [];
for (let i=0; i<truss.count; i++) {
  truss.getMatrixAt(i,matrix);
  const m = matrix.elements;
  if (Math.hypot(m[8],m[10])<.001 && Math.abs(m[9])>6) posts.push([Math.sign(m[12]),-m[14]]);
}
// Centre the ten unique vertices per ring, skipping the duplicate UV seam.
const p = cable.geometry.attributes.position, rings = [];
for (let i=0; i<p.count; i+=11) {
  const centre = v();
  for (let j=0; j<10; j++) centre.add(v().fromBufferAttribute(p,i+j));
  rings.push(centre.multiplyScalar(.1));
}
for (const s of [-PL.anch,-PL.tower,...hangerS(),PL.tower,PL.anch]) for (const side of [-1,1]) {
  const x = Math.abs(s)===PL.anch ? 17.4 : Math.abs(s)===PL.tower ? 15.6 : CABLE_T;
  const target = v(side*x,cableY(s),-s);
  assert.ok(rings.some(r=>r.distanceTo(target)<.001),'missing cable ring at '+s);
  assert.ok(posts.some(([dir,station])=>dir===side && Math.abs(station-s)<.001),'missing truss post at '+s);
}

assert.equal(hangers.count,212);
for (const t of [0,16.4,18.6,23.8,35,54,81,121.5]) {
  const q = quakeIntensity(t);
  for (const h of hangerIndex) {
    hangers.getMatrixAt(h.i,matrix);
    const a = v(0,-.5,0).applyMatrix4(matrix), b = v(0,.5,0).applyMatrix4(matrix);
    const {dl,dy} = deckDisp(-a.z,a.x,t,q,{});
    close(moveCablePoint(a.clone(),t,q),v(h.side*CABLE_T+dl,deckBaseY(-a.z)+.17+dy,a.z),'lower socket');
    close(b,v(h.side*CABLE_T,cableY(-a.z)-.52,a.z),'upper socket');
  }
  for (const sign of [-1,1]) {
    const crown = v(15.6,cableY(PL.tower),sign*PL.tower);
    const drift = v(.6*Math.sin(1.7*t+.7),0,1.1*Math.sin(1.31*t)).multiplyScalar(q);
    close(moveCablePoint(crown.clone(),t,q),crown.add(drift),'saddle');
    const anchor = v(17.4,cableY(PL.anch),sign*PL.anch);
    close(moveCablePoint(anchor.clone(),t,q),anchor,'anchor');
  }
  const mid = z => moveCablePoint(v(CABLE_T,cableY(0),z),t,q);
  close(mid(-.00001),mid(.00001),'midspan discontinuity');
}

// Reconstruct all nine breaks as on replay, then switch bridges.
const state = createSim({route:'pl'}), fx = new FX(bridge,new Scene(),{route:'pl',cableY,surface:deckBaseY});
for (const c of state.cables) {
  assert.equal(hangerIndex.filter(h=>h.side===c.side && Math.abs(h.s-c.s)<1).length,2);
  c.open = 18;
  fx.ropes.push({c,t0:c.open});
}
state.time = 19.4;
fx.update(0,state.time,state);
assert.equal(fx.ropeMesh.count,state.cables.length*16);
for (const [i,c] of state.cables.entries()) {
  const s = c.s-Math.sign(c.skew)*.35, socket = v(c.side*CABLE_T,cableY(s)-.58,-s);
  fx.ropeMesh.getMatrixAt(i*16,matrix);
  close(v(0,-.5,0).applyMatrix4(matrix),moveCablePoint(socket,state.time,quakeIntensity(state.time)),'loose strand');
}
fx.reset();
assert.equal(fx.ropeMesh.count,0);
fx.update(0,0,createSim({route:'qb'}));
assert.equal(fx.ropeMesh.count,0);
console.log('Suspension OK — 212 hangers, both saddles and anchorages, 9 breaks and reset.');
