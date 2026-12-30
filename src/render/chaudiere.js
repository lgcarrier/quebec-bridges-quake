// Lower Chaudière, ENU metres. OSM way 742062967, part of relation 2167264,
// simplified to the DEM cell size. © OpenStreetMap contributors, ODbL 1.0.
// https://www.openstreetmap.org/way/742062967
// The outline crosses the estuary at the mouth and ends before A-20.
const banks = [
  [167,-2560],[174,-2507],[219,-2421],[221,-2367],[207,-2115],[138,-1974],
  [137,-1864],[148,-1793],[181,-1720],[333,-1484],[353,-1415],[351,-1337],
  [327,-1273],[299,-1229],[298,-1210],[353,-1149],[386,-1085],[451,-1019],
  [533,-973],[628,-935],[768,-896],[961,-866],[1045,-838],[1080,-815],
  [1151,-741],[1193,-683],[1208,-685],[1234,-643],[1281,-625],[1294,-595],
  [1253,-544],[1224,-478],[1139,-402],[1099,-376],[1067,-371],[970,-325],
  [881,-323],[852,-301],[793,-355],[793,-414],[822,-466],[833,-461],
  [833,-498],[864,-553],[920,-607],[1020,-655],[1007,-685],[988,-708],
  [946,-734],[857,-758],[825,-783],[672,-845],[613,-856],[496,-898],
  [401,-951],[345,-1025],[305,-1122],[194,-1210],[171,-1244],[172,-1280],
  [160,-1299],[164,-1322],[198,-1355],[239,-1371],[217,-1430],[217,-1456],
  [173,-1488],[129,-1551],[104,-1577],[89,-1575],[68,-1608],[7,-1667],
  [-4,-1804],[23,-1868],[33,-1955],[94,-2074],[105,-2079],[128,-2204],
  [118,-2307],[97,-2348],[104,-2392],[76,-2437],[61,-2521],[81,-2562],
];

// The terrain bake filled this tributary and raised the former approach
// corridors. Cut it before grading the viaducts. The existing river plane at
// 0 m supplies the water, floes and reflections without another render pass.
export function cutChaudiere(hf) {
  const { n, cell, h } = hf;
  const half = (n-1)/2;
  const span = 72;
  const edges = banks.map(([x,y], i) => {
    const [x1,y1] = banks[(i+1)%banks.length];
    const dx = x1-x, dy = y1-y;
    return { x, y, dx, dy, inv:1/(dx*dx+dy*dy),
      min:Math.min(y,y1)-span, max:Math.max(y,y1)+span };
  });
  for (let j = Math.floor(half+580/cell); j <= Math.ceil(half+2562/cell); j++) {
    const y = (half-j)*cell;
    const row = edges.filter(e => y >= e.min && y <= e.max);
    // Keep the original cliffs where the DEM already includes the mouth.
    // Upstream, blend into the snowy valley floor before the A-20 crossing.
    const fade = Math.min(1, (y+2562)/410, (-y-580)/210);
    if (fade <= 0) continue;
    const scale = fade*fade*(3-2*fade);
    for (let i = Math.floor(half-80/cell); i <= Math.ceil(half+1370/cell); i++) {
      const x = (i-half)*cell, k = j*n+i;
      let inside = false, nearest = span*span;
      for (const e of row) {
        const u = x-e.x, v = y-e.y;
        if ((v < 0) !== (v < e.dy) && u < e.dx*v/e.dy) inside = !inside;
        const t = Math.max(0,Math.min(1,(u*e.dx+v*e.dy)*e.inv));
        const a = u-t*e.dx, b = v-t*e.dy;
        nearest = Math.min(nearest, a*a+b*b);
      }
      if (!inside && nearest >= span*span) continue;
      const d = Math.sqrt(nearest);
      // Shallow apron beneath the treeline followed by a steeper rock face.
      const limit = inside ? -Math.min(4, d*.26) : d*(.085 + d*.011);
      h[k] += Math.min(0, limit-h[k])*scale;
    }
  }
  return (x,y) => x > -80 && x < 1370 && y < -220 && y > -2562 && hf.sample(x,y) < .65;
}
