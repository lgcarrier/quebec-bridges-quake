// Original parametric people. Rest pose faces +Z, metres. One skinned draw per person.
// The 2 x 2 face atlas is an original generated albedo. Tile UVs follow the cheeks,
// nose and chin, blending to the ear colour before the edge of the projection.
import * as THREE from 'three';
import { gpu } from './backend.js';

const PI = Math.PI, { sin, cos } = Math;
const { smoothstep, clamp } = THREE.MathUtils;
const SHELL = 0, FACE = 1, KNIT = 2, STRIPE = 3, RUBBER = 4, HARDWARE = 5, DOWN = 6, HAIR = 7;
const COATS = [
  // shell, shoulder, cap, scarf, pants, skin, hair, high visibility
  [0xe6581d, 0x313746, 0x2e3239, 0x232933, 0x2b3443, 0xbd826c, 0x554338, true],
  [0x197684, 0x203f50, 0xf1dcb5, 0xbb5330, 0x39323a, 0x9a6046, 0x301d19, false],
  [0xbac934, 0x313746, 0xc8481b, 0x383e42, 0x373941, 0xc08971, 0x211d1f, true],
  [0x992641, 0x6b172c, 0xca9c53, 0xd0bbc0, 0x293a4b, 0xc48974, 0x5a3420, false],
];
const TAPE = 0xe3e6da, BLACK = 0x1d2028;
const SEGMENTS = [-1, 1];
export const joints = [
  // parent, x, y, z (world bind pose)
  [-1, 0, .92, 0], [0, 0, 1.035, 0], [1, 0, 1.51, 0],
  ...SEGMENTS.flatMap((s, i) => [
    [0, .095 * s, .92, 0], [3 + 6 * i, .095 * s, .51, 0], [4 + 6 * i, .095 * s, .10, 0],
    [1, .209 * s, 1.415, 0], [6 + 6 * i, .223 * s, 1.125, 0], [7 + 6 * i, .23 * s, .872, 0],
  ]),
];

export function peopleMaterial(atlas) {
  if (gpu) return gpu.winterFabric(atlas);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: .79 });
  mat.customProgramCacheKey = () => 'people-winter';
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec3 surface; varying vec3 vSurface;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurface=surface;');
    sh.fragmentShader = 'varying vec3 vSurface;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        // Metre-space ripstop or ribbing. Filter thread contrast rather than alias at road distance.
        int cloth = int(vSurface.x + .5);
        vec2 texel = vMapUv;
        vec2 foot = fwidth(texel);
        vec2 fiber = cos(texel * vec2(1470., 2540.)) * (1. - smoothstep(vec2(.0006), vec2(.003), foot));
        float yarn = sin(dot(texel, vec2(3260.,-1870.))) * (1. - smoothstep(.0003,.0014,foot.x+foot.y));
        float grain = (fiber.x + fiber.y) * .068 + yarn * .12;
        if (cloth == 2) grain = fiber.x * .25 + fiber.y * .08 + yarn * .18;
        if (cloth == 6) {
          float seam = (texel.y + .005*cos(texel.x*21.)) * 13.;
          float center = abs(fract(seam) - .5);
          float yarnWidth = max(.015,foot.y*13.);
          float stitch = 1. - smoothstep(.0,yarnWidth + .014,center);
          grain += (1. - smoothstep(.0,.021,foot.y)) *
            (.043 * cos(seam * 6.283) - .33 * stitch + .07 * stitch * sin(texel.x*960.));
        }
        if (cloth == 7) grain = .16 * sin(texel.x * 2197. + texel.y * 117.) *
          (1. - smoothstep(.0005,.003,foot.x));
        if (cloth == 1) {
          vec3 face = texture2D(map,vMapUv).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, face * vSurface.z, vSurface.y);
        } else diffuseColor.rgb *= 1. + grain;
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = cloth == 5 ? .27 : cloth == 3 ? .39 :
          cloth == 1 ? .58 : cloth == 2 ? .91 : .72 - grain * .34;
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cloth == 5 ? .8 : .0;')
      .replace('#include <emissivemap_fragment>', 'if (cloth == 3) totalEmissiveRadiance += .18 * diffuseColor.rgb;');
  };
  return mat;
}

// Each row is [height, half width, half depth, z, x]. A joint selector function
// returns [first bone, second bone, blend] to continue sleeves across flexing joints.
export function makePedestrian(style, fine) {
  const [shell, yoke, hat, scarf, denim, skin, hair, worker] = COATS[style];
  const position = [], colors = [], surface = [], uv = [], bones = [], weights = [], indices = [];
  const col = new THREE.Color();
  const rings = (bone, color, type, rows, sides, shape = null) => {
    const n = fine ? sides : Math.max(5, Math.floor(sides * .39));
    const start = position.length / 3;
    const perimeter = PI * Math.max(...rows.map(r => r[1] + r[2]));
    col.set(color);
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, z = 0, x = 0] = rows[j];
      const [a, b = a, k = 0] = typeof bone === 'function' ? bone(y) : [bone];
      for (let i = 0; i <= n; i++) {
        const th = (i / n - .5) * 2 * PI, s = sin(th), c = cos(th);
        const v = { x: x + w * s, y, z: z + d * c, u: i / n * perimeter, v: y, fade: 0, ao: 1 };
        if (shape) shape(v, th, s, c);
        // Local occlusion under the folded scarf, behind its chin opening and
        // along the shoulder seams where sleeves pass beneath the yoke.
        if (v.y < 1.54 && v.y > 1.33 && type !== FACE) {
          const under = smoothstep(v.y, 1.34, 1.464) * (1 - smoothstep(v.y, 1.468, 1.50));
          v.ao *= 1 - .6 * under * (1 - smoothstep(Math.abs(v.x),.1,.21));
        }
        position.push(v.x, v.y, v.z);
        colors.push(col.r * v.ao, col.g * v.ao, col.b * v.ao);
        surface.push(type, v.fade, v.ao); uv.push(v.u, v.v);
        bones.push(a, b, 0, 0); weights.push(1 - k, k, 0, 0);
        if (j && i) {
          const p = start + (j - 1) * (n + 1) + i - 1;
          indices.push(p, p + 1, p + n + 1, p + 1, p + n + 2, p + n + 1);
        }
      }
    }
    for (let i = 1, end = start + (rows.length - 1) * (n + 1); i + 1 < n; i++) {
      indices.push(start, start + i + 1, start + i, end, end + i, end + i + 1);
    }
  };
  const oval = (bone, color, type, x, y, z, w, h, d, n = 12) => {
    const rows = [];
    for (let i = -3; i <= 3; i++) {
      const a = i * PI / 6;
      rows.push([y + h * sin(a), w * cos(a), d * cos(a), z, x]);
    }
    rings(bone, color, type, rows, n);
  };
  const fold = (v, a, s, c) => {
    const ripple = sin(v.y * 104 + s * 4 + 1.6 * cos(3 * a)) + .6 * sin(v.y * 61 - c * 4 + s);
    v.x += s * ripple * .003; v.z += c * ripple * .004;
    v.ao = .91 + .10 * ripple - .18 * Math.abs(s);
  };
  const quilt = (v,a,s,c) => {
    fold(v,a,s,c);
    const panel = (v.y + .005*cos(v.u * 21)) * 13;
    const ridge = cos(panel * PI * 2);
    const loft = ridge * .005 + .002;
    v.x += s * loft; v.z += c * loft;
    v.ao *= .88 + .10 * ridge;
  };
  const tailored = rows => {
    if (!fine) return rows;
    const result = [rows[0]];
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i-1], next = rows[i];
      const count = Math.ceil((next[0]-prev[0]) / .018);
      for (let j = 1; j <= count; j++) result.push(prev.map((v,k) => v + (next[k]-v) * j/count));
    }
    return result;
  };
  const body = y => [0, 1, smoothstep(y, .91, 1.18)];
  // Articulated insulated jacket, tapered waist, yoke and folded high collar.
  const waist = worker ? .189 : .164;
  const coat = [[.845, .204, .142], [.854, .216, .149], [.898, .211, .143], [.97, .209, .142],
    [1.04, waist + .01, .147], [1.10, waist, .138], [1.14, waist + .005, .136], [1.20, .199, .148],
    [1.26, .213, .155], [1.30, .218, .16], [1.35, .22, .16], [1.40, .224, .148],
    [1.44, .216, .128], [1.47, .183, .109], [1.492, .112, .088], [1.502, .07, .067]];
  rings(body, shell, DOWN, tailored(coat), 32, quilt);
  rings(1, yoke, SHELL, coat.slice(10).map(([y, w, d]) => [y, w + .012, d + .012]), 28, fold);
  rings(1, yoke, SHELL, [[1.40,.13,.09,-.071],[1.45,.157,.132,-.070],[1.5,.157,.132,-.063],
    [1.545,.149,.121,-.07],[1.57,.122,.108,-.076],[1.56,.1,.10,-.06]], 28, (v,a,s,c) => {
    fold(v,a,s,c); v.y -= .044*c;
  });
  rings(1, scarf, KNIT, [[1.46,.132,.13,.023],[1.484,.148,.135,.025],
    [1.501,.142,.127,.025],[1.51,.143,.13,.024],[1.528,.136,.122,.022],
    [1.541,.123,.117,.019],[1.55,.125,.113,.018],[1.562,.115,.108,.013],[1.559,.074,.078]], 32, (v,a,s,c) => {
    v.y += .009 * sin(a * 2) - .019 * c; v.ao = (.79 + .21 * sin(v.y * 183)) *
      (1 - .68 * smoothstep(v.y,1.511,1.542) * (1 - smoothstep(Math.abs(v.x),.055,.118)));
  });
  const trim = (from, count, color, type, offset) =>
    rings(body, color, type, tailored(coat.slice(from, from + count)).map(([y,w,d]) => [y,w+offset,d+offset]), 32, quilt);
  if (worker) {
    for (const row of [4, 8]) trim(row, 2, TAPE, STRIPE, .004);
    for (const s of SEGMENTS) {
      for (const z of [-1, 1]) {
        const band = coat.slice(8,15).map(([y,,d], i) => [y,.021,.009, z * (d * .87 + .014),s*(.117 - i*.006)]);
        rings(1, TAPE, STRIPE, band, 10);
      }
    }
  }
  const zip = coat.slice(0,13).map(([y,,d]) => [y,.014,.009,d+.013]);
  rings(body, BLACK, RUBBER, zip, 8);
  if (fine) {
    rings(body, 0x92918b, HARDWARE, zip.map(([y,,,z]) => [y,.0025,.003,z+.007]), 6);
    rings(1, 0xc0beba, HARDWARE, [[1.39,.006,.004,.174],[1.425,.005,.005,.165]], 6);
    if (worker) {
      // Radio clipped to the left shoulder strap with a short whip, ribbed grille
      // and status lamp. Keep its mounting behind the high-visibility band.
      rings(1, BLACK, RUBBER, [[1.298,.029,.014,.169,.087],[1.306,.037,.024,.167,.087],
        [1.403,.037,.022,.158,.087],[1.41,.031,.019,.157,.087]],12);
      rings(1, BLACK, RUBBER, [[1.405,.006,.006,.158,.109],[1.501,.003,.003,.15,.11]],8);
      rings(1, 0x505051, HARDWARE, [[1.408,.008,.009,.157,.078],[1.425,.008,.009,.157,.078]],8);
      oval(1, 0xcee481,STRIPE,.087,1.393,.18,.003,.003,.003,6);
      for (let i=0;i<6;i++) rings(1,0x404245,RUBBER,[
        [1.332+i*.008,.023,.003,.188-i*.0008,.087],[1.335+i*.008,.023,.003,.188-i*.0008,.087]],6);
    } else {
      rings(1,yoke,SHELL,[[1.22,.008,.008,.154,.06],[1.361,.008,.008,.167,.053]],6);
      rings(1,0xd8c6ad,HARDWARE,[[1.327,.004,.006,.171,.053],[1.355,.006,.006,.177,.053]],6);
    }
    for (const s of SEGMENTS) {
      // Wrap the pocket around the tapered waist instead of relying on
      // a planar patch that would disappear into individual quilted panels.
      const pocket = v => {
        const lateral = Math.abs(v.x);
        v.z += .144 * Math.sqrt(1 - (lateral/.205)**2);
        v.ao *= .66 + .29 * smoothstep(v.y,.877,.92);
      };
      rings(body, yoke, SHELL, [[.876,.044,.012,.008,.106*s],[.889,.051,.017,.010,.106*s],
        [.953,.051,.017,.011,.106*s],[1.001,.050,.016,.011,.106*s],[1.013,.045,.009,.007,.106*s]], 18,pocket);
      rings(body, BLACK, RUBBER, [[.979,.049,.008,.027,.106*s],[.988,.053,.010,.027,.106*s],
        [1.006,.052,.008,.023,.106*s],[1.012,.046,.009,.012,.106*s]], 16,pocket);
      oval(body, 0x9e9580, HARDWARE, .106*s, .993, .160, .005,.005,.003, 8);
    }
  }
  // Face projection uses a curved profile, with finer samples at the bridge
  // of the nose and at the lips. Four adults share the same rig, in winter hats.
  rings(2, skin, FACE, [[1.515,.048,.05],[1.594,.056,.055]], 14, v => { v.ao = .24; });
  const head = [[1.538,.018,.024,.062],[1.545,.038,.05,.04],[1.554,.049,.064,.028],
    [1.565,.055,.073,.019],[1.573,.059,.078,.016],[1.579,.061,.08,.015],
    [1.586,.064,.081,.014],[1.594,.067,.085,.009],[1.601,.069,.088,.006],
    [1.607,.071,.09,.004],[1.613,.072,.092,.003],[1.623,.074,.095,.001],
    [1.634,.075,.096,-.001],[1.643,.075,.095,-.002],[1.652,.076,.097,-.002],
    [1.661,.076,.097,-.002],[1.677,.075,.096,-.002],[1.705,.07,.086,-.005],[1.734,.055,.06,-.004]];
  rings(2, skin, FACE, fine ? head : head.filter((_,i) => i % 3 === 0), 60, (v,a,s,c) => {
    const X = Math.abs(v.x), Y = v.y;
    const bump = (x,y,w,h) => Math.exp(-(((X-x)/w)**2 + ((Y-y)/h)**2));
    if (c > 0) {
      v.z += .017*bump(0,1.621,.010,.027) + .019*bump(0,1.606,.015,.010)
        + .009*bump(.015,1.602,.008,.006) + .003*bump(.029,1.618,.016,.013)
        - .006*bump(.032,1.644,.021,.010) + .003*bump(.035,1.66,.023,.008)
        + .004*bump(.008,1.573,.017,.007) - .002*bump(.008,1.566,.02,.004);
    }
    v.u = (style % 2 + clamp(.515 + v.x / .128, .018, .982)) * .5;
    v.v = 1 - (Math.floor(style / 2) + clamp((1.670 - Y) / .128, .018, .982)) * .5;
    v.fade = smoothstep(c,.15,.69) * smoothstep(Y,1.538,1.55) * (1 - smoothstep(Y,1.663,1.674));
    const brim = smoothstep(Y,1.632 + .012*c,1.651 + .024*c);
    const beard = 1 - smoothstep(Y,1.539,1.572);
    v.ao = (.46 + .53 * smoothstep(c,.15,.84)) * (1 - .67*brim) * (1 - .52*beard);
  });
  oval(2, hair, HAIR, 0,1.638,-.048,.078,.093,.066,20);
  for (const s of SEGMENTS) {
    if (fine && worker) {
      // Helix and a recessed concha. Reuse a patch of cheek colour
      // outside the eyes, carrying the skin grain all the way around.
      rings(2, skin, FACE, [[1.590,.004,.006,.014,.071*s],[1.595,.008,.012,.012,.072*s],
        [1.603,.009,.015,.010,.073*s],[1.618,.010,.017,.008,.075*s],
        [1.634,.011,.017,.004,.076*s],[1.644,.008,.013,.001,.076*s],
        [1.647,.004,.008,.001,.076*s]],20,(v,a,x,c) => {
        const hollow = Math.exp(-(((v.y-1.619)/.016)**2 + ((v.z-.015)/.009)**2));
        v.x -= s*.006*hollow;
        v.ao = (.55 - .36*hollow) * (1 - .68 * smoothstep(v.y,1.621,1.647));
        v.u = (style%2 + .5 + s*(.38-.047*c)) * .5;
        v.v = 1 - (Math.floor(style/2) + .47 + (1.62 - v.y)*3.1) * .5;
        v.fade = .83;
      });
      oval(2, 0x713c30, FACE, .074*s,1.616,.021,.004,.010,.004);
    }
    if (!worker) rings(2, hair, HAIR, [[1.481,.011,.011,.035,s*.09],[1.53,.024,.044,-.01,s*.086],
      [1.602,.022,.072,-.023,s*.068],[1.69,.014,.055,-.018,s*.073]],12,fold);
  }
  rings(2, hat, KNIT, [[1.678,.081,.105,-.005],[1.697,.094,.115,-.007],[1.714,.095,.119,-.007],[1.728,.092,.114,-.008],[1.742,.088,.107,-.01],[1.758,.079,.097,-.011],
    [1.773,.067,.083,-.013],[1.789,.039,.049,-.016],[1.798,.014,.018,-.016]], 32, fold);
  rings(2, hat, KNIT, [[1.649,.089,.115,-.003],[1.653,.098,.125,-.003],
    [1.691,.101,.126,-.004],[1.697,.096,.121,-.004]],32,(v,a,s,c) => {
    v.y += .025 * c + .003 * s; v.ao = .89 + .09 * cos(16*a);
  });
  if (fine) {
    rings(2, BLACK, RUBBER, [[1.683,.021,.006,.12],[1.711,.021,.007,.12]], 8);
    for (const s of SEGMENTS) rings(2, TAPE, SHELL, [[1.691,.004,.002,.128,.009*s],[1.705,.003,.002,.128,.002*s]], 5);
  }
  if (style === 1) oval(2,hat,KNIT,0,1.795,-.029,.041,.043,.044,16);
  // Continuous sleeves and pants. Extra rings at flexion points keep their volume.
  for (const [i,s] of SEGMENTS.entries()) {
    const hip = 3 + i*6, arm = hip+3, hand = arm+2;
    const legWeight = y => [hip+1, hip, smoothstep(y, .43,.585)];
    const sleeveWeight = y => [arm+1, arm, smoothstep(y, 1.06,1.19)];
    const leg = [[.145,.069,.076],[.177,.079,.081],[.22,.072,.076],[.288,.071,.08],
      [.37,.078,.085],[.44,.074,.081],[.485,.081,.086],[.51,.081,.088],[.545,.079,.086],
      [.602,.08,.09],[.695,.091,.102],[.81,.096,.11],[.935,.095,.115]];
    rings(legWeight, denim, SHELL, leg.map(([y,w,d])=>[y,w,d,0,.095*s]), 16,fold);
    if (worker) rings(hip+1,TAPE,STRIPE,[[.251,.076,.086,0,.095*s],[.289,.077,.087,0,.095*s]],14,fold);
    rings(hip+2,BLACK,RUBBER,[[.03,.073,.152,.055,.095*s],[.065,.074,.152,.055,.095*s],
      [.093,.071,.145,.05,.095*s],[.129,.07,.092,.01,.095*s],[.19,.069,.077,0,.095*s]],18);
    rings(hip+2,0x17191c,RUBBER,[[0,.076,.153,.055,.095*s],[.033,.078,.156,.055,.095*s],
      [.04,.075,.154,.055,.095*s]],18);
    const sleeve = [[.858,.049,.055],[.881,.057,.058],[.907,.068,.069],[.955,.065,.072],
      [1.026,.072,.078],[1.094,.069,.079],[1.12,.075,.085],[1.152,.076,.082],
      [1.212,.079,.086],[1.302,.082,.089],[1.353,.082,.091],[1.412,.084,.094],
      [1.452,.069,.079],[1.471,.043,.057],[1.48,.009,.011]];
    const axis = y => s * (.23 - .06 * smoothstep(y,1.10,1.50));
    const sleeveRows = tailored(sleeve).map(([y,w,d]) => [y,w,d,0,axis(y)]);
    rings(sleeveWeight,shell,DOWN,sleeveRows.filter(r => r[0] <= 1.353),18,quilt);
    rings(sleeveWeight,yoke,SHELL,sleeveRows.filter(r => r[0] >= 1.353 - 1e-6),18,quilt);
    rings(arm+1,yoke,KNIT,[[.85,.058,.063,0,.23*s],[.889,.066,.069,0,.23*s],[.893,.069,.072,0,.23*s]],14);
    if (worker) for (const index of [3, 9]) {
      const band = sleeve.slice(index,index+2).map(([y,w,d]) => [y,w+.005,d+.005,0,axis(y)]);
      rings(sleeveWeight,TAPE,STRIPE,tailored(band),18,quilt);
    }
    rings(hand,BLACK,RUBBER,[[.748,.019,.031,.01,.23*s],[.775,.031,.05,.006,.23*s],
      [.805,.033,.057,0,.23*s],[.86,.03,.05,0,.23*s],[.885,.025,.046,0,.23*s]],12);
    oval(hand,BLACK,RUBBER,.21*s,.807,.051,.02,.042,.021,10);
    if (fine) {
      for (let k=0;k<4;k++) oval(hand,BLACK,RUBBER,.22*s,.748+k*k*.0015,.041-.023*k,.019,.043,.012,8);
      rings(hand,yoke,KNIT,[[.834,.035,.057,0,.23*s],[.849,.039,.059,0,.23*s]],14);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, values, n] of [['position',position,3],['uv',uv,2],['color',colors,3],['surface',surface,3],['skinWeight',weights,4]]) {
    g.setAttribute(name, new THREE.Float32BufferAttribute(values,n));
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones,4));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}
