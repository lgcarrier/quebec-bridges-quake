// Southbound freight. A severed stringer kicks the locomotive off the rails.
// Its momentum pulls the articulated consist over a receding break. Integrate
// each car from its release point, so scrubbing, pausing and restarting agree.
import * as THREE from 'three';
import { rollingStock, waterline } from './trainModels.js';
import { trainEffects } from './trainFx.js';

const T = 36, X = -7.6, Y = 50.7, G = 9.81;
const brake = 1.24, speed = 13, maxTime = speed / brake;
const travel = age => speed * Math.min(age, maxTime) - .5 * brake * Math.min(Math.max(age, 0), maxTime) ** 2;
const breakZ = age => Math.max(-32.5, 40 - 10 * age);

// A joint reaches the break when the truck and failing structure meet.
// The cars that brake in time stay stranded on the north side.
const consist = Array.from({ length: 11 }, (_, index) => {
  const spacing = index ? 19.1 + 16.5 * (index - 1) : 0;
  let age = Infinity;
  if (40 + travel(maxTime) - spacing >= -32.5) {
    let lo = 0, hi = maxTime;
    for (let i = 0; i < 32; ++i) {
      const mid = (lo + hi) / 2;
      if (40 + travel(mid) - spacing < breakZ(mid)) lo = mid;
      else hi = mid;
    }
    age = hi;
  }
  const type = !index ? 'engine' : ['oxide', 'tank', 'blue', 'tank'][index % 4];
  return { index, spacing, release: T + age, speed: Math.max(0, speed - brake * age),
    z: breakZ(age), type, length: index ? 15.75 : 20.9 };
});

function pose(car, time, intensity, out) {
  const h = time - car.release, i = car.index, fall = Math.max(0, h);
  const z = h <= 0 ? 40 + travel(time - T) - car.spacing : car.z + car.speed * h;
  const shake = intensity * .38 * (1 - THREE.MathUtils.smoothstep(fall, 0, 1.35));
  const north = Math.abs(z);
  const env = north < 97.5 ? 1 : north < 274.5 ? .25 + .75 * (274.5 - north) / 177 : .15;
  const dx = shake * (.9 * env + .6 * 48 / 104) * Math.sin(1.83 * time - z * .006);
  const dy = shake * env * .9 * Math.sin(2.61 * time + z * .017 + .4);
  const side = [1, -.12, .46, .86, .14][i % 5];
  const spin = fall * (1 - Math.exp(-1.5 * fall));
  const bump = THREE.MathUtils.smoothstep(h, -.43, .1);
  const roll = .055 * shake * Math.sin(time * 6 + i) + bump * (.08 + .08 * side) + side * .49 * spin;
  const pitch = (.48 + .085 * Math.cos(3 * i)) * spin + bump * .034;
  const yaw = side * (-.053 * bump - spin * .067);
  // Slide under the outer truss only after the roof clears the bottom chord.
  const slide = side * (bump * .6 + Math.min(fall, 1.4) * .61) +
    (1.8 + side * 2.1) * Math.max(0, fall - 1.3);
  out.position.set(X + dx - slide, Y + dy - G * fall * fall / 2, z);
  out.rotation.set(pitch, yaw, roll, 'YXZ');
  out.updateMatrix();
}

// Find the keel at the surface as the stock pitches through the water. A
// fixed emitter on the nose would leave the train metres ahead of its spray.
function entryTrace(body,car,first) {
  const trace = [];
  const nose = new THREE.Vector3(), tail = new THREE.Vector3();
  for(let h=first; h<4; h+=.024) {
    pose(car,car.release+h,0,body);
    nose.set(0,0,car.length/2).applyMatrix4(body.matrix);
    tail.set(0,0,-car.length/2).applyMatrix4(body.matrix);
    if(tail.y < -1.5) break;
    nose.lerp(tail,THREE.MathUtils.clamp(-nose.y/(tail.y-nose.y),0,1));
    trace.push({x:nose.x,z:nose.z,time:car.release+h});
  }
  return trace;
}
const impacts = [];
for (const car of consist) {
  if (!isFinite(car.release)) continue;
  // First corner to enter the river triggers the matching spray and sound.
  const body = new THREE.Object3D(), lowest = new THREE.Vector3();
  for (let h = 2.6; h < 3.4; h += .01) {
    pose(car, car.release + h, 0, body);
    lowest.set(0, 100, 0);
    const corner = new THREE.Vector3();
    for (const x of [-1.55, 1.55]) for (const y of [-1.6, 2.4]) {
      corner.set(x, y, car.length / 2).applyMatrix4(body.matrix);
      if (corner.y < lowest.y) lowest.copy(corner);
    }
    if (lowest.y <= 0) {
      impacts.push({ type: 'splash', time: car.release + h, s: -lowest.z, t: lowest.x,
        trail: entryTrace(body,car,h), engine:car.index === 0 });
      break;
    }
  }
}
export const trainCues = [
  { type: 'horn', time: 31.35, s: 20.45, t: X },
  { type: 'horn', time: 34.65, s: -22.45, t: X },
  ...consist.filter(c => isFinite(c.release)).map(c => ({
    type: 'steel', time: c.release - .35, s: -c.z - 5, t: X,
  })),
  ...impacts.map(({type,time,s,t})=>({type,time,s,t})),
].sort((a, b) => a.time - b.time);

// Steel rail bed and sleepers. Intact bays continue right to the riverbanks.
// The opening advances from joint to joint under the rolling stock.
function railway(group, shake, debris) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), rot = new THREE.Euler();
  const p = new THREE.Vector3(), scale = new THREE.Vector3();
  const steel = shake(new THREE.MeshStandardMaterial({ roughness: .62, metalness: .28 }), 'qb-track');
  waterline(steel);
  const geometry = new THREE.BoxGeometry();
  const track = new THREE.InstancedMesh(geometry, steel, 5000);
  const joint = new THREE.InstancedMesh(geometry, steel, 670);
  joint.name = 'QB rail release';
  const pieces = [];
  const crossTies = [];
  const color = new THREE.Color();
  let base = 0, n = 0;
  for (let j = -84; j < 84; j++) {
    const size = 8.125, z = (j + .5) * size;
    // First, the high-load joint splits. Adjacent sleepers shear off in both directions.
    const shatters = j >= -4 && j < 10;
    const release = 35.58 + Math.max(0, z - 46) * .028 + Math.max(0, 37 - z) * .095;
    function piece(x, y, dz, w, h, d, hex) {
      p.set(x, y, z + dz); scale.set(w, h, d); m.makeScale(w, h, d).setPosition(p);
      color.setHex(hex);
      if (shatters) {
        pieces.push({ x, y, dz, z, t: release, scale: scale.clone(), j });
        joint.setMatrixAt(n, m); joint.setColorAt(n++, color);
      } else {
        track.setMatrixAt(base, m); track.setColorAt(base++, color);
      }
    }
    // Separate catwalk, tie bed and web members tear away from one another.
    for (let b = 0; b < 6; b++) {
      piece(-11.73 + b * 1.6, 47.44, 0, 1.587, .408, size, b % 2 ? 0x534e48 : 0x68645e);
    }
    for (const side of [-1, 1]) {
      piece(X + 3.45 * side, 46.63, 0, .27, 1.33, size, 0x45443e);
      piece(X + 3.45 * side, 45.93, 0, .83, .18, size, 0x655d51);
      piece(X + .72 * side, 48.032, 0, .072, .191, size, 0x796251);
      piece(X + .72 * side, 48.16, 0, .126, .076, size, 0xd8ccbb);
      piece(X + 1.02 * side, 47.993, 0, .098, .121, size, 0x9b7151);
    }
    for (let k = 0; k < 11; k++) {
      piece(X, 47.8, size * ((k + .5) / 11 - .5), 2.76, .313, .28, k % 3 ? 0x43332d : 0x614d3e);
    }
    piece(-11.9, 48.2, 0, .068, 1.12, .095, 0x575452);
    piece(-11.9, 48.77, 0, .1, .099, size, 0x8a897d);
    piece(-11.9, 48.33, 0, .058, .066, size, 0x717067);
    // Complete each transverse girder in qb.js with the adjoining bay
    // that tears first. Append last to preserve the original debris seeds.
    if (shatters && j % 2 === (j < 5 ? 0 : 1))
      crossTies.push(() => piece(-7.75,45.25,j < 5 ? -size/2 : size/2,9.66,1.52,.77,0x4a5651));
  }
  for (const tie of crossTies) tie();
  for (const [mesh, count] of [[track, base], [joint, n]]) {
    mesh.count = count; mesh.receiveShadow = true; mesh.frustumCulled = false;
    group.add(mesh);
  }
  joint.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  function posePart(part,i,age) {
    const jitter = Math.max(0, age - .32);
    const scatter = jitter * (Math.sin(i * 423.14) * 1.37);
    const pitch = (1.02 + .59 * Math.sin(part.j * 13)) * age + scatter * .66;
    const roll = (.47 + .31 * Math.sin(part.j * 3)) * age + scatter * .49;
    q.setFromEuler(rot.set(pitch, .12 * age + scatter, roll));
    p.set(part.x - X, part.y - 47.55, part.dz).applyQuaternion(q);
    const fracture = Math.sin(part.j * 37.6);
    p.x += X + age * .7 + scatter * 1.15 + jitter * (fracture * 1.2 + .47 * (part.x - X));
    p.y += 47.55 - age * (3.45 + 4.905 * age) + scatter;
    p.z += part.z + age * (fracture * .87 - 1.18) + scatter * 1.17;
  }
  // Solve each heavy stringer and ballast slab's water crossing once.
  pieces.forEach((part,i)=>{
    if(part.scale.y<.4 || part.scale.z<1) return;
    let lo=2,hi=3.4;
    for (let k=0;k<10;k++) {
      const mid=(lo+hi)/2;
      posePart(part,i,mid);
      if (p.y>0) lo=mid;
      else hi=mid;
    }
    debris.push({time:part.t+hi,x:p.x,z:p.z});
  });
  let lastTime = -Infinity;
  return time => {
    if ((time < 35.5 && lastTime < 35.5) || time === lastTime) return;
    lastTime = time; joint.visible = time < 45.75;
    if (!joint.visible) return;
    for (let i = 0; i < pieces.length; i++) {
      const part = pieces[i];
      posePart(part,i,Math.max(0,time-part.t));
      joint.setMatrixAt(i, m.compose(p, q, part.scale));
    }
    joint.instanceMatrix.needsUpdate = true;
  };
}

export function buildTrain(group, shake) {
  const debris = [];
  const track = railway(group, shake, debris);
  const stock = rollingStock(group, consist);
  const particles = trainEffects(group, consist, impacts, debris);
  const body = new THREE.Object3D();
  return (time, intensity) => {
    track(time);
    for (const car of consist) {
      pose(car, time, intensity, body);
      stock.set(car, body, body.position.y > -12);
    }
    stock.commit();
    particles(time);
  };
}
