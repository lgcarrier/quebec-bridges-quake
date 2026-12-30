// Corrections to the two local skylines. Coordinates are metres east/north
// relative to world.origin. Footprints, building parts and storeys derived from
// © OpenStreetMap contributors (ODbL, https://www.openstreetmap.org/copyright).
// See especially ways 148900276/7, 1450304448, 846284832/3 and 1442849840–2.
// The bake retains whole buildings but omits building:part and the OSM ids.
// Identify each footprint by its rounded bounding-box centre so a missing site
// won't become a second building when the neighbourhood is rebaked.
//
// The tower heights at Jules-Dallaire are tagged in metres. Other heights
// estimate floor spacing, with setbacks and roof equipment simplified to read
// in silhouette from the river. References for form and massing:
// https://reglements.ville.quebec.qc.ca/fr/ressource/ra/R.A.V.Q.1310_FR_001_0001.pdf#page=56
// https://shsaintefoy.com/hotel-quebec/
// https://logisco.com/fr/appartements-a-louer/levis/saint-romuald/le-magnetik
// https://immostar.ca/nouvelles/le-555-accueille-ses-premiers-locataires

const pearl = [.68,.69,.67], silver = [.56,.63,.67], blue = [.21,.34,.43];
const slate = [.16,.20,.24], sand = [.59,.50,.40], clay = [.43,.22,.15];

// [east, north, height to roof, cladding, linear tint]
const sites = [
  // Chemin Saint-Louis, avenue des Hôtels and the route to Laurier.
  [-420,1245,9,'hotel',pearl],       // Sépia
  [-526,1250,15,'office',sand],
  [-411,1435,8,'hotel',sand],
  [-527,1565,12,'hotel',pearl],      // Holiday Inn Express
  [-130,1445,23,'residential',pearl],
  [-68,1520,4,'brick',clay],         // Domaine St-Louis podium
  [-968,1979,8,'concrete',sand],     // Travelodge podium
  [-568,1939,13,'hotel',sand],       // L'Hôtel Québec
  [-500,2005,25,'office',silver],
  [-358,2132,19,'hotel',clay],       // Plaza Québec
  [-206,2255,16,'hotel',slate],
  [-484,2277,19,'office',slate],
  [-514,2372,23,'office',silver],
  [-365,2336,26,'office',blue],
  [-403,2424,30,'office',pearl],
  [-189,2437,31,'office',silver],
  [-106,2340,47,'office',pearl],
  [-68,2359,22,'office',sand],
  [-45,2384,37,'office',slate],
  [-97,2542,69,'office',pearl],      // Jules-Dallaire I + crown
  [-65,2516,14,'glass',blue],        // round atrium
  [-27,2537,39,'office',pearl],      // Jules-Dallaire II + apartments
  [117,2489,45,'hotel',sand],        // Classique
  [75,2603,70,'residential',pearl],  // Le SWL + penthouse
  [14,2659,32,'hotel',slate],        // ALT
  [223,2845,13,'industrial',sand],   // Laurier Québec
  [450,3006,12,'office',sand],       // Place de la Cité podium
  [863,3054,44,'office',pearl],
  [-999,2821,15,'industrial',silver], // centre de glaces
  [-808,3040,40,'residential',pearl],
  [-717,3058,39,'residential',sand],
  [-727,3196,42,'residential',silver],

  // Saint-Nicolas, low workshops on Marie-Victorin then the Loges blocks.
  [-5,-992,10,'industrial',silver],
  [-140,-928,8,'industrial',sand],
  [-244,-906,7,'industrial',slate],
  [-505,-1031,8,'brick',clay],
  [-611,-1587,16,'office',sand],
  [-749,-2149,12,'industrial',blue],
  [-1554,-2151,22,'residential',pearl],
  [-1630,-2243,24,'residential',sand],

  // Saint-Romuald. Long, low rows lead to the commercial buildings on
  // Guillaume-Couture and the separate cluster of mid-rises on Courchevel.
  [669,-1079,12,'residential',pearl],
  [716,-1066,12,'residential',sand],
  [778,-1043,11,'residential',pearl],
  [836,-1025,11,'residential',sand],
  [796,-1620,11,'industrial',sand],
  [870,-1790,11,'industrial',slate],
  [954,-1976,11,'industrial',pearl],
  [1066,-1669,11,'industrial',silver],
  [1270,-1689,10,'industrial',sand],
  [1365,-1271,11,'industrial',silver],
  [1577,-1568,10,'industrial',slate],
  [1754,-1516,27,'residential',clay], // Quartier Sud
  [1817,-1391,34,'residential',silver],
  [1845,-1435,28,'hotel',pearl],      // Hampton
  [1949,-1469,20,'office',slate],
  [1930,-1405,19,'office',blue],
  [1972,-1265,28,'residential',silver],
  [2000,-1316,29,'residential',pearl],
  [2103,-1331,34,'residential',slate], // Humā
  [1983,-1125,20,'office',silver],
  [2094,-1059,20,'office',slate],
  [2199,-998,20,'office',silver],
];

function rectangle(x, y, w, d, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) =>
    [x + (a*w*c - b*d*s)*.5, y + (a*w*s + b*d*c)*.5]);
}

function siteKey(x, y) {
  return Math.round(x) * 10000 + Math.round(y);
}

export function addLandmarks(buildings, skyline, hf) {
  // All of the sites are within the near bake's radius. Distant skyline
  // entries lie outside it and require no deduplication.
  const wanted = new Map(sites.map(site => [siteKey(site[0], site[1]), site]));
  const found = new Map();
  let secondHuma = false;
  for (const b of buildings) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x,y] of b.pts) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const cx = (x0+x1)/2, cy = (y0+y1)/2;
    if (Math.abs(cx-2104) < 35 && Math.abs(cy+1395) < 24) secondHuma = true;
    const k = siteKey(cx, cy), site = wanted.get(k);
    if (!site || found.has(k)) continue;
    const [, , h, style, color] = site;
    b.h = h; b.style = style; b.color = color;
    if (hf) {
      // Level long wings across the slope. The common foundation in
      // districtMesh extends below the lowest corner of the footprint.
      const levels = b.pts.map(([x,y]) => hf.sample(x,y));
      b.base = .5*(Math.min(...levels)+Math.max(...levels));
    }
    found.set(k, b);
  }

  // All upper floors share their support's ground elevation. Keep them in
  // the normal district batches so no landmark needs its own draw call.
  const at = (x,y) => found.get(siteKey(x,y));
  function upper(b, pts, h, style, color) {
    if (!b) return;
    b.detail = false;
    const part = { pts, base:b.base, bottom:b.h, h, style, color, detail:false };
    buildings.push(part);
    return part;
  }
  const cap = (b, x,y,w,d,a,h) => upper(b, rectangle(x,y,w,d,a), h, 'metal', silver);

  // The towers flank a circular lobby. Their two curved, dark-glazed
  // corners rise past the white balconies and end in separate crowns.
  const west = at(-97,2542), atrium = at(-65,2516);
  cap(west, -94,2541,30,24,.75,75);
  const main = at(-27,2537);
  if (main) {
    const inset = scale => main.pts.map(([x,y]) => [-27+(x+27)*scale, 2537+(y-2537)*scale]);
    const belt = upper(main, inset(1.025), 41, 'metal', pearl);
    const suites = upper(belt, inset(.98), 112, 'residential', pearl);
    cap(suites, -26,2538,31,22,.72,120);
  }
  if (atrium) {
    const curve = Array.from({length:16}, (_,i) =>
      [-65+16*Math.cos(i*Math.PI/8),2509+16*Math.sin(i*Math.PI/8)]);
    const skylight = upper(atrium, curve, 18, 'glass', slate);
    upper(skylight, curve, 20, 'metal', pearl);
    const curtain = (pts, peak) => {
      const glazing = upper(atrium, pts, peak, 'glass', [.025,.06,.085]);
      for (const [x,y] of [pts[0],pts.at(-3)]) {
        upper(atrium, rectangle(x,y,2.4,2.4,.72), peak+.25, 'concrete', pearl);
      }
      upper(glazing, pts, peak+1, 'metal', pearl);
    };
    curtain([[-90,2511],[-85,2518],[-78,2524],[-70,2527],[-72,2534],[-96,2515]],74);
    curtain([[-55,2525],[-48,2521],[-42,2515],[-38,2506],[-33,2511],[-51,2532]],119);
    // Vertical fins beside the curtain wall, on the face towards Laurier.
    for (const t of [.19,.43]) {
      const x=-36+15.75*t, y=2507+11*t;
      upper(atrium, rectangle(x,y,3.8,3.3,.61), 110, 'metal', [.05,.08,.11]);
      upper(atrium, rectangle(x+1.1,y-1.6,1.15,1.4,.61), 113, 'concrete', pearl);
    }
  }
  cap(at(75,2603), 74,2604,26,19,.68,74);
  // Place de la Cité. The two towers belong to the same low mall.
  const mall = at(450,3006);
  upper(mall, [[430,2922],[452,2893],[461,2892],[477,2905],[453,2939]], 71, 'glass', blue);
  upper(mall, [[387,3083],[396,3071],[393,3046],[373,3031],[371,3017],[380,3005],
    [394,3003],[407,3011],[407,3016],[432,3035],[449,3043],[450,3058],[438,3070],
    [425,3092],[415,3104],[401,3106],[389,3097]], 55, 'office', sand);

  const stLouis = at(-68,1520);
  upper(stLouis,[[-110,1500],[-72,1463],[-59,1477],[-99,1513]],23,'residential',sand);
  upper(stLouis,[[-59,1556],[-21,1518],[-7,1532],[-47,1567]],23,'residential',sand);
  upper(stLouis,[[-128,1518],[-111,1500],[-47,1567],[-56,1578]],29,'residential',clay);

  // Only the narrow accommodation wings rise above the hotel lobbies.
  const travel = upper(at(-968,1979), rectangle(-980,1986,76,22,-.85), 33, 'hotel', sand);
  cap(travel, -976,1980,20,14,-.85,37);
  upper(at(-568,1939), rectangle(-552,1911,64,14,.71), 24, 'hotel', sand);
  upper(at(-568,1939), rectangle(-546,1947,54,15,-.86), 24, 'hotel', sand);
  cap(at(-358,2132), -360,2135,27,18,.70,23);

  // The first Humā block is already mapped. The second one stands across
  // rue de Courchevel, separate from the older low retail units.
  if (at(2103,-1331) && !secondHuma) {
    buildings.push({pts:rectangle(2104,-1395,76,23,-.22), h:34, style:'residential', color:pearl});
  }
}
