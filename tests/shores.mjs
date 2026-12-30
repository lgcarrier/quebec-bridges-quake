// Exercise the shipped map and the same construction order as the game.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Heightfield } from '../src/render/terrain.js';
import { cutChaudiere } from '../src/render/chaudiere.js';
import { buildApproaches } from '../src/render/approaches.js';
import { buildPylons } from '../src/render/pylons.js';
import { parseBuildings } from '../src/render/city.js';
import { addLandmarks } from '../src/render/landmarks.js';
import { shoreBuildings } from '../src/render/shoreDetails.js';
import { districtMesh } from '../src/render/districts.js';

const read = name => readFileSync(new URL('../public/data/' + name, import.meta.url));
function data(name) {
  const bytes = inflateSync(read(name + '.bin'));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
const world = JSON.parse(read('world.json'));
const png = read('landmap.png');
assert.equal(png.readUInt32BE(16), world.landmap.px);
assert.equal(png.readUInt32BE(20), world.landmap.px);
assert.equal(png[25], 2, 'Land masks must be opaque RGB, including where the road mask is zero');

const hf = new Heightfield(data('terrain'), world);
const river = cutChaudiere(hf);
const group = new THREE.Group();
const onRoad = buildApproaches(group, hf, world, { concrete_wall_008_diff: new THREE.Texture() });
buildPylons(group, hf);
assert(river(250, -1270) && hf.sample(250, -1270) < 0, 'Open water below the Risi bridges');
assert(!river(-33, 644), 'Aquarium is on dry land');
for (const { c, u } of [world.pl, world.qb]) {
  for (const s of [-580, -500, 500, 580]) {
    assert(onRoad(c[0] + s*u[0], c[1] + s*u[1]), 'Keep trees off both ends of both decks');
  }
}

const cars = group.getObjectByName('Approach traffic');
assert(cars.isInstancedMesh && cars.count > 0);
const initial = cars.instanceMatrix.array.slice();
group.userData.update(10);
assert(cars.instanceMatrix.array.every(Number.isFinite));
assert.notDeepEqual(cars.instanceMatrix.array, initial);
group.userData.update(0);
assert.deepEqual(cars.instanceMatrix.array, initial, 'Traffic rewinds with the game clock');

const blocks = parseBuildings(data('buildings'), 4, false);
assert.equal(blocks.length, world.counts.buildings);
assert(!blocks.some(({ pts }) => {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return Math.min(...xs) < -100 && Math.max(...xs) > 100 &&
    Math.min(...ys) < 600 && Math.max(...ys) > 850;
}), 'Do not extrude the Aquarium park boundary as one building');
addLandmarks(blocks, [], hf);
shoreBuildings(blocks, hf);
function near(x, y, radius, minimum, style) {
  return blocks.some(b => b.style === style && b.h >= minimum &&
    b.pts.every(([a, c]) => Math.hypot(x-a, y-c) <= radius));
}
assert(near(-27, 2537, 50, 110, 'residential'), 'Jules-Dallaire upper floors');
assert(near(-33, 644, 35, 12, 'glass'), 'Aquarium pavilion');
assert(near(1817, -1391, 100, 30, 'residential'), 'Saint-Romuald');
assert(near(-1554, -2151, 100, 20, 'residential'), 'Saint-Nicolas');
group.add(districtMesh(blocks, hf, new THREE.MeshBasicMaterial()));
group.traverse(o => {
  if (!o.geometry) return;
  for (const [name, attr] of Object.entries(o.geometry.attributes)) {
    assert(attr.array.every(Number.isFinite), o.name + ' ' + name);
  }
});
console.log('Both shores OK, %d building volumes and %d background cars', blocks.length, cars.count);
