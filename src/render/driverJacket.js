import * as THREE from 'three';
import { group, mesh, box, batch } from './trim.js';

const { sin, cos, PI, abs } = Math;
const { smoothstep } = THREE.MathUtils;
const ridge = x => Math.exp(-x*x);

// Horizontal distance round the coat at a given height, in mm. The sash
// runs from the driver's left shoulder around the opposite hip. Allow for
// its slope so the webbing keeps its width as it turns around the body.
function sash(y) {
  const d = 1010-y;
  return .83*d + .000009*d**3;
}
const span = y => Math.hypot(1, .83 + .000027*(1010-y)**2);

// Both the fastenings and the webbing ride on this surface. Pull the
// wrinkles flat under the belt and let them gather beside the zipper.
function shell(s,y,lift=0) {
  const a=s/195, x=sin(a), z=cos(a);
  const edge=abs(s-sash(y))/span(y);
  const shoulder=Math.sqrt(Math.max(0,1-(Math.max(0,y-1160)/95)**2));
  const chest=smoothstep(y,887,1100);
  const width=(180+36*chest+7*ridge((y-824)/36))*shoulder;
  const centre=223+(y-840)*.104;
  const front=87+20*chest+25*smoothstep(y,1090,1210);
  const lap=(y-886-22*sin(4*a+.32)-38*x*x)/15;
  const tuck=(y-951+39*sin(3*a-.24))/17;
  const crease=(y-1090-67*x-40*x*x)/19;
  const neck=(y-1204+48*x*x+19*sin(6*a))/10;
  const dart=(abs(s)-45-(1200-y)*.44)/10;
  const loose=.25+.75*smoothstep(abs(s),8,64);
  const relief=loose*(7*ridge(lap+1.24)-9*ridge(lap)+5*ridge(tuck-.9)
    -7*ridge(tuck)-4*ridge(crease)+2.7*ridge(crease+1.15)
    -4.7*ridge(neck)+3.1*ridge(neck+1.22)-3.6*ridge(dart)*ridge((y-1150)/58)
    +1.4*sin(8*a+y*.032)+.95*cos(15*a-y*.018));
  const fold=(relief*smoothstep(edge,17,58)-3*ridge(edge/29))*smoothstep(1255-y,0,15);
  const depth=(centre-front)*shoulder;
  const shade=(1+.035*fold)*(.46+.54*smoothstep(edge,20,31))
    *(.55+.45*smoothstep(y,773,847))*(.70+.30*Math.max(0,z));
  return [(width+fold+lift)*x, y, centre-(depth*(1+.28*x*x)+fold+lift)*z, shade];
}

export function driverJacket(parent,m) {
  const coat=group(parent,-.38);
  coat.name='Driver jacket';
  const hardware=group(coat);
  const p=[], rgb=[], uv=[], indices=[], color=new THREE.Color();
  // All cloth panels share one indexed mesh. The jacket uses the same
  // fine diagonal weave and pine green as the body of each sleeve.
  function panel(cols,rows,cut) {
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++) {
      const [s,y,h,tint,light=1,strap=false]=cut(j/cols,i/rows,j,i);
      const [x,,z,shade]=shell(s,y,h);
      const k=p.length/3;
      p.push(x*.001,y*.001,z*.001);
      color.setHex(tint).multiplyScalar(light*(strap ? 1 : shade)).toArray(rgb,3*k);
      if(strap) uv.push((s-sash(y))/span(y)/54,y/64);
      else uv.push(s/216,y/216);
      if(i && j) indices.push(k-cols-2,k-1,k-cols-1, k-cols-1,k-1,k);
    }
  }
  // Spend more rings on the front than behind the seat.
  panel(88,82,(u,v)=>{
    const a=(u-.5)*2;
    const s=195*PI*(.68*a+.32*a**7), y=769+486*v;
    const shadow=.37+.63*smoothstep(abs(s),18,28);
    return [s,y,0,0x394742,shadow];
  });

  // The rolled edges of the storm flaps sit proud of the recessed tape.
  panel(4,84,(u,v)=>[(u-.5)*27,784+442*v,1.2,0x14181a]);
  const facing=[[5,.1,.28],[6,3.6,.76],[8,5.3,1],[11,5.5,1],
    [12,5,.68],[13,5.6,1],[20,4.9,.96],[22,3.3,.86],[23,-1,.34]];
  for(const side of [-1,1]) {
    panel(facing.length-1,84,(u,v,j)=>{
      const [s,h,light]=facing[side>0?j:facing.length-1-j];
      return [s*side,782+444*v,h,0x41514a,light];
    });
  }
  // Short stand collar. Roll the top of the placket under a knit lining.
  const collar=[[1221,-1,.28],[1223,5,.76],[1225,8,1],[1227,9,1],
    [1230,8,.95],[1232,6.8,.64],[1233,6.9,.8],[1236,5,.65],[1244,3,.55],[1250,-1,.23]];
  panel(112,collar.length-1,(u,v,j,i)=>{
    const [y,h,light]=collar[i];
    const s=(u-.5)*348, turn=smoothstep(174-abs(s),0,54);
    const rib=i>4 ? (j%2 ? .69 : 1.15) : 1;
    return [s,y-11*sin(s/100)**2,turn*(h+1)-1,i>4 ? 0x383b40 : 0x42524a,light*rib];
  });
  function fitting(material,s,y,h,w,l,t,r=0) {
    const [x,,z]=shell(s,y,h);
    const tilt=Math.atan2(shell(s,y+1,h)[2]-shell(s,y-1,h)[2],2);
    box(hardware,material,w*.001,l*.001,t*.001,x*.001,y*.001,z*.001,r*.001,tilt,-s/260);
  }
  // Alternating teeth, slider and a short leather pull.
  for(let n=0;n<198;n++)
    fitting(m.darkMetal,n%2 ? -1.5 : 1.5,788+n*2.15,2.4,4.1,1.85,2.1);
  fitting(m.copper,0,1215,4.2,10,14,6,2);
  fitting(m.darkMetal,0,1205,9,5,18,3,1);
  panel(8,12,(u,v)=>{
    const edge=sin(PI*u);
    return [(u-.5)*9,1166+34*v-2*edge*(1-v),7.8+edge+.7*v,0xa0643c,.61+.39*edge];
  });
  for(const side of [-1,1]) {
    for(let i=0;i<7;i++) fitting(m.hemp,side*3,1168+4*i,8.5+.1*i,.56,2.7,.55);
    for(let i=0;i<32;i++) fitting(m.hemp,side*15,1058+5*i,5.55,.43,3,.33);
  }

  // Angled chest pocket with a turned welt and double topstitching.
  const welt=[[-11,-1,.4],[-9,3,.97],[-7,3,.56],[-6,3.2,.9],
    [-4,2.8,.8],[-3,.7,.24],[3,.7,.24],[4,3,.84],
    [6,3,.56],[7,3.2,.95],[10,3,.95],[12,-1,.36]];
  panel(welt.length-1,34,(u,v,j)=>{
    const [s,h,light]=welt[j];
    return [82+21*v+s,1024+120*v,h*smoothstep(v,0,.04)*smoothstep(1-v,0,.05),0x38463f,light];
  });
  fitting(m.copper,103,1140,3.5,7,10,5,1);
  fitting(m.darkMetal,101,1130,5,5,17,3,1);

  // Thick woven selvedges, four lengthwise ribs and a soft contact
  // shadow on the coat, including where the belt bridges the metal zip.
  panel(24,80,(u,v,j)=>{
    const y=770+456*v, s=sash(y)+(u-.5)*48*span(y);
    const rim=2*Math.min(j,24-j);
    const h=3.1+5.8*ridge(s/34)+.44*cos(8*PI*u)+.7*ridge((rim-2)/1.35);
    const turn=smoothstep(rim,0,1)*smoothstep(v,0,.025)*smoothstep(1-v,0,.022);
    return [s,y,turn*(h+2)-2,0x22252b,turn*(1+.18*cos(8*PI*u)+.3*ridge((rim-2)/1.35)),true];
  });
  batch(hardware);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const twill=new THREE.MeshStandardMaterial({vertexColors:true,bumpMap:m.cloth.bumpMap,
    bumpScale:.00022,roughness:.74,envMapIntensity:.32});
  mesh(coat,twill,geo).receiveShadow=true;
  return coat;
}
