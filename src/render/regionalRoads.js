// Abutments, bearing shelves and the ground network beyond the playable
// panels. All offsets are relative to the exact sampled road or rail chord.
import * as T from 'three';
import { concrete, forms, luminous, metal } from './concreteForms.js';
import { approachTraffic } from './approachTraffic.js';

const snow=0xe5edf3, grey=0xa6a8ab, steel=0x717b86, paint=0xdde0df;
// Road profiles on the departure and arrival banks, in that order.
// [distance to underpass, lane count, lateral bend of the inland arterial,
//  entrance or exit path in (x, inland distance) pairs]. Paths start at
// the right-hand parapet opening. Only the Longueuil ramp forms a loop.
const profiles={
  jc:[[105,6,-164,[[30,228],[97,265],[168,237],[199,174],[230,124],[288,111],[352,111]]],
      [84,4,106,[[26,231],[61,310],[81,408],[92,521],[175,622],[332,635]]]],
  ch:[[105,6,161,[[51,254],[158,310],[302,333],[398,253],[451,137],[538,112]]],
      [84,4,98,[[34,254],[41,318],[82,423],[186,486],[342,468],[430,413]]]],
  vi:[[64,2,49,[[27,231],[48,269],[125,269],[189,227],[208,145],[208,64]]],
      [72,2,107,[[27,268],[86,329],[223,337],[309,396],[333,460]]]],
  hm:[[106,4,-170,[[49,242],[135,304],[287,368],[455,442]]],
      [79,4,79,[[34,254],[43,335],[66,406],[137,446],[310,466]]]],
  lt:[[95,2,-125,[[33,241],[104,293],[221,325],[341,309],[438,288]]],
      [82,4,157,[[32,245],[45,325],[53,411],[98,506],[194,554],[314,558]]]],
  cf:[[0,2,42,[[44,231],[100,247],[174,225],[190,185]]],
      [0,2,229,[[25,244],[42,289],[94,347],[160,357],[190,357]]]],
};
function sample(points, spacing=8) {
  const curve=new T.CatmullRomCurve3(points.map(([x,y,s])=>new T.Vector3(x,y,-s)));
  const count=Math.ceil(curve.getLength()/spacing);
  const list=curve.getSpacedPoints(count);
  return list.map((p,i)=>{
    const delta=list[Math.min(count,i+1)].clone().sub(list[Math.max(0,i-1)]);
    const r=new T.Vector3(-delta.z,0,delta.x).normalize();
    return {p,at:(x,y)=>new T.Vector3(p.x+x*r.x,p.y+y,p.z+x*r.z)};
  });
}
function ribbon(batch,path,x,y,x1,y1,tint,dash=false) {
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    const l=a.at(x,y),r=a.at(x1,y1),u=b.at(x,y),v=b.at(x1,y1);
    if(dash){u.lerp(l,.55);v.lerp(r,.55);}
    batch.face([l,r,v,u].map(p=>[p.x,p.y,-p.z]),tint);
  }
}

export function approaches(group,tex,spec,hf,streetY,reserve) {
  const {id,half,center,width,height}=spec;
  const traffic=[],clear=[];
  for(const dir of [-1,1]) {
    const road=forms(), stone=forms(), rail=forms(), lamps=forms();
    const [cross,lanes,bend,waypoints]=profiles[id][+(dir>0)];
    const end=dir>0?spec.max:-spec.min;
    const station=d=>dir*(half+d), y=d=>height(station(d));
    const point=(x,d,h=y(d))=>[x,h,station(d)];
    const slot=width/2+center;

    function column(x,d,w,h) {
      const s=station(d);
      stone.columnLift(s,[x,-2,2.2,2.5],[x,h-2.9,2,2.2],grey);
      stone.columnLift(s,[x,h-2.9,2.2,2.2],[x,h-1.74,w*.87,2.4],grey);
      stone.beam(x,h-1.73,s,w,.65,2.7,0xb7b4ac);
      for (const side of [-1,1]) rail.beam(x+w*.37*side,h-1.32,s,1,.48,1,0x36404b);
    }
    function lamp(p,x) {
      const v=p.at(x,0), sign=Math.sign(x), end=p.at(x-1.9*sign,9.85);
      rail.rod([v.x,v.y,-v.z],[v.x,v.y+9,-v.z],.137,steel,6,.073);
      rail.rod([v.x,v.y+8.89,-v.z],[end.x,end.y,-end.z],.077,steel,6);
      rail.beam(end.x,end.y,-end.z,.67,.18,.57,0x344749);
      lamps.beam(end.x,end.y-.105,-end.z,.63,.08,.55,[6.8,4.2,2.45]);
    }
    function edge(path,x) {
      const u=Math.sign(x);
      ribbon(stone,path,x,0,x,.84,grey);
      ribbon(stone,path,x-u*.44,.84,x-u*.44,0,0x888c89);
      ribbon(stone,path,x,.84,x-u*.44,.84,snow);
      ribbon(rail,path,x-u*.09,1.12,x-u*.24,1.12,steel);
      for(const {at} of path) {
        const p=at(x-u*.15,.96); rail.beam(p.x,p.y,-p.z,.08,.36,.08,steel);
      }
    }
    function fascia(path,w,deck=false) {
      ribbon(stone,path,-w,-1.16,w,-1.16,0x55535a);
      for(const x of [-w,w]) {
        ribbon(stone,path,x,-1.16,x,deck?-.01:0,grey);
        ribbon(rail,path,x,-1.22,x,-.99,0x516062);
        ribbon(stone,path,x*.87,-1.94,x*.87,-1.24,0x485759);
      }
    }
    function grade(path,w) {
      // Raise the roadbed across shallow water and grade the cut on hills.
      // The fill falls away outside the edge of the ploughed shoulder.
      for(const {p} of path) {
        const r=Math.ceil((w+23)/8),col=Math.round(512+p.x/8),row=Math.round(512+p.z/8);
        for(let j=row-r;j<=row+r;j++)for(let i=col-r;i<=col+r;i++) {
          const k=j*1025+i,dist=Math.hypot((i-512)*8-p.x,(j-512)*8-p.z);
          const weight=1-T.MathUtils.smoothstep(dist,w+5,w+22);
          if(weight>0)hf.h[k]=T.MathUtils.lerp(hf.h[k],p.y-.47,weight);
        }
      }
    }
    function pave(path,w,n,{raised=false,open=false,lit=true,cars=false,median=false}={}) {
      if (!raised)grade(path,w);
      clear.push({path,w});
      if (cars)traffic.push({path,width:2*w,lanes:n});
      for (const {p} of path)reserve(p.x,-p.z,2*w+16);
      ribbon(road,path,-w,0,w,0,0x626779);
      if (raised)fascia(path,w);
      for(const x of [-w,w]) {
        const u=Math.sign(x);
        ribbon(rail,path,x-u*.95,.045,x-u*.8,.045,paint);
        if(raised)edge(open?path.slice(u===-dir?9:0,-5):path,x);
        else {
          ribbon(rail,path,x,.09,x-u*.51,.05,snow);
          ribbon(stone,path,x,0,x+u*2.8,-2.5,0xb9bdb7);
        }
      }
      for(let k=1;k<n;k++) {
        const x=(k/n-.5)*(2*w-2);
        if (median&&k*2===n)ribbon(rail,path,x-.14,.043,x+.14,.043,0xefd17e);
        else ribbon(rail,path,x-.09,.043,x+.09,.043,paint,true);
      }
      if(lit)for(let i=4;i<path.length;i+=6) {
        const p=path[i].p;
        const d=Math.abs(p.z)-half;
        if(Math.abs(p.x)>48||d>396)lamp(path[i],(w-.15)*(i%12<6?1:-1));
      }
    }
    // Tie the fixed right-of-way to the static road beyond each portal.
    const setback=end-half;
    const street=streetY+.24;
    const ground=(x,d)=>Math.max(street,hf.sample(x,station(d))+.26);
    function arterial(x) {
      const points=[point(x,setback),point(x,setback+42)];
      for(let i=1;i<=(id==='cf' ? 57 : 41);i++) {
        const d=setback+42+i*24;
        const offset=bend*T.MathUtils.smoothstep(d,setback+42,874);
        const u=x+offset+(id==='cf'&&dir<0
          ? -48*T.MathUtils.smoothstep(d,1030,1550)
          : Math.sign(bend)*Math.max(0,d-915)*.18);
        const grade=T.MathUtils.smoothstep(d,481,1058);
        points.push(point(u,d,T.MathUtils.lerp(y(d),ground(u,d),grade)));
      }
      // Keep the longitudinal grade below 6% when the DEM hits a roof.
      for(let i=1;i<points.length;i++) {
        const h=points[i-1][1];
        points[i][1]=T.MathUtils.clamp(points[i][1],h-1.44,h+1.44);
      }
      return sample(points);
    }
    const platform=sample(Array.from({length:46},(_,i)=>point(center,i*(end-half)/45)));
    fascia(platform,width/2,true);
    const bearing=[3,38,135,174,218,264,307];
    for(const d of bearing) {
      if(width>20)for(const x of [-7,7]) column(x,d,13.6,y(d));
      else column(center,d,12.9,y(d));
    }
    stone.beam(center,y(304)*.5-.6,station(304),width+1.7,y(304)+.4,4,grey);
    const main=arterial(center);
    pave(main,width/2,spec.narrow?3:6,{lit:false,cars:!spec.narrow,median:!spec.narrow||id==='cf'});
    // Roadside luminaires in the distance remain visible above the crest.
    for(let i=2;i<main.length;i+=6)lamp(main[i],(width/2-.4)*dir);
    if (id==='hm'||id==='vi'||id==='jc') {
      const [x,w,n]=id==='vi'?[-15.3,2.9,1]:id==='hm'?[-14.8,5.2,2]:[-3.75,3.75,2];
      const path=sample(Array.from({length:46},(_,i)=>point(x,i*setback/45)));
      if(id==='jc')fascia(path,w,true);
      else pave(path,w,n,{raised:true});
      pave(arterial(x),w,n);
      for(const d of bearing)column(x,d,w*1.85,y(d));
    }
    if(id==='ch'||id==='vi'){
      const rem=id==='ch', start=rem?130:0, axis=rem?-25.75:-6.1;
      const path=sample(Array.from({length:100},(_,i)=>point(axis,start+i*8)));
      for(const {p} of path)reserve(p.x,-p.z,14);
      const w=5.25;
      ribbon(stone,path,-w,-.13,w,-.13,0x878381);
      fascia(path,w);
      for(const x of [-w,w])edge(path,x);
      for(const d of bearing) if(d>=start)column(axis,d,10,y(d));
      for(let d=355;d<start+799;d+=44)column(axis,d,10,y(d));
      for(const center of [-2.2,2.2]) {
        ribbon(rail,path,center-1.26,-.09,center+1.26,-.09,0x443d36);
        for(const offset of [-.7175,.7175]) {
          const x=center+offset, h=rem?.25:.03;
          ribbon(rail,path,x-.067,-.14,x-.067,h,0x746353);
          ribbon(rail,path,x-.067,h,x+.067,h,0xb0b1aa);
          if(rem)ribbon(rail,path,x+.067,h,x+.067,-.14,0x524c49);
        }
      }
      if(rem)for(let i=0;i<path.length-6;i+=6){
        const a=path[i],b=path[i+6];
        for(const x of [-4.7,4.7]) {
          const v=a.at(x,0); rail.beam(v.x,v.y+3.9,-v.z,.22,8.1,.22,steel);
          ribbon(rail,[a,b],x*.5,5.5,x*.5+.063,5.5,0x32393e);
        }
        rail.beam(axis,a.p.y+7.7,-a.p.z,10.1,.28,.22,steel);
      }
    }
    function localRoad(coords,n=2,lit=true) {
      const path=sample(coords.map(([x,d])=>point(x,d,ground(x,d))));
      pave(path,1.8*n+1.22,n,{lit,median:true,cars:true});
    }
    if(cross) {
      // The larger urban arterials double back into the existing road grid.
      const span=id==='ch'&&dir<0 ? 555 : 362;
      if(id==='vi' && dir<0) {
        // Lock service road bending around the approach in Saint-Lambert.
        localRoad([[-418,271],[-263,138],[-142,99],[-38,64],[25,64],
          [111,52],[208,64],[323,108],[367,217]],2,false);
      } else if(id==='hm' && dir<0) {
        // Routes 132 and 138 diverge on the Kahnawà:ke side.
        localRoad([[-480,410],[-323,238],[-260,134],[-150,88],[-63,93],
          [0,106],[122,132],[225,154],[345,155],[455,127],[552,136]],4);
      } else if(id==='lt' && dir<0) {
        // Low diagonal country road, between the 44 and 129 m bearings.
        localRoad([[-715,264],[-463,223],[-205,149],[-95,121],[0,95],
          [124,62],[267,53],[341,67],[438,99],[644,230]],2,false);
      } else if(id==='ch' && dir>0) {
        localRoad([[-522,319],[-463,153],[-367,104],[-205,87],[-85,84],
          [0,84],[122,85],[220,91],[365,88],[430,111],[517,225]],4);
      } else {
        localRoad([[-760,cross+344],[-620,cross+152],[-500,cross+42],
          [-span,cross+8],[-205,cross],[-85,cross],[0,cross],[120,cross],
          [230,cross],[span,cross],[span+112,cross+32],[span+209,cross+137],
          [span+260,cross+305]],lanes,id!=='lt');
      }
      // Feed the adjacent roads on the islands and at the urban bridgeheads.
      if(id==='jc'&&dir>0){
        localRoad([[-478,503],[-225,503],[-124,527],[-46,586],[92,637],[334,635],[644,610]],4);
        localRoad([[-221,87],[-206,216],[-212,369],[-225,503]]);
      } else if(id==='ch'){
        if(dir>0)localRoad([[430,111],[428,286],[430,413],[541,538],[708,699]]);
        // Île des Sœurs and Brossard have additional ramps west of the REM.
        const westRamp=sample([point(-35.1,422,y(411)),point(-46,369,y(363)),
          point(-108,245,18),point(-176,169,13),point(-272,cross+23,8),
          point(-367,cross+8,street+.12),point(-432,cross+7,street+.06)]);
        pave(westRamp,3.79,1,{raised:true,open:true});
        for(let i=5;i<westRamp.length-9;i+=5){
          const p=westRamp[i].p;column(p.x,Math.abs(p.z)-half,6,p.y);
        }
      } else if(id==='hm'){
        const d=dir>0?466:442;
        localRoad([[dir>0?310:455,dir>0?cross:cross+21],[dir>0?310:455,230],
          [dir>0?310:455,d],[dir>0?380:456,630],[515,772]]);
      } else if(id==='lt'){
        const u=dir>0?314:438;
        localRoad([[u,cross+4],[u,181],[u,289],[u,561],[u+44,806]],2,false);
      } else if(id==='vi'&&dir>0){
        localRoad([[333,cross],[333,169],[333,352],[333,460],[388,681]],2);
      }
    } else {
      // On the Strait, the side road leads to a nature centre or the
      // island visitor services, without a multi-level highway interchange.
      if(dir<0)localRoad([[113,80],[118,112],[186,133],[190,186],[225,260],[286,301]],2,false);
      else localRoad([[222,109],[206,242],[190,357],[188,444],[257,526],[390,592]],2);
    }
    const outset=slot+3.42;
    const slip=sample([point(outset,124),point(outset,158),point(outset,189),point(outset+.5,199),
      ...waypoints.map(([x,d],i)=>{
        const f=(i+1)/waypoints.length;
        return point(x,d,T.MathUtils.lerp(y(192),street+.14,T.MathUtils.smoothstep(f,-.01,.91)));
      })]);
    for(let i=0;i<slip.length;i++) {
      const d=Math.abs(slip[i].p.z)-half;
      if(d>192)break;
      const s=station(d);
      slip[i]={p:new T.Vector3(outset,y(d),-s),at:(t,up)=>new T.Vector3(outset+t*dir,y(d)+up,-s)};
    }
    if (id==='cf') {
      // Short causeways on low marshland, with the roadbed carried to both
      // edges of the turn. Grading begins outside the playable shoulder.
      pave(slip,3.42,1,{lit:false});
    } else {
      pave(slip,3.42,1,{open:true,raised:true});
      for(let i=4;i<slip.length-7;i+=5){
        const p=slip[i].p;
        if(p.y>street+1.9)column(p.x,Math.abs(p.z)-half,5.8,p.y);
      }
    }
    if (id==='ch') {
      const path=sample([point(21.8,0,y(0)+.1),point(24,21),point(37,53,y(44)-.3),
        point(60,73,y(63)-.7),point(133,78,16),point(235,92,10),point(365,86,street)]);
      pave(path,1.93,1,{raised:true,lit:false});
      for(let i=3;i<path.length-3;i+=5){
        const p=path[i].p; column(p.x,Math.abs(p.z)-half,3.16,p.y);
      }
    }
    if(id==='lt'||id==='hm') {
      // Utility lines on the landward side of the farm and service lots.
      const start=dir<0?-89:-60;
      let previous;
      for(let i=0;i<15;i++) {
        const x=start-31*i,d=(id==='lt'&&dir<0 ? 148+8*i : 133+4*i);
        const s=station(d),base=hf.sample(x,s), top=base+16;
        rail.rod([x,base-1,s],[x,top,s],.34,0x745b45,6,.17);
        rail.beam(x,top-1.2,s,.29,.23,5.9,0x514735);
        for(const k of [-2,0,2]) {
          rail.beam(x,top-.96,s+k,.19,.44,.21,snow);
          if(!previous)continue;
          let a=[previous.x,previous.h-.74,previous.s+k];
          for(let j=1;j<=4;j++) {
            const u=j/4,v=1-u;
            const b=[x*u+previous.x*v,top*u+previous.h*v-.74-5*u*v,s*u+previous.s*v+k];
            rail.rod(a,b,.043,0x353841,4,.043,false);
            a=b;
          }
        }
        previous={x,s,h:top};
      }
    }
    const bank=dir>0?spec.to:spec.from;
    const cement=concrete(tex), posts=metal();
    cement.side=posts.side=T.DoubleSide;
    const surface=new T.MeshStandardMaterial({vertexColors:true,map:tex.asphalt_02_diff,roughness:.58,side:T.DoubleSide});
    road.finish(group,bank+' · chaussées',surface);
    stone.finish(group,bank+' · viaducs et culées',cement);
    rail.finish(group,bank+' · bretelles et équipements',posts);
    lamps.finish(group,bank+' · éclairage',luminous());
  }
  // A final cut keeps neighbouring embankments below each driving surface.
  for(const {path,w} of clear) for(const {p} of path) {
    const r=Math.ceil((w+11)/8),col=Math.round(512+p.x/8),row=Math.round(512+p.z/8);
    for(let j=row-r;j<=row+r;j++)for(let i=col-r;i<=col+r;i++) {
      const k=j*1025+i,dist=Math.hypot((i-512)*8-p.x,(j-512)*8-p.z);
      hf.h[k]=Math.min(hf.h[k],p.y-.27+Math.max(0,dist-w-8)*.24);
    }
  }
  return approachTraffic(group,traffic);
}
