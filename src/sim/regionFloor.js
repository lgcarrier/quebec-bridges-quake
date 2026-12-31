// Local [x, height, station] in metres. A falling vehicle samples the same
// graded riverbanks and pier caps as the renderer, without requiring a DEM.
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(x,a,b) {
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

export const sideStreet={jc:8.4, ch:4, hm:4.5, vi:2.2, lt:3.8, cf:2};

// The DEM influence fades to zero in the road corridor. Negative values
// describe the submerged shoreline, prior to intersection with the water.
export function regionBank(spec,s,x,h=0) {
  const d=Math.abs(s)-spec.half, a=Math.abs(x);
  const head=(1-smooth(a,285,634))*(1-smooth(d,362,810));
  const foreshore=spec.id==='cf'?2.8:sideStreet[spec.id];
  const edge=d+28+Math.min(1,a/220)*(16*Math.sin(x*.032+s*.002)+10*Math.sin(x*.08));
  h=mix(h,mix(-3,foreshore,smooth(edge,-33,24)),head);
  if(d>=0) return h;
  h=Math.min(h,mix(-2.8,28,Math.max(smooth(a,490,1350),smooth(d,-90,0))));
  if(spec.id==='jc') {
    // Île Sainte-Hélène, including the pavilion and exhibition sites.
    const r=Math.hypot((x+59)/745,(s+180+Math.sin(x*.024)*9)/128);
    h=mix(h,8,1-smooth(r,.72,1.07));
  }
  if(spec.id==='ch') {
    const dyke=Math.abs(s+60+Math.max(0,a-925)*.028);
    const taper=smooth(a,32,110);
    h=mix(h,3.5,(1-smooth(a,1000,1260))*(1-smooth(dyke,23-13*taper,36-16*taper)));
  }
  return h;
}

export const navigation=[-64,188];
export const straitPiers=[-1296,-1188,-1072,-820,-568,-316,...navigation,440,692,944,1196,1304];
export const champlainPiers=[-650,-580,-520,-448,-374,-300,60,140,229,306,388,454,520,580,650];
export const stations=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
export const cartier={center:3.14,radius:11.97,mid:130,tower:165.7,pavilion:-208};
export const laviolette={radius:16.4,root:167.5,tie:319.5};
export const mercier={decks:[[-14.8,5.86],[6.9,7.77]],a:-396,b:-296,center:128,root:61};
const plans=new WeakMap();

// Full pier [x, station, cap, width, depth, neck] and approach truss
// [x, radius, start, end, bays, depth] placements, shared with steelWork.
export function steelPlan(spec) {
  if(plans.has(spec)) return plans.get(spec);
  const {id,height,half}=spec;
  const piers=[],approaches=[],nodes=[];
  const approach=(x,r,a,b,n,depth)=>{
    approaches.push([x,r,a,b,n,depth]);
    for(const s of stations(a,b,n)) piers.push([x,s,height(s)-depth-.8,2*r+3.25,6.3,2*r*.64]);
  };
  if(id==='jc') {
    const {center:x,radius:r,mid,tower}=cartier;
    approach(x,r,-half,mid-tower-128,5,8.4);
    approach(x,r,mid+tower+128,half,2,8.4);
    for(const s of [mid-tower,mid+tower]) piers.push([x,s,height(s)-30.29,33.2,14.4]);
  } else if(id==='lt') {
    const {radius:r,root,tie}=laviolette;
    for(const dir of [-1,1]) {
      piers.push([0,dir*root,14.2,38.8,12.2]);
      approach(0,r,dir*tie,dir*half,3,8.75);
    }
  } else if(id==='hm') {
    const {decks,a,b,center,root}=mercier;
    for(const [x,r] of decks) {
      approach(x,r,-half,a,2,6.2);
      approach(x,r,b,center-root-87,4,6.75);
      approach(x,r,center+root+87,half,4,6.75);
      for(const s of [center-root,center+root]) piers.push([x,s,height(s)-16.87,r*2+3.6,8.6]);
    }
  } else if(id==='vi') {
    nodes.push(...stations(-half,-52,7),...stations(52,half,7));
    for(const s of nodes) piers.push([-2.2,s,height(s)-3.85,32,6.6,28.6]);
  }
  const plan={piers,approaches,nodes};
  plans.set(spec,plan);
  return plan;
}

export function regionFloor(spec,s,t=spec.center) {
  const {id,height}=spec;
  const bank=Math.max(0,regionBank(spec,s,t));
  if(id==='cf') {
    for(const station of straitPiers) {
      if(Math.abs(s-station)>10) continue;
      const y=height(station), top=y-Math.min(14,y*.44), k=Math.min(1,top/12);
      const distance=Math.hypot(s-station,t-spec.center)/k;
      if(distance<=4.18) return top;
      if(distance<8.3) return k*mix(6,1.5,(distance-4.18)/4.12);
    }
  } else if(id==='ch') {
    if(Math.abs(s+60)<4.7 && Math.abs(t+3.8)<25.2) return height(-60)-3.35;
    for(const station of champlainPiers) {
      if(Math.abs(station)>spec.half || Math.abs(s-station)>1.69) continue;
      // Approximate upper surface of each angled W arm, leaving the
      // opening between the two separate piers clear.
      for(const [x,left,right] of [[-14.8,-26.3,-4.3],[9.9,1.6,18.8]]) {
        if(t<left-1.48||t>right+1.48) continue;
        const f=Math.min(1,Math.abs(t-x)/Math.abs((t<x?left:right)-x));
        return height(station)-mix(10.9,3.92,f);
      }
    }
  } else {
    if(id==='jc'&&Math.abs(t-cartier.center)<16.25&&Math.abs(s-cartier.pavilion)<24.3)
      return height(cartier.pavilion)-4.08;
    for(const [x,station,top,w,d] of steelPlan(spec).piers) {
      const dx=w*.505-Math.abs(t-x), ds=d*.45-Math.abs(s-station);
      if(dx>=0 && ds>=0 && dx+ds>=Math.min(d*.261,w*.197)) return Math.max(bank,top);
    }
  }
  return bank;
}
