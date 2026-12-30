// Full-size transit and highway freight vehicles. All dimensions are metres.
// Curved sheet metal is lofted between horizontal sections. Windscreens use the
// same edge function as their frames so the glazing stays flush at both LODs.
import { PAINT, GLASS, TRIM, ALLOY, HEAD, TAIL, AMBER, WHITE, CABIN, RECESS, LENS, TIRE,
  SATIN, REFLECTOR, BRAKE, SIGN, DRIVER, HAUL, TRANSIT, MARKER, FLEET, ACCENT, AD, STANCHION, BRUSH,
  sides, X, Y, Z, mix, series, plate, wheels } from './vehicleParts.js';

const FRONT = [0, 0, -1];

// Section [height, half width, nose, tail, corner radius]. The centre of a
// windscreen projects slightly forward of the A-pillars. Corners turn through 90°.
function section(y, w, front, rear, r = .14) {
  return { y, w, front, rear, r };
}
function flankPoint(a, end, u, lift = 0) {
  const {y, w, front, rear, r} = a;
  const c = end < 0 ? front : rear;
  const bevel = Math.max(0, Math.abs(u) - w + r);
  const inset = r - Math.sqrt(Math.max(0, r*r-bevel*bevel));
  return [u, y, c + end*(lift - inset - .038*(u/w)**2)];
}
function loft(b, mat, levels, near, cap = null, openings) {
  const n = near ? 8 : 4;
  const rings = levels.map(a => sides.map(end => {
    const points = [];
    const {w,r} = a;
    const corner = i => w-r+r*Math.cos(i*Math.PI/(2*n));
    for (let i=0;i<n;i++) points.push(flankPoint(a,end,corner(i)*end));
    for (let i=0;i<n;i++) points.push(flankPoint(a,end,(w-r)*end*(1-i*2/n)));
    for (let i=n;i>=0;i--) points.push(flankPoint(a,end,-corner(i)*end));
    return points;
  }));
  if (openings) {
    for (const [i,end] of sides.entries()) b.patch(mat,rings.map(r=>r[i]),[0,0,end]);
    skirt(b,mat,levels,openings);
  } else {
    b.patch(mat,rings.map(([a,c])=>[...a,...c,a[0]]),[-1,0,-1]);
  }
  // Reuse the actual perimeter at the cap, including the tight corner radii.
  if (cap!==null) {
    const [a,c]=rings.at(-1);
    b.patch(cap,[a,c.reverse()],Y);
  }
}

// Cut the two bus wheel apertures out of the flank itself. Extra stations
// follow the crown of the tyre without adding rings around the entire coach.
function skirt(b,mat,levels,[front,rear]) {
  const rows=[];
  for(let i=1;i<levels.length;i++){
    const a=levels[i-1], c=levels[i];
    const stations=[.51,.72,.957,1.024,1.061,1.076].filter(y=>y>a.y && y<c.y);
    if(i===1) stations.unshift(a.y);
    for(const y of [...stations,c.y]){
      const t=(y-a.y)/(c.y-a.y);
      const at=end=>mix(flankPoint(a,end,a.w)[2],flankPoint(c,end,c.w)[2],t);
      const r=y>=1.08 ? 0 : Math.sqrt(.57**2 - Math.max(0,y-.51)**2);
      rows.push([mix(a.w,c.w,t),y,[at(-1),front-r,front+r,rear-r,rear+r,at(1)]]);
    }
  }
  for(const s of sides) for(const k of [0,2,4]){
    b.patch(mat,rows.map(([x,y,z])=>[[s*x,y,z[k]],[s*x,y,z[k+1]]]),[s,0,0]);
  }
}
// Return the exposed perimeter of a raised panel into its supporting skin.
function returns(b,rows,end,depth,mat=TRIM) {
  const edge=(points,normal)=>b.patch(mat,[points,points.map(([x,y,z])=>[x,y,z-end*depth])],normal);
  for(const side of sides){
    edge(rows.at(side<0?0:-1),[0,side,0]);
    edge(rows.map(row=>row.at(side<0?0:-1)),[side*Math.sign(rows[0].at(-1)[0]-rows[0][0][0]),0,0]);
  }
}
function pane(b, mat, levels, end, width, lift = .012, count = 12, depth = 0) {
  const rows=levels.map(a=>series(count,k=>flankPoint(a,end,end*(k*2-1)*width,lift)));
  b.patch(mat,rows,[0,0,end]);
  if(depth) returns(b,rows,end,depth);
}
function sticker(b, mat, x, y, z, w, h, axis) {
  const coords = sides.map(dy=>sides.map(k=>[
    x + axis[2]*k*w*.5, y+dy*h*.5, z-axis[0]*k*w*.5]));
  b.patch(mat,coords,axis);
}
function arch(b,x,z,near,dual=false) {
  const side = Math.sign(x);
  const depth=dual ? .69 : .385;
  const curve = (r,offset) => {
    const u=x+side*offset;
    return [[u,.304,z+r],...series(near?22:10,t=>[u,.51+r*Math.sin(t*Math.PI),z+r*Math.cos(t*Math.PI)]),[u,.304,z-r]];
  };
  const back=curve(.538,-depth),lip=curve(.538,.004);
  b.patch(RECESS,[back,lip],[0,-1,-1]);
  b.patch(TRIM,[lip,curve(.557,.019),curve(.586,.021),curve(.607,-.055)],[side,1,0]);
  const arc=back.slice(1,-1);
  b.patch(RECESS,[arc.map(([u,,v])=>[u,.304,v]),arc],[side,0,0]);
  b.box(TIRE,[x-side*depth/2,.322,z+.59],depth,.434,.026);
}
export function commercialAxles(type,l) {
  return type==='bus' ? [-3.711,3.579] : [1.426-l,5.885-l,7.087-l,l-2.155,l-.838];
}
function runningGear(b,axles,w,near) {
  for(const z of axles){
    b.cylinder(TRIM,[0,.51,z],.098,2*(w-.18),X,near?12:8);
    for(const s of sides) b.box(RECESS,[s*.477,.628,z],.149,.345,.295);
  }
  wheels(b,axles,w,.51,near,false,true);
}
function cluster(b,side,x,y,z,near) {
  b.box(TRIM,[x,y,z-.045],.239,.806,.159);
  for (const [offset,mat] of [[.254,AMBER],[.014,TAIL],[-.223,BRAKE]]) {
    const p = y+offset;
    b.cylinder(SATIN,[x,p,z+.036],.101,.021,Z,16);
    b.cylinder(mat,[x,p,z+.047],.081,.016,Z,16);
    if (near) b.cylinder(mat===AMBER?MARKER:LENS,[x,p,z+.057],.048,.006,Z,16);
  }
  b.box(AMBER,[x+side*.114,y+.29,z-.041],.046,.064,.093);
}
function person(b,x,y,z) {
  b.oval(CABIN,[x,y,z],.455,.558,.31);
  b.oval(DRIVER,[x,y+.325,z-.035],.163,.217,.192);
  b.oval(TRIM,[x,y+.391,z-.014],.176,.123,.212);
}

function transit(b, glass, w, l, near) {
  const n = -l, tail = l, axles = commercialAxles('bus',l);
  const belt = section(1.384,w,n+.092,tail-.105,.233);
  const middle = section(1.936,w-.006,n+.118,tail-.101,.241);
  const shoulder = section(2.622,w-.019,n+.221,tail-.123,.242);
  const header = section(2.963,w-.049,n+.295,tail-.16,.277);
  const crown = section(3.121,w-.084,n+.38,tail-.223,.308);
  const rearWidth = w-.325;
  // Rounded impact strip, wraparound fascia, flared shoulders and A/C enclosure.
  const bumper=section(.533,w-.028,n+.046,tail-.051);
  const sill=section(.591,w-.014,n+.054,tail-.074);
  const waist=section(.874,w-.006,n+.061,tail-.077,.201);
  const archTop=section(1.08,w-.002,n+.071,tail-.08,.209);
  const stripe=section(1.152,w,n+.076,tail-.083,.216);
  loft(b,TRIM,[section(.291,w-.062,n+.084,tail-.146),section(.319,w-.044,n+.022,tail-.052),
    section(.37,w-.024,n+.008,tail-.038),section(.481,w-.021,n+.008,tail-.028),bumper],near,null,axles);
  loft(b,PAINT,[bumper,sill,waist,archTop],near,null,axles);
  loft(b,PAINT,[archTop,stripe],near);
  loft(b,WHITE,[stripe,section(1.326,w,n+.083,tail-.098,.229),belt],near,CABIN);
  b.box(CABIN,[0,1.323,0],2*w-.092,.142,2*l-.73);
  b.box(TRIM,[0,.774,0],1.154,.948,2*l-.491);
  for(const [a,c] of [[n+.31,axles[0]-.57],[axles[0]+.57,axles[1]-.57],[axles[1]+.57,tail-.31]])
    b.box(TRIM,[0,.356,(a+c)/2],2*w-.134,.114,c-a);
  loft(b,TRIM,[shoulder,header],near);
  loft(b,WHITE,[header,crown,section(3.201,w-.201,n+.53,tail-.382,.307)],near,WHITE);
  const seal=section(3.257,w-.199,n+1.259,tail-1.32);
  loft(b,TRIM,[section(3.188,w-.204,n+1.194,tail-1.236),seal],near);
  loft(b,WHITE,[seal,section(3.39,w-.226,n+1.701,tail-1.572),section(3.44,w-.314,n+1.877,tail-1.649)],near,WHITE);
  // Open cabin, curved glazing and the destination board above it.
  pane(glass,GLASS,[belt,middle,shoulder],-1,w-.145,0,near?18:8);
  const sign=[section(2.646,w,n+.226,tail-.125),section(2.928,w,n+.287,tail-.156)];
  pane(b,SIGN,sign,-1,.942,.009,12,.017);
  pane(b,SIGN,sign,1,.882,.009,12,.017);
  pane(b,WHITE,[belt,middle,shoulder],1,w-.145,0);
  pane(b,GLASS,[section(1.791,w,n,tail-.102),section(2.556,w,n,tail-.12)],1,rearWidth,.009,12,.017);
  b.box(CABIN,[0,1.335,tail-.091],1.664,.466,.104);
  pane(b,TRIM,[section(1.16,w,n+.063,tail),section(1.384,w,n+.081,tail)],-1,w-.087,.006,12,.07);
  b.box(CABIN,[0,1.402,n+.656],w*1.763,.118,.629);
  b.box(CABIN,[0,2.612,0],2*w-.051,.086,l*2-1.1);
  b.box(TRIM,[0,1.04,n+.06],1.367,.155,.08);
  for(let i=0;i<3;i++) b.box(BRUSH,[0,.993+.043*i,n+.017],1.334,.021,.014);
  sticker(b,FLEET,.455,1.02,n+.008,.319,.093,FRONT);
  pane(b,TRANSIT,[section(.696,w,n+.056,tail),section(.915,w,n+.062,tail)],-1,.4825,.003,8);
  b.box(TRIM,[0,.449,n-.034],1.86,.125,.091);
  for (const k of sides) {
    const x=k*.578;
    b.box(SATIN,[x,.593,n-.009],.08,.25,.134);
    b.box(TRIM,[x,.594,n-.069],.043,.164,.061);
    b.beam(TRIM,[x,.554,n-.068],[k*.423,.794,n-.023],.036);
  }
  sticker(b,FLEET,-.617,.713,tail-.075,.341,.103,Z);
  // Tailpipe lip coincides with the traffic exhaust emitter.
  b.cylinder(SATIN,[-.816,.57,tail-.058],.061,.214,Z,near?20:10);
  b.cylinder(RECESS,[-.816,.57,tail+.049],.047,.004,Z,near?20:10);
  for (const side of sides) {
    const x = side*w, normal = [side,0,0];
    for(const [i,z] of axles.entries()) arch(b,x,z,near,i>0);
    const left = side < 0;
    const zones = left ? [n+.534,-4.706,-3.271,-1.79,-.318,1.193,2.711,4.191,tail-.448]
      : [n+.534,-4.451,-3.059,-1.631,-.163,1.286,2.744,4.193,tail-.448];
    // Shared three-level seams close the daylight gaps at both end posts.
    for (const end of sides) b.patch(TRIM,[belt,middle,shoulder].map(level=>[
      flankPoint(level,end,side*(w-.145)),flankPoint(level,end,side*(level.w-.033)),flankPoint(level,end,side*level.w),
      [side*level.w,level.y,end<0?zones[0]:zones.at(-1)]]),[side,0,end]);
    for(const z of zones) b.box(TRIM,[x-side*.009,2.003,z],.062,1.259,.061);
    for(let i=1;i<zones.length;i++) {
      const z0=zones[i-1], z1=zones[i], span=z1-z0, mid=(z0+z1)/2;
      const door=!left && (i===1 || i===5);
      if(door){
        b.box(TRIM,[x-.011,1.476,mid],.05,2.302,span-.015);
        for(const k of sides) {
          const z=mid+k*span*.244;
          b.box(SATIN,[x+.017,1.494,z],.013,2.221,span*.483);
          b.box(TRIM,[x+.024,1.487,z],.014,2.171,span*.454);
          for(const [y,h] of [[1.994,.974],[1.016,.817]])
            b.box(GLASS,[x+.032,y,z],.012,h,span*.387);
          b.box(STANCHION,[x+.032,1.472,z],.012,.027,span*.384);
          b.box(AMBER,[x+.024,1.178,mid+k*span*.487],.038,.062,.063);
        }
        b.box(SATIN,[x+.014,.325,mid],.077,.065,span);
      }else{
        glass.patch(GLASS,[belt,middle,shoulder].map(a=>[[side*a.w,a.y,z0],[side*a.w,a.y,z1]]),normal);
        if (near) {
          b.box(TRIM,[x-side*.011,2.33,mid],.051,.036,span);
          b.box(TRIM,[x-side*.01,2.481,mid],.051,.274,.037);
          b.box(CABIN,[x-side*.134,1.43,mid],.104,.105,span);
          b.cylinder(STANCHION,[x-side*.225,2.012,z1-.093],.016,1.251,Y,8);
          if(i>1) {
            for (const k of sides) {
              const z=mid+k*span*.235;
              b.box(CABIN,[x-side*.378,1.46,z],.43,.569,.103,.105);
              b.box(TRIM,[x-side*.378,1.763,z-.017],.372,.096,.113,.109);
              if(k===1 && (left ? [3,6,7].includes(i) : i===6)) person(b,x-side*.393,1.665,z-.186);
            }
          }
        }
      }
    }
    // End each rub rail at the tangent of its own corner. The roof is
    // narrower and the corner returns are longer than at the waist.
    for(const [y,m,h,inset,start,end] of [
      [1.371,TRIM,.052,.008,.381,.381],[1.312,ACCENT,.052,.008,.381,.381],
      [2.603,TRIM,.061,.018,.501,.412],[2.951,PAINT,.067,.047,.612,.479],
      [3.039,SATIN,.029,.069,.681,.531]
    ]) b.box(m,[x-side*inset,y,(start-end)/2],.048,h,2*l-start-end);
    // High contrast fleet markings remain readable at a distance.
    for (const z of [-4.353,-1.121,1.916,4.895]) b.box(MARKER,[x-side*.031,3.003,z],.092,.067,.143);
    b.box(MARKER,[side*.994,3.044,n+.408],.169,.048,.092);
    b.box(REFLECTOR,[side*.967,3.029,tail-.215],.167,.066,.072);
    const headX=side*.915;
    const surround=[[[side*.619,.598,n+.026],[side*1.064,.576,n+.048],[side*1.21,.595,n+.084]],
      [[side*.654,.847,n+.031],[side*1.038,.951,n+.061],[side*1.207,1.054,n+.102]]];
    b.patch(TRIM,surround,[side,0,-1]);
    returns(b,surround,-1,.067);
    b.cylinder(HEAD,[headX,.744,n+.029],.069,.055,Z);
    b.cylinder(HEAD,[headX-side*.165,.722,n+.024],.05,.044,Z);
    b.line(HEAD,[[side*.687,.823,n+.013],[side*1.043,.917,n+.05],[side*1.129,.946,n+.071]],.023);
    b.box(AMBER,[side*1.089,.751,n+.051],.108,.078,.048);
    cluster(b,side,side*1.073,1.427,tail-.065,near);
    const mirror=[x+side*.239,2.159,n+.114];
    b.line(TRIM,[[x-side*.021,2.669,n+.625],[x+side*.211,2.622,n+.407],[mirror[0],2.565,mirror[2]],[mirror[0],2.306,mirror[2]]],.051);
    b.box(TRIM,mirror,.185,.498,.108);
    b.box(GLASS,[mirror[0],2.242,mirror[2]+.053],.166,.291,.023,.079);
    b.box(ALLOY,[mirror[0],2.002,mirror[2]+.056],.162,.129,.021,-.127);
    if (!near) continue;
    b.cylinder(TRIM,[side*.704,1.361,n+.078],.032,.092,Z,12);
    b.beam(TRIM,[side*.704,1.361,n+.048],[side*.326,1.718,n+.052],.028);
    b.beam(TRIM,[side*.608,1.408,n+.044],[side*.126,2.327,n+.142],.024);
    if(side<0) b.box(CABIN,[side*.569,1.871,n+1.235],.452,.732,.143);
    for (let j=0;j<4;j++) b.box(BRUSH,[x-side*.211,3.258+j*.029,2.85],.048,.014,1.468);
    for(const z of [n+.903,tail-.89]) {
      b.box(TRIM,[x-side*.219,3.31,z>0?z-.967:z+1.042],.048,.145,.914);
    }
    for(let j=0;j<9;j++) b.box(TRIM,[x-side*.004,.779+j*.049,tail-.989],.016,.028,1.051);
    // Keep the vinyl against the taper below the windows, including the
    // inward roll at the bottom of the long advertising panel.
    const graphic=(mat,y,z,width,height)=>{
      const levels=[bumper,sill,waist,archTop,stripe,belt];
      b.patch(mat,series(14,t=>{
        const h=y+height*(t-.5);
        const i=levels.findIndex(a=>a.y>=h);
        const a=levels[i-1], c=levels[i];
        const u=side*(mix(a.w,c.w,(h-a.y)/(c.y-a.y))+.003);
        return sides.map(k=>[u,h,z-side*k*width*.5]);
      }),normal);
    };
    if(left) graphic(AD,.886,.166,4.99,.701);
    else {
      graphic(TRANSIT,.878,-1.553,2.319,.589);
      graphic(FLEET,.869,2.024,.538,.181);
      b.box(TRIM,[x-side*.023,2.762,-3.67],.057,.249,1.398);
      sticker(b,SIGN,x+.008,2.762,-3.67,1.343,.213,normal);
    }
    if(!left) for (const z of [1.712,2.633]) {
      b.box(TRIM,[x-side*.009,.736,z],.018,.375,.014);
      b.box(SATIN,[x-side*.009,.604,z+.213],.022,.038,.105);
    }
  }
  if (near) {
    person(b,-.514,1.762,n+1.081);
    b.cylinder(TRIM,[-.515,1.615,n+.805],.173,.036,Z,16);
    b.beam(CABIN,[-.671,1.857,n+1.05],[-.666,1.635,n+.817],.087);
    b.beam(CABIN,[-.345,1.857,n+1.05],[-.355,1.655,n+.817],.087);
    for(let j=0;j<11;j++) b.box(SATIN,[0,1.128+j*.041,tail-.046],1.552,.014,.035);
    pane(b,TRANSIT,[section(.874,w,n,tail-.077),section(1.058,w,n,tail-.080)],1,.434,.004,8);
    for(const z of [-2.341,1.977]) for (const x of [-.497,.497]) {
      b.cylinder(TRIM,[x,3.434,z],.366,.05,Y,18);
      b.cylinder(RECESS,[x,3.467,z],.316,.023,Y,18);
      for (let j=-3;j<=3;j++) b.box(SATIN,[x+.078*j,3.481,z],.017,.008,2*Math.sqrt(.315**2-(.078*j)**2));
    }
  }
  plate(b,tail-.069,.712);
  runningGear(b,axles,w,near);
}

// Conventional tractor, with a sloping bonnet, raised sleeper, fairings, separate
// chassis rails and a fifth wheel under a 37-foot insulated trailer.
function tractor(b,glass,w,l,near) {
  const n=-l, z=d=>n+d, axles=commercialAxles('semi',l);
  const cab=(y,width,front,back,r=.173)=>section(y,width,z(front),z(back),r);
  const waist=cab(1.938,1.145,2.012,4.671,.206);
  const rake=cab(2.443,1.121,2.216,4.7,.223);
  const top=cab(2.909,1.1,2.52,4.714,.235);
  // Form the main skin without filling the areas behind the windscreens.
  loft(b,PAINT,[cab(.793,1.067,2.002,4.721),cab(1.55,1.138,1.828,4.696),waist],near,CABIN);
  loft(b,PAINT,[cab(1.732,1.148,3.619,4.701),cab(2.826,1.121,3.574,4.709),cab(3.312,1.04,3.51,4.739)],near,PAINT);
  loft(b,PAINT,[top,cab(3.081,1.113,2.51,4.75),cab(3.237,1.1,2.69,4.814),cab(3.574,1.043,3.129,4.814),cab(3.891,.989,3.751,4.748),cab(3.944,.893,4.039,4.663)],near,PAINT);
  // A single bent hood runs from grille to cowl. The top and side returns
  // meet along the same crease instead of crossing on the sloping panel.
  const bonnet=[[.124,1.607,.548,.668],[.213,1.645,.614,.725],[.335,1.688,.662,.742],
    [1.385,1.87,.738,.749],[2.079,1.936,.919,.792]];
  const crown=bonnet.map(([d,y,width])=>[-1,-.811,-.661,0,.661,.811,1].map(u=>[u*width,y-.041*u*u,z(d)]));
  b.patch(PAINT,crown,Y);
  const faceRow=y=>crown[0].map(([x,,d])=>[x*bonnet[0][3]/bonnet[0][2],y,d]);
  b.patch(PAINT,[faceRow(.623),faceRow(1.392),crown[0]],FRONT);
  for (const side of sides) {
    b.patch(PAINT,bonnet.map(([d,y,width,sill])=>[
      [side*.668,.623,z(d)],[side*sill,1.392,z(d)],[side*width,y-.041,z(d)]
    ]),[side,0,0]);
    b.box(TRIM,[side*.479,.761,z(4.278)],.127,.297,7.202);
    for(const d of [5.259,7.721]){
      b.box(SATIN,[side*.86,.845,z(d)],.794,.061,.079);
      b.box(TIRE,[side*.957,.507,z(d)],.642,.692,.048);
    }
  }
  // Deck, fifth-wheel saddle and kingpin bridge the two separate frames.
  b.box(TRIM,[0,.941,z(6.46)],1.188,.102,2.271);
  b.cylinder(BRUSH,[0,1.03,z(6.46)],.502,.106,Y,near?20:10);
  b.cylinder(TRIM,[0,1.135,z(6.46)],.162,.161,Y,12);
  pane(glass,GLASS,[waist,rake,top],-1,.994,0,near?16:8);
  pane(b,TRIM,[cab(1.865,1.14,1.966,4.701),waist],-1,.996,.036);
  b.box(CABIN,[0,1.931,z(2.449)],2.081,.131,.621);
  b.box(TRIM,[0,2.909,z(2.422)],2.106,.084,.307,-.154);
  b.box(SATIN,[0,2.953,z(2.391)],2.138,.026,.322,-.154);
  // Recessed grille with machined perimeter and fine vertical vanes.
  b.box(RECESS,[0,1.11,z(.127)],.992,.825,.132);
  const face = (y,width,depth) => series(near?18:8,k => {
    const u=k*2-1;
    return [width*u,y,z(depth+.058*u*u)];
  });
  const grille=[face(.608,.452,.078),face(.674,.543,.043),face(1.482,.588,.036),face(1.57,.515,.047),face(1.608,.344,.076)];
  b.patch(ALLOY,grille,FRONT);
  returns(b,grille,-1,.104,ALLOY);
  b.patch(RECESS,[face(.641,.414,.063),face(.707,.504,.026),face(1.461,.551,.017),face(1.54,.495,.035),face(1.578,.322,.048)],FRONT);
  const cuts=near?13:6;
  for(let j=-cuts;j<=cuts;j++){
    const x=j*.469/cuts;
    b.beam(SATIN,[x,.703,z(.016+.211*x*x)],[x*1.092,1.523,z(.013+.251*x*x)],near ? .014 : .027,.033);
  }
  b.box(ALLOY,[0,1.293,z(.011)],1.095,.043,.035);
  b.oval(TRIM,[0,1.298,z(-.021)],.281,.178,.072);
  b.oval(ACCENT,[0,1.298,z(-.048)],.171,.108,.032);
  loft(b,SATIN,[cab(.277,1.033,.17,.733),cab(.323,1.206,.04,.865),cab(.502,1.21,.03,.847),cab(.659,1.167,.083,.726)],near,SATIN);
  b.box(RECESS,[0,.464,z(.013)],.943,.089,.038);
  for (const side of sides) {
    const x = side*w;
    const outside=[side,0,0];
    arch(b,x,z(1.426),near);
    // Raised fender wraps the steer tyre from the stacked headlights back to the steps.
    const shell=(out,drop)=>[[.169,.97],[.364,1.103],[.733,1.206],[1.261,1.271],[1.645,1.257],[1.963,1.055],[2.203,.665]]
      .map(([d,y])=>[side*(out-(d<.5?.066:0)),y-drop,z(d)]);
    b.patch(PAINT,[shell(.651,.035),shell(1.139,0),shell(1.243,.049),shell(1.294,.136),shell(1.293,.247)], [side,1,0]);
    // Returns under the raised wing close the view behind the headlamps.
    b.patch(PAINT,[
      [[side*1.217,.644,z(.321)],[side*1.263,.639,z(.865)],[side*1.289,.831,z(.965)]],
      [[side*1.233,.904,z(.312)],[side*1.293,.961,z(.733)],[side*1.293,1.005,z(1.072)]]
    ],outside);
    b.patch(PAINT,[[.158,.659],[.199,1.002],[.251,1.039]].map(([d,y])=>
      [[side*.539,y,z(d)],[side*1.128,y,z(d+.043)],[side*1.218,y,z(d+.171)]]),FRONT);
    b.box(GLASS,[side*.876,.824,z(.174)],.609,.279,.121);
    b.box(HEAD,[side*.874,.933,z(.105)],.524,.029,.034);
    b.box(AMBER,[side*1.119,.794,z(.098)],.082,.111,.053);
    for (const lamp of [.739,.944]) {
      b.cylinder(ALLOY,[side*lamp,.794,z(.104)],.089,.058,Z,12);
      b.cylinder(HEAD,[side*lamp,.794,z(.072)],.056,.036,Z,12);
    }
    b.box(HEAD,[side*.947,.421,z(.049)],.184,.042,.027);
    const corners = [[side*1.145,1.938,z(2.167)],[side*1.142,1.938,z(3.762)],[side*1.104,2.909,z(2.681)],[side*1.105,2.909,z(3.732)]];
    glass.patch(GLASS,[corners.slice(0,2),corners.slice(2)],outside);
    b.line(TRIM,[corners[0],corners[1],corners[3],corners[2],corners[0]],.067);
    b.beam(PAINT,[side*.943,1.924,z(2.071)],corners[0],.169);
    b.patch(PAINT,[waist,rake,top].map(level=>{
      const t=(level.y-waist.y)/(top.y-waist.y);
      return [flankPoint(level,-1,side*.994),corners[0].map((a,i)=>mix(a,corners[2][i],t))];
    }), [side,0,-1]);
    b.beam(TRIM,[side*1.145,1.938,z(2.736)],[side*1.104,2.909,z(2.916)],.058);
    b.beam(SATIN,[side*1.169,1.951,z(2.741)],[side*1.128,2.887,z(2.908)],.022);
    b.box(TRIM,[side*1.119,2.543,z(4.174)],.028,.321,.605);
    b.box(GLASS,[side*1.137,2.543,z(4.174)],.014,.261,.549);
    for(const [y,d] of [[2.188,2.782],[2.651,2.868]]) b.beam(TRIM,[side*1.146,y,z(d)],[side*1.479,y,z(2.57)],.044);
    b.box(TRIM,[side*1.492,2.42,z(2.542)],.205,.608,.138);
    b.box(ALLOY,[side*1.492,2.426,z(2.621)],.181,.551,.039);
    b.cylinder(SATIN,[side*1.101,.786,z(4.063)],.269,1.587,Z,near?22:10);
    for (const band of [3.47,4.666]) b.cylinder(TRIM,[side*1.101,.786,z(band)],.279,.043,Z);
    b.cylinder(SATIN,[side*1.163,2.481,z(4.488)],.092,2.789,Y,16);
    b.cylinder(TRIM,[side*1.163,1.096,z(4.488)],.103,.167,Y,12);
    b.cylinder(RECESS,[side*1.163,3.876,z(4.488)],.074,.016,Y,16);
    b.cylinder(ALLOY,[side*1.163,1.94,z(4.488)],.127,1.318,Y,16);
    b.box(TRIM,[side*1.093,.726,z(2.719)],.152,.478,.974);
    b.box(TRIM,[side*1.16,.986,z(2.719)],.168,.075,.976);
    for (let j=0;j<3;j++) b.box(SATIN,[x-.116*side,.552+j*.16,z(2.719)],.223,.08,.918);
    for (const a of (side>0?[0,.48,.949]:[.48,.949])) b.box(MARKER,[side*a,2.97,z(2.299)],.108,.045,.082);
    b.box(AMBER,[side*1.285,1.017,z(.693)],.036,.066,.133);
    // Latching bonnet, polished air intake and a raked side extractor.
    b.box(TRIM,[side*.742,1.279,z(.689)],.037,.194,.86);
    for (let j=0;j<9;j++) b.beam(SATIN,[side*.768,1.195,z(.373+j*.083)],[side*.768,1.363,z(.301+j*.083)],.027);
    b.cylinder(SATIN,[side*.999,1.654,z(1.913)],.139,.573,Y,16);
    b.box(TRIM,[side*.905,1.466,z(1.912)],.247,.153,.165);
    b.cylinder(RECESS,[side*.999,1.826,z(1.913)],.145,.125,Y,16);
    b.cylinder(ALLOY,[side*.999,1.946,z(1.913)],.151,.051,Y,16);
    b.box(TRIM,[side*.76,1.453,z(1.473)],.051,.158,.053);
    b.box(SATIN,[side*.785,1.467,z(1.473)],.015,.06,.063);
    for(const d of [4.114,4.456]) b.box(TRIM,[side*1.101,2.003,z(d)],.114,.884,.041);
    if(!near)continue;
    for(const k of [1.411,1.946,2.474]) b.cylinder(TRIM,[side*1.163,k,z(4.488)],.133,.024,Y);
    b.beam(TRIM,[side*.795,1.91,z(2.012)],[side*.287,2.168,z(2.148)],.037);
    b.beam(TRIM,[side*.855,2.147,z(2.137)],[side*.142,2.132,z(2.104)],.028);
    b.line(TRIM,[[side*1.157,1.939,z(2.146)],[side*1.135,1.194,z(2.302)],[side*1.13,1.087,z(3.71)],[side*1.15,1.941,z(3.837)]],.012);
    b.box(TRIM,[side*1.147,1.819,z(3.651)],.043,.083,.21);
    sticker(b,FLEET,side*1.144,1.603,z(2.94),.607,.19,outside);
    for(let i=0;i<6;i++) b.box(MARKER,[side*1.246,.986,z(2.385+i*.148)],.024,.032,.069);
    b.box(SATIN,[side*1.103,.808,z(2.245)],.272,.58,.038);
    b.box(SATIN,[side*1.103,.795,z(3.223)],.273,.612,.04);
    b.beam(ALLOY,[side*1.17,1.589,z(3.903)],[side*1.154,2.303,z(3.903)],.037);
    for(const y of [1.591,2.288]) b.box(TRIM,[side*1.13,y,z(3.903)],.113,.047,.117);
  }
  if(near) {
    b.box(CABIN,[-.568,1.981,z(3.024)],.504,.114,.522);
    b.box(CABIN,[-.568,2.281,z(3.222)],.473,.675,.111,.092);
    person(b,-.568,2.269,z(3.037));
    b.box(TRIM,[0,2.186,z(3.579)],2.038,.634,.139);
    b.cylinder(TRIM,[-.565,2.037,z(2.661)],.202,.051,Z,18);
    for(const s of sides) b.beam(CABIN,[-.568+s*.165,2.302,z(3.021)],[-.565+s*.153,2.11,z(2.666)],.085);
    b.box(CABIN,[.536,2.174,z(3.173)],.413,.703,.119);
  }
  runningGear(b,axles,w,near);
}

function trailer(b,w,l,near) {
  const front=-l+5.206, depth=l-front, center=(l+front)*.5;
  loft(b,WHITE,[section(1.224,w-.022,front+.024,l-.062),section(1.315,w,front,l-.031,.091),
    section(4.012,w,front,l-.031,.091),section(4.103,w-.037,front+.061,l-.098)],near,WHITE);
  b.box(TRIM,[0,1.215,center],2*w-.096,.066,depth-.241);
  b.box(TRIM,[0,1.101,l-.039],2*w-.174,.181,.128);
  for (const side of sides) {
    const x=side*w, outward=[side,0,0];
    for (const y of [1.249,4.022]) b.box(SATIN,[x,y,center],.034,.13,depth-.119);
    b.box(PAINT,[x,1.736,center],.029,.178,depth-.214);
    b.box(ACCENT,[x,1.921,center],.029,.049,depth-.214);
    sticker(b,HAUL,x+side*(near ? .009 : .003),2.965,center,6.318,1.545,outward);
    const pitch=(depth-.37)/12;
    for (let j=0;j<12;j++) {
      const z=front+.185+(j+.25)*pitch;
      b.box(REFLECTOR,[x,1.254,z],.046,.05,.418);
      b.box(WHITE,[x,1.254,z+.44],.046,.051,.387);
    }
    // Inboard suspension rails and cross members above the twin tyres.
    b.box(TRIM,[side*.51,1.151,center],.145,.143,depth-.251);
    b.box(TRIM,[side*.51,.842,l-1.502],.167,.541,2.718);
    b.box(TRIM,[side*.858,1.136,l-1.543],.744,.112,2.749);
    for (const axle of [l-2.155,l-.838]) {
      const arc = (r,x) => series(near?17:8,t=>[x, .51+r*Math.sin(Math.PI*t),axle+r*Math.cos(Math.PI*t)]);
      b.patch(TRIM,[arc(.572,side*.559),arc(.578,side*1.273),arc(.542,side*1.298)],[side,1,1]);
    }
    b.box(TRIM,[side*.87,.938,l-.208],.81,.069,.123);
    b.box(TIRE,[side*.956,.512,l-.236],.646,.83,.051);
    for (const z of [.257,2.217,4.131]) b.box(TRIM,[side*.734,1.16,z],.501,.109,.111);
    b.box(SATIN,[side*.934,.859,2.213],.15,.574,4.101);
    b.box(PAINT,[side*1.011,.882,2.138],.029,.465,3.958);
    b.box(SATIN,[side*.918,.857,.257],.124,.725,.131);
    b.box(TRIM,[side*.918,.496,.257],.33,.076,.289);
    for (const y of [1.299,4.015]) b.box(SATIN,[side*.634,y,l-.032],1.243,.127,.068);
    b.box(WHITE,[side*.634,2.692,l-.021],1.212,2.546,.071);
    b.box(SATIN,[side*1.229,2.658,l],.11,2.744,.084);
    sticker(b,HAUL,side*.608,3.43,l+.0175,.842,.226,Z);
    sticker(b,FLEET,side*.608,1.939,l+.0175,.585,.166,Z);
    for (const a of [.145,1.071]) {
      b.cylinder(SATIN,[side*a,2.648,l+.052],.023,2.653,Y,8);
      for(const y of [1.482,2.199,2.981,3.817]) b.box(TRIM,[side*a,y,l+.048],.078,.09,.078);
      b.box(TRIM,[side*a,1.716,l+.051],.092,.143,.084);
      b.box(SATIN,[side*(a+.13*(a<.5?1:-1)),1.724,l+.091],.289,.035,.041);
    }
    for (const y of [1.528,2.418,3.313,3.811]) b.box(SATIN,[side*1.179,y,l+.043],.161,.091,.06);
    b.box(TRIM,[side*.834,1.102,l-.032],.789,.219,.156);
    b.box(SATIN,[side*.906,.86,l-.16],.145,.864,.113);
    for (const [i,m] of [TAIL,BRAKE,AMBER].entries()) {
      b.cylinder(SATIN,[side*(.691+i*.181),1.106,l+.059],.084,.034,Z,12);
      b.cylinder(m,[side*(.691+i*.181),1.106,l+.082],.067,.021,Z,12);
    }
    for (const y of [1.578,3.952]) for(const z of [front+.229,l-.226])
      b.box(MARKER,[x,y,z],.06,.068,.138);
    for (const u of [.142,.263,1.169]) b.box(TAIL,[side*u,4.037,l+.019],.085,.054,.047);
    for (const x of [.36,1.016]) b.box(REFLECTOR,[side*x,.498,l-.038],.451,.071,.068);
    if(!near)continue;
    for(let j=0;j<24;j++){
      const z=front+.258+j*.477;
      b.box(SATIN,[x,2.649,z],.013,2.68,.011);
    }
  }
  b.box(TRIM,[0,2.661,l+.009],.061,2.774,.086);
  b.box(WHITE,[0,.488,l-.103],2.489,.116,.104);
  plate(b,l+.031,1.099);
}

export function commercial(b, windows, type, { wid, len }, near) {
  const glass = near ? windows : b;
  if (type==='bus') transit(b,glass,wid/2,len/2,near);
  else {
    tractor(b,glass,wid/2,len/2,near);
    trailer(b,wid/2,len/2,near);
  }
}
