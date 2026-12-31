// Distant silhouettes and waterside landmarks in the straightened corridor.
// Heights are in metres. Sites are moved clear of the playable approaches.
import * as T from 'three';
import { forms, luminous } from './concreteForms.js';

const white=0xe8e7e2, snow=0xf2f5f9, red=0x9e3024, zinc=0x939da3, dark=0x374550;
const glass=[.19,.31,.37], brick=[.42,.22,.13], stone=[.65,.66,.63];
const glow=[4,2.62,1.24], ruby=[9,.084,.02];
const pair=[-1,1];

export function landmarks(group,spec,hf,blocks,reserve,skyline) {
  const {id,half}=spec;
  const kit=forms(), lights=forms();
  const {beam,rod}=kit;
  function house(x,s,w,d,h,style,color,base=hf.sample(x,s),bottom=0) {
    reserve(x,s,w+4,d+4);
    blocks.push({pts:[[x-w/2,s-d/2],[x+w/2,s-d/2],[x+w/2,s+d/2],[x-w/2,s+d/2]],
      style,color,h,base,bottom,detail:false});
  }
  function mast(x,s,y,top) {
    rod([x,y,s],[x,top,s],.97,zinc,6,.19);
    lights.beam(x,top+.3,s,.85,.65,.85,ruby);
  }
  // A common set of downtown footprints, rotated into the view of each
  // crossing. Bring the cluster in at the same scale as the river and
  // preserve the distinct outlines of the towers, including Place Ville Marie.
  if(skyline) {
    const [u,v,az]=id==='jc'?[-1750,1580,1.39]:id==='ch'?[1750,2500,1.46]:[1170,1900,2.02];
    const c=Math.cos(az),s=Math.sin(az);
    for(const record of skyline) {
      const pts=[], h=record[0]/10;
      let x=0,z=0;
      for(let i=1;i<record.length;i+=2) {
        const e=record[i]*.175,n=record[i+1]*.175;
        const a=u+e*c+n*s,b=v+n*c-e*s;
        x+=a;z+=b;pts.push([a,b]);
      }
      x/=pts.length; z/=pts.length;
      const base=Math.max(1,hf.sample(x,z));
      if(h<44&&base<3)continue;
      const style=h>80?(Math.abs(x)%4<1?'office':'glass'):'residential';
      const color=Math.abs(x)%5<2?stone:Math.abs(z)%4<2?glass:[.39,.40,.43];
      blocks.push({pts,base,h,style,color});
      if(h>126) {
        const top=pts.map(([a,b])=>[x+(a-x)*.72,z+(b-z)*.72]);
        blocks.push({pts:top,base,h:h+7,style:'metal',color:stone,bottom:h});
        if (h>158)mast(x,z,base+h+6,base+h+17+Math.abs(x)%11);
      }
    }
  }
  if(id==='jc') {
    // The Biosphère is an open lattice, not an opaque dome.
    const x=-246,s=-168;
    reserve(x,s,90,90);
    house(x,s,30,23,22,'glass',glass,8);
    house(x-7,s+6,15,27,26,'metal',stone,8);
    const sphere=new T.IcosahedronGeometry(38,4);
    const wire=new T.WireframeGeometry(sphere);
    const vertices=wire.getAttribute('position');
    const p=i=>[x+vertices.getX(i),31+vertices.getY(i),s+vertices.getZ(i)];
    for(let i=0;i<vertices.count;i+=2) {
      const a=p(i),b=p(i+1);
      if(Math.max(a[1],b[1])>7)rod(a,b,.21,white,4,.21,false);
    }
    sphere.dispose(); wire.dispose();
    // La Ronde's coaster rises above a winter tree line on the other side.
    reserve(258,-175,368,89);
    const curve=new T.CatmullRomCurve3([
      [92,11,-181],[147,39,-180],[197,60,-179],[250,13,-178],[325,43,-166],
      [388,15,-158],[416,34,-143],[427,23,-137],[392,12,-141],[314,27,-155],
      [220,12,-148],[166,23,-152],[94,10,-157],
    ].map(p=>new T.Vector3(...p)),true);
    const spine=curve.getSpacedPoints(125);
    for(let i=1;i<spine.length;i++) {
      const a=spine[i-1],b=spine[i];
      rod(a.toArray(),b.toArray(),.67,red,5,.67,false);
      rod([a.x,a.y+1.2,a.z],[b.x,b.y+1.2,b.z],.27,0xdbaa5d,5,.27,false);
      if(i%2===0)for(const k of pair)rod([a.x,6,a.z+k*7],a.toArray(),.49,0x365677,6);
    }
    // Old Port industrial frontage and paired rooftop stacks.
    for(const [u,v,w,d,h] of [[-237,584,113,31,29],[-196,614,39,26,37],[-365,584,95,42,22]])
      house(u,v,w,d,h,'brick',brick,8);
    for(const u of [-230,-211]){
      rod([u,32,584],[u,75,584],3.45,0x833e2a,14,2.35);
      for(const z of [67,72])rod([u,z,584],[u,z+1,584],2.62,white,14);
      lights.beam(u,75,584,.61,.6,.61,ruby);
    }
  }
  if(id==='ch') {
    // Vertical bands, recessed mechanical floors and projecting balconies
    // distinguish the Île des Sœurs towers from the skyline behind them.
    for(const [x,s,h,kind] of [[-139,566,86,1],[-191,552,73,0],[-330,705,97,2],
      [129,707,68,2],[212,559,88,1],[312,706,107,0],[356,668,54,1],[274,-688,46,0],[-183,-573,32,2]]) {
      const b=hf.sample(x,s)-1;
      const w=[29,34,25][kind],d=[27,23,34][kind];
      house(x,s,w+11,d+7,10,'office',stone,b);
      if(kind===2) {
        house(x-3,s,22,d,h-11,'glass',glass,b,10);
        house(x+6,s+2,11,d-10,h,'residential',stone,b,10);
        for(let k=-9;k<10;k+=6)beam(x+k,b+h*.47,s-d*.5,.72,h*.86,.7,white);
      } else {
        house(x,s,w,d,h,kind?'glass':'residential',kind?glass:stone,b,10);
        house(x+8,s-11,16,11,h+(kind?0:5),'glass',glass,b,10);
        for(let y=12;y<h-2;y+=kind?12:6.2)beam(x,b+y,s,w+1.7,.42,d+1.32,white);
      }
      house(x-2,s+1,12,14,h+3,'metal',stone,b,h-3);
      lights.beam(x,b+h+3,s,.48,.66,.48,ruby);
    }
    for(let x=-917;x<920;x+=48) {
      if(Math.abs(x)<45)continue;
      beam(x,3.62,-60,48,.28,5.6,0x464748);
      railLamp(x,3.55,-57);
    }
  }
  function railLamp(x,y,s) {
    beam(x,y+4.2,s,.19,8.6,.19,zinc);
    lights.beam(x,y+8.47,s,.75,.46,.66,glow);
  }
  if(id==='vi') {
    // The grain terminals, a port control tower, and lock guide walls
    // flank the Victoria industrial approaches.
    reserve(204,551,167,52);
    for(let i=0;i<12;i++) for(let j=0;j<3;j++){
      const x=138+i*10,s=544+j*10;
      rod([x,0,s],[x,38,s],4.96,0xb7ab92,12);
      rod([x,38,s],[x,38.43,s],5,snow,12);
    }
    house(193,554,121,13,43,'industrial',stone,2,35);
    house(269,552,20,32,54,'concrete',stone,1);
    mast(264,554,55,68);
    for(const d of [0,80]) {
      const s=-457+d;
      beam(155,0,s,459,5,7,0x96948b);
      beam(155,2.62,s,459,.34,7,snow);
      for(let x=-48;x<380;x+=32) {
        if(Math.abs(x)<29)continue;
        beam(x,2.85,s,.8,.43,.86,0x2d3334);
        if(x%64===16)railLamp(x,2.65,s);
      }
    }
    house(95,-457,22,6,11,'office',stone,2.7);
    beam(95,13.77,-457,25,.77,8,snow);
    // A freight yard below the approaches. Car blocks have staggered
    // lengths, end frames and shadow gaps above the track ballast.
    reserve(-186,687,216,126);
    beam(-186,2.13,687,213,.31,105,0x838384);
    for(let i=0;i<5;i++){
      const s=651+i*14;
      for(const k of pair)beam(-194,2.39,s+k*.72,194,.21,.15,0x675549);
      for(let j=0;j<8;j++) {
        const u=-270+j*20+(i%2)*6;
        if((j*13+i)%7===2)continue;
        const tone=[0xa34230,0x2e4d5c,0x735446,0x345a49,0xb5b1a8][(j*13+i)%5];
        beam(u,2.9,s,19.55,.85,3.2,0x2b2f37);
        beam(u,4.76,s,18.83,3.15,3.17,tone);
        beam(u,6.37,s,18.85,.15,3.25,snow);
        for(const v of pair)beam(u+v*9.04,4.75,s,.17,3.19,3.3,zinc);
      }
      railLamp(-93,2.1,s);
    }
    house(-185,755,116,25,15,'industrial',stone,2);
    house(-105,757,32,22,9,'brick',brick,2);
    // A stepped waterfront silhouette on the Cité du Havre.
    reserve(474,561,155,70);
    for(let i=0;i<22;i++)for(let k=0;k<3+Math.round(7*Math.sin(i*.35)**2);k++){
      const u=401+i*7,v=549+((k*7+i*5)%5)*4,b=1+k*3.4;
      house(u,v,6.83,12,3.4,k%3===1?'glass':'residential',stone,b,.07);
    }
  }
  if(id==='hm') {
    // Separate Saint-Laurent rail crossing upstream. The through trusses
    // sit on broad cutwaters, with a raised lift bay above the Seaway.
    const x=-440;
    reserve(x,0,32,1670);
    for(let i=0;i<13;i++) {
      const s=-520+i*80, high=i===2;
      beam(x,7,s,14,26,10,0x998978);
      beam(x,20,s,16,1.63,11,0xb3aca4);
      const y=high?49:22;
      beam(x,y,s+40,10,3,80,0x554842);
      for(let k=0;k<40;k++)beam(x,y+1.6,s+k*2,6,.25,.42,0x796858);
      for(const k of [-3,-1,1,3])beam(x+k*.72,y+1.78,s+40,.17,.17,80,0x948677);
      for(const side of pair) {
        const u=x+side*5;
        beam(u,y+11,s+40,.78,1.12,80,dark);
        for(let j=0;j<8;j++)rod([u,y+11*(j%2),s+j*10],[u,y+11*(1-j%2),s+j*10+10],.5,dark,4);
        if(high)for(const v of [s,s+80]){
          beam(u,43,v,2,44,3,dark);
          beam(x,64.5,v,14,4,8,white);
          lights.beam(u,67,v,.68,.7,.68,ruby);
        }
      }
    }
    beam(x,7,520,14,28,10,0x998978);
    for(const dir of pair) {
      beam(x,17.5,dir*610,10,8,180,0x584b40);
      beam(x,21.2,dir*610,8.9,.64,180,0x8f8172);
      for(const k of pair)beam(x+k*.72,21.6,dir*610,.17,.17,180,0xbbafa1);
      for(const d of [538,590,649,692]) beam(x,9,dir*d,11,14,5,0x8d8374);
    }
    for(const [u,v] of [[-119,-667],[-162,675]]) {
      reserve(u,v,36,27);
      house(u,v,25,20,9,'brick',brick);
      house(u+4,v,7,8,18,'concrete',stone);
      rod([u+4,hf.sample(u,v)+18,v],[u+4,hf.sample(u,v)+31,v],5,dark,4,.24);
    }
  }
  if(id==='lt') {
    // Parc Laviolette ball diamond, floodlights and forest. The other
    // shore is lower, with snow over open agricultural parcels.
    const x=-158,s=688,b=hf.sample(x,s)+.3;
    reserve(x,s,119,114);
    beam(x,b,s,105,.39,94,0xc4cfcb);
    for(const k of pair) {
      rod([x,b+.35,s-34],[x+47*k,b+.35,s+13],.32,white,5);
      rod([x,b+.35,s-34],[x+k*18,b+.35,s-16],2.18,0xb4a89a,5);
      rod([x+k*18,b+.35,s-16],[x,b+.35,s+2],2.18,0xb4a89a,5);
      beam(x+k*29,b+1.6,s-23,16,2.6,5,0x3b5358);
      beam(x+k*29,b+3.01,s-23,16.8,.27,5.5,snow);
      for(let j=0;j<4;j++)beam(x+k*28,b+.52+j*.45,s-28-j*1.32,26,.34,1.17,0x899495);
    }
    for(let i=-5;i<5;i++) {
      const p=j=>[x+61*Math.sin(j*.157),b+2.16,s-34+61*Math.cos(j*.157)];
      rod(p(i),p(i+1),.15,0x477957,5);
      rod(p(i),[p(i)[0],b,p(i)[2]],.14,0x477957,5);
    }
    for(const k of pair) {
      beam(x+50*k,b+1.1,s,.22,2,90,0x688778);
      beam(x,b+1.1,s+45*k,100,2,.24,0x688778);
      for(const j of pair) {
        const u=x+47*k,v=s+40*j;
        beam(u,b+12.5,v,.42,25,.41,zinc);
        beam(u,b+25,v,5.3,2.7,.4,dark);
        for (let q=-2;q<=2;q++) lights.beam(u+q,b+25,v-.3,.58,1.74,.42,[2.6,2.85,2.93]);
      }
    }
    house(x-68,s+20,19,38,8,'industrial',stone);
    for(const [u,v] of [[133,-557],[-254,-696],[-137,-795],[243,-1015]]) {
      const y=hf.sample(u,v);
      reserve(u,v,62,48);house(u,v,35,18,8,'industrial',brick);
      for(const k of pair){
        rod([u+24,y-1,v+k*5],[u+24,y+22,v+k*5],4.6,white,12);
        rod([u+24,y+22,v+k*5],[u+24,y+25,v+k*5],4.7,red,12,.6);
      }
    }
    for(let j=0;j<19;j++) {
      const u=486+j*53, v=1195+307*Math.sin(j*.8);
      if(hf.sample(u,v)<1)continue;
      house(u,v,36,29,18+34*Math.sin(j*.71)**2,'residential',stone);
    }
  }
  if (id==='cf') {
    // Two different beacons, a landward nature pavilion and the outbound
    // toll fan. All toll booths remain outside the two-way road.
    function lighthouse(x,s,h,n) {
      reserve(x,s,19,17);
      const b=hf.sample(x,s)-.16;
      const ring=(lo,hi,r,color,r2=r)=>rod([x,b+lo*h,s],[x,b+hi*h,s],r,color,n,r2);
      ring(0,.75,h*.22,white,h*.137);
      ring(.66,.69,h*.152,red);
      ring(.75,.81,h*.202,red);
      ring(.81,.94,h*.117,0x30475d);
      ring(.94,1,h*.14,red,.1);
      for(let j=0;j<n;j++){
        const a=2*Math.PI*j/n;
        beam(x+h*.178*Math.cos(a),b+h*.83,s+h*.178*Math.sin(a),.1,.83,.1,red);
      }
      for(const k of pair)beam(x,b+h*.33,s+k*h*.175,1.05,1.55,.12,dark);
      beam(x,b+1.13,s+h*.197,1.5,2.43,.21,red);
    }
    lighthouse(129,-half-24,15.5,8); lighthouse(104,half+14,9.6,4);
    for(const [x,d,w] of [[154,-43,37],[219,-69,45],[-125,134,56],[-166,191,39]]) {
      const s=Math.sign(d)*half+d, b=hf.sample(x,s);
      house(x,s,w,18,6.3,'office',stone,b);
      for(const k of pair)kit.face([[x-w/2,b+6.3,s+k*10],[x+w/2,b+6.3,s+k*10],
        [x+w/2,b+10,s],[x-w/2,b+10,s]],red);
    }
    const s=half+282,b=spec.height(s);
    reserve(-30,s,70,271);
    beam(-25,b-1.04,s,50,2,94,0x515861);
    for(const k of pair) {
      const a=s+k*47,z=s+k*144,f=spec.height(z);
      kit.face([[-50,b-.04,a],[0,b-.04,a],[0,f-.04,z],[-8,f-.04,z]],0x585e62);
      kit.face([[-50,b-.04,a],[-8,f-.04,z],[-10,1.7,z],[-53,1.7,a]],0x959f9b);
      for(let i=1;i<8;i++) {
        rod([-i*5.78,b+.053,a],[-i*.88,f+.053,z],.102,white,4);
        beam(-i*5.78,b+.036,s+k*27,.19,.08,38,white);
      }
      for(let i=1;i<5;i++)railLamp(-50+i*9,b,s+k*(42+i*19));
    }
    for(const [x,d] of [[-116,177],[114,-80]]) {
      const v=Math.sign(d)*half+d,h=hf.sample(x,v);
      reserve(x,v,71,47);
      beam(x,h-.47,v,64,1.12,31,0x737b84);
      for(let i=0;i<20;i++){
        const u=x-29+i*3;
        beam(u,h+.15,v-8,.14,.09,7,white);
        if(i%3===1||i%7===2)continue;
        beam(u+1.5,h+.65,v-8,1.9,.92,4.51,i%2?0x404852:0xbdbeaf);
        beam(u+1.5,h+1.28,v-7.8,1.76,.63,2.5,0x334653);
        beam(u+1.5,h+1.62,v-7.8,1.86,.14,2.57,0xe5eae4);
      }
      railLamp(x-28,h,v+12);
      railLamp(x+28,h,v+12);
    }
    for(let i=0;i<8;i++){
      const u=-4.8-i*5.78;
      beam(u,b+.17,s,1.34,.39,13,0xd4be61);
      beam(u,b+1.89,s,1.25,3.68,3.25,white);
      beam(u,b+2.29,s,1.36,1.37,3.35,dark);
      beam(u,b+4.19,s,.48,4,.47,zinc);
      lights.beam(u+2.17,b+5.33,s-6.6,.67,.47,.32,i%3===2?ruby:[.03,5,1.2]);
    }
    beam(-24,b+6.12,s,47,1.3,13,0x336975); beam(-24,b+6.9,s,47,.37,13,snow);
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.08,side:T.DoubleSide});
  kit.finish(group,spec.name+' · repères des rives',material);
  lights.finish(group,spec.name+' · balises et feux',luminous());
}
