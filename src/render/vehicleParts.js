// Model space is in metres, +Z aft. Each shell is one indexed mesh. Material, atlas UVs
// and suspension pivots travel with the vertices so an entire traffic class can be instanced.
import * as T from 'three';


const PAINT = 0, GLASS = 1, TRIM = 2, ALLOY = 3, HEAD = 4, TAIL = 5, AMBER = 6,
  WHITE = 7, CABIN = 8, PLATE = 9, RECESS = 10, LENS = 11, TIRE = 12, SATIN = 13,
  REFLECTOR = 14, BRAKE = 15, BADGE = 16, SIGN = 17, DRIVER = 18, SENSOR = 19, SHADED = 20, RIM = 21, HAUL = 22, SERVICE = 23, SPORT = 24, TOUR = 25,
  TRANSIT = 26, MARKER = 27, FLEET = 28, ACCENT = 29, AD = 30, STANCHION = 31, DISC = 32, BRUSH = 33;
const sides = [-1, 1], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const series = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
const mix = (a, b, t) => a + (b - a) * t;
const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const vec = (p) => new T.Vector3(...p);
const quad = new T.Quaternion();
const up = new T.Vector3(0, 1, 0);
const cube = new T.BoxGeometry();

class Shell {
  constructor() {
    this.p = []; this.uv = []; this.m = []; this.i = []; this.axle = [];
    this.pivot = [0, 0, 0, 0];
  }
  point(x, y, z, mat, u = 0, v = 0) {
    this.p.push(x, y, z); this.m.push(mat); this.uv.push(u, v); this.axle.push(...this.pivot);
  }
  // Use an outside vector to orient a patch, including mirrored halves.
  patch(mat, rows, out) {
    const start = this.m.length, stride = rows[0].length;
    const p = vec(rows[0][0]), u = vec(rows[0][1]).sub(p), v = vec(rows[1][0]).sub(p);
    const flip = u.cross(v).dot(vec(out)) < 0;
    rows.forEach((row, j) => row.forEach(([x, y, z], k) => {
      this.point(x, y, z, mat, k / (stride - 1), j / (rows.length - 1));
      if (k && j) {
        const d = start + j * stride + k, c = d - 1, b = d - stride, a = b - 1;
        if (flip) this.i.push(a, c, b, b, c, d);
        else this.i.push(a, b, c, b, d, c);
      }
    }));
  }
  solid(mat, g, pos, scale, rotation) {
    const base = this.m.length, a = g.attributes.position, p = new T.Vector3();
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i).multiply(scale);
      if (rotation) p.applyQuaternion(rotation);
      this.point(p.x + pos[0], p.y + pos[1], p.z + pos[2], mat);
    }
    for (const j of g.index.array) this.i.push(base + j);
  }
  box(mat, pos, w, h, d, rx) {
    this.solid(mat, cube, pos, new T.Vector3(w, h, d), rx && quad.setFromAxisAngle(new T.Vector3(1, 0, 0), rx));
  }
  beam(mat, a, b, width, depth = width) {
    const dir = vec(b).sub(vec(a));
    const length = dir.length();
    this.solid(mat, cube, blend(a, b, .5), new T.Vector3(width, length, depth), quad.setFromUnitVectors(up, dir.normalize()));
  }
  line(mat, points, width) {
    for (let i = 1; i < points.length; i++) this.beam(mat, points[i - 1], points[i], width);
  }
  oval(mat, pos, w, h, d) {
    this.solid(mat, new T.SphereGeometry(.5, 12, 7), pos, new T.Vector3(w, h, d));
  }
  cylinder(mat, pos, r, depth, axis, n = 16, open = false) {
    this.solid(mat, new T.CylinderGeometry(1, 1, 1, n, 1, open), pos, new T.Vector3(r, depth, r), quad.setFromUnitVectors(up, vec(axis)));
  }
  geometry() {
    const g = new T.BufferGeometry();
    for (const [name, values, size] of [['position', this.p, 3], ['uv', this.uv, 2], ['aMat', this.m, 1], ['aAxle', this.axle, 4]])
      g.setAttribute(name, new T.Float32BufferAttribute(values, size));
    g.setIndex(this.i); g.computeVertexNormals();
    return g;
  }
}

function plate(b, z, y, near) {
  b.box(TRIM, [0, y, z], .398, .186, .025);
  if (near) b.patch(PLATE, [-.077, .077].map(dy => [-.166, .166].map(x => [x, y + dy, z + .014])), Z);
  else b.box(WHITE, [0, y, z + .016], .325, .151, .01);
}

function wheels(b, axles, W, r, near, hero, heavy = false) {
  const width = heavy ? .35 : r * .69, track = hero ? .8 : W - width * (heavy ? .39 : .56);
  for (const side of sides) for (const [index, z] of axles.entries()) {
    const x = side * track, f = x + side * width * .5;
    const center = [x, r, z];
    b.pivot = [...center, index ? 2 : 1];
    if (!near) {
      b.cylinder(TIRE, center, r, width, X, 12);
      b.cylinder(SATIN, [f, r, z], r * .62, .018, X, 10);
      b.cylinder(TRIM, [f + side * .01, r, z], r * .4, .01, X, 8);
    } else {
      // Revolved tread, shoulders, sidewalls and cast rim. Keep the bore open around the spokes.
      const lathe = (mat, section) => {
        const reverse = section[1][1] < section[0][1];
        const rows = section.map(([a, radius]) => series(hero ? 40 : 26, (k) => [
          x + a * width * side, r + r * radius * Math.cos(k * 2 * Math.PI), z + r * radius * Math.sin(k * 2 * Math.PI)]));
        b.patch(mat, rows, reverse ? [side, 0, 0] : Y);
      };
      lathe(TIRE, [[-.47, .74], [-.46, .95], [-.32, .996], [.31, 1], [.448, .95], [.495, .85], [.501, .75], [.48, .635]]);
      lathe(TRIM, [[.497,.865],[.509,.852],[.504,.842]]);
      lathe(RIM, [[.476, .655], [.51, .629], [.507, .59], [.38, .576]]);
      b.cylinder(RECESS, center, r * .67, width * .7, X);
      b.cylinder(DISC, [x + side * width * .355, r, z], .48 * r, .009, X);
      b.cylinder(SATIN, [f, r, z], .17 * r, .03, X, 12);
      b.cylinder(TRIM, [f + side * .016, r, z], .103 * r, .005, X, 12);
      if (heavy) {
        // Stamped ten-hole steel rim and polished projecting axle boss. Two
        // sidewalls are visible under the driven axles and trailer bogies.
        if (index) b.cylinder(TIRE,[x-side*.322,r,z],r,.272,X,22);
        b.cylinder(SATIN,[f-side*.032,r,z],r*.591,.034,X,24);
        b.cylinder(ALLOY,[f-side*.003,r,z],r*.294,.067,X,20);
        b.cylinder(SATIN,[f+side*.029,r,z],r*.197,index ? .143 : .059,X,16);
        b.cylinder(RECESS,[f+side*(index ? .103 : .06),r,z],.061,.006,X,14);
        for(let j=0;j<10;j++){
          const a=j*Math.PI/5;
          b.cylinder(RECESS,[f-side*.014,r+r*.459*Math.cos(a),z+r*.459*Math.sin(a)],.039,.007,X,8);
          b.cylinder(ALLOY,[f+side*.034,r+r*.244*Math.cos(a),z+r*.244*Math.sin(a)],.015,.024,X,6);
        }
        b.pivot = [0,0,0,0];
        continue;
      }
      const spokes = hero ? 7 : r > .36 ? 6 : 5;
      for (let i = 0; i < spokes; i++) {
        const a = i * 2 * Math.PI / spokes;
        const point = (radius, angle, depth) => [f - side * depth, r + Math.cos(angle) * radius * r, z + Math.sin(angle) * radius * r];
        for (const s of sides) {
          const vein = (rad, angle, spread, depth) => sides.map(t=>point(rad,angle+spread*t,depth));
          const kink = hero ? .145 : r>.385 ? -.09 : .037;
          b.patch(s<0?SATIN:RIM,[vein(.121,a,.225,.006),vein(.279,a+s*.094,.107,-.002),
            vein(.506,a+kink+s*.152,.075,.003),vein(.604,a+kink+s*.167,.049,.009)], [side,0,0]);
          b.beam(SATIN,point(.125,a,.014),point(.603,a+kink+s*.164,.024),r*.058);
        }
        b.cylinder(RECESS, point(.132,a,-.015), .01,.005,X,6);
        b.cylinder(ALLOY, point(.132,a,-.018), .006,.008,X,6);
      }
      if (hero) for (const k of [-.23, -.06, .13, .26]) b.cylinder(RECESS, [x + k * width, r, z], r + .001, .006, X, 40, true);
    }
    b.pivot = [0, 0, 0, 0];
  }
}

export { Shell, sides, X, Y, Z, series, mix, blend, plate, wheels,
  PAINT, GLASS, TRIM, ALLOY, HEAD, TAIL, AMBER, WHITE, CABIN, PLATE, RECESS, LENS, TIRE, SATIN,
  REFLECTOR, BRAKE, BADGE, SIGN, DRIVER, SENSOR, SHADED, RIM, HAUL, SERVICE, SPORT, TOUR,
  TRANSIT, MARKER, FLEET, ACCENT, AD, STANCHION, DISC, BRUSH };
