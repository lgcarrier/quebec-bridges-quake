import { REGIONS,twoWay,deckIndicators } from '../sim/regions.js';
// Dashboard LCDs are real surfaces inside the cabin. Draw static artwork once,
// then refresh the two canvases independently at automotive display rates.
import * as THREE from 'three';
import { roadWarning } from '../sim/failure.js';
import { QB_ROAD, START_S } from '../sim/constants.js';

const ice = '#9de5ef', white = '#eaf3f4', bronze = '#efa15d', red = '#ef593a';
const pi = Math.PI;
function lcd(w, h) {
  const cvs = document.createElement('canvas');
  cvs.width = w; cvs.height = h;
  const ctx = cvs.getContext('2d');
  const map = new THREE.CanvasTexture(cvs);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(.88,.9,.92), fog:false });
  return { cvs, ctx, material, map };
}
function text(g, msg, x, y, size, color=white, align='center', weight=600, maxWidth=g.canvas.width) {
  g.fillStyle=color; g.font=weight+' '+size+'px "Helvetica Neue", Arial, sans-serif';
  g.textAlign=align; g.textBaseline='middle'; g.fillText(msg,x,y,maxWidth);
}
function line(g, points, width, color) {
  g.beginPath(); for(const [x,y] of points) g.lineTo(x,y);
  g.lineWidth=width; g.strokeStyle=color; g.stroke();
}
function arc(g, x, y, r, a, b, width, color) {
  g.beginPath(); g.arc(x,y,r,a,b); g.lineWidth=width; g.strokeStyle=color; g.stroke();
}
function field(g, x, y, w, h, radius, color) {
  g.fillStyle=color; g.beginPath(); g.roundRect(x,y,w,h,radius); g.fill();
}
function glass(g) {
  const { width:w,height:h }=g.canvas;
  const gradient=g.createLinearGradient(0,0,w*.2,h);
  gradient.addColorStop(0,'#43464c'); gradient.addColorStop(.35,'#171c24'); gradient.addColorStop(1,'#080e15');
  g.fillStyle=gradient; g.fillRect(0,0,w,h);
}
function dial(g,x,max,step,unit) {
  const y=231;
  const gradient=g.createRadialGradient(x,y,12,x,y,186);
  gradient.addColorStop(0,'#1f2530'); gradient.addColorStop(.79,'#0e151f'); gradient.addColorStop(.97,'#252e37'); gradient.addColorStop(1,'#090d13');
  field(g,x-186,y-186,372,372,186,gradient);
  arc(g,x,y,180,.73*pi,2.27*pi,3,'#90a8b4');
  for(let i=0;i<=40;i++){
    const a=pi*(.77+1.46*i/40);
    const pt=r=>[x+Math.cos(a)*r,y+Math.sin(a)*r];
    const color=max===8 && i>31 ? red : white;
    line(g,[pt(i%5===0?150:163),pt(174)],i%5===0?5:2,color);
    if(i%5===0) text(g,step*i/5,...pt(129),28,color);
  }
  field(g,x-25,y+120,50,9,4,'#515e66');
  text(g,unit,x,y+85,21,'#b7cbd0');
}
function needle(g,x,amt) {
  const a=pi*(.77+1.46*Math.min(1,Math.abs(amt)));
  const pt=r=>[x+Math.cos(a)*r,231+Math.sin(a)*r];
  line(g,[pt(-16),pt(164)],8,'#fb7344');
  line(g,[pt(18),pt(164)],2,'#ffbf62');
  field(g,x-16,215,32,32,16,'#64727e'); field(g,x-12,219,24,24,12,'#1a202b');
}
// A north-up schematic keeps both bridges legible on the small screen.
// Route and arrow share an axis so the car stays on the highlighted road.
const routePoint=(k,qb)=>qb ? [478+139*k,73+354*k] : [407+128*k,100+325*k];
function mapArt(qb,spec) {
  const {ctx:g,cvs}=lcd(1024,540);
  const river=g.createLinearGradient(0,150,0,450);
  river.addColorStop(0,'#1b465f');river.addColorStop(1,'#10344c');
  g.fillStyle=river; g.fillRect(0,0,1024,540);
  for(const shore of [
    [[0,0],[1024,0],[1024,80],[624,85],[572,118],[492,99],[380,126],[300,119],[220,168],[90,184],[0,240]],
    [[0,518],[174,441],[286,478],[370,441],[483,415],[539,384],[609,392],[659,356],[789,312],[1024,240],[1024,540],[0,540]]
  ]){
    g.beginPath();for(const p of shore)g.lineTo(...p);g.closePath();
    g.fillStyle='#2b493b';g.fill();g.lineWidth=9;g.strokeStyle='#41664c';g.stroke();
    g.save();g.clip();
    g.rotate(-.27);
    for(let i=0;i<14;i++)for(let j=-7;j<13;j++){
      if((i+7*j)%6===0)continue;
      field(g,j*99+11,i*66,89,57,7,'#394546');
    }
    for(let i=-7;i<15;i++){
      line(g,[[i*99+5,-20],[i*99+5,890]],4,'#69777a');
      line(g,[[-540,i*66-5],[920,i*66-5]],4,'#536269');
    }
    g.restore();
  }
  g.lineCap='round';g.lineJoin='round';
  line(g,[[4,174],[195,120],[339,83],[553,34],[715,23]],10,'#93a493');
  line(g,[[32,107],[165,142],[280,144],[321,126],[370,80],[503,36]],6,'#a6a48a');
  line(g,[[138,528],[312,491],[451,446],[516,448],[621,432],[701,383]],10,'#b39e74');
  const motorway=[[258,16],[310,69],routePoint(0,false),routePoint(1,false),[524,520],[668,549]];
  const highway=[[402,6],routePoint(0,true),routePoint(1,true),[758,552]];
  const route=qb?highway:motorway, other=qb?motorway:highway;
  if(!spec) {line(g,other,14,'#0f222d'); line(g,other,8,'#8f9391');}
  line(g,route,24,'#092337'); line(g,route,15,'#55c5ff');
  if(spec) {
    text(g,spec.to.toUpperCase(),172,97,30,white,'center',650,315);
    text(g,spec.from.toUpperCase(),287,500,29,white,'center',650,319);
    text(g,spec.id==='cf'?'Détroit de Northumberland':'Fleuve Saint-Laurent',201,318,24,'#8bc4da','center',400,343);
    field(g,378,158,86,41,10,'#1a578c');text(g,spec.road,421,180,25);
    return cvs;
  }
  field(g,34,80,182,54,14,'#111f2ac9');
  text(g,'QUÉBEC',125,108,30);
  text(g,'LÉVIS',317,508,27);
  text(g,'Fleuve Saint-Laurent',161,321,24,'#8bc4da','center',400);
  field(g,370,158,61,41,10,'#1a578c');text(g,'73',401,180,29);
  field(g,536,100,66,41,9,'#2c654a');text(g,'175',569,121,26);
  return cvs;
}

// Report missing deck only. A line remains open even if another car is there.
function laneStatus(g,x,y,width,mask,route){
  const slots=deckIndicators[route];
  width=Math.min(width,320/slots.length);
  for(const [i,{bit,glyph}] of slots.entries()){
    const gap=mask&bit, opposing=glyph==='↓';
    const tone=gap?'#ff7546':opposing?'#ffd89d':'#a1e8f3', l=(i-(slots.length-1)*.5)*width;
    g.save();g.translate(x+l,y);g.scale(width/80,width/80);
    field(g,-35,-28,70,56,8,gap?'#582b22':opposing?'#543914':'#223947');
    if(gap){
      line(g,[[-14,-14],[14,14]],8,tone);line(g,[[-14,14],[14,-14]],8,tone);
    }else if(glyph==='–'){
      line(g,[[-13,0],[13,0]],6,'#95a3a9');
    }else{
      line(g,[[0,-16],[0,17]],7,tone);
      if(!opposing)line(g,[[-15,-3],[0,-17],[15,-3]],7,tone);
      if(opposing||glyph==='↕')line(g,[[-15,3],[0,17],[15,3]],7,tone);
    }
    g.restore();
  }
}
function lens(g) {
  const gradient=g.createLinearGradient(90,5,193,458);
  gradient.addColorStop(0,'#cce6ff21');gradient.addColorStop(.39,'#a1c6e709');
  gradient.addColorStop(.395,'#f8f8ff03');gradient.addColorStop(1,'#95b6d000');
  g.fillStyle=gradient;g.fillRect(0,0,g.canvas.width,g.canvas.height);
}

// The lower half of the map can be below the driver's sightline. Keep the
// station in the header and reserve the lower corner for programme details.
function drawRadio(n, radio, fr) {
  const { name, fm='', genre, title, muted, status }=radio;
  const off=status==='off', live=status==='playing' && !muted;
  const frequency=fr?fm.replace('.',','):fm;
  const state=off?(fr?'Radio éteinte':'Radio off')
    :muted?(fr?'Son coupé':'Muted')
    :status==='unavailable'?(fr?'Signal perdu':'No signal')
    :status==='ended'?(fr?'Fin de l’émission':'End of broadcast')
    :status==='loading'?(fr?'Chargement…':'Loading…'):'';
  const tone=live?bronze:'#b4c3cc';
  field(n,441,5,327,48,12,live?'#482b15':'#24323b');
  text(n,state || name+'  '+frequency,605,31,35,tone,'center',700,306);
  if(off) return;
  field(n,644,310,360,210,22,'#101924ef');
  text(n,'FM  '+frequency,678,356,40,tone,'left');
  if(live){
    for(const [i,h] of [16,28,41,25,35].entries()) field(n,905+i*13,376-h,8,h,3,bronze);
  }
  text(n,live?genre:name,678,419,30,ice,'left',600,298);
  text(n,title,678,472,32,white,'left',600,298);
}
export function instruments(){
  const panel=lcd(1280,448), nav=lcd(1024,540), bg=lcd(1280,448);
  const charts={pl:mapArt(false),qb:mapArt(true)};
  const g=bg.ctx; glass(g);
  dial(g,244,8,1,'× 1000 r/min'); dial(g,1036,160,20,'km/h');
  arc(g,640,193,139,pi,2*pi,12,'#354957');
  text(g,'km/h',640,214,26);
  text(g,'−14 °C',872,53,25);
  let tick=-1, navTick=-1, lang='', route, signs, station, status, muted, programme;
  function update(S, language, radio){
    const c=S.car, t=S.time, now=Math.floor(t*24), auto=S.autopilot;
    const remaining=S.winS-c.s, qb=twoWay(S.route),spec=REGIONS[S.route];
    const speed=Math.round(Math.abs(c.vx)*3.6), dist=Math.max(0,Math.round(remaining));
    const fr=language==='fr', warning=S.indicators && S.phase==='control' && roadWarning(S);
    const refreshAll=lang!==language || route!==S.route || signs!==S.indicators;
    const time='16:' + String(17+Math.floor(t/60)).padStart(2,'0');
    if(now!==tick || refreshAll) {
      const p=panel.ctx;
      p.drawImage(bg.cvs,0,0);
      needle(p,244,(c.rpm||800)/8000); needle(p,1036,speed/160);
      arc(p,640,193,139,pi,pi*(1+speed/160),12,ice);
      text(p,speed,640,146,110,white);
      text(p,time,408,53,25);
      const gear=c.gear==='R'?'R':'D'+(c.gear||1);
      if(warning){
        laneStatus(p,640,267,76,warning.mask,S.route);
        text(p,gear+'    '+warning.distance+' m',640,322,29,bronze);
      }else{
        text(p,gear,640,279,51);
        text(p,auto?'AUTO':c.hand?'PARK':c.slip>.34?'TCS':'AWD',640,329,27,c.hand?red:auto?ice:bronze);
      }
      lens(p);
      if(c.damage>0) line(p,[[507,382],[507+2.66*c.damage,382]],9,red);
      panel.map.needsUpdate=true; tick=now;
    }
    const refresh=Math.floor(t*5);
    if(refresh!==navTick || refreshAll || station!==radio?.id || status!==radio?.status
        || muted!==radio?.muted || programme!==radio?.title) {
      const n=nav.ctx; charts[S.route] ??= mapArt(qb,spec); n.drawImage(charts[S.route],0,0);
      const k=THREE.MathUtils.clamp(remaining/(S.winS-(spec?.start ?? (qb?QB_ROAD.start:START_S))),0,1);
      n.save(); n.translate(...routePoint(k,qb)); n.rotate(c.psi-.375);
      n.beginPath(); n.moveTo(0,-32); n.lineTo(23,21); n.lineTo(0,12); n.lineTo(-23,21); n.closePath();
      n.fillStyle='#37aeef'; n.fill(); n.lineWidth=5; n.strokeStyle='white'; n.stroke(); n.restore();
      field(n,0,0,1024,58,0,'#10151b');
      text(n,spec?spec.road+'  /  '+spec.to.toUpperCase():(qb?'175':'A-73')+'  /  '+(fr?'NORD':'NORTH'),315,31,29,white,'center');
      text(n,'−14 °C   5G   '+time,1000,31,24,white,'right');
      if(radio) drawRadio(n,radio,fr);
      station=radio?.id; status=radio?.status; muted=radio?.muted; programme=radio?.title;
      n.save(); n.translate(644,0);
      field(n,0,72,360,222,22,'#101924ef');
      if(warning){
        laneStatus(n,180,124,99,warning.mask,S.route);
        text(n,(fr?'TABLIER':'DECK')+'   '+warning.distance+' m',180,201,36,bronze);
      }else{
        text(n,spec?spec.to.toUpperCase():(fr?'RIVE NORD':'NORTH SHORE'),45,120,29,ice,'left',600,285);
        text(n,dist+' m',43,182,50,white,'left');
      }

      text(n,auto?'AUTO':(fr?'MANUEL':'MANUAL'),44,247,24,auto?ice:bronze,'left');
      if(S.phase==='control') text(n,Math.max(0,Math.ceil(S.limitAt-t))+' s',323,247,28,bronze,'right');
      n.restore(); lens(n); nav.map.needsUpdate=true; navTick=refresh;
    }
    lang=language; route=S.route; signs=S.indicators;
  }
  return { panel:panel.material, nav:nav.material, update };
}
