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
