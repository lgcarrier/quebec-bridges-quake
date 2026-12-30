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

function plate(b, z, y) {
  b.box(TRIM, [0, y, z], .398, .186, .025);
  b.patch(PLATE, [-.077, .077].map(dy => [-.166, .166].map(x => [x, y + dy, z + .014])), Z);
}

// Each section goes from the inboard bead outwards. Reuse the first
// meridian at the join so its normal is continuous as the wheel rolls.
function wheelSurface(b, mat, center, side, width, segments, section) {
  const [x,r,z]=center;
  for (const [row,[offset,radius]] of section.entries()) {
    const base=b.m.length;
    for(let j=0;j<segments;j++){
      const a=j*2*Math.PI/segments;
      b.point(x+offset*width*side,r+radius*r*Math.cos(a),z+radius*r*Math.sin(a),mat);
      if(!row)continue;
      const c=base+j,d=base+(j+1)%segments,a0=c-segments,a1=d-segments;
      if(side>0)b.i.push(a0,a1,c,a1,d,c);
      else b.i.push(a0,c,a1,a1,c,d);
    }
  }
}

export function wheelTrack(W,r,hero,heavy) {
  return hero ? .8 : heavy ? W-.185 : W-r*.69*.56;
}

function wheels(b, axles, W, r, near, hero, heavy = false) {
  const width=heavy ? .336 : r*.69,track=wheelTrack(W,r,hero,heavy);
  const n=hero?56:heavy?32:28;
  for(const side of sides)for(const [index,z] of axles.entries()){
    const x=side*track,f=x+side*width*.5,center=[x,r,z];
    b.pivot=[...center,index?2:1];
    // The inboard end of each half shaft stays inside the chassis even
    // when a front wheel turns at full lock and the suspension extends.
    if(!heavy){
      const span=hero && !index ? .546 : .343;
      b.cylinder(RECESS,[x-side*span*.5,r,z],.046,span,X,near?12:8);
      if(near)b.cylinder(TRIM,[x-side*width*.502,r,z],.087,.09,X,12);
    }else if(index){
      b.cylinder(TIRE,[x-side*.332,r,z],r,.282,X,near?28:16);
      b.cylinder(RECESS,[x-side*.176,r,z],r*.54,.067,X,12);
    }
    if(!near){
      b.cylinder(TIRE,center,r,width,X,16);
      b.cylinder(SATIN,[f,r,z],r*.62,.018,X,12);
      b.cylinder(TRIM,[f+side*.01,r,z],r*.4,.01,X,10);
    }else{
      const lathe=(mat,section)=>wheelSurface(b,mat,center,side,width,n,section);
      // Closed inner sidewall and barrel. The bearing and disc are set
      // back from the cast spokes instead of flush with their front faces.
      b.cylinder(RECESS,[x-side*width*.065,r,z],r*.637,width*.756,X,n);
      const crown=hero?
        [-.235,-.076,.076,.235].flatMap(k=>[[k-.014,1],[k-.008,.982],[k+.008,.982],[k+.014,1]]):[];
      lathe(TIRE,[[-.437,.621],[-.486,.726],[-.5,.827],[-.449,.945],[-.34,.994],[-.306,1],
        ...crown,[.306,1],[.34,.994],[.449,.945],[.5,.827],[.498,.746],[.465,.632]]);
      lathe(TRIM,[[.485,.876],[.498,.86],[.499,.847],[.495,.841]]);
      lathe(RIM,[[.468,.663],[.506,.641],[.511,.617],[.485,.59],[.296,.574]]);
      if(heavy){
        // Ten-hole steel centre and projecting axle cap, inside the fairing.
        b.cylinder(SATIN,[f-side*.032,r,z],r*.591,.034,X,24);
        b.cylinder(ALLOY,[f-side*.003,r,z],r*.294,.067,X,20);
        b.cylinder(SATIN,[f+side*.024,r,z],r*.197,index ? .055 : .036,X,16);
        b.cylinder(RECESS,[f+side*(index ? .053 : .044),r,z],.061,.006,X,14);
        for(let j=0;j<10;j++){
          const a=j*Math.PI/5;
          b.cylinder(RECESS,[f-side*.014,r+r*.459*Math.cos(a),z+r*.459*Math.sin(a)],.039,.007,X,8);
          b.cylinder(ALLOY,[f+side*.034,r+r*.244*Math.cos(a),z+r*.244*Math.sin(a)],.015,.024,X,6);
        }
      }else{
        const point=(radius,angle,depth)=>[f-side*depth,r+Math.cos(angle)*radius*r,z+Math.sin(angle)*radius*r];
        const spokes=hero?7:r>.36?6:5, lugs=r>.36?6:5;
        const disc=width*.177;
        b.cylinder(DISC,point(0,0,disc),.477*r,.013,X,hero?40:24);
        b.cylinder(BRUSH,point(0,0,disc-.005),.249*r,.014,X,20);
        b.cylinder(SATIN,point(0,0,.015),.181*r,.060,X,20);
        b.cylinder(TRIM,point(0,0,-.016),.100*r,.005,X,16);
        if(hero){
          lathe(TRIM,[[.496,.763],[.506,.748],[.503,.741],[.494,.739]]);
          // Vent perforations and two concentric wear tracks on the rotor.
          for(const rad of [.286,.452])lathe(BRUSH,[[.349,rad+.007],[.349,rad-.007]]);
          for(let j=0;j<28;j++){
            const a=j*Math.PI/14;
            b.patch(RECESS,[.375,.417].map(rad=>sides.map(s=>point(rad,a+s*.013+(rad-.375),disc-.007))),[side,0,0]);
          }
        }
        for(let j=0;j<spokes;j++){
          const a=j*2*Math.PI/spokes;
          const kink=hero ? .122 : r>.385 ? -.09 : .037;
          for(const s of sides){
            const branch=(rad,angle,w,d)=>[
              point(rad,angle-w,d+.019),point(rad,angle-w,d+.003),
              point(rad,angle-w*.73,d),point(rad,angle+w*.73,d),
              point(rad,angle+w,d+.003),point(rad,angle+w,d+.019)];
            const rails=[branch(.152,a+s*.096,.118,.004),branch(.28,a+s*.092,.093,-.002),
              branch(.51,a+kink+s*.15,.073,.003),branch(.605,a+kink+s*.165,.054,.01)];
            b.patch(s<0?SATIN:RIM,rails.map(v=>v.slice(1,5)),[side,0,0]);
            // Separate side returns leave a crisp edge along each polished face.
            for(const k of [-1,1]){
              const q=a+k*.1;
              b.patch(BRUSH,rails.map(v=>k<0?v.slice(0,2):v.slice(-2)),[0,-k*Math.sin(q),k*Math.cos(q)]);
            }
          }
        }
        for(let j=0;j<lugs;j++){
          const a=j*2*Math.PI/lugs;
          b.cylinder(RECESS,point(.136,a,-.015),.011,.005,X,8);
          b.cylinder(ALLOY,point(.136,a,-.018),.006,.008,X,6);
        }
      }
    }
    b.pivot=[0,0,0,0];
  }
}

export { Shell, sides, X, Y, Z, series, mix, blend, plate, wheels,
  PAINT, GLASS, TRIM, ALLOY, HEAD, TAIL, AMBER, WHITE, CABIN, PLATE, RECESS, LENS, TIRE, SATIN,
  REFLECTOR, BRAKE, BADGE, SIGN, DRIVER, SENSOR, SHADED, RIM, HAUL, SERVICE, SPORT, TOUR,
  TRANSIT, MARKER, FLEET, ACCENT, AD, STANCHION, DISC, BRUSH };
