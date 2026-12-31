// © OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright
// Run node tools/regional.mjs [jc vi ch hm lt cf]. Public road/building
// footprints are aligned separately to each shore of the shortened levels.
// For heightfields, run node tools/regional.mjs --terrain (Python, numpy, Pillow).
// Delete a corresponding ignored tools/raw/regional-*.json to refresh it.
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import {deflateSync} from 'node:zlib';

const anchors = {
  jc: [[45.52145,-73.52385], [45.52499,-73.55032]],
  vi: [[45.49606,-73.51655], [45.48784,-73.54065]],
  ch: [[45.46705,-73.49430], [45.47035,-73.53611]],
  hm: [[45.40510,-73.66274], [45.42140,-73.65245]],
  lt: [[46.29946,-72.54785], [46.31515,-72.57476]],
  cf: [[46.16363,-63.81510], [46.25129,-63.70516]],
};
const widths = { motorway:14, trunk:13, primary:12, secondary:10, tertiary:9,
  residential:7, unclassified:7, service:4, living_street:5 };
const raw = new URL('./raw/',import.meta.url);
mkdirSync(raw,{recursive:true});
async function readOSM(id, points) {
  const dest = new URL('regional-'+id+'.json',raw);
  if (!existsSync(dest)) {
    const clauses = id==='skyline' ?
      'way[building]["building:levels"~"^[0-9][0-9]$"](45.482,-73.59,45.518,-73.55);'+
      'way[building][height~"^[3-9][0-9]|^1[0-9][0-9]"](45.482,-73.59,45.518,-73.55);' : points.map(([lat,lon]) => {
      const near = '(around:1880,'+lat+','+lon+')';
      return 'way[building]'+near+';way[highway~"^('+Object.keys(widths).join('|')+')(_link)?$"]'+near+';'+
        'way[landuse~"^(forest|grass|meadow|recreation_ground)$"]'+near+';'+
        'way[natural~"^(wood|scrub|cliff|bare_rock|beach|sand)$"]'+near+';way[leisure=park]'+near+';';
    }).join('');
    const query='[out:json][timeout:120];('+clauses+');out geom tags;';
    const response = execFileSync('curl',['-fsS','--max-time','150','-A',
      'quebec-bridges-game/0.1 (github.com/lgcarrier)','--data-urlencode',
      'data='+query,'https://overpass-api.de/api/interpreter'],{maxBuffer:64*1024*1024});
    const parsed = JSON.parse(response);
    if(parsed.remark || !parsed.elements?.length) throw Error(parsed.remark || 'Empty result');
    writeFileSync(dest,response);
    await wait(1800);
  }
  return JSON.parse(readFileSync(dest,'utf8'));
}
function bake(id, anchors, json) {
  const [[latA,lonA],[latB,lonB]]=anchors;
  const ky=111132, kx=111320*Math.cos((latA+latB)*Math.PI/360);
  const dx=(lonB-lonA)*kx, dy=(latB-latA)*ky, length=Math.hypot(dx,dy);
  const ux=dx/length, uy=dy/length;
  const buildings=[], roads=[], green=[];
  for (const {tags,geometry} of json.elements) {
    if (!geometry?.length) continue;
    const world = geometry.map(({lat,lon})=>{
      const x=(lon-lonA)*kx,y=(lat-latA)*ky;
      return [x*uy-y*ux,x*ux+y*uy];
    });
    const avg = world.reduce((sum,p)=>sum+p[1],0)/world.length;
    const end = avg>length*.5;
    // Store signed distance from the bank plus a nominal 1 km half-span.
    // The runtime supplies the actual compressed length for this map.
    const points = world.map(([x,s])=>[Math.round(x*4),Math.round((s+(id==='skyline' ? 0 : end ? 1000-length : -1000))*4)]);
    if (points.some(([x,s])=>Math.abs(x)>9200||Math.abs(s)>13000)) continue;
    const pts = points.flat();
    if (tags.building && tags.building!=='no') {
      if (points.length<4) continue;
      const area=Math.abs(points.reduce((a,[x,y],i)=>i?a+points[i-1][0]*y-points[i-1][1]*x:a,0))/32;
      if (area<24) continue;
      const levels=parseFloat(tags['building:levels']);
      const h=parseFloat(tags.height)|| (levels>0 ? levels*3.1+1 :
        tags.building==='garage' ? 3.2 : area>2300 ? 12.5 : area>140 ? 8 : 5.8);
      if(pts[0]===pts.at(-2)&&pts[1]===pts.at(-1)) pts.splice(-2);
      buildings.push([Math.min(1950,Math.round(h*10)),...pts]);
    } else if(tags.highway) {
      const [type,link]=tags.highway.split('_');
      if(!widths[type]||tags.bridge==='yes'||tags.tunnel==='yes') continue;
      roads.push([Math.round(widths[type]*(link ? .6 : 1)),...pts]);
    } else if (points.length>=4) {
      green.push([tags.landuse==='forest'||tags.natural==='wood'?250:135,...pts]);
    }
  }
  const data=deflateSync(JSON.stringify({source:json.osm3s,buildings,roads,green}),{level:9});
  console.log(id, buildings.length,'buildings',roads.length,'roads',green.length,'green',data.length,'bytes');
  writeFileSync(new URL('../public/data/regional-'+id+'.bin',import.meta.url),data);
}
const requested = process.argv.slice(2);
if (requested[0]==='--terrain') {
  const ids=requested.length>1 ? requested.slice(1) : Object.keys(anchors);
  execFileSync('python3',[new URL('./regional_dem.py',import.meta.url).pathname],
    {input:JSON.stringify(Object.fromEntries(ids.map(id=>[id,anchors[id]]))),stdio:['pipe','inherit','inherit']});
  process.exit();
}
for(const id of requested.length?requested:Object.keys(anchors)){
  const points=anchors[id];
  if(!points)throw Error('Unknown route '+id);
  bake(id,points,await readOSM(id,points));
}

if(!requested.length||requested.includes('jc')||requested.includes('vi')||requested.includes('ch')){
  const focus=[45.5,-73.569];
  bake('skyline',[focus,[focus[0]+.01,focus[1]]],await readOSM('skyline',[]));
}
