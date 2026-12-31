// Road-local coordinates. The fixed spacing of each support also defines
// the socket in the tubular rail. The Québec roadway is offset from the truss.
export const shorePortals=[
  {s:558,qb:false,first:0}, {s:-606,qb:false,first:2},
  {s:558,qb:true,first:4}, {s:-557,qb:true,first:6},
];
export const markers=[
  {s:-494,title:'Pont',place:'Pierre-Laporte'},
  {s:486,title:'Québec',place:'Sainte-Foy'},
];
export const portalHalf=.67, markerHalf=.51;
export const railAxis=(qb,side)=>qb && side<0 ? .33 : side*13.45;

// Regional openings match the paved noses and gore markings on both shores.
export function regionMouths(spec,side) {
  const a=spec.half+124,b=spec.half+192;
  return side>0 ? [[-b,-a],[a,b]] : [];
}
// Offset from the inside face by the mirrored wall's 25 cm base and 2 cm inset.
export const leftRail=spec=>spec.narrow ? spec.leftEdge-.27 : railAxis(false,-1);
export const shortPole=spec=>!['ch','cf'].includes(spec.id);
// Centre and half-length of the overhead steel, in bridge coordinates.
// Clearcoat, windshield reflections and pavement sample the same shadow.
export const overhead={
  qb:[0,426.9],jc:[130,294],vi:[0,520],hm:[128,148],lt:[0,168],
};
export function regionLights(spec) {
  const lamps=[],step=spec.id==='cf'?96:48;
  for(let s=Math.ceil(spec.min/step)*step;s<spec.max;s+=step) {
    for(const side of spec.id==='cf'?[1]:[-1,1]) {
      if(regionMouths(spec,side).some(([a,b])=>s>=a&&s<=b)) continue;
      lamps.push({s,side,id:lamps.length});
    }
  }
  return lamps;
}

export function regionMarkers(spec) {
  const destination={
    jc:'Ville-Marie',ch:'Île des Sœurs',hm:'Montréal',vi:'Pointe-Saint-Charles',
    lt:'Mauricie',cf:'Île-du-Prince-Édouard',
  }[spec.id];
  return [{s:-spec.half-98,title:'Pont',place:spec.name.slice(5)},
    {s:spec.half+122,title:destination,place:spec.to}];
}
