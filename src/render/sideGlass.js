import * as THREE from 'three';
import { SIDE } from './glazingFrame.js';

// In cabin space the front edge runs just inside the A pillar. The weather
// sheet uses one texel per millimetre in Z/Y, so runoff stays vertical even
// where the glass narrows sharply towards the roof.
const { sill, roof, post, front } = SIDE;
const width = Math.ceil((post-front(sill))*1000), height = Math.ceil((roof-sill)*1000), margin = 8;
const U = z => (z - front(sill)) * 1000;
const V = y => (roof - y) * 1000;

function weather(g, side) {
  let seed = side < 0 ? 4123 : 9067;
  const random = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
  const blot = (x,y,r,color) => {
    const mist = g.createRadialGradient(x,y,0,x,y,r);
    mist.addColorStop(0,color); mist.addColorStop(1,'#cce4ee00');
    g.fillStyle = mist;
    g.fillRect(x-r,y-r,2*r,2*r);
  };
  const tint = g.createLinearGradient(0,0,0,height);
  tint.addColorStop(0,'#7495a820');
  tint.addColorStop(.49,'#557f900e');
  tint.addColorStop(.83,'#71959d12');
  tint.addColorStop(1,'#aec7ce26');
  g.fillStyle = tint;
  g.fillRect(0,0,width,height);

  // Salt picked up from the road. Several beads share the same diagonal
  // streak, thinning out as the slipstream carries them towards the rear.
  for (let i=0;i<150;i++) {
    const x = 1200*random(), y = height-238*random()**2;
    const length = 8+325*random()**3, rise = length*(.06+.36*random());
    const deposit = .19+.81*random(), lift = .46+.47*deposit;
    if (length>19 && deposit>.51) {
      g.strokeStyle = '#eadcc60e';
      g.lineWidth = .42+.84*deposit;
      g.beginPath(); g.moveTo(x,y);
      g.quadraticCurveTo(x+.5*length,y-lift*rise,x+length,y-rise);
      g.stroke();
    }
    for (let j=0;j<16;j++) {
      const t = random(), scatter = (random()-.5)*(3.6+11*t), grain = random();
      if (grain>deposit*(1-.33*t)) continue;
      g.fillStyle = j%3 ? '#fff1d74b' : '#41362842';
      g.fillRect(x+length*t,y-rise*t*(2*lift*(1-t)+t)+scatter,.76+grain,.86);
    }
  }

  // A dark meniscus and a narrow sky highlight let a drop remain visible
  // against both the river and the low sun.
  function drop(x,y,r,stretch) {
    g.fillStyle = '#15213051';
    g.beginPath(); g.ellipse(x,y,r,r*stretch,0,0,Math.PI*2); g.fill();
    g.fillStyle = '#daedf64a';
    g.beginPath(); g.ellipse(x,y+.28*r,r*.86,r*stretch*.67,0,0,Math.PI*2); g.fill();
    g.fillStyle = '#fff9e7b5';
    g.beginPath(); g.arc(x+.29*r*side,y-.43*r*stretch,r*.34,0,Math.PI*2); g.fill();
  }
  for (let i=0;i<1950;i++) {
    const x = width*random(), y = height*random();
    if (random() < .53 && y>85 && y<380 && x>490) continue;
    const r = .37+1.48*random()**4;
    drop(x,y,r,1+.54*random());
  }
  g.lineCap='round';
  for (let i=0;i<68;i++) {
    const x = width*random(), y = 12+random()*538;
    const span = 9+152*random()**2, drift = 1+span*random()*.27;
    const r = .85+1.64*random();
    g.beginPath(); g.moveTo(x-drift,y-span);
    g.bezierCurveTo(x-drift+6,y-.58*span,x-4,y-.34*span,x,y);
    g.lineWidth = 1.62*r; g.strokeStyle = '#23374116'; g.stroke();
    g.lineWidth = .81*r; g.strokeStyle = '#e1f3fb24'; g.stroke();
    drop(x,y,r,1.5);
  }

  // Hoarfrost grows in patches from the *exposed* edge of each moulding.
  // Vary the depth of the roots along the gasket and leave gaps between fans.
  function ice(x,y,a,depth) {
    const size = depth*(.39+.74*random());
    blot(x,y,size*1.24,'#bddeed37');
    for (let j=0;j<5;j++) {
      const angle = a+1.92*(random()-.5);
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const length = size*(.32+random());
      const ox = x+12*random()-6, oy = y+12*random()-6;
      g.lineWidth = .54+.74*random();
      g.strokeStyle = j%2 ? '#e1f4ff6a' : '#c7e7fc57';
      g.beginPath(); g.moveTo(ox,oy); g.lineTo(ox+dx*length,oy+dy*length);
      for (let n=0;n<10;n++) {
        const t = .092*(n+random()), u = ox+dx*t*length, v = oy+dy*t*length;
        const branch = length*(.13+.31*random())*(1-t);
        for (let k=-1;k<=1;k+=2) {
          g.moveTo(u,v);
          g.lineTo(u+branch*(dx-dy*k),v+branch*(dy+dx*k));
        }
      }
      g.stroke();
    }
  }
  g.save();
  for (let i=0;i<600;i++) {
    const t = random(), y = t*height;
    const ripple = .63+.22*Math.sin(t*29)+.15*Math.sin(t*61+side);
    if (i<135) {
      g.globalAlpha = .54;
      ice(U(front(roof-y*.001))+53+41*random(),y,.37,18+45*ripple);
    } else if (i<330) {
      g.globalAlpha = .49+.17*Math.sin(t*39+side);
      ice(t*width,height-11-19*random(),-1.29,14+32*ripple);
    } else if (i<500) {
      g.globalAlpha = .46+.14*Math.sin(t*22);
      ice(t*width,16+33*random(),1.37,15+39*ripple);
    } else {
      const patch = .5+.31*Math.sin(17*t)+.19*Math.cos(38*t+side);
      g.globalAlpha = .13+.39*patch;
      ice(width-34-45*random(),y,Math.PI,13+35*ripple+10*patch);
    }
  }
  g.restore();

  // Projected mirror footprints from the driver's eye (-.38, 1.40, .15).
  // Feather the clear areas to accommodate head movement under acceleration.
  g.save();
  g.translate(U(side<0 ? -.514 : -.588), V(side<0 ? 1.26 : 1.246));
  g.rotate(-.13);
  g.scale(side<0 ? 219 : 159,115);
  const clear = g.createRadialGradient(0,0,0,0,0,1.15);
  clear.addColorStop(0,'#000000ed'); clear.addColorStop(.62,'#000000df');
  clear.addColorStop(1,'#00000000');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = clear; g.fillRect(-1.2,-1.2,2.4,2.4);
  g.restore();
}

export function sideGlass(root) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = 2*(height+2*margin);
  const g = canvas.getContext('2d');
  const pane = [], uv = [], triangles = [], seal = [], strip = [];
  for (const side of [-1,1]) {
    const offset = margin + (side>0 ? canvas.height/2 : 0);
    g.save(); g.translate(0,offset);
    g.beginPath(); g.rect(0,0,width,height); g.clip();
    weather(g,side);
    g.restore();
    const first = pane.length/3;
    for (let j=0;j<=12;j++) {
      const t = j/12, y = sill+(roof-sill)*t;
      const x = side*(.899-.086*t+.007*Math.sin(Math.PI*t));
      for (const z of [front(y),post]) {
        pane.push(x,y,z);
        uv.push(U(z)/width,1-(offset+V(y))/canvas.height);
      }
      if (!j) continue;
      const a = first+2*j-2;
      if (side>0) triangles.push(a,a+1,a+2,a+1,a+3,a+2);
      else triangles.push(a,a+2,a+1,a+1,a+2,a+3);
    }
    // Cross section of the inner rubber lip where the glass enters the door.
    const start = seal.length/3;
    for (const [x,y] of [[.879,1.152],[.884,1.158],[.891,1.159],[.895,1.165],[.9,1.162],[.909,1.136]]) {
      const i = seal.length/3;
      for (const z of [front(sill),post]) seal.push(x*side,y,z);
      if (i>start) strip.push(i-2,i-1,i,i-1,i+1,i);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pane,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(triangles);
  const glass = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    map, transparent:true, depthWrite:false, fog:false,
  }));
  glass.name='Side windows'; glass.renderOrder=29;
  const gasket = new THREE.BufferGeometry();
  gasket.setAttribute('position',new THREE.Float32BufferAttribute(seal,3));
  gasket.setIndex(strip); gasket.computeVertexNormals();
  const lip = new THREE.Mesh(gasket,new THREE.MeshStandardMaterial({
    color:0x171a1f, roughness:.66, side:THREE.DoubleSide,
  }));
  lip.name='Window belt seals';
  root.add(glass,lip);
}
