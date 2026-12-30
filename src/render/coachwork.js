// Passenger cars, utility vehicles and the shared far-distance silhouettes.
import { TYPES, CAR } from '../sim/sim.js';
import { commercial } from './commercial.js';
import { Shell, sides, Y, Z, series, mix, blend, plate, wheels,
  PAINT, GLASS, TRIM, ALLOY, HEAD, TAIL, AMBER, WHITE, CABIN, RECESS, LENS, SATIN,
  REFLECTOR, BRAKE, BADGE, DRIVER, SENSOR, SHADED, SERVICE, SPORT, TOUR,
  MARKER, FLEET, BRUSH } from './vehicleParts.js';

// Belt height, roof height, wheel radius, front/rear axle, glass footprint and roof stations.
const profile = {
  sedan:  [.969, 1.459, .339, -1.44, 1.39, -1.224, -.283, .696, 1.856],
  hatch:  [1.019, 1.556, .335, -1.28, 1.27, -1.32, -.44, 1.276, 1.913],
  suv:    [1.108, 1.745, .38, -CAR.a, CAR.b, -1.34, -.46, 1.691, 2.226],
  pickup: [1.18, 1.86, .401, -1.78, 1.68, -1.31, -.58, .59, .81],
  van:    [1.15, 2.28, .373, -1.65, 1.64, -2, -1.2, 2.507, 2.593],
};

function carBody(b, spec) {
  const { W, l, B, A, R, r, near, tall, van, pickup } = spec;
  const floor = tall ? .284 : .212, rad = r + (tall ? .064 : .046);
  const edge = pickup || van ? .101 : spec.sedan ? .179 : tall ? .135 : .163;
  const rim = pickup ? BRUSH : tall ? TRIM : PAINT;
  const top = (z) => B - (z < 0 ? (van ? .19 : tall ? .084 : .14) : .025) * Math.pow(z / l, 4);
  const curve = (x, z) => z - Math.sign(z) * edge * (x / W) ** 4 * Math.pow(z / l, 6);
  const width = (z) => W * (1 - .058 * Math.pow(z / l, 18) - .042 * Math.pow(z / l, 52));
  const arches = [];
  const stations = [[-l, floor + .028], [-l + .028, floor+.021], [-l + .081, floor+.011], [-l + .162, floor]];
  for (const axle of [A, R]) {
    const arc = series(near ? 18 : 8, (k) => [axle - rad * Math.cos(Math.PI * k), r + rad * Math.sin(k * Math.PI)]);
    const arch = [[axle - rad - .02, floor], ...arc, [axle + rad + .02, floor]];
    arches.push(arch);
    stations.push([axle - rad - .102, floor], ...arch, [axle + rad + .102, floor]);
    if (axle === A) stations.push([0, floor]);
  }
  stations.push([l - .166, floor], [l - .082, floor+.011], [l - .027, floor+.021], [l, floor + .028]);
  for (const side of sides) {
    const rows = stations.map(([z, bottom]) => {
      const high = top(z), x = width(z);
      const vertex = (u, y) => [side * x * u, y, curve(x * u, z)];
      const end = Math.max(bottom + .063, high - .087);
      return [
        vertex(.952, bottom), vertex(.981, bottom + .04),
        vertex(.997, mix(bottom, end, .21)), vertex(.979, mix(bottom, end, .4)),
        vertex(.988, mix(bottom, end, .68)), vertex(.999, end - .024),
        vertex(1, end), vertex(.994, end + .017), vertex(.966, high - .023),
        vertex(.928, high - .004), vertex(.86, high + .009), vertex(.785, high + .015),
        vertex(.753, high + .031), vertex(.716, high + .032),
        vertex(.63, high + .024), vertex(0, high + .036),
      ];
    });
    const strip = (mat, i, j) => b.patch(mat, rows.map((row) => row.slice(i, j + 1)), [side, .25, 0]);
    strip(TRIM, 0, 1); strip(PAINT, 1, 2); strip(PAINT, 2, 6); strip(PAINT, 6, 11); strip(PAINT, 11, 15);
    for (const [j, arch] of arches.entries()) {
      const axle = [A, R][j];
      const band = (lift, offset) => arch.map(([z, y]) => [
        side * (width(z) + offset), y + lift * Math.max(0, y - r) / rad, z + (z - axle) * lift / rad]);
      b.patch(rim, [band(0, -.03), band(0, .005), band(.022, .008), band(tall ? .05 : .035, -.005)], [side, 0, 0]);
      b.patch(RECESS, [band(0, -.376), band(0, -.028)], [0, -1, 1]);
      // Hardened wheel arch return, dark even when the tread is lit.
      b.patch(TRIM, [band(.008,-.046),band(-.011,-.046),band(-.011,-.018)], [side,-1,0]);
    }
    b.box(TRIM, [side * (W - .064), floor + .02, (A + R) / 2], .113, .115, R - A - rad * 2 - .015);
    b.box(SATIN, [side * (W - .007), floor + .045, (A + R) / 2], .012, .023, R - A - rad * 2 - .048);
    if (pickup) {
      b.box(TRIM, [side*(W+.037), floor-.025, (A+R)*.5], .177, .063, R-A-rad*2-.051);
      b.box(ALLOY, [side*(W+.121), floor-.034, (A+R)*.5], .019, .039, R-A-rad*2-.068);
    }
    if (near) {
      // Wheel-arch splash flaps and raised sill protectors.
      if(tall || spec.hero) {
        for(const axle of [A,R]) b.box(TRIM,[side*(W-.127),floor+.003,axle+rad+.015],.238,.209,.028,.121);
        const x=side*(W-.004);
        b.line(BRUSH,[[x,floor+.113,A+rad+.146],[x,floor+.131,-.53],
          [x,floor+.143,.642],[x,floor+.128,R-rad-.113]],.021);
      }
      // Stamped doors. The front and rear cuts terminate on the fender lip.
      const cuts = [A + rad + .114, pickup ? -.09 : van ? -.53 : .22, pickup ? .716 : R - rad - .124];
      if (van) {
        const cut = [side * (W-.001),B-.31,1.48];
        b.beam(TRIM,cut,[cut[0],cut[1],-.43],.028);
        b.box(TRIM,[side*W,.566,.076],.044,.089,2.286);
        b.box(MARKER,[side*(W+.007),.561,.836],.045,.041,.121);
        b.box(TRIM,[cut[0],floor+.211, -.411],.024,.025,.224);
      }
      for (const [i, z] of cuts.entries()) {
        const delta = i === 2 && !pickup ? .225 : i === 0 ? -.068 : 0;
        b.line(RECESS, [[.983, .055, 0], [.998, .192, 0], [.981, .359, delta * .3], [.99, .599, delta * .7], [1.001, .849, delta], [1.001, .896, delta], [.969, .976, delta], [.924, 1.005, delta]]
          .map(([x, y, dz]) => [x * side * W, mix(floor, top(z), y), z + dz]), .0045);
        if (i > 0 && !(van && i === 2)) {
          const pos = [side * (W-.003), B - .158, z + delta - .147];
          b.oval(SHADED, pos, .022, .061, .219);
          pos[0] += side * .013;
          b.oval(tall ? ALLOY : PAINT, pos, .035, .031, .176);
        }
      }
    }
  }
  b.box(RECESS, [0, floor + .139, 0], (W - .302) * 2, .4, l * 2 - .08);
  // End caps follow the arcs of the hood and trunk.
  for (const end of sides) {
    const z = l * end;
    const w = width(z), y = top(z);
    // The long bumper kick and sculpted shoulder meet the side at the same stations.
    const rows = [[floor + .017, .962, -.023], [floor + .072, .983, -.006], [floor + .126, .991, 0],
      [floor + .164, .998, 0], [floor + .218, 1, -.01], [floor + .281, .998, -.006],
      [y - .27, .997, -.011], [y - .113, 1, -.004], [y - .087, 1, 0], [y - .038, .993, -.002],
      [y - .006, .953, -.003], [y + .02, .87, -.019]].map(([h, scale, shift]) => series(near ? 24 : 10, u => {
      const x = (u * 2 - 1) * w * scale;
      return [x, h, curve(x, z) + end * shift * (1 - (x / w) ** 6)];
    }));
    b.patch(TRIM, rows.slice(0, 3), [0, 0, end]);
    b.patch(PAINT, rows.slice(2, 5), [0, 0, end]);
    b.patch(PAINT, rows.slice(4, 9), [0, 0, end]);
    b.patch(PAINT, rows.slice(8), [0, 0, end]);
    b.patch(PAINT, [rows.at(-1), series(near ? 24 : 10, u => {
      const x = (u * 2 - 1) * w * .85;
      return [x, y + .023, curve(x, z) - end * .06];
    })], Y);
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
  return { top, floor, curve };
}

function cabin(b, windows, spec, geom) {
  const { W, B, H, F, D, E, K, near, van, pickup, tall, sedan, hero, l } = spec;
  const { top } = geom;
  const baseW = van ? .94 : .905, roofW = van ? .864 : pickup ? .822 : tall ? .783 : .738;
  const edges = (end, t) => {
    const foot = end < 0 ? F : K, head = end < 0 ? D : E;
    return [mix(baseW * W, roofW * W, t) + .019 * Math.sin(t * Math.PI),
      mix(top(foot) + .002, H - .058, t), mix(foot, head, t) + end * .035 * Math.sin(t * Math.PI)];
  };
  const face = (end, t, u) => {
    const [w, y, z] = edges(end, t), bow = 1 - u * u;
    return [w * u, y + bow * .027 + t * t * (1-u**8) * .034, z + end * bow * (1 - t * .68) * (van ? .06 : .147)];
  };
  const glazing = near ? windows : b;
  const count = near ? 16 : 6;
  for (const end of sides) {
    const panel = (builder, mat, ts, u0 = -1, u1 = 1) => builder.patch(mat, ts.map(t => series(count, k => face(end, t, mix(u0, u1, k)))), [0, 0, end]);
    const back = end > 0;
    const low = back && !sedan && !pickup ? .124 : .091, high = .896;
    if (van && back) {
      panel(b, PAINT, [0, .5, 1]);
      b.line(TRIM, [0,.5,1].map(t => {
        const q=face(1,t,0);q[2]+=.009;return q;
      }), .018);
      b.box(BRAKE,[0,H-.099,E+.064],.368,.026,.035);
      b.box(TRIM,[.172,B+.049,K+.064],.237,.063,.038);
      b.box(BRUSH,[.174,B+.054,K+.084],.202,.028,.013);
      if(near){
        for (const side of sides) {
          const upperDoor=(u,t,lift)=>{
            // Offset from the same two flat facets as the door, avoiding z-fighting.
            const q=t<.5?blend(face(1,0,u),face(1,.5,u),t*2):blend(face(1,.5,u),face(1,1,u),2*t-1);
            q[2]+=lift;return q;
          };
          const square=(mat,u0,u1,t0,t1,lift)=>b.patch(mat,[t0,.5,t1].map(t=>series(6,k=>upperDoor(side*mix(u0,u1,k),t,lift))),Z);
          square(TRIM,.052,.722,.187,.803,.009);
          square(GLASS,.081,.698,.212,.778,.015);
          for (const [m,y] of [[TAIL,.119],[BRAKE,.283],[AMBER,.48],[TAIL,.645]]) {
            const lo=upperDoor(.871*side,y,.036), hi=upperDoor(.871*side,y+.126,.036);
            b.beam(RECESS,lo,hi,.118,.061);
            lo[2]+=.033;hi[2]+=.033;
            b.beam(m,lo,hi,.084,.031);
          }
          b.line(TRIM,[.143,.204,.381,.555,.605].map((u,i)=>upperDoor(side*u,.236+.017*i,.053)),.014);
        }
        b.patch(FLEET,[.026,.124].map(t=>[.396,.745].map(u=>face(1,t,u)).map(([x,y,z])=>[x,y,z+.024])),Z);
      }
      for (const side of sides) {
        const x = side * .786;
        b.box(TRIM, [x, B + .074, K + .026], .105, .05, .08);
        b.box(TRIM, [x, H - .194, E + .04], .105, .05, .08);
      }
    } else {
      panel(b, back && !sedan ? PAINT : TRIM, [0, low*.67]);
      panel(b, TRIM, [low*.67, low]);
      panel(glazing, GLASS, [low, .46, high], -.935, .935);
      for (const s of sides) {
        panel(b, TRIM, [low, .46, high], .935 * s, .954 * s);
        panel(b, PAINT, [low, .46, high], .954 * s, s);
      }
      panel(b, TRIM, [high, .926]);
      panel(b, PAINT, [.926, 1]);
      if (near && back && !sedan && !pickup) {
        b.line(TRIM, [face(1, low, 0), face(1, .207, -.269), face(1, .212, -.63)].map(([x,y,z]) => [x,y,z+.024]), .019);
        b.line(TRIM, series(6, k => face(1, .207, k * .54 - .636)).map(([x,y,z]) => [x,y,z+.015]), .023);
      }
      if (back && (sedan || pickup)) b.box(BRAKE, [0, H - .067, face(1, .922, 0)[2] + .016], .395, .025, .039);
    }
  }
  // Crown down to the drip rail, with a break at each side glass header.
  b.patch(PAINT, series(4, t => series(count, k => {
    const u = k * 2 - 1, p = blend(face(-1, 1, u), face(1, 1, u), t);
    p[1] += Math.sin(t * Math.PI) * (sedan ? .082 : .058) * (1 - u ** 6);
    return p;
  })), Y);
  for (const side of sides) {
    const flank = (t, u) => {
      const [x, y, z] = blend(edges(-1, t), edges(1, t), u);
      return [x * side, y, z];
    };
    const strip = (builder, mat, levels, a = 0, d = 1) => builder.patch(mat, levels.map(t => [flank(t, a), flank(t, d)]), [side, 0, 0]);
    strip(b, PAINT, [0, .069]);
    strip(b, tall && !hero ? TRIM : ALLOY, [.069, .094]);
    strip(b, TRIM, [.094, .121]);
    strip(b, TRIM, [.906, .925]);
    strip(b, PAINT, [.925, 1]);
    const belt = [.121, .506, .906];
    const post = van ? .345 : pickup ? .59 : sedan ? .502 : .451;
    strip(b, PAINT, belt, 0, .038);
    strip(glazing, GLASS, belt, .038, post - .022);
    strip(b, TRIM, belt, post - .022, post + .024);
    if (van) {
      strip(b, PAINT, belt, post + .024, 1);
      if (near) {
        // Match the panel tessellation so the transfer follows the curved side wall.
        b.patch(SERVICE, [.272,.506,.737].map(t => sides.map(k => {
          const p = flank(t,.644-k*side*.186);
          p[0] += side*.008;
          return p;
        })), [side,0,0]);
        for (const u of [.394,.942])
          b.line(TRIM,[.105,.506,.912].map(t=>flank(t,u)),.011);
        for(const [t0,t1,m] of [[.132,.162,BRUSH],[.178,.191,ALLOY]]) {
          b.patch(m,[t0,t1].map(t=>[.385,.966].map(u=>flank(t,u))
            .map(([x,y,z])=>[x+side*.008,y,z])),[side,0,0]);
        }
        b.box(TRIM,[side*.943,B+.139,.018],.064,.069,.185);
      }
    }
    else {
      const tail = sedan ? .816 : pickup ? .919 : .882;
      strip(glazing, GLASS, belt, post + .024, tail);
      strip(b, PAINT, belt, tail, 1);
      if (near) {
        // Rounded quarter-window trim on the C-pillar.
        const at=(t,u)=>{const p=flank(t,u);p[0]+=side*.009;return p;};
        b.patch(GLASS,[[at(.122,tail-.003),at(.122,tail+.063)],
          [at(.506,tail-.003),at(.506,tail+.052)],
          [at(.895,tail-.003),at(.895,tail+.002)]],[side,0,0]);
        b.line(TRIM,[at(.122,tail+.063),at(.506,tail+.052),at(.895,tail+.002)],.015);
        for (const u of [post-.021,post+.024]) b.line(TRIM,belt.map(t=>at(t,u)),.017);
        b.beam(BRUSH,at(.904,.054),at(.904,tail+.021),.013);
      }
      if (!sedan && !pickup) b.beam(TRIM, flank(.112, .73), flank(.927, .73), .048);
    }
    // Mirrors with a mount, a lower gasket, an amber repeater and recessed reflective glass.
    const m = [side * (W + .094), B + .146, F + .336];
    b.beam(TRIM, flank(.184, .088), m, .047);
    if (near) {
      b.oval(TRIM, m, .271, .159, .162);
      b.oval(PAINT, [m[0], m[1] + .03, m[2] - .019], .265, .116, .147);
      b.oval(GLASS, [m[0], m[1], m[2] + .06], .221, .116, .063);
      b.box(AMBER, [m[0] + side * .066, m[1] - .012, m[2] - .068], .094, .012, .024);
    } else b.box(PAINT, m, .208, .118, .135);
    if (tall && !pickup && !van) {
      const x = side * W * .665;
      b.line(hero ? SATIN : TRIM, [[x, H - .059, D + .21], [x, H + .054, D + .4], [x, H + .067, E - .31], [x, H - .048, E - .129]], .039);
    }
  }
  if (van) {
    // Service ladder attached to three transverse roof racks.
    for(const z of [-.664,.789,2.118]) {
      b.box(BRUSH,[0,H+.138,z],1.899,.069,.076);
      for(const s of sides) {
        b.box(TRIM,[s*.707,H+.052,z],.079,.193,.092);
        b.box(TRIM,[s*.922,H+.179,z],.03,.121,.091);
      }
    }
    if(near) for(const d of [0,.067]) {
      for(const x of [-.721,-.231]) b.box(SATIN,[x,H+.203+d,.681],.056,.067,3.311);
      for(let j=0;j<12;j++) b.box(ALLOY,[-.476,H+.202+d,-.923+j*.289],.476,.034,.053);
      for(const z of [-.693,2.121]) b.box(MARKER,[-.478,H+.248,z],.604,.129,.045);
    }
  }
  if (!sedan && !pickup && !van) {
    const lip = (rise, stretch) => series(count, k => {
      const u = 2*k-1;
      return [u * W * .789, H -.069 + (1-u**4)*.056 + rise, E + stretch - u**6*.042];
    });
    b.patch(TRIM, [lip(-.031,.025), lip(-.021,.147)], [0,-1,0]);
    b.patch(TRIM, [lip(-.021,.147), lip(.012,.157)], Z);
    b.patch(PAINT, [lip(.009,.169), lip(.029,.164), lip(.032,.134), lip(.025,.06), lip(-.003,-.061)], Y);
    b.box(BRAKE, [0, H-.023, E+.155], .409, .022, .014);
  }
  if (pickup) {
    const z = (K + l) * .5;
    b.box(TRIM, [0, B + .04, z], W * 1.77, .071, l - K - .08);
    for (const s of sides) {
      b.box(PAINT, [s * (W - .146), B + .073, z], .123, .19, l - K - .18);
      b.box(TRIM, [s * (W - .146), B + .171, z], .128, .024, l - K - .165);
    }
    b.box(PAINT, [0, B + .061, l - .096], W * 1.695, .201, .149);
    b.box(TRIM, [0, B + .077, l - .015], .236, .061, .018);
    if (near) {
      for (let k=-7;k<=7;k++) b.box(BRUSH,[k*.096,B+.078,z],.044,.018,l-K-.12);
      b.box(BRUSH,[0,B+.164,K+.262],W*1.49,.231,.432);
      b.box(ALLOY,[0,B+.278,K+.259],W*1.526,.031,.45);
      b.box(TRIM,[0,B+.207,K+.479],.171,.046,.012);
      for(const side of sides) {
        const x=side*W*.772;
        b.line(BRUSH,[[x,B+.183,K+.032],[x,B+.509,K+.201],[x,B+.505,K+.371],[x,B+.177,K+.821]],.061);
        b.box(TRIM,[x,B+.16,K+.804],.168,.055,.148);
        b.box(REFLECTOR,[x,B+.055,l-.016],.116,.051,.027);
        b.box(SATIN,[x,B+.175,l-.167],.136,.038,.111);
      }
      b.box(BRUSH,[0,B+.525,K+.279],1.612,.061,.071);
      b.box(BRAKE,[0,B+.546,K+.327],.396,.023,.025);
    }
  }
  if (!near) return;
  // Fixed wipers and seals follow the actual convex windshield.
  for (const side of sides) {
    const blade = series(7,k => {
      const p=face(-1,.102+k*.054,side*(.057+k*.726));
      p[2]-=.016;return p;
    });
    b.line(TRIM,blade,.013);
    b.beam(TRIM,face(-1,.069,side*.685),blade[3],.015);
  }
  if (!pickup && !van) {
    // Flush panoramic top panel. Match the roof's curved cross-section.
    const roof = (u,t,dy) => {
      const p=blend(face(-1,1,u),face(1,1,u),t);
      p[1]+=Math.sin(t*Math.PI)*(sedan ? .082 : .058)*(1-u**6)+dy;
      return p;
    };
    if (!hero) {
      for(const [m,w,d] of [[TRIM,.639,.006],[GLASS,.611,.011]]) {
        b.patch(m,[.151,.25,.5,.75,.794].map(t=>series(10,k=>roof((2*k-1)*w,t,d))),Y);
      }
      b.line(TRIM,series(10,k=>roof((2*k-1)*.617,.5,.018)),.015);
    } else {
      for(const z of [-.187,1.273]) {
        b.box(BRUSH,[0,H+.092,z],1.397,.043,.075);
        for(const s of sides) b.box(TRIM,[s*.621,H+.072,z],.134,.062,.149);
      }
    }
    b.oval(TRIM,[0,H+.073,E-.174],.064,.107,.191);
  }
  // Readable cabin silhouettes behind actual tinted panes.
  b.box(CABIN, [0, B + .021, (F + K) / 2], W * 1.695, .046, K - F - .082);
  b.box(CABIN, [0, H - .063, (D + E) / 2], W * 1.492, .047, E - D - .046);
  // Blacked-out headliner trim connects inner window frames up to the shoulder.
  for (const side of sides) {
    const [x,,z] = edges(side,1);
    b.box(CABIN, [0,H-.078,z-side*.042], x*1.819,.039,.04);
  }
  if (!pickup && !van) b.box(CABIN, [0, B + .057, K - .371], W * 1.625, .043, .444);
  for (const row of [0, 1]) for (const side of sides) {
    const x = side * W * .442;
    const z = row ? K - (sedan ? .887 : .671) : D + .559;
    if (row && (pickup || van)) continue;
    const drop = row ? (sedan ? .108 : .048) : .021;
    b.oval(CABIN, [x, B + .11 - drop, z], .531, .442, .143);
    b.oval(TRIM, [x, B + .314 - drop, z + .026], .251, .178, .144);
    if (!row && side < 0) {
      b.oval(CABIN, [x, B + .145, z - .147], .486, .35, .271);
      b.oval(DRIVER, [x, B + .323, z - .154], .175, .23, .205);
      b.oval(CABIN, [x, B + .27, z - .066], .169, .212, .148);
      b.oval(CABIN, [x, B + .391, z - .135], .189, .123, .207);
    }
  }
  if (hero) {
    b.box(TRIM, [0, H + .052, .417], .673, .092, .608);
    for (const s of sides) {
      b.box(SATIN, [s*.27,H+.09,.415],.012,.026,.563);
      b.oval(GLASS,[s*.315,H+.079,.607],.097,.052,.143);
    }
    b.cylinder(SATIN, [0, H + .088, .417], .155, .061, Y, 32);
    b.cylinder(RECESS, [0, H + .153, .417], .148, .084, Y, 32);
    b.cylinder(SATIN, [0, H + .201, .417], .157, .021, Y, 32);
    b.box(SENSOR, [0, H + .145, .566], .047, .011, .006);
  }
}

function fascia(b, spec, geom) {
  const { W, l, near, tall, sedan, pickup, hero, van } = spec;
  const { curve, top, floor } = geom;
  for (const end of sides) {
    const z = l * end, rear = end > 0;
    const high = top(z);
    const face = (x, y, lift = .01) => [x, y, curve(x, z) + end * lift];
    const ribbon = (mat, coords, lift, thickness) => {
      b.patch(mat, coords.map(([x, bottom, upper]) => [face(x, bottom, lift), face(x, upper ?? bottom + thickness, lift)]), [0, 0, end]);
    };
    const band = (mat, w, y, h, lift, taper = 0) => ribbon(mat, series(near ? 10 : 4, u => {
      const t = u * 2 - 1;
      return [w * t, y + taper * t * t, y + h];
    }), lift);
    const led = high - (tall ? .19 : .169);
    const lower = floor + .065;
    if (rear) {
      const py = led - (tall ? .22 : .164);
      if (near) {
        // Inset plate surround, shadowed pocket and a satin lift handle.
        const pocket = (w, h, depth) => series(8, u => face((2*u-1)*w, py+h, depth));
        b.patch(SHADED,[pocket(.257,-.109,.005),pocket(.293,.092,.006)],Z);
        b.patch(PAINT,[pocket(.303,-.131,.005),pocket(.287,-.117,.02),pocket(.254,-.103,.006)],Z);
        b.patch(SHADED,[pocket(.294,.092,.008),pocket(.287,.107,.038)],Z);
        b.patch(PAINT,[pocket(.287,.107,.038),pocket(.29,.116,.037),pocket(.321,.148,.005)],Z);
        for (const side of sides) {
          const flank = (w, h, lift) => face(side*w,py+h,lift);
          b.patch(PAINT,[[flank(.246,-.107,.005),flank(.292,-.124,.014),flank(.329,-.131,.002)],
            [flank(.292,.104,.009),flank(.297,.113,.033),flank(.326,.148,.002)]],Z);
        }
      }
      plate(b, l + .015, py, near);
      if (van) {
        // Locking seam and non-slip rear step for the paired cargo doors.
        b.line(TRIM,[face(0,py+.166,.012),face(0,high+.031,.012)],.015);
        b.box(TRIM,[0,lower+.054,l+.062],1.622,.129,.17);
        b.box(BRUSH,[0,lower+.117,l+.059],1.583,.024,.157);
        for(const s of sides) {
          b.box(REFLECTOR,[s*.697,lower+.042,l+.148],.158,.029,.011);
          b.box(BRUSH,face(s*.651,py+.019,.03),.117,.067,.037);
          b.box(TRIM,face(s*.687,py+.019,.05),.026,.083,.024);
        }
        if (near) for(let j=-13;j<=13;j++)
          b.box(TRIM,[j*.049,lower+.128,l+.063],.021,.009,.105);
      }
      band(TRIM, W * .8, lower - .066, .105, .013, .016);
      if (near) {
        const bumper = (h, dx) => series(18,u => {
          const x = 2*u-1;
          return face(x*W*.907,lower+h+.012*x*x,dx*(1-x**8));
        });
        b.patch(TRIM, [bumper(-.08,.023), bumper(.02,.039), bumper(.038,.046)],Z);
        b.patch(SATIN, [bumper(.038,.046),bumper(.052,.052)],Z);
        b.patch(PAINT, [bumper(.052,.052),bumper(.111,.052),bumper(.149,.032)], Z);
        b.patch(PAINT, [bumper(.149,.032), bumper(.168,.001)], Y);
        band(RECESS, W * .703, lower + .171, .005, .013);
        band(TRIM, .254, py+.093, .013, .039);
        band(ALLOY, .254, py+.106, .011, .043);
        // Enamel emblem and the lettering under it.
        if (!van) {
          b.oval(TRIM, [0, led + .047, l + .015], .117, .082, .036);
          for(const side of sides) b.beam(ALLOY, [side*.038, led + .023, l + .036], [0, led + .073, l + .036], .011);
        }
        if (tall && !pickup && !van) b.patch(BADGE, [led - .057, led - .01].map(y => [-.196, .196].map(x => face(x, y, .029))), Z);
        if (!tall) {
          const lip = (h,d) => series(16,k=>face((2*k-1)*W*.819,high+h,d));
          b.patch(PAINT, [lip(-.012,.002),lip(.012,.031),lip(.029,.028),lip(.041,.012),lip(.027,-.113)], Z);
        }
        if (!van && !pickup) for (let i = -3; i <= 3; i++) b.box(RECESS, [.115 * i, floor, l - .006], .024, .104, .132, -.21);
      }
      if (sedan) {
        // A model-specific lighting option. A narrow light blade joins the two rear clusters.
        band(TOUR,W*.437,led+.066,.017,.035);
      }
      if (near) {
        b.box(TRIM,[0,py+.122,l+.047],.061,.031,.04);
        b.cylinder(GLASS,[0,py+.121,l+.07],.009,.011,Z,10);
        for(const side of sides) {
          b.box(WHITE,[.196*side,py+.091,l+.044],.054,.012,.008);
          for(const u of [.331,.541]) b.cylinder(BRUSH,face(side*W*u,lower+.107,.057),.011,.01,Z,10);
        }
      }
      if (tall && !pickup && !van) {
        band(TRIM, W*.53, led+.081, .045,.024);
        band(hero ? TAIL : SATIN, W*.531, led+.092, .009,.03);
      }
    } else {
      const length = pickup ? .341 : tall ? .227 : .169;
      band(TRIM, W * .484, led - length-.021, .127+length, .013, .071);
      band(ALLOY, W * .469, led - length-.013, .112+length, .017, .068);
      band(RECESS, W * .454, led - length, .088+length, .021, .066);
      band(TRIM, W * .853, lower - .028, .128, .015, .038);
      band(RECESS, W * .56, lower - .014, .093, .02);
      if (near) {
        if (pickup) {
          for (let i = -4; i<=4; i++)
            b.box(BRUSH,[.092*i,led-.122,-l-.027],.037,.343,.032);
          for (let j=0;j<3;j++) band(ALLOY,W*.451,led+.05-j*.153,.037,.049,.019);
          for(const x of [-.276,0,.276]) b.box(MARKER,[x,led+.084,-l-.053],.071,.022,.024);
        } else if (tall) for (let i = 0; i < 4; i++)
          band(i % 2 ? SATIN : ALLOY, W*.423, led+.051-i*.053, .014, .03, .008);
        else for (let i = -6; i <= 6; i++)
          b.box(SATIN, [i * .061 * W, led-.02, -l - .028], .011, .201 - .001 * i * i, .011);
        band(PAINT, W*.875,lower+.115,.044,.023,.018);
        band(SATIN, W*.817,lower-.036,.024,.027,.008);
        band(ALLOY, .212, led - .005, .021, .047);
        b.oval(ALLOY, [0, led, -l - .056], .111, .087, .036);
        b.oval(TRIM, [0, led, -l - .072], .081, .061, .019);
      }
    }
    for (const s of sides) {
      const glass = rear ? LENS : GLASS;
      const w = W * s;
      const lo = pickup && rear || van && rear ? .668 : rear ? (hero ? .25 : .363) : .47;
      const mid = mix(lo, .917, .52);
      const height = rear && (pickup || van) ? .201 : .066;
      const y = led - height + .043;
      const u = rear && sedan ? .042 : rear && !tall ? .025 : -.004;
      const coords = [[w * lo, y + u + .008, led + .093], [w * mid, y - .014, led + .131], [w * .907, y, led + .148]];
      ribbon(TRIM, coords, .014);
      ribbon(glass, coords.map(([x, a, h]) => [x, a + .009, h - .014]), .021);
      ribbon(rear ? TAIL : HEAD, [[w * (lo + .021), led + .058], [w * mid, led + .084], [w * .906, led + .119]], .032, near ? .017 : .042);
      if (rear) {
        ribbon(sedan ? SPORT : TAIL, [[w * (lo + .008), y + u + .012, led + .063], [w * (lo + .052), y + u + .016, y + u + .034], [w * mid, y, y + .016], [w * .904, y + .021, y + .039]], .034);
        ribbon(AMBER, [[w * mid, led + .017], [w * .892, led + .027]], .037, .034);
        ribbon(TRIM, [[w * .584, lower + .089], [w * .831, lower + .087]], .059, .037);
        ribbon(REFLECTOR, [[w * .607, lower + .096], [w * .809, lower + .095]], .061, .021);
        if (near) {
          for (let i = 0; i < 6; i++) {
            const a = mix(mid, .9, i / 6);
            ribbon(sedan ? TOUR : BRAKE, [[w * a, led + .037 + .002 * i], [w * (a + .026), led + .041 + .002 * i]], .03, .034 + .003 * i);
          }
          const x = w * .641;
          const tip = (r, h, lift) => series(20,u => {
            const a = u*2*Math.PI;
            return face(x+r*Math.cos(a),floor+.025+h*Math.sin(a),lift);
          });
          if (!van && !pickup) {
            b.oval(RECESS,face(x,floor+.027,.024),.265,.174,.064);
            b.patch(SATIN,[tip(.102,.06,.026),tip(.097,.054,.063)],Z);
            b.patch(ALLOY,[tip(.097,.054,.063),tip(.083,.041,.069)],Z);
            b.patch(RECESS,[tip(.083,.041,.069),tip(.078,.039,.031)],Z);
          }
          b.line(RECESS, [face(w * .701, lower + .173), face(w * .693, lower + .209), face(w * .582, y - .012)], .005);
          b.line(RECESS, [face(w * .559, led + .124), face(w * .686, high, .008)], .005);
        }
      } else {
        ribbon(AMBER, [[w * .832, y + .007], [w * .917, y + .022]], .035, .052);
        ribbon(TRIM, [[w*.607,lower+.047,led-.181],[w*.731,lower+.081,led-.106],[w*.875,lower+.163,led-.071]], .031);
        if(tall) for(let i = 0; i<3; i++)
          ribbon(RECESS,[[w*.667,led-.201+i*.036],[w*.846,led-.173+i*.036]],.036,.019);
        if (near) {
          for (const a of [.576, .719]) {
            b.cylinder(ALLOY, face(w * a, led + .026, .03), .048, .021, Z);
            b.cylinder(HEAD, face(w * a, led + .026, .043), .03, .009, Z);
          }
          ribbon(HEAD, [[w * .672, lower + .031], [w * .782, lower + .035]], .028, .016);
        }
      }
      if (near) {
        // Wraparound marker and return cut into the quarter panel.
        b.patch(rear ? LENS : AMBER, [0, 1].map(t => [
          face(w * .905, mix(y + .006, led + .14, t), .023),
          [w * .95, mix(y + .032, led + .129, t), z - end * .127],
          [w * .984, mix(y + .056, led + .118, t), z - end * .208],
          [w * .999, mix(y + .112, led + .097, t), z - end * .342],
        ]), [s, 0, end]);
        if (rear) {
          b.patch(TAIL, [0,1].map(t => [face(w*.905,led+.119+t*.017,.034),
            [w*.955,led+.101+t*.013,z-end*.124],[w*.99,led+.089+t*.009,z-end*.211],
            [w*1.001,led+.092+t*.006,z-end*.313]]), [s,0,end]);
        }
      }
    }
  }
}

// At several hundred metres preserve the profile, changing lamps and two-tone silhouette.
function distant(b, type) {
  const { len, wid } = TYPES[type], l = len / 2, w = wid / 2;
  if (!profile[type]) {
    const bus = type === 'bus';
    if (bus) {
      b.box(PAINT, [0,.896,0], wid, 1.071, len);
      b.box(GLASS, [0,2.11,0], wid, 1.357, len);
      b.box(WHITE, [0,2.976,0], wid, .38, len);
      b.box(SATIN, [0,3.286,0], wid-.56, .264, len-2.76);
    } else {
      b.box(WHITE, [0,2.66,2.603], wid, 2.881, len-5.206);
      b.box(PAINT, [0,1.191,-l+1.128], wid*.673, 1.283, 2.256);
      b.box(PAINT, [0,2.21,-l+3.411], wid*.876, 3.431, 2.556);
      b.box(GLASS, [0,2.406,-l+2.283], wid*.811, 1.012, .105, .462);
      b.box(BRUSH, [0,1.243,-l], 1.28, 1.094, .018);
    }
    b.box(TRIM, [0, .431, 0], wid - .14, .841, len - .316);
  } else {
    const [B, H, , , , F, D, E, K] = profile[type];
    b.box(PAINT, [0, (B + .185) / 2, 0], wid, B - .185, len);
    b.box(RECESS, [0, .165, 0], wid * .9, .29, len - 1.03);
    for (const s of sides) {
      b.patch(GLASS, [[[s*w*.923,B,F],[s*w*.923,B,K]],[[s*w*.754,H,D],[s*w*.754,H,E]]],[s,0,0]);
      const [a, d] = s < 0 ? [F,D] : [K,E];
      b.patch(GLASS, [sides.map(x=>[x*w*.923,B,a]), sides.map(x=>[x*w*.754,H,d])], [0,0,s]);
    }
    b.box(PAINT, [0, H, (D+E)/2], wid * .766, .072, E-D);
  }
  for (const s of sides) {
    b.box(TAIL, [s * w * .703, .82, l], .421, .104, .026);
    b.box(HEAD, [s * w * .721, .748, -l], .316, .103, .028);
    b.box(AMBER, [s * w * .883, .73, l], .112, .08, .047);
  }
}

export function coachwork(type, lod, hero = false) {
  const b = new Shell(), windows = new Shell(), near = lod === 0;
  if (lod === 2) distant(b, type);
  else if (!profile[type]) commercial(b, windows, type, TYPES[type], near);
  else {
    const { len, wid } = TYPES[type], [B, H, r, A, R, F, D, E, K] = profile[type];
    const spec = { W: wid / 2, l: len / 2, B, H, r, A, R, F, D, E, K, near, hero, tall: H > 1.6,
      van: type === 'van', pickup: type === 'pickup', sedan: type === 'sedan' };
    const geom = carBody(b, spec);
    cabin(b, windows, spec, geom);
    fascia(b, spec, geom);
    wheels(b, [A, R], spec.W, r, near, hero);
  }
  return { solid: b.geometry(), glazing: windows.i.length ? windows.geometry() : null };
}
