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
function loft(b, mat, levels, near, cap = false) {
  const n = near ? 8 : 4;
  const contour = a => {
    const points = [];
    for (const end of sides) {
      const {w,r} = a;
      for (let i = 0; i < n; i++) {
        const x = w-r+r*Math.cos(i*Math.PI/(2*n));
        points.push(flankPoint(a,end,x*end));
      }
      for (let i = 0; i < n; i++) points.push(flankPoint(a,end,(w-r)*end*(1-i*2/n)));
      for (let i = n; i >= 0; i--) {
        const x = w-r+r*Math.cos(i*Math.PI/(2*n));
        points.push(flankPoint(a,end,-x*end));
      }
    }
    points.push(points[0]);
    return points;
  };
  b.patch(mat,levels.map(contour),[-1,0,-1]);
  if (cap) {
    const a = levels.at(-1);
    b.patch(mat, sides.map(end => series(n*2,k=>flankPoint(a,end,(2*k-1)*a.w))),Y);
  }
}
function pane(b, mat, levels, end, width, lift = .012, count = 12) {
  b.patch(mat, levels.map(a=>series(count,k=>flankPoint(a,end,end*(k*2-1)*width,lift))),[0,0,end]);
}
function sticker(b, mat, x, y, z, w, h, axis) {
  const coords = sides.map(dy=>sides.map(k=>[
    x + axis[2]*k*w*.5, y+dy*h*.5, z-axis[0]*k*w*.5]));
  b.patch(mat,coords,axis);
}
function arch(b,x,z,near) {
  const side = Math.sign(x);
  b.cylinder(RECESS,[x,.512,z],.544,.021,X,near?28:12);
  const curve = (r,offset) => series(near?22:8,t=>[x+side*offset,.51+r*Math.sin(t*Math.PI),z+r*Math.cos(t*Math.PI)]);
  b.patch(TRIM,[curve(.535,.008),curve(.557,.028),curve(.586,.031),curve(.603,-.012)],[side,1,0]);
  b.box(TIRE,[x-side*.166,.298,z+.599],.36,.38,.023);
}
function cluster(b,side,x,y,z,near) {
  b.box(TRIM,[x,y,z],.239,.806,.069);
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
  const n = -l, tail = l, axles = [-3.711,3.579];
  const belt = section(1.384,w,n+.092,tail-.105,.233);
  const shoulder = section(2.622,w-.019,n+.221,tail-.123,.242);
  const header = section(2.963,w-.049,n+.295,tail-.16,.277);
  const crown = section(3.121,w-.084,n+.38,tail-.223,.308);
  const rearWidth = w-.325;
  // Rounded impact strip, wraparound fascia, flared shoulders and A/C enclosure.
  loft(b,TRIM,[section(.291,w-.117,n+.084,tail-.146),section(.319,w-.044,n+.022,tail-.052),
    section(.37,w-.024,n+.008,tail-.038),section(.481,w-.021,n+.008,tail-.028),section(.533,w-.028,n+.046,tail-.051)],near);
  loft(b,PAINT,[section(.486,w-.036,n+.047,tail-.069),section(.591,w-.014,n+.054,tail-.074),
    section(.874,w-.006,n+.061,tail-.077,.201),section(1.068,w-.002,n+.071,tail-.08,.209),belt],near,true);
  loft(b,WHITE,[section(1.152,w+.001,n+.07,tail-.073,.216),section(1.326,w+.001,n+.083,tail-.098,.229),belt],near);
  loft(b,TRIM,[shoulder,header],near);
  loft(b,WHITE,[header,crown,section(3.201,w-.201,n+.53,tail-.382,.307)],near,true);
  loft(b,TRIM,[section(3.188,w-.204,n+1.194,tail-1.236),section(3.257,w-.199,n+1.259,tail-1.32)],near);
  loft(b,WHITE,[section(3.233,w-.202,n+1.248,tail-1.311),section(3.39,w-.226,n+1.701,tail-1.572),section(3.44,w-.314,n+1.877,tail-1.649)],near,true);
  // Open cabin, curved glazing and the destination board above it.
  pane(glass,GLASS,[belt,section(1.936,w-.006,n+.118,tail-.101,.241),shoulder],-1,w-.124,.001,near?18:8);
  pane(b,SIGN,[section(2.646,w,n+.22,tail),section(2.928,w,n+.273,tail)],-1,.942,.029);
  pane(b,SIGN,[section(2.646,w,n,tail-.11),section(2.928,w,n,tail-.139)],1,.882,.024);
  pane(b,WHITE,[belt,shoulder],1,w-.068,.001);
  pane(b,GLASS,[section(1.791,w,n,tail-.09),section(2.556,w,n,tail-.108)],1,rearWidth,.011);
  pane(b,CABIN,[section(1.101,w,n,tail-.064),section(1.569,w,n,tail-.062)],1,.835,.028);
  pane(b,TRIM,[section(1.16,w,n+.054,tail),section(1.384,w,n+.081,tail)],-1,w-.087,.006);
  b.box(CABIN,[0,1.402,n+.656],w*1.763,.118,.629);
  b.box(CABIN,[0,2.612,0],w*1.886,.086,l*2-.835);
  b.box(TRIM,[0,1.04,n+.043],1.367,.155,.044);
  for(let i=0;i<3;i++) b.box(BRUSH,[0,.993+.043*i,n+.017],1.334,.021,.014);
  sticker(b,FLEET,.455,1.02,n+.004,.319,.093,FRONT);
  sticker(b,TRANSIT,0,.805,n+.024,.965,.219,FRONT);
  b.box(TRIM,[0,.449,n-.034],1.86,.125,.091);
  for (const k of sides) {
    const x=k*.578;
    b.box(SATIN,[x,.593,n-.009],.08,.25,.134);
    b.box(TRIM,[x,.594,n-.069],.043,.164,.061);
    b.beam(TRIM,[x,.554,n-.068],[k*.423,.794,n-.023],.036);
  }
  sticker(b,FLEET,-.617,.692,tail-.046,.382,.118,Z);
  for (const side of sides) {
    const x = side*w, normal = [side,0,0];
    for(const z of axles) arch(b,x,z,near);
    // The narrow side frame connects the bowed endcaps without solid infill.
    for (const end of sides) b.patch(TRIM,[belt,shoulder].map(level=>[
      flankPoint(level,end,side*(level.w-.148)), flankPoint(level,end,side*(level.w-.033)),flankPoint(level,end,side*level.w)]),[side,0,end]);
    const left = side < 0;
    const zones = left ? [n+.397,-4.706,-3.271,-1.79,-.318,1.193,2.711,4.191,tail-.39]
      : [n+.395,-4.451,-3.059,-1.631,-.163,1.286,2.744,4.193,tail-.39];
    for(let i=1;i<zones.length;i++) {
      const z0=zones[i-1], z1=zones[i], span=z1-z0, mid=(z0+z1)/2;
      const door=!left && (i===1 || i===5);
      b.box(TRIM,[x-side*.009,2.012,z0],.081,1.297,.071);
      if(door){
        b.box(TRIM,[x+side*.02,1.476,mid],.082,2.302,span-.015);
        for(const k of sides) {
          const z=mid+k*span*.244;
          b.box(SATIN,[x+side*.062,1.494,z],.018,2.221,span*.483);
          b.box(TRIM,[x+side*.076,1.487,z],.019,2.171,span*.454);
          for(const [y,h] of [[1.994,.974],[1.016,.817]])
            b.box(GLASS,[x+side*.093,y,z],.018,h,span*.387);
          b.box(STANCHION,[x+side*.105,1.492,z],.014,.027,span*.384);
          b.box(AMBER,[x+side*.081,1.178,mid+k*span*.487],.054,.062,.063);
        }
        b.box(SATIN,[x+side*.063,.325,mid],.129,.065,span);
      }else{
        glass.patch(GLASS,[[x,1.38],[x-side*.004,2.275],[x-side*.02,2.63]]
          .map(([xx,yy])=>[[xx,yy,z0],[xx,yy,z1]]),normal);
        if (near) {
          b.box(TRIM,[x-side*.011,2.33,mid],.051,.036,span);
          b.box(TRIM,[x-side*.01,2.481,mid],.051,.274,.037);
          b.box(CABIN,[x-side*.134,1.43,mid],.104,.105,span);
          b.cylinder(STANCHION,[x-side*.189,2.012,z1-.093],.016,1.221,Y,8);
          if(i>1) {
            for (const k of sides) {
              const z=mid+k*span*.235;
              b.box(CABIN,[x-side*.378,1.46,z],.43,.569,.103,.105);
              b.box(TRIM,[x-side*.378,1.763,z-.017],.372,.096,.113,.109);
            }
          }
        }
      }
    }
    for (const [y,m,h] of [[1.371,TRIM,.052],[1.312,ACCENT,.052],[2.603,TRIM,.061],[2.951,PAINT,.067],[3.039,SATIN,.029]])
      b.box(m,[x-side*(y>2.9 ? .037 : .008),y,0],.048,h,l*2-.762);
    // High contrast fleet markings remain readable at a distance.
    for (const z of [-4.353,-1.121,1.916,4.895]) b.box(MARKER,[x-side*.031,3.003,z],.092,.067,.143);
    b.box(MARKER,[side*.994,3.044,n+.408],.169,.048,.092);
    b.box(REFLECTOR,[side*.967,3.029,tail-.215],.167,.066,.072);
    const headX=side*.915;
    b.patch(TRIM,[[[side*.619,.598,n+.02],[side*1.064,.562,n+.056],[side*1.21,.586,n+.116]],
      [[side*.654,.847,n+.031],[side*1.038,.951,n+.061],[side*1.207,1.054,n+.124]]],[side,0,-1]);
    b.cylinder(HEAD,[headX,.744,n+.029],.069,.055,Z);
    b.cylinder(HEAD,[headX-side*.165,.722,n+.018],.05,.031,Z);
    b.line(HEAD,[[side*.687,.823,n+.013],[side*1.043,.917,n+.05],[side*1.129,.946,n+.071]],.023);
    b.box(AMBER,[side*1.089,.751,n+.051],.108,.078,.048);
    cluster(b,side,side*1.073,1.427,tail-.065,near);
    const mirror=[x+side*.239,2.159,n+.114];
    b.line(TRIM,[[x-side*.021,2.669,n+.625],[x+side*.211,2.622,n+.407],[mirror[0],2.565,mirror[2]],[mirror[0],2.306,mirror[2]]],.051);
    b.box(TRIM,mirror,.185,.498,.108);
    b.box(GLASS,[mirror[0],2.242,mirror[2]+.053],.166,.291,.023,.079);
    b.box(ALLOY,[mirror[0],2.002,mirror[2]+.056],.162,.129,.021,-.127);
    if (!near) continue;
    b.beam(TRIM,[side*.704,1.379,n+.048],[side*.326,1.718,n+.052],.028);
    b.beam(TRIM,[side*.608,1.408,n+.044],[side*.126,2.327,n+.142],.024);
    if(side<0) b.box(CABIN,[side*.569,1.871,n+1.235],.452,.732,.143);
    for (let j=0;j<4;j++) b.box(BRUSH,[x-side*.183,3.258+j*.029,2.85],.099,.014,1.468);
    for(const z of [n+.903,tail-.89]) {
      b.box(TRIM,[x-side*.19,3.31,z>0?z-.967:z+1.042],.071,.145,.914);
    }
    for(let j=0;j<9;j++) b.box(TRIM,[x,.779+j*.049,tail-.989],.016,.028,1.051);
    if(left) sticker(b,AD,x-.023,.886,.166,4.99,.701,normal);
    else {
      sticker(b,TRANSIT,x+.019,.878,-1.553,2.319,.589,normal);
      sticker(b,FLEET,x+.021,.869,2.024,.538,.181,normal);
      sticker(b,SIGN,x+.026,2.762,-3.67,1.343,.213,normal);
    }
    for (let j=0;j<7;j++) {
      const z = -2.893+j*.921;
      b.box(TRIM,[x,.704,z],.008,.375,.014);
      b.box(SATIN,[x,.604,z+.213],.024,.038,.105);
    }
  }
  if (near) {
    person(b,-.514,1.762,n+1.081);
    b.cylinder(TRIM,[-.515,1.615,n+.805],.173,.036,Z,16);
    b.beam(CABIN,[-.671,1.857,n+1.05],[-.666,1.635,n+.817],.087);
    b.beam(CABIN,[-.345,1.857,n+1.05],[-.355,1.655,n+.817],.087);
    for(const z of [-2.81,1.45,3.386]) person(b,-.885,1.673,z);
    person(b,.886,1.621,1.943);
    for(let j=0;j<11;j++) b.box(SATIN,[0,1.128+j*.041,tail-.021],1.552,.014,.027);
    sticker(b,TRANSIT,0,.966,tail-.036,.868,.184,Z);
    for(const z of [-2.341,1.977]) for (const x of [-.497,.497]) {
      b.cylinder(TRIM,[x,3.434,z],.366,.05,Y,18);
      b.cylinder(RECESS,[x,3.467,z],.316,.023,Y,18);
      for (let j=-3;j<=3;j++) b.box(SATIN,[x+.078*j,3.481,z],.017,.008,.594);
    }
  }
  plate(b,tail-.033,.712,near);
  wheels(b,axles,w,.51,near,false,true);
}

// Conventional tractor, with a sloping bonnet, raised sleeper, fairings, separate
// chassis rails and a fifth wheel under a 37-foot insulated trailer.
function tractor(b,glass,w,l,near) {
  const n=-l, z=d=>n+d, axles=[z(1.426),z(5.885),z(7.087),l-2.155,l-.838];
  const cab=(y,width,front,back,r=.173)=>section(y,width,z(front),z(back),r);
  const waist=cab(1.938,1.145,2.012,4.671,.206);
  const top=cab(2.909,1.1,2.52,4.714,.235);
  // Form the main skin without filling the areas behind the windscreens.
  loft(b,PAINT,[cab(.793,1.067,2.002,4.721),cab(1.55,1.138,1.828,4.696),waist],near,true);
  loft(b,PAINT,[cab(1.732,1.148,3.619,4.701),cab(2.826,1.121,3.574,4.709),cab(3.312,1.04,3.51,4.739)],near,true);
  loft(b,PAINT,[top,cab(3.081,1.113,2.51,4.75),cab(3.237,1.1,2.69,4.814),cab(3.574,1.043,3.129,4.814),cab(3.891,.989,3.751,4.748),cab(3.944,.893,4.039,4.663)],near,true);
  loft(b,PAINT,[cab(.741,.682,.126,2.173),cab(1.396,.742,.092,2.263),cab(1.576,.689,.178,2.263),cab(1.636,.592,.225,2.183)],near,true);
  b.patch(PAINT,[[.205,1.634,.592],[.335,1.688,.662],[1.385,1.87,.776],[2.021,1.935,.919]]
    .map(([d,y,width])=>[-1,-.811,-.661,0,.661,.811,1].map(u=>[u*width,y-.041*u*u,z(d)])),Y);
  for (const side of sides) {
    b.patch(PAINT,[[.201,1.634,.592],[.335,1.688,.662],[1.385,1.87,.776],[2.021,1.935,.919]]
      .map(([d,y,width])=>[[side*.664,1.145,z(d)],[side*width,y-.042,z(d)]]),[side,0,0]);
    b.box(TRIM,[side*.479,.761,z(7.91)],.127,.297,14.464);
    b.box(TRIM,[side*.543,1.048,z(6.101)],.29,.107,2.279);
    b.box(TRIM,[side*.51,.628,l-1.502],.167,.378,2.718);
  }
  pane(glass,GLASS,[waist,cab(2.443,1.121,2.216,4.7,.223),top],-1,.994,.003,near?16:8);
  pane(b,TRIM,[cab(1.865,1.14,1.966,4.701),waist],-1,.996,.036);
  b.box(CABIN,[0,1.931,z(2.449)],2.081,.131,.621);
  b.box(TRIM,[0,2.909,z(2.422)],2.106,.084,.307,-.154);
  b.box(SATIN,[0,2.953,z(2.391)],2.138,.026,.322,-.154);
  // Recessed grille with machined perimeter and fine vertical vanes.
  const face = (y,width,depth) => series(near?18:8,k => {
    const u=k*2-1;
    return [width*u,y,z(depth+.058*u*u)];
  });
  b.patch(ALLOY,[face(.608,.452,.078),face(.674,.543,.043),face(1.482,.588,.036),face(1.57,.515,.047),face(1.608,.344,.076)],FRONT);
  b.patch(RECESS,[face(.641,.414,.063),face(.707,.504,.026),face(1.461,.551,.017),face(1.54,.495,.035),face(1.578,.322,.048)],FRONT);
  const cuts=near?13:6;
  for(let j=-cuts;j<=cuts;j++){
    const x=j*.469/cuts;
    b.beam(SATIN,[x,.703,z(.005+.211*x*x)],[x*1.092,1.523,z(.001+.251*x*x)],near ? .014 : .027);
  }
  b.box(ALLOY,[0,1.293,z(.011)],1.095,.043,.035);
  b.oval(TRIM,[0,1.298,z(-.021)],.281,.178,.072);
  b.oval(ACCENT,[0,1.298,z(-.048)],.171,.108,.032);
  loft(b,SATIN,[cab(.277,1.033,.17,.733),cab(.323,1.206,.04,.865),cab(.502,1.21,.03,.847),cab(.659,1.167,.083,.726)],near,true);
  b.box(RECESS,[0,.464,z(.013)],.943,.089,.038);
  for (const side of sides) {
    const x = side*w;
    const outside=[side,0,0];
    arch(b,x,z(1.426),near);
    // Raised fender wraps the steer tyre from the stacked headlights back to the steps.
    const shell=(out,drop)=>[[.169,.97],[.364,1.103],[.733,1.206],[1.261,1.271],[1.645,1.257],[1.963,1.055],[2.203,.665]]
      .map(([d,y])=>[side*(out-(d<.5?.066:0)),y-drop,z(d)]);
    b.patch(PAINT,[shell(.651,.035),shell(1.139,0),shell(1.243,.049),shell(1.294,.136),shell(1.293,.247)], [side,1,0]);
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
    const corners = [[side*1.145,1.932,z(2.167)],[side*1.142,1.932,z(3.853)],[side*1.104,2.917,z(2.681)],[side*1.105,2.917,z(3.806)]];
    glass.patch(GLASS,[corners.slice(0,2),corners.slice(2)],outside);
    b.line(TRIM,[corners[0],corners[1],corners[3],corners[2],corners[0]],.067);
    b.beam(PAINT,[side*.943,1.924,z(2.071)],corners[0],.169);
    b.patch(PAINT,[[flankPoint(waist,-1,side*.992),corners[0]],[flankPoint(top,-1,side*.992),corners[2]]], [side,0,-1]);
    b.beam(SATIN,[side*1.142,1.951,z(2.741)],[side*1.108,2.887,z(2.908)],.036);
    b.box(TRIM,[side*1.119,2.543,z(4.174)],.028,.321,.605);
    b.box(GLASS,[side*1.137,2.543,z(4.174)],.014,.261,.549);
    for(const y of [2.188,2.651]) b.beam(TRIM,[side*1.119,y,z(2.816)],[side*1.479,y,z(2.57)],.044);
    b.box(TRIM,[side*1.492,2.42,z(2.542)],.205,.608,.138);
    b.box(ALLOY,[side*1.492,2.426,z(2.621)],.181,.551,.039);
    b.cylinder(SATIN,[side*1.101,.786,z(4.063)],.269,1.587,Z,near?22:10);
    for (const band of [3.47,4.666]) b.cylinder(TRIM,[side*1.101,.786,z(band)],.279,.043,Z);
    b.cylinder(SATIN,[side*1.163,2.481,z(4.488)],.092,2.789,Y,16);
    b.cylinder(RECESS,[side*1.163,3.876,z(4.488)],.074,.016,Y,16);
    b.cylinder(ALLOY,[side*1.163,1.94,z(4.488)],.127,1.318,Y,16);
    for (let j=0;j<3;j++) b.box(SATIN,[x-.104*side,.552+j*.16,z(2.719)],.234,.08,.918);
    for (const a of (side>0?[0,.48,.949]:[.48,.949])) b.box(MARKER,[side*a,2.97,z(2.299)],.108,.045,.082);
    b.box(AMBER,[side*1.222,1.017,z(.693)],.092,.066,.133);
    // Latching bonnet, polished air intake and a raked side extractor.
    b.box(TRIM,[side*.742,1.279,z(.689)],.037,.194,.86);
    for (let j=0;j<9;j++) b.beam(SATIN,[side*.776,1.195,z(.373+j*.083)],[side*.776,1.363,z(.301+j*.083)],.027);
    b.cylinder(SATIN,[side*.999,1.654,z(1.913)],.139,.573,Y,16);
    b.cylinder(RECESS,[side*.999,1.826,z(1.913)],.145,.125,Y,16);
    b.cylinder(ALLOY,[side*.999,1.946,z(1.913)],.151,.051,Y,16);
    b.box(TRIM,[side*.78,1.453,z(1.473)],.051,.158,.053);
    b.box(SATIN,[side*.807,1.467,z(1.473)],.015,.06,.063);
    for(const d of [4.114,4.456]) b.box(TRIM,[side*1.101,2.003,z(d)],.114,.884,.041);
    if(!near)continue;
    for(const k of [1.411,1.946,2.474]) b.cylinder(TRIM,[side*1.163,k,z(4.488)],.133,.024,Y);
    b.beam(TRIM,[side*.795,1.91,z(2.012)],[side*.287,2.168,z(2.148)],.037);
    b.beam(TRIM,[side*.855,2.147,z(2.137)],[side*.142,2.132,z(2.104)],.028);
    b.line(TRIM,[[side*1.157,1.939,z(2.146)],[side*1.135,1.194,z(2.302)],[side*1.13,1.087,z(3.71)],[side*1.15,1.941,z(3.837)]],.012);
    b.box(TRIM,[side*1.147,1.819,z(3.651)],.043,.083,.21);
    sticker(b,FLEET,side*1.161,1.603,z(2.94),.607,.19,outside);
    for(let i=0;i<6;i++) b.box(MARKER,[side*1.249,.986,z(2.385+i*.148)],.069,.032,.069);
    b.box(SATIN,[side*1.103,.808,z(2.245)],.272,.58,.038);
    b.box(SATIN,[side*1.103,.795,z(3.223)],.273,.612,.04);
    b.beam(ALLOY,[side*1.17,1.589,z(3.903)],[side*1.154,2.303,z(3.903)],.037);
    for(const y of [1.591,2.288]) b.box(TRIM,[side*1.13,y,z(3.903)],.113,.047,.117);
    for (const d of [5.259,7.721]) b.box(TIRE,[side*1.032,.507,z(d)],.491,.692,.06);
  }
  if(near) {
    person(b,-.568,2.269,z(3.037));
    b.box(TRIM,[0,2.186,z(3.579)],2.038,.634,.139);
    b.cylinder(TRIM,[-.565,2.037,z(2.661)],.202,.051,Z,18);
    b.box(CABIN,[.536,2.174,z(3.173)],.413,.703,.119);
  }
  wheels(b,axles,w,.51,near,false,true);
}

function trailer(b,w,l,near) {
  const front=-l+5.206, depth=l-front, center=(l+front)*.5;
  loft(b,WHITE,[section(1.224,w-.022,front+.024,l-.062),section(1.315,w,front,l-.031,.091),
    section(4.012,w,front,l-.031,.091),section(4.103,w-.037,front+.061,l-.098)],near,true);
  for (const side of sides) {
    const x=side*w, outward=[side,0,0];
    for (const y of [1.249,4.022]) b.box(SATIN,[x,y,center],.034,.13,depth-.119);
    b.box(PAINT,[x,1.736,center],.029,.178,depth-.214);
    b.box(ACCENT,[x,1.921,center],.029,.049,depth-.214);
    sticker(b,HAUL,x+side*.017,2.965,center,6.318,1.545,outward);
    for (let j=0;j<12;j++) {
      const z=front+.51+j*.963;
      b.box(REFLECTOR,[x,1.254,z],.046,.05,.418);
      b.box(WHITE,[x,1.254,z+.394],.046,.051,.339);
    }
    b.box(TRIM,[side*.894,.949,l-1.543],.417,.392,2.749);
    for (const axle of [l-2.155,l-.838]) {
      const arc = (r,x) => series(near?17:8,t=>[x, .51+r*Math.sin(Math.PI*t),axle+r*Math.cos(Math.PI*t)]);
      b.patch(TRIM,[arc(.572,side*.709),arc(.578,side*1.273),arc(.542,side*1.298)],[side,1,0]);
    }
    b.box(TIRE,[side*.994,.512,l-.236],.523,.83,.051);
    b.box(SATIN,[side*.934,.859,2.213],.15,.574,4.101);
    b.box(PAINT,[side*1.011,.882,2.138],.029,.465,3.958);
    b.box(SATIN,[side*.918,.857,.257],.124,.725,.131);
    b.box(TRIM,[side*.918,.496,.257],.33,.076,.289);
    for (const y of [1.299,4.015]) b.box(SATIN,[side*.634,y,l-.032],1.243,.127,.068);
    b.box(WHITE,[side*.634,2.692,l-.021],1.212,2.546,.071);
    b.box(SATIN,[side*1.229,2.658,l],.11,2.744,.084);
    sticker(b,HAUL,side*.632,3.43,l+.022,.953,.255,Z);
    sticker(b,FLEET,side*.633,1.939,l+.022,.585,.166,Z);
    for (const a of [.145,1.071]) {
      b.cylinder(SATIN,[side*a,2.648,l+.052],.023,2.653,Y,8);
      for(const y of [1.482,2.199,2.981,3.817]) b.box(TRIM,[side*a,y,l+.053],.078,.09,.065);
      b.box(TRIM,[side*a,1.716,l+.056],.092,.143,.072);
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
  b.box(TRIM,[0,2.661,l+.032],.045,2.774,.031);
  b.box(WHITE,[0,.488,l-.103],2.489,.116,.104);
  plate(b,l+.052,1.099,near);
}

export function commercial(b, windows, type, { wid, len }, near) {
  const glass = near ? windows : b;
  if (type==='bus') transit(b,glass,wid/2,len/2,near);
  else {
    tractor(b,glass,wid/2,len/2,near);
    trailer(b,wid/2,len/2,near);
  }
}
