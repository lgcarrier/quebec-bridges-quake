// Figures occupy the narrow service walk OUTSIDE the collision parapets.
// Poses and travel are functions of simulation time, including when replaying.
import * as THREE from 'three';
import { T_QUAKE, quakeIntensity, deckBaseY, deckDisp } from '../sim/constants.js';
import { patchDeckMaterial, deckDepthMaterial } from './deckShader.js';
import { joints, makePedestrian, peopleMaterial } from './winterClothing.js';

const { sin, cos, PI } = Math;
const { smoothstep, clamp } = THREE.MathUtils;

// Station, side, clothes, initial walk (m). Keep the entire walk clear of
// anchor blocks, tower joints, torn hangers and panels even after they fall.
const walkers = [
  [-614,1,0,0], [-611,1,2,0], [-577,1,3,6], [-581,-1,1,0],
  [-465,1,1,7], [-459,1,3,6], [-403,-1,2,0], [-385,1,0,0], [-381,1,2,1.5],
  [-313,1,3,5], [-248,1,0,0], [-244,1,1,1.4], [-204,-1,2,0],
  [-163,1,1,0], [-159,1,3,0], [-73,1,2,0], [-68,1,0,0], [-25,-1,3,0],
  [17,1,1,0], [58,1,0,0], [63,1,2,0], [119,1,3,0], [134,-1,0,0],
  [189,1,1,0], [193,1,3,0], [247,1,0,0], [273,-1,2,0], [280,1,2,0],
  [321,1,0,0], [361,1,3,0], [384,-1,1,0], [428,1,2,0], [432,1,0,0],
  [475,1,1,0], [557,1,0,0], [561,1,2,0], [604,1,0,0],
];

function outerHandrail(parent) {
  // Four-metre sections use the same pivots and displacement as the deck slabs.
  const unit = new THREE.BoxGeometry(), src = unit.attributes.position;
  const pos = [], panels = [], idx = [];
  for (const side of [-1, 1]) for (let s = -760; s < 716; s += 4) {
    if (Math.abs(Math.abs(s+2) - 526) < 12) continue;
    const x = 14.555 * side;
    for (const h of [0, .58, 1.14]) {
      const start = pos.length/3;
      for (let i = 0; i < src.count; i++) {
        const u = s + 2 + src.getZ(i) * (h ? 4 : .05);
        const y = deckBaseY(u) + (h || .57) + src.getY(i) * (h ? .049 : 1.14);
        pos.push(x + src.getX(i) * .052, y, -u);
        panels.push(s+2, x);
      }
      for (let i = 0; i < unit.index.count; i += 3)
        idx.push(start+unit.index.getX(i), start+unit.index.getX(i+2), start+unit.index.getX(i+1));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('aPanel',new THREE.Float32BufferAttribute(panels,2));
  g.setIndex(idx); g.computeVertexNormals();
  const steel = new THREE.MeshStandardMaterial({ color:0x8c8d88, metalness:.56, roughness:.51 });
  const guard = new THREE.Mesh(g,patchDeckMaterial(steel,{panel:true}));
  guard.name = 'Service walk guard'; guard.receiveShadow = true;
  guard.customDepthMaterial = deckDepthMaterial({panel:true});
  parent.add(guard);
}

function rig(material, pair, actor, id) {
  const [s, side, style, travel] = actor;
  const bones = [];
  for (const [parent, x, y, z] of joints) {
    const b = new THREE.Bone();
    b.position.set(x,y,z);
    if (parent >= 0) {
      const [,px,py,pz] = joints[parent];
      b.position.x -= px; b.position.y -= py; b.position.z -= pz;
      bones[parent].add(b);
    }
    bones.push(b);
  }
  const mesh = new THREE.SkinnedMesh(pair.low,material);
  mesh.name = 'Pedestrian ' + id;
  mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1,0),1.34);
  mesh.receiveShadow = true; mesh.visible = false;
  mesh.scale.setScalar((style%2 === 0 ? 1.02 : .96) + .032 * sin(id*57));
  return { s, side, style, travel, bones, mesh, pair, phase:id * 2.41 };
}

function pose(actor, S, I, disp) {
  const { s, side, style, travel, bones, mesh, phase } = actor;
  const time = S.time, age = time - T_QUAKE - .42 - .27 * sin(phase);
  const alert = smoothstep(age,0,.7);
  const tremor = I * alert;
  const signal = alert * (style % 2 === 0 ? 1 : 0);
  const duck = tremor * (signal ? .38 : .94);
  const breath = sin(time*2.33+phase);
  const stride = 1.08 * mesh.scale.x;
  const travelTime = travel / 1.02;
  const walking = travel ? 1 - smoothstep(time,travelTime-.38,travelTime+.38) : 0;
  const remain = travelTime-time;
  const d = (remain > .38 ? remain : Math.max(0,remain+.38)**2 / 1.52) * 1.02;
  const station = s + d;
  const cycle = ((travel-d)/stride + phase) * 2*PI;
  const t = side * 14.105;
  deckDisp(station,t,time,I,disp);
  mesh.position.set(t + disp.dl,deckBaseY(station) + disp.dy,-station);
  mesh.rotation.y = -side * (1 - walking) * (.32 + .055*sin(phase) - .16*signal);
  const [hip,spine,head] = bones;
  const drop = .025 + .154*duck + .021*walking*cos(cycle*2);
  hip.position.set(.01 * sin(cycle)*walking,.92-drop,-.058*duck);
  hip.rotation.y = .068 * sin(cycle) * walking;
  spine.rotation.set(.058 + .29 * duck + .018 * breath, .096*sin(time+phase) - .12*sin(cycle)*walking,
    .029*sin(time*1.4+phase)+.057*tremor*sin(time*3.1+phase));
  const ahead = station-S.car.s;
  const watch = 1 - smoothstep(Math.abs(ahead),9,38);
  const target = clamp(Math.atan2(S.car.t - t,ahead) - mesh.rotation.y,-.98,.98);
  head.rotation.set(-.037 - .122 * signal + .052 * sin(time*1.85+phase) + .07*duck,
    target * watch + .26 * sin(time*1.2+phase)*(1-watch), -.06*breath);
  for (let i=0; i<2; i++) {
    const sign = i * 2 - 1, j = 3+i*6;
    // Two-link leg solution. Stance travels backwards relative to pelvis;
    // a lifted swing returns the other boot to the next contact.
    const progress = (cycle/(2*PI) + .5*i) % 1;
    const swing = Math.max(0,progress-.5)*2;
    const lift = .098 * sin(PI*swing) * walking;
    const step = progress < .5 ? .25-progress : -.25*cos(PI*swing);
    const forward = step*stride*walking + .07*sign*(1-walking) + .058*duck;
    const down = .82-drop-lift;
    const bend = Math.acos(Math.min(1, Math.hypot(forward,down)/.82));
    bones[j].rotation.set(-Math.atan2(forward,down)-bend, .047*sign,.049*sign*(1-walking));
    bones[j+1].rotation.x = 2*bend;
    bones[j+2].rotation.set(-bones[j].rotation.x-2*bend + .092*walking*sin(2*PI*progress),0,-bones[j].rotation.z);
    // An inward signal from the service walk. Other bystanders shield their
    // faces or brace against the motion. Gloves remain clear of the traffic.
    const inside = sign === -side;
    const raised = inside ? signal : 0;
    const shield = inside && style%2 ? alert * (.24 + .68*tremor) : 0;
    const wave = sin(time*(style===0 ? 5.8 : 4.6) + phase);
    const radio = !inside && style===2 ? 1 - smoothstep(age,.15,1.6) : 0;
    bones[j+3].rotation.set(.13 - sign*.31*walking*sin(cycle) - raised*(1.73 + .17*wave)
      - shield*1.14 - .21*duck - .88*radio, .04*sign,sign*(.074 - .03*raised + .055*duck));
    bones[j+4].rotation.set(-.34 - .15*breath - shield*1.5 - raised*(1.22 + .09*wave) - 1.93*radio,0,
      -sign*(.082 + .23*shield + .13*wave*raised + .36*radio));
    bones[j+5].rotation.set(-.06 + raised*.16*wave,sign*raised*1.02, raised*.22*wave);
  }
}

export async function buildPeople(plG,tier) {
  const atlas = await new THREE.TextureLoader().loadAsync('assets/people.jpg');
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  const material = peopleMaterial(atlas);
  const wardrobe = [0,1,2,3].map(id => ({ low:makePedestrian(id,false), high:makePedestrian(id,true) }));
  const group = new THREE.Group(); group.name = 'Service walks';
  outerHandrail(group);
  const actors = walkers.map((actor,id) => {
    const person = rig(material,wardrobe[actor[2]],actor,id); group.add(person.mesh);
    return person;
  });
  plG.add(group);
  const reach = [0,84,137,168][tier], detail = [0,15,26,32][tier];
  const disp = { dy:0, dl:0 };
  return {
    update(S) {
      const I = quakeIntensity(S.time,S.limitAt);
      for (const actor of actors) {
        const ds = actor.s-S.car.s;
        const m = actor.mesh;
        m.visible = ds > -Math.min(reach,91) && ds < reach;
        if (!m.visible) continue;
        m.geometry = Math.abs(ds)<detail ? actor.pair.high : actor.pair.low;
        m.castShadow = Math.abs(ds)<45;
        pose(actor,S,I,disp);
      }
    },
  };
}
