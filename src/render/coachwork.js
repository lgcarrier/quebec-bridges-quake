// Passenger cars, utility vehicles and the shared far-distance silhouettes.
import { TYPES, CAR } from '../sim/sim.js';
import { fascia } from './fascia.js';
import { commercial, commercialAxles } from './commercial.js';
import { Shell, sides, Y, Z, series, mix, blend, wheels, wheelTrack, TIRE,
  PAINT, GLASS, TRIM, ALLOY, HEAD, TAIL, AMBER, WHITE, CABIN, RECESS, SATIN,
  REFLECTOR, BRAKE, DRIVER, SENSOR, SHADED, SERVICE,
  MARKER, FLEET, BRUSH } from './vehicleParts.js';

// Belt height, roof height, wheel radius, front/rear axle, glass footprint and roof stations.
const profile = {
  sedan:  [.969, 1.459, .339, -1.44, 1.39, -1.224, -.283, .696, 1.856],
  hatch:  [1.019, 1.556, .335, -1.28, 1.27, -1.32, -.44, 1.276, 1.913],
  suv:    [1.108, 1.745, .38, -CAR.a, CAR.b, -1.34, -.46, 1.691, 2.226],
  alpine: [1.132, 1.846, .38, -CAR.a, CAR.b, -1.39, -.648, 2.045, 2.258],
  sport:  [1.061, 1.642, .38, -CAR.a, CAR.b, -1.39, -.361, .814, 2.104],
  wagon:  [.977, 1.565, .339, -1.44, 1.39, -1.298, -.382, 1.667, 2.164],
  pickup: [1.18, 1.86, .401, -1.78, 1.68, -1.31, -.58, .59, .81],
  van:    [1.15, 2.28, .373, -1.65, 1.64, -2, -1.2, 2.507, 2.593],
};

// Variants retain their simulation class, footprint and axle stations. Pick by
// persistent traffic ID, so the model survives overtakes and LOD changes.
const suvModels = ['sport', 'suv', 'alpine'];
export function trafficModel(type, id) {
  if (type === 'suv' && id !== 300) return suvModels[id % 3];
  if (type === 'sedan' && id % 3 === 0) return 'wagon';
  return type;
}

// Narrow ski box. A split shell, seals and two bars keep it distinct from the
// player's roof sensor, including when viewed end-on in a queue.
function skiBox(b, H, lod) {
  for (const z of [-.054, 1.177]) {
    b.box(TRIM,[0,H+.104,z],1.46,.053,.092);
    b.box(TRIM,[0,H+.14,z],.48,.062,.119);
    for (const side of sides)
      b.box(BRUSH,[.643*side,H+.068,z],.118,.099,.162);
  }
  const levels = [[-.49,.061,.046,.229],[-.427,.212,.069,.233],[-.28,.339,.098,.238],
    [.21,.476,.161,.23],[1.136,.502,.178,.234],[1.582,.465,.155,.235],
    [1.744,.333,.107,.232],[1.792,.212,.083,.226],[1.805,.13,.045,.223]];
  // Close both ends and share the perimeter of the lid, seal and base.
  const n = lod===0 ? 16 : 8;
  const half = side => series(n,k=>levels.map(([z,w,h,y])=>[
    -w*Math.cos(k*Math.PI), H+y+side*(.009+h*Math.sin(k*Math.PI)*(side<0 ? .55 : 1)), z]));
  const lid=half(1), base=half(-1);
  b.patch(BRUSH,lid,Y);
  b.patch(TRIM,base,[0,-1,0]);
  for(const side of sides) {
    const i = side<0 ? 0 : n;
    b.patch(TRIM,[base[i],lid[i]],[side,0,0]);
    const j = side<0 ? 0 : levels.length-1;
    b.patch(TRIM,[base.map(row=>row[j]),lid.map(row=>row[j])],[0,0,side]);
  }
  if(lod<2) b.box(REFLECTOR,[0,H+.224,1.808],.207,.019,.011);
}

function carBody(b, spec) {
  const { W, l, B, A, R, r, near, tall, van, pickup, hero } = spec;
  const floor = tall ? .284 : .212, rad = r + (hero ? .107 : tall ? .064 : .046);
  const edge = pickup || van ? .101 : spec.sedan ? .179 : tall ? .135 : .163;
  const rim = pickup ? BRUSH : tall ? TRIM : PAINT;
  const top = (z) => B - (z < 0 ? (van ? .19 : tall ? .084 : .14) : .025) * Math.pow(z / l, 4);
  const curve = (x, z) => z - Math.sign(z) * edge * (x / W) ** 4 * Math.pow(z / l, 6);
  const width = (z) => W * (1 - .058 * Math.pow(z / l, 18) - .042 * Math.pow(z / l, 52));
  // The front tyres of the Boréal sweep inwards to |x|=.482 at parking
  // lock. Pocket the chassis locally instead of filling both wheel wells.
  const walls = hero ? [.446,.615] : [A,R].map(()=>W-r*.69*1.06-.032);
  // The perimeter of each bumper is also the first/last station of the
  // flank. This keeps the curved corner shut even from below the exhaust.
  const caps = new Map();
  for(const end of sides){
    const z=l*end, w=width(z), y=top(z);
    const rows = [[floor + .017, .962, -.023], [floor + .072, .983, -.006], [floor + .126, .991, 0],
      [floor + .164, .998, 0], [floor + .218, 1, -.01], [floor + .281, .998, -.006],
      [y - .27, .997, -.011], [y - .113, 1, -.004], [y - .087, 1, 0], [y - .038, .993, -.002],
      [y - .006, .953, -.003], [y + .02, .87, -.019]].map(([h, scale, shift]) => series(near ? 24 : 10, u => {
      const x = (u * 2 - 1) * w * scale;
      return [x, h, curve(x, z) + end * shift * (1 - (x / w) ** 6)];
    }));
    caps.set(end,rows);
    b.patch(TRIM, rows.slice(0, 2), [0, 0, end]);
    b.patch(PAINT, rows.slice(1, 5), [0, 0, end]);
    b.patch(PAINT, rows.slice(4, 9), [0, 0, end]);
    b.patch(PAINT, rows.slice(8), [0, 0, end]);
    b.patch(TRIM,[rows[0],rows[0].map(([x,,z])=>[x*.911,floor-.036,z-end*.139])],[0,-1,0]);
  }
  const arches = [];
  const stations = [[-l+.054, floor+.021], [-l + .097, floor+.011], [-l + .162, floor]];
  for (const axle of [A, R]) {
    const arc = series(hero ? 30 : near ? 20 : 10, (k) => [axle - rad * Math.cos(Math.PI * k), r + rad * Math.sin(k * Math.PI),true]);
    const arch = [[axle - rad - .02, floor,true], ...arc, [axle + rad + .02, floor,true]];
    arches.push(arch);
    stations.push([axle - rad - .102, floor], ...arch, [axle + rad + .102, floor]);
    if (axle === A) stations.push([0, floor]);
  }
  stations.push([l - .166, floor], [l - .097, floor+.011], [l - .054, floor+.021]);
  for (const side of sides) {
    const rows = stations.map(([z, bottom, lip]) => {
      const high = top(z), x = width(z);
      const vertex = (u, y) => [side*x*u,y,mix(z,curve(x*u,z),lip ? Math.min(1,((y-bottom)/(high-bottom))**2) : 1)];
      // The pressed ribs die away under the cabin before the rear glass.
      const t=Math.min(1,Math.max(0,z/R));
      const crown=(u,h)=>vertex(u,high+mix(h,.036-.021*u/.785,t*t*(3-2*t)));
      const end = high - .087;
      return [
        vertex(lip ? 1 : .952, bottom), vertex(lip ? .999 : .981,bottom+Math.min(.04,(end-bottom)*.18)),
        vertex(.997, mix(bottom, end, .255)), vertex(.979, mix(bottom, end, .4)),
        vertex(.988, mix(bottom, end, .68)), vertex(.999, end - .024),
        vertex(1, end), vertex(.994, end + .017), vertex(.966, high - .023),
        vertex(.928, high - .004), vertex(.86, high + .009), vertex(.785, high + .015),
        crown(.753,.031),crown(.716,.032),crown(.63,.024),crown(0,.036),
      ];
    });
    const strip = (mat, i, j) => b.patch(mat, rows.map((row) => row.slice(i, j + 1)), [side, .25, 0]);
    strip(TRIM, 0, 1); strip(PAINT, 1, 2); strip(PAINT, 2, 6); strip(PAINT, 6, 11); strip(PAINT, 11, 15);
    for(const end of sides){
      const cap=caps.get(end), row=rows.at(end<0 ? 0 : -1);
      const outer=cap.map(section=>section.at(side<0 ? 0 : -1));
      const inner=[...row.slice(0,3),blend(row[2],row[3],.5),...row.slice(3,11)];
      b.patch(TRIM,[inner.slice(0,2),outer.slice(0,2)],[side,0,end]);
      b.patch(PAINT,[inner.slice(1),outer.slice(1)],[side,0,end]);
      // Carry the crown across the remaining gap to the top bumper row.
      const last=cap.at(-1), n=(last.length-1)/2;
      const seam=series(n,(_,i)=>last[n+side*(n-i)]);
      const crown=row.slice(10), first=b.m.length, second=first+crown.length;
      for(const p of [...crown,...seam])b.point(...p,PAINT);
      const face=(a,c,d)=>side===end ? b.i.push(a,c,d) : b.i.push(a,d,c);
      let a=0,k=0;
      while(a<crown.length-1 || k<n){
        if(k===n || (a<crown.length-1 && Math.abs(crown[a+1][0])>Math.abs(seam[k+1][0]))){
          face(first+a,first+a+1,second+k);
          a++;
        }else{
          face(second+k,first+a,second+k+1);
          k++;
        }
      }
      const apron=rows.filter(a=>end*a[0][2]>=end*(end<0 ? A : R)+rad+.019).map(a=>a[0]);
      if(end<0)apron.unshift(outer[0]);else apron.push(outer[0]);
      const toe=apron.at(end<0 ? -1 : 0)[2];
      const underside=apron.map(([x,,z])=>{
        const u=(z-toe)/(outer[0][2]-toe);
        return [x*mix(.873,.911,u),floor-.036,z-end*.139*u];
      });
      b.patch(TRIM,[apron,underside],[0,-1,0]);
    }
    for (const [j, arch] of arches.entries()) {
      const axle = [A, R][j];
      const band = (lift, offset, spread=lift) => arch.map(([z,y]) => [
        side*(offset===null ? walls[j] : width(z)+offset),
        y+lift*Math.max(0,y-r)/rad,z+(z-axle)*spread/rad]);
      const lip=band(0,.004);
      b.patch(rim,[lip,band(.006,.013),band(.024,.015),band(tall ? .042 : .033,-.004)],[side,0,0]);
      // Rise behind the outside bead to clear the full 130 mm of bump
      // travel. Close the inboard return all the way down to the belly pan.
      const crown=hero ? .044 : .006;
      const inside=band(crown,null,0);
      b.patch(RECESS,[inside,band(crown,-.087,0),lip],[0,-1,1]);
      b.patch(RECESS,[inside.map(([x,,z])=>[x+side*.002,floor-.049,z]),inside],[side,0,0]);
    }
    b.box(TRIM,[side*(W-.051),floor+.02,(A+R)/2],.123,.115,R-A-rad*2-.015);
    b.box(SATIN,[side*(W+.011),floor+.045,(A+R)/2],.006,.017,R-A-rad*2-.056);
    if (pickup) {
      b.box(TRIM, [side*(W+.037), floor-.025, (A+R)*.5], .177, .063, R-A-rad*2-.051);
      b.box(ALLOY, [side*(W+.121), floor-.034, (A+R)*.5], .019, .039, R-A-rad*2-.068);
    }
    if (near) {
      // Follow the actual stamped panel at each crease, including the
      // rising shoulder above a rear tyre. A fixed X leaves a floating seam.
      const station=(z,i)=>{
        const j=rows.findIndex(row=>row[i][2]>=z);
        const a=rows[j-1][i],c=rows[j][i];
        return blend(a,c,(z-a[2])/(c[2]-a[2]));
      };
      const skin=(z,y,proud)=>{
        let a=station(z,0);
        for(let i=1;i<=10;i++){
          const c=station(z,i);
          if(y<=c[1])return [mix(a[0],c[0],(y-a[1])/(c[1]-a[1]))+side*proud,y,z];
          a=c;
        }
        return a;
      };
      // Wheel-arch splash flaps and raised sill protectors.
      if(tall) {
        for(const axle of [A,R]) b.box(TRIM,[side*(W-.127),floor+.003,axle+rad+.015],.238,.209,.028,.121);
        const rail=series(8,t=>[mix(A+rad+.115,R-rad-.115,t),floor+.113+.022*Math.sin(t*Math.PI*.8)]);
        b.patch(BRUSH,rail.map(([z,y])=>[skin(z,y-.011,0),skin(z,y-.007,.006),
          skin(z,y+.007,.006),skin(z,y+.011,0)]),[side,0,0]);
      }
      const post=van ? .345 : pickup ? .59 : spec.sedan ? .502 : .451;
      const cuts=[A+rad+.128,mix(spec.F,spec.K,post),pickup ? .716 : R-rad-.124];
      if (van) {
        const cut = [side * (W-.001),B-.31,1.48];
        b.beam(TRIM,cut,[cut[0],cut[1],-.43],.028);
        b.box(TRIM,[side*W,.566,.076],.044,.089,2.286);
        b.box(MARKER,[side*(W+.007),.561,.836],.045,.041,.121);
        b.box(TRIM,[cut[0],floor+.211, -.411],.024,.025,.224);
      }
      for (const [i, z] of cuts.entries()) {
        const delta=i===2 && !pickup ? .225 : i===0 ? -.068 : 0;
        const path=[0,0,.02,.18,.66,.94,1,1,1,1,1].map((t,j)=>{
          const p=station(z+delta*t,j);
          p[0]+=side*.001;
          return p;
        });
        b.line(RECESS,path,.0042);
        if (i > 0 && !(van && i === 2)) {
          const pos=skin(z+delta*.79-.154,B-.158,.001);
          b.oval(SHADED,pos,.017,.063,.223);
          for(const k of sides)b.box(TRIM,[pos[0]+side*.008,pos[1],pos[2]+k*.065],.022,.019,.023);
          pos[0]+=side*.022;
          b.oval(tall ? ALLOY : PAINT,pos,.026,.027,.182);
        }
      }
    }
  }
  for(const [front,back,w] of [[-l+.211,A-rad-.02,W*.792],[A-rad-.02,A+rad+.02,walls[0]],
    [A+rad+.02,R-rad-.02,W*.931],[R-rad-.02,R+rad+.02,walls[1]],[R+rad+.02,l-.211,W*.792]]){
    const lift=front<-l+.212 || back>l-.212 ? .023 : 0;
    b.box(RECESS,[0,floor+.117+lift,(front+back)/2],w*2,.332,back-front);
  }
  if(near){
    for(const s of sides)b.box(TRIM,[s*.342,floor-.057,.013],.082,.042,2*l-.41);
    b.box(TRIM,[0,floor-.048,(A+R)*.5],.83,.048,R-A-.011);
    for(const z of [A,R])b.box(BRUSH,[0,floor-.059,z],.944,.061,.18);
  }
  if (near) {
    // Hood shut lines at the crown crease meet the cowl just below the wipers.
    for (const s of sides) {
      const path = series(9,t => {
        const z=mix(-l+.064, spec.F,t), x=s*width(z)*.785;
        return [x,top(z)+.015,curve(x,z)];
      });
      b.line(SHADED,path,.005);
    }
  }
  return { top, floor, curve, width };
}

function cabin(b, windows, spec, geom) {
  const { W, B, H, F, D, E, K, near, van, pickup, tall, sedan, hero, l } = spec;
  const { top } = geom;
  const baseW = van ? .94 : .905, roofW = van ? .864 : pickup || spec.alpine ? .822 : spec.sport ? .705 : tall ? .783 : .738;
  const edges = (end, t) => {
    const foot = end < 0 ? F : K, head = end < 0 ? D : E;
    return [mix(baseW * W, roofW * W, t) + .019 * Math.sin(t * Math.PI),
      mix(top(foot) + .009, H - .058, t), mix(foot, head, t) + end * .035 * Math.sin(t * Math.PI)];
  };
  const face = (end,t,u) => {
    const [w,y,z] = edges(end,t), bow = 1-u*u;
    return [w*u, y+bow*.027+t*t*(1-u**8)*.034, z+end*bow*(1-t*.68)*(van ? .053 : .147)];
  };
  geom.glassFace=face;
  const spoiler=!sedan && !pickup && !van && !spec.sport;
  const roof = (u,t) => {
    const p = blend(face(-1,1,u),face(1,1,u),t);
    p[1] += Math.sin(t*Math.PI)*(sedan ? .082 : .058)*(1-u**6);
    return p;
  };
  const glazing = near ? windows : b;
  // Identical boundary vertices on adjoining panels, including the narrow
  // rubber gaskets. The whole roof and each side meet these same stations.
  const glassU = near ? [-.935,-.797,-.7,-.639,...series(10,k=>mix(-.611,.611,k)),.639,.7,.797,.935]
    : series(6,k=>mix(-.935,.935,k));
  const fullU = [-1,-.954,...glassU,.954,1];
  const low=.121, high=.906, belt=near ? [low,.273,.506,.727,high] : [low,.506,high];
  const base=[0,.069,.094,low], topBand=[high,.925,1];
  for (const end of sides) {
    const panel = (builder,mat,ts,us=fullU) => builder.patch(mat,
      ts.map(t=>us.map(u=>face(end,t,u))),[0,0,end]);
    const back = end>0;
    // Turn down into the stamped deck beyond the shoulder and bonnet ridges.
    const lower = fullU.map(u=>face(end,0,u));
    b.patch(back ? PAINT : TRIM,[lower.map(([x,y,z])=>[x,y-.061,z-end*.006]),lower],[0,0,end]);
    if (van && back) {
      panel(b, PAINT, [...base,...belt.slice(1),.925,1]);
      const door = (u,t,lift) => {
        const q=face(1,t,u);
        q[2]+=lift;
        return q;
      };
      b.line(TRIM,[0,.273,.506,.727,1].map(t=>door(0,t,.005)),.015);
      b.box(TRIM,door(0,.91,.012),.392,.041,.042);
      b.box(BRAKE,door(0,.91,.036),.368,.026,.012);
      b.box(TRIM,door(.185,.048,.013),.237,.063,.038);
      b.box(BRUSH,door(.185,.048,.033),.202,.028,.013);
      for (const side of sides) {
        for (const t of [.062,.849]) b.box(TRIM,door(.86*side,t,.012),.105,.05,.042);
        const square=(mat,u0,u1,t0,t1,lift)=>b.patch(mat,(near ? [t0,.273,.506,.727,t1] : [t0,.506,t1])
          .map(t=>series(near ? 7 : 3,k=>door(side*mix(u0,u1,k),t,lift))),Z);
        square(TRIM,.052,.722,.187,.803,.006);
        square(GLASS,.081,.698,.212,.778,.01);
        if(!near) b.beam(RECESS,door(.871*side,.119,.012),door(.871*side,.771,.012),.118,.045);
        for (const [mat,t] of [[TAIL,.119],[BRAKE,.283],[AMBER,.48],[TAIL,.645]]) {
          const lo=door(.871*side,t,.019), hi=door(.871*side,t+.126,.019);
          if(near){
            b.beam(RECESS,lo,hi,.118,.061);
            lo[2]+=.034; hi[2]+=.034;
            b.beam(mat,lo,hi,.084,.031);
          } else b.patch(mat,[t,t+.126].map(a=>[.82,.922].map(u=>door(u*side,a,.041))),Z);
        }
        if(!near) continue;
        b.cylinder(TRIM,door(.143*side,.207,.012),.027,.049,Z,12);
        b.line(TRIM,[door(.143*side,.207,.03),door(.278*side,.257,.032),door(.381*side,.272,.025)],.016);
        b.line(TRIM,series(7,k=>door(side*mix(.178,.614,k),.255+.038*k,.018)),.017);
      }
      if(near) b.patch(FLEET,[.026,.124].map(t=>series(4,k=>door(mix(.396,.745,k),t,.005))),Z);
      continue;
    }
    panel(b, back && !sedan ? PAINT : TRIM, base.slice(0,2));
    panel(b, TRIM, base.slice(1));
    panel(glazing, GLASS, belt, glassU);
    for (const side of sides) {
      panel(b, TRIM, belt, [side*.935,side*.954]);
      panel(b, PAINT, belt, [side*.954,side]);
    }
    panel(b, TRIM, topBand.slice(0,2));
    if (!back || !spoiler) panel(b, PAINT, topBand.slice(1));
    // Offset along the local normal. A fixed Z offset sinks into steep glass
    // on the fastback and stands away from the nearly vertical cargo glazing.
    const at = (t,u,lift) => {
      const p=face(end,t,u), a=face(end,t-.001,u), c=face(end,t+.001,u);
      const dy=c[1]-a[1], dz=c[2]-a[2], q=lift*end/Math.hypot(dy,dz);
      return [p[0],p[1]-dz*q,p[2]+dy*q];
    };
    if (back && (sedan || pickup || spec.sport)) {
      if (!pickup || !near) {
        const strip=(t,h,w=.278)=>series(8,k=>at(t,(2*k-1)*w,h));
        const rows=[strip(.916,-.005),strip(.918,.012),strip(.954,.012),strip(.956,-.005)];
        b.patch(TRIM,rows,[0,-1,0]);
        b.patch(BRAKE,[strip(.924,.014,.259),strip(.947,.014,.259)],Z);
        for(const s of sides){
          const p=rows.map(row=>row.at(s<0 ? 0 : -1));
          b.patch(TRIM,[[p[0],p[1]],[p[3],p[2]]],[s,0,0]);
        }
      }
    } else if (near) {
      // The blade follows the sloped pane; the raised arm attaches to a
      // spindle in the lower seal instead of starting in the glass.
      for (const s of back ? [-1] : sides) {
        const pivotU = back ? 0 : s*.674;
        const sweep = k=>[back ? .19+.022*k : .148+.051*k,s*(back ? .083+.57*k : .05+.745*k)];
        const [t,u]=sweep(.5);
        const foot=at(.082,pivotU,0);
        const axis=at(.082,pivotU,1).map((v,i)=>v-foot[i]);
        b.cylinder(TRIM,at(.082,pivotU,.008),.021,.04,axis,12);
        b.line(TRIM,series(5,k=>at(mix(.082,t,k),mix(pivotU,u,k),.022)),.015);
        const radius=.007/Math.hypot(H-B,back ? K-E : D-F);
        const edge=(r,lift)=>series(12,k=>{
          const [t,u]=sweep(k);
          return at(t+r*radius,u,lift);
        });
        const rows=[edge(-1,.0006),edge(-.75,.013),edge(.75,.013),edge(1,.0006)];
        b.patch(TRIM,rows,[0,-1,0]);
        b.patch(TRIM,[rows[0],rows[3]],[0,0,-end]);
        for (const d of sides) {
          const p=rows.map(row=>row.at(d<0 ? 0 : -1));
          b.patch(TRIM,[[p[0],p[1]],[p[3],p[2]]],[s*d,0,0]);
        }
        b.box(TRIM,at(t,u,.016),.055,.017,.017);
      }
    }
  }

  // Panoramic glass occupies an actual opening in the roof skin.
  const roofPanel = (mat,ts,us) => b.patch(mat,ts.map(t=>us.map(u=>roof(u,t))),Y);
  if (near && !hero && !pickup && !van) {
    const ts=[.151,.167,.25,.492,.508,.75,.778,.794];
    roofPanel(PAINT,[0,.151],fullU);
    roofPanel(PAINT,[.794,1],fullU);
    for (const s of sides) {
      roofPanel(PAINT,ts,[.639,.70,.797,.935,.954,1].map(v=>s*v));
      roofPanel(TRIM,ts,[s*.611,s*.639]);
    }
    const center=glassU.slice(4,-4);
    for (let i=1;i<ts.length;i++)
      roofPanel(i===1||i===4||i===7 ? TRIM : GLASS,ts.slice(i-1,i+1),center);
  } else roofPanel(PAINT,[0,.25,.5,.75,1],fullU);

  for (const side of sides) {
    const flank = (t,u) => {
      const [x,y,z] = blend(edges(-1,t),edges(1,t),u);
      return [x*side,y,z];
    };
    const strip = (builder,mat,ts,a=()=>0,d=()=>1) => builder.patch(mat,
      ts.map(t=>[flank(t,a(t)),flank(t,d(t))]),[side,0,0]);
    strip(b,PAINT,[0,.069]);
    strip(b,tall && !hero ? TRIM : ALLOY,[.069,.094]);
    strip(b,PAINT,[.925,1]);
    const toe = [flank(0,0),flank(0,1)];
    b.patch(PAINT,[toe.map(([x,y,z])=>[x,y-.061,z]),toe],[side,0,0]);

    // Keep the B post over the door shut line, independent of windshield
    // rake. The triangular mirror base and quarter light replace the pane
    // locally; no opaque bars or overlapping glass cross the openings.
    const station = (t,z) => {
      const a=edges(-1,t)[2];
      return (z-a)/(edges(1,t)[2]-a);
    };
    const postZ = pickup ? -.09 : van ? -.53 : .22;
    const post = offset=>t=>station(t,postZ+.081*t+offset);
    const point = t=>.039+.071*Math.max(0,1-(t-low)/.152);
    const end = t=>(sedan ? .883 : pickup ? .925 : .941)-.058*t*t;
    const middle = offset=>t=>Math.min(end(t)-.069,station(t,spec.R-spec.r+.037))+offset;
    // Split the upper and lower returns at the exact ends of each pane.
    for (const [t,d,mat] of [[low,.094,TRIM],[high,.925,near ? BRUSH : TRIM]]) {
      const cuts=[0,.033,point(t),post(-.063)(t),post(.063)(t)];
      if(!van) {
        if(!sedan && !pickup) cuts.push(middle(-.025)(t),middle(.025)(t));
        cuts.push(end(t),end(t)+.009);
      }
      cuts.push(1);
      b.patch(mat,[t,d].map(h=>cuts.map(u=>flank(h,u))),[side,0,0]);
    }
    strip(b,PAINT,belt,()=>0,()=>.033);
    strip(b,TRIM,belt,()=>.033,point);
    strip(glazing,GLASS,belt,point,post(-.063));
    strip(b,TRIM,belt,post(-.063),post(.063));
    if (van) {
      strip(b,PAINT,belt,post(.063),()=>1);
      b.patch(SERVICE,[.273,.506,.727].map(t=>sides.map(k=>{
        const p=flank(t,.644-k*side*.186);
        p[0]+=side*.003;
        return p;
      })),[side,0,0]);
      if (near) {
        for (const u of [.394,.942]) b.line(TRIM,belt.map(t=>flank(t,u)),.011);
        for(const [t0,t1,mat] of [[.132,.162,BRUSH],[.178,.191,ALLOY]])
          b.patch(mat,[t0,t1].map(t=>[.385,.966].map(u=>flank(t,u))
            .map(([x,y,z])=>[x+side*.004,y,z])),[side,0,0]);
        b.box(TRIM,[side*.943,B+.139,.018],.064,.069,.185);
      }
    } else {
      if (!sedan && !pickup) {
        strip(glazing,GLASS,belt,post(.063),middle(-.025));
        strip(b,TRIM,belt,middle(-.025),middle(.025));
        strip(glazing,GLASS,belt,middle(.025),end);
      } else strip(glazing,GLASS,belt,post(.063),end);
      strip(b,TRIM,belt,end,t=>end(t)+.009);
      strip(b,PAINT,belt,t=>end(t)+.009,()=>1);
    }

    const anchor=flank(.154,.061);
    const m=[side*(W+.094),B+.146,F+.336];
    b.beam(TRIM,anchor,[m[0]-side*.047,m[1]-.03,m[2]],.045,.061);
    if (near) {
      b.box(TRIM,anchor,.041,.057,.074);
      // A painted shell, an uninterrupted rubber return and a shallow
      // convex lens. Angle the mirror inward, keeping its whole rim seated.
      const n=20;
      const contour=(k,a,c,z,y=0) => {
        const angle=2*Math.PI*k;
        const round=v=>Math.sign(v)*Math.abs(v)**.73;
        const x=a*round(Math.cos(angle)), h=c*round(Math.sin(angle));
        return [m[0]+x*side,m[1]+h+y,m[2]+z+x*.195];
      };
      const ring=(...args)=>series(n,k=>contour(k,...args));
      const cap=(mat,loop,z,dir)=>{
        const base=b.m.length;
        b.point(m[0],m[1],m[2]+z,mat);
        for(let j=0;j<n;j++) b.point(...loop[j],mat);
        for(let j=0;j<n;j++){
          const a=base+1+j, d=base+1+(j+1)%n;
          if(side===dir) b.i.push(base,a,d);
          else b.i.push(base,d,a);
        }
      };
      const shell=ring(.079,.046,-.072), lens=ring(.082,.043,.057);
      const seam=ring(.136,.079,-.004);
      const bezel=ring(.136,.078,.044);
      const rim=ring(.115,.059,.053);
      cap(PAINT,shell,-.081,-1);
      b.patch(PAINT,[shell,ring(.119,.069,-.041),seam],[side,0,-1]);
      b.patch(TRIM,[seam,bezel,ring(.131,.073,.059),ring(.118,.062,.061),rim],[side,0,1]);
      b.patch(GLASS,[rim,lens],Z);
      cap(GLASS,lens,.061,1);
      const lamp=(h,lift)=>[[.031,-.0775],[.079,-.072],[.119,-.041],[.136,-.004]]
        .map(([x,z])=>[m[0]+side*(x+lift),m[1]+h,m[2]+z+x*.195-lift]);
      b.patch(TRIM,[lamp(-.012,-.006),lamp(-.01,.001),lamp(.01,.001),lamp(.012,-.006)],[0,-1,0]);
      b.patch(AMBER,[lamp(-.006,.003),lamp(.006,.003)],[side,0,-1]);
    } else b.box(PAINT,m,.221,.121,.135);
    if ((tall || spec.wagon) && !pickup && !van && !spec.sport) {
      const x=side*W*.665;
      // Flush rail feet support the crossbars, including the sloped returns.
      const start=D+.205, finish=E-.123;
      const rail=[[start,-.021],[start+.037,.015],[start+.133,.061],
        [finish-.123,.061],[finish-.032,.02],[finish,-.014]];
      const line=(dx,dy)=>rail.map(([z,y])=>[x+dx,H+y+dy,z]);
      const mat=hero ? SATIN : TRIM;
      b.patch(mat,[line(-.02,-.015),line(-.02,.012),line(-.015,.018),
        line(.015,.018),line(.02,.012),line(.02,-.015)],[-1,0,0]);
      b.patch(TRIM,[line(-.02,-.015),line(.02,-.015)],[0,-1,0]);
      for (const z of [start+.045,finish-.045])
        b.box(TRIM,[x,H-.004,z],.07,.067,.131);
    }
  }

  if (van) {
    for(const z of [-.664,.789,2.118]) {
      b.box(BRUSH,[0,H+.138,z],1.899,.069,.076);
      for(const s of sides) {
        b.box(TRIM,[s*.707,H+.06,z],.079,.17,.092);
        b.box(TRIM,[s*.922,H+.179,z],.03,.121,.091);
      }
    }
    if (near) {
      for(const d of [0,.065]) {
        for(const x of [-.721,-.231]) b.box(SATIN,[x,H+.203+d,.681],.056,.066,3.311);
        for(let j=0;j<12;j++) b.box(ALLOY,[-.476,H+.202+d,-.923+j*.289],.456,.034,.053);
      }
      // Two ties loop around both sections of the extension ladder and
      // under their respective crossbars, without duplicated coplanar caps.
      for (const z of [-.664,2.118]) {
        for(const y of [.099,.303]) b.box(MARKER,[-.476,H+y,z],.562,.012,.046);
        for(const x of [-.752,-.2]) b.box(MARKER,[x,H+.201,z],.013,.201,.046);
        b.box(BRUSH,[-.761,H+.216,z],.017,.041,.058);
      }
    } else {
      for(const x of [-.721,-.231]) b.box(SATIN,[x,H+.235,.681],.056,.13,3.311);
      for(let j=0;j<12;j++) b.box(ALLOY,[-.476,H+.265,-.923+j*.289],.456,.041,.053);
    }
  }
  if (spoiler) {
    // Join the header to the rear spoiler. The brake blade sits in its
    // vertical return, clear of the glass and of the painted upper skin.
    const lip=(rise,stretch)=>fullU.map(u=>{
      const [x,y]=roof(u,1);
      return [x,y+rise,E+stretch-.039*u**6];
    });
    const sections=[fullU.map(u=>face(1,.925,u)),lip(-.043,.143),lip(-.012,.156),
      lip(.012,.151),lip(.018,.115),fullU.map(u=>roof(u,1))];
    b.patch(TRIM,sections.slice(0,2),[0,-1,0]);
    b.patch(TRIM,sections.slice(1,3),Z);
    b.patch(PAINT,sections.slice(2),Y);
    for (const side of sides) {
      const p=sections.map(row=>row.at(side<0 ? 0 : -1));
      b.patch(PAINT,[[p[0],p[1],p[2]],[p[5],p[4],p[3]]],[side,0,0]);
    }
    b.box(BRAKE,[0,H-.024,E+.155],.409,.022,.016);
  }
  if (pickup) {
    const gate=l-.165, start=K+.135, z=(start+gate)/2;
    b.box(TRIM,[0,B+.036,z],W*1.625,.077,gate-start+.016);
    const front=K+.058, railCenter=(front+gate)/2;
    for (const s of sides) {
      const x=s*(W-.142);
      b.box(PAINT,[x,B+.073,railCenter],.132,.19,gate-front+.064);
      b.box(TRIM,[x,B+.171,railCenter],.136,.024,gate-front+.067);
    }
    b.box(PAINT,[0,B+.061,l-.096],W*1.725,.201,.149);
    b.box(TRIM,[0,B+.077,l-.015],.236,.061,.018);
    if (near) {
      const chest=K+.392;
      for (let k=-7;k<=7;k++)
        b.box(BRUSH,[k*.096,B+.078,(chest+.2+gate)/2],.044,.018,gate-chest-.212);
      b.box(BRUSH,[0,B+.184,chest],W*1.473,.227,.432);
      b.box(ALLOY,[0,B+.299,chest],W*1.502,.029,.445);
      b.box(TRIM,[0,B+.229,chest+.219],.171,.046,.012);
      for(const side of sides) {
        const x=side*(W-.142);
        for(const foot of [.179,.928]) b.box(TRIM,[x,B+.193,K+foot],.124,.044,.113);
        b.line(BRUSH,[[x,B+.203,K+.179],[x,B+.509,K+.281],
          [x,B+.509,K+.488],[x,B+.203,K+.928]],.058);
        b.box(REFLECTOR,[side*.771,B+.065,l-.018],.116,.051,.021);
        b.box(SATIN,[x,B+.166,l-.165],.107,.037,.114);
      }
      b.box(BRUSH,[0,B+.515,K+.39],2*(W-.139),.058,.071);
      b.box(BRAKE,[0,B+.526,K+.428],.396,.023,.017);
    }
  }
  if (!near) return;
  if (!pickup && !van) {
    // Fin follows the crown of each roof instead of balancing an ellipsoid
    // at a fixed height. Its base stays behind both the glass and ski box.
    const fin=[[0,.023,.002],[.16,.041,.011],[.43,.041,.027],
      [.78,.034,.066],[.92,.031,.074],[1,.023,.004]];
    const length=Math.min(.207,(E-D)*.157);
    const begin=face(-1,1,0)[2], finish=face(1,1,0)[2];
    const finRow=(k,lift)=>fin.map(([u,w,h])=>{
      const z=E-.006-(1-u)*length;
      const t=(z-begin)/(finish-begin);
      return [k*w,roof(0,t)[1]+lift(h),z];
    });
    b.patch(TRIM,[finRow(-1,()=>-.012),finRow(-.95,h=>h*.15),finRow(-.17,h=>h),
      finRow(.17,h=>h),finRow(.95,h=>h*.15),finRow(1,()=>-.012)],[-1,0,0]);
    if (hero) {
      for(const z of [-.187,1.273]) {
        b.box(BRUSH,[0,H+.101,z],1.397,.036,.076);
        for(const s of sides) b.box(TRIM,[s*.643,H+.069,z],.113,.061,.123);
      }
    }
  }
  // Follow the contour of the glazing rather than letting the corners of a
  // flat headliner and parcel shelf protrude through the roof or rear glass.
  const inner=fullU.map(u=>u*.967);
  b.patch(CABIN,[.023,.25,.5,.75,.977].map(t=>inner.map(u=>{
    const [x,y,z]=roof(u,t);
    return [x,y-.038,z];
  })),[0,-1,0]);
  b.patch(CABIN,sides.map(s=>inner.map(u=>{
    const [x,y,z]=face(s,.101,u);
    return [x,y-.004,z-s*.012];
  })),Y);
  if (!pickup && !van) {
    b.patch(CABIN,[0,1].map(t=>inner.map(u=>{
      const [x,y,z]=face(1,.112,u);
      return [x,y-.003,z-.012-t*.381];
    })),Y);
  }
  for (const row of [0,1]) for (const side of sides) {
    if (row && (pickup || van)) continue;
    const x=side*W*.442;
    const z=row ? Math.min(K-(sedan ? .887 : .671),face(1,.705,.58)[2]-.129) : D+.559;
    const drop=row ? (sedan ? .108 : .048) : .021;
    b.oval(CABIN,[x,B+.11-drop,z],.531,.442,.143);
    b.oval(TRIM,[x,B+.314-drop,z+.026],.251,.178,.144);
    if (!row && side<0) {
      b.oval(CABIN,[x,B+.145,z-.147],.486,.35,.271);
      b.oval(DRIVER,[x,B+.323,z-.154],.175,.23,.205);
      b.oval(CABIN,[x,B+.27,z-.066],.169,.212,.148);
      b.oval(CABIN,[x,B+.391,z-.135],.189,.123,.207);
    }
  }
  if (hero) {
    b.box(TRIM,[0,H+.065,.417],.673,.084,.608);
    for (const s of sides) {
      b.box(SATIN,[s*.27,H+.106,.415],.012,.009,.563);
      b.cylinder(SATIN,[s*.337,H+.074,.607],.026,.019,[s,0,0],16);
      b.cylinder(GLASS,[s*.347,H+.074,.607],.022,.006,[s,0,0],16);
    }
    b.cylinder(SATIN,[0,H+.112,.417],.155,.028,Y,32);
    b.cylinder(RECESS,[0,H+.153,.417],.148,.084,Y,32);
    b.cylinder(SATIN,[0,H+.201,.417],.157,.021,Y,32);
    b.box(SENSOR,[0,H+.145,.566],.047,.011,.008);
  }
}

// Shared by contact patches, tire spray and the low-poly wheels. All
// variants of a simulation class use the same axle stations.
export function runningGear(type, hero=false) {
  const {wid,len}=TYPES[type], l=len/2;
  const heavy=!profile[type];
  const radius=heavy ? .51 : profile[type][2];
  const axles=heavy ? commercialAxles(type,l) : profile[type].slice(3,5);
  // Stay inside the least detailed arch, including the flats between
  // adjacent points around the tire. The player's travel comes from the sim.
  const stroke=hero ? .13 : heavy ? .017 : radius>.36 ? .051 : .036;
  return {axles,radius,stroke,track:wheelTrack(wid/2,radius,hero,heavy)};
}

// At several hundred metres preserve the profile, changing lamps and two-tone silhouette.
function distant(b, type, model) {
  const { len, wid } = TYPES[type], l = len / 2, w = wid / 2;
  const {axles,radius}=runningGear(type);
  let tail=.82, head=.748;
  if (!profile[type]) {
    const bus = type === 'bus';
    if (bus) {
      b.box(PAINT, [0,.896,0], wid, 1.071, len);
      b.box(GLASS, [0,2.11,0], wid, 1.357, len);
      b.box(WHITE, [0,2.976,0], wid, .38, len);
      b.box(SATIN, [0,3.286,0], wid-.56, .264, len-2.76);
      b.box(TRIM,[0,2.82,-l],wid-.2,.356,.065);
      for(const s of sides) for(let j=-2;j<=2;j++)
        b.patch(TRIM, [1.43,2.79].map(y=>sides.map(k=>[s*(w+.015),y,j*2+.05*k])),[s,0,0]);
    } else {
      b.box(WHITE, [0,2.66,2.603], wid, 2.881, len-5.206);
      b.box(PAINT, [0,1.191,-l+1.128], wid*.673, 1.283, 2.256);
      b.box(PAINT, [0,1.147,-l+3.411], wid*.876, 1.305, 2.556);
      b.box(GLASS, [0,2.326,-l+3.411], wid*.86, 1.058, 2.556);
      b.box(PAINT, [0,2.276,-l+4.012],wid*.888,1.308,1.415);
      b.box(PAINT, [0,3.378,-l+3.496], wid*.876, 1.096, 2.405);
      b.box(PAINT, [0,.765,-l+.972],wid,.464,1.949);
      b.box(BRUSH, [0,1.243,-l], 1.28, 1.094, .018);
      tail=1.032;
    }
    b.box(TRIM, [0,.726,0],wid-.47,bus ? .73 : .99,len-.316);
    if(!bus) b.box(TRIM,[0,.862,l-.09],wid-.1,.731,.187);
  } else {
    const [B, H, , , , F, D, E, K] = profile[model];
    const floor=H>1.6 ? .288 : .212;
    tail=B-(H>1.6 ? .172 : .151);
    head=B-(model==='van' ? .335 : H>1.6 ? .23 : .266);
    // A narrow chamfer catches the sky and keeps the nose, roof and
    // beltline in the same places through the 119 m changeover.
    const shell=(u,y,t)=>[[-w*u,y,-l*t],[w*u,y,-l*t],[w*u,y,l*t],[-w*u,y,l*t],[-w*u,y,-l*t]];
    const base=shell(.939,floor,.989), belt=shell(1,floor+.143,1);
    const shoulder=shell(1,B-.136,1), top=shell(.943,B,.972);
    for(let j=0;j<4;j++) {
      const out=[[0,0,-1],[1,0,0],Z,[-1,0,0]][j];
      b.patch(TRIM,[base,belt].map(row=>row.slice(j,j+2)),out);
      b.patch(PAINT,[belt,shoulder,top].map(row=>row.slice(j,j+2)),out);
    }
    b.patch(PAINT,[top.slice(0,2),[top[3],top[2]]],Y);
    b.box(RECESS,[0,floor-.004,0],wid*.86,.105,len-.32);
    b.box(TRIM,[0,head-.082,-l],wid*.46,.25,.025);
    b.box(WHITE,[0,tail-.205,l],.326,.148,.024);
    if (model==='pickup') b.box(PAINT,[0,B+.063,(l+K)/2],wid*.92,.159,l-K);
    if (model==='van') {
      b.box(SATIN,[-.476,H+.173,.681],.543,.165,3.311);
      for (const d of [-.664,2.118]) b.box(TRIM,[0,H+.077,d],1.89,.113,.085);
    }
    for (const s of sides) {
      const side=(u,t=0)=>[s*w*mix(.923,.754,t),mix(B,H,t),mix(mix(F,K,u),mix(D,E,u),t)];
      const pane=(m,a,bound)=>b.patch(m, [0,1].map(t=>[side(a,t),side(bound,t)]),[s,0,0]);
      pane(PAINT,0,.039);
      if(model==='van') {
        pane(GLASS,.039,.264);
        pane(PAINT,.264,1);
      } else {
        pane(GLASS,.039,.46);
        pane(TRIM,.46,.506);
        pane(GLASS,.506,.876);
        pane(PAINT,.876,1);
      }
      const [a, d] = s < 0 ? [F,D] : [K,E];
      b.patch(GLASS, [sides.map(x=>[x*w*.923,B,a]), sides.map(x=>[x*w*.754,H,d])], [0,0,s]);
    }
    b.box(PAINT, [0, H, (D+E)/2], wid * .766, .072, E-D);
  }
  for (const s of sides) {
    for (const z of axles) {
      // Offset the sidewall from the body to avoid coplanar tire caps.
      const section=profile[type] ? radius*.69 : .336;
      b.cylinder(TIRE,[s*(w+.012-section/2),radius,z],radius,section,[1,0,0],8);
      const rim=(scale)=>series(8,k=>[s*(w+.017),radius*(1+scale*Math.cos(2*Math.PI*k)),
        z+radius*scale*Math.sin(2*Math.PI*k)]);
      b.patch(SATIN,[rim(.53),rim(.001)],[s,0,0]);
    }
    b.box(TAIL, [s*w*.703,tail,l], .421,.076,.026);
    b.box(HEAD, [s*w*.721,head,-l], .316,.081,.028);
    b.box(AMBER,[s*w*.827,tail-.076,l],.134,.068,.047);
  }
}

export function coachwork(type, lod, hero = false, model = type) {
  const b = new Shell(), windows = new Shell(), near = lod === 0;
  if (lod === 2) distant(b, type, model);
  else if (!profile[type]) commercial(b, windows, type, TYPES[type], near);
  else {
    const { len, wid } = TYPES[type], [B, H, r, A, R, F, D, E, K] = profile[model];
    const spec = { W: wid / 2, l: len / 2, B, H, r, A, R, F, D, E, K, near, hero, tall: H > 1.6,
      van: type === 'van', pickup: type === 'pickup', sedan: model === 'sedan',
      alpine: model === 'alpine', sport: model === 'sport', wagon: model === 'wagon' };
    const geom = carBody(b, spec);
    cabin(b, windows, spec, geom);
    fascia(b, spec, geom);
    wheels(b, [A, R], spec.W, r, near, hero);
  }
  if (model === 'alpine') skiBox(b,profile.alpine[1],lod);
  return { solid: b.geometry(), glazing: windows.i.length ? windows.geometry() : null };
}
