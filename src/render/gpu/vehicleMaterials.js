// Native WebGPU counterparts of the batched car and glass shaders. Keep the
// same shell attributes, part numbers and transfer sheets for all three LODs.
import { DoubleSide, MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, PhysicalLightingModel } from 'three/webgpu';
import {
  Fn, Loop, attribute, cameraPosition, cameraProjectionMatrix, float, mix, modelViewMatrix,
  normalGeometry, normalLocal, normalView, normalWorld,
  positionGeometry, positionLocal, positionWorld, referenceAttribute, sampler, texture, uniform,
  uniformArray, uv, varying, varyingProperty, vec2, vec3, vec4, wgslFn,
} from 'three/tsl';
import { WORLD } from '../frame.js';
import { lampFeed, lampLookup, lampSway } from '../bridgeLamps.js';
import { deckUniforms } from '../deckShader.js';

export function wakeMaterial(map) {
  const mat = new MeshBasicNodeMaterial({ transparent:true, depthWrite:false, fog:false });
  const p=attribute('aPlace','vec4'), wake=attribute('aWake','vec4');
  const mv=modelViewMatrix.mul(vec4(p.xyz,1));
  const c=wake.y.cos(), s=wake.y.sin();
  const q=positionGeometry.xy.mul(vec2(p.w,wake.x));
  const offset=vec2(c.mul(q.x).sub(s.mul(q.y)),s.mul(q.x).add(c.mul(q.y)));
  mat.vertexNode=cameraProjectionMatrix.mul(mv.add(vec4(offset,0,0)));
  const color=mix(vec3(.415,.454,.51),vec3(.978,.901,.834),wake.w);
  const tint=varying(vec4(color,wake.z.mul(mv.z.negate().smoothstep(.4,1.78))));
  mat.fragmentNode=vec4(tint.rgb,tint.a.mul(texture(map,uv()).r));
  return mat;
}

const chassisMotion = wgslFn(`
fn chassisMotion(p: vec3f, n: vec3f, axle: vec4f, suspension: vec3f, damage: f32,
                 dent: vec4f, fold: vec4f) -> mat3x3f {
  var q = p;
  var dir = n;
  var scuff = 0.;
  if (axle.w != 0.) {
    let c = cos(suspension.z);
    let s = sin(suspension.z);
    let cy = cos(suspension.y);
    let sy = sin(suspension.y);
    let spin = mat3x3f(1.,0.,0., 0.,c,s, 0.,-s,c);
    let steer = mat3x3f(cy,0.,sy, 0.,1.,0., -sy,0.,cy);
    let rotate = steer*spin;
    q = rotate*(p-axle.xyz)+axle.xyz+vec3f(0.,suspension.x,0.);
    dir = rotate*n;
  } else if (damage > 0. && p.y < 1.22) {
    for (var i=0; i<2; i++) {
      let hit=select(dent,fold,i==1);
      if (hit.z<=0.) { continue; }
      let d=p.xz-hit.xy;
      let axis=vec2f(1.-hit.w,hit.w);
      let r=length(d*(.74+.56*axis));
      let a=(1.-smoothstep(.08,1.03,r))*(1.-smoothstep(.78,1.22,p.y))*hit.z;
      let rib=sin(11.*p.y+8.2*d.x-5.2*d.y)*cos(6.2*p.y+9.*d.y);
      let push=sign(hit.xy)*axis*a*(.21+.087*rib+.084*hit.w);
      q+=vec3f(-push.x,a*(.097*rib+.068*smoothstep(.55,1.,p.y)),-push.y);
      scuff=max(scuff,a);
    }
  }
  return mat3x3f(q,dir,vec3f(scuff));
}`);

// Return albedo, physical response (roughness, metalness, coat), and emission
// together so the part lookup and texture reads happen once per pixel.
const finish = wgslFn(`
fn coachworkFinish(part: f32, p: vec3f, decal: vec2f, paint: vec4f, state: vec4f, scuff: f32,
    atlas: texture_2d<f32>, atlasSampler: sampler, salt: texture_2d<f32>, saltSampler: sampler,
    livery: texture_2d<f32>, liverySampler: sampler, graphics: texture_2d<f32>, graphicsSampler: sampler) -> mat3x3f {
  // Compute gradients before any discard or branch on the part number.
  let dx = dpdx(decal);
  let dy = dpdy(decal);
  let px = dpdx(p);
  let py = dpdy(p);
  let touring = (i32(paint.w)%2) == 0;
  var id = i32(part+.5);
  if (id == 24) { id = select(5,11,touring); }
  if (id == 25) {
    if (!touring && abs(p.x)<.41) { discard; }
    id = select(15,5,touring);
  }
  var c = paint.rgb;
  var glow = vec3f(0.);
  var coat = 0.;
  var rough = .5;
  var metal = 0.;
  let tile = vec2f(f32(i32(paint.w)%4), floor(paint.w/4.));
  switch id {
    case 0, 7: {
      if (id == 7) { c = vec3f(.72,.73,.74); }
      // Unfold the salt texture around the corners, including its gradients.
      let arc=abs(p.x)-abs(p.z)+dot(p.xz,vec2f(.13,.11));
      let tangent=vec2f(sign(p.x)+.13,-sign(p.z)+.11);
      let st = vec2f(arc+.239*paint.a,p.y);
      let sx = vec2f(dot(px.xz,tangent),px.y);
      let sy = vec2f(dot(py.xz,tangent),py.y);
      let fleck = textureSampleGrad(salt,saltSampler,st*2.13,sx*2.13,sy*2.13).r;
      let powder = .54*textureSampleGrad(salt,saltSampler,st*.694,sx*.694,sy*.694).r +
        .3*textureSampleGrad(salt,saltSampler,st*.117,sx*.117,sy*.117).r+.16*fleck;
      let exposure=.43+.47*fract(paint.a*.712+.84);
      let belt=p.y-.52*(powder-.5)-.13*exposure;
      let grime=(1.-smoothstep(.23,.765,belt))*saturate((powder-.097)*1.45);
      let drips = vec2f(.197,.009);
      let streaks = textureSampleGrad(salt,saltSampler,st*drips,sx*drips,sy*drips).r;
      let runoff = (1.-smoothstep(.7,2.59,p.y))*pow(streaks,3.)*.196;
      let chalk=(1.-smoothstep(.33,1.01,belt))*smoothstep(.43,.79,powder)*(.37+.52*streaks);
      let dirt=saturate(exposure*(.81*grime+.41*chalk+runoff)+scuff*.45);
      let crust=mix(vec3f(.115,.094,.074),vec3f(.396,.37,.323),saturate(chalk+powder*.29));
      c=mix(c*(.93+fleck*.14),crust,dirt);
      let scar=smoothstep(.08,.53,scuff)*smoothstep(.28,.69,fleck);
      c=mix(c,vec3f(.169,.167,.161)*(.21+streaks*2.1),scar);
      rough = .166+.043*fleck+.57*dirt;
      metal = .587*(1.-dirt)+.29*scar;
      coat = 1.-dirt;
    }
    case 1: { c=vec3f(.011,.018,.027); rough=.102; coat=.53; }
    case 2: { c=vec3f(.019,.021,.024); rough=.65; }
    case 3: { c=vec3f(.557,.56,.579); metal=.94; rough=.201; }
    case 4: { c=vec3f(.688); rough=.132; glow=vec3f(1.,.926,.784)*(.17+state.x*3.02); }
    case 5, 15: {
      c=vec3f(.23,.004,.003); rough=.18;
      glow=vec3f(1.,.009,.003)*(select(.015,.12+state.x*1.045,id==5)+state.y*4.73);
    }
    case 6: { c=vec3f(.193,.041,.009); rough=.21; glow=vec3f(1.,.248,.005)*state.z*8.4; }
    case 8: { c=vec3f(.016,.014,.013); rough=.89; }
    case 9: {
      let st = (vec2f(tile.x,3.-tile.y)+.012+.976*decal)*.25;
      c=textureSampleGrad(atlas,atlasSampler,st,dx*.244,dy*.244).rgb;
      glow=c*.144;
    }
    case 10: { c=vec3f(.004); rough=.849; }
    case 11: { c=vec3f(.127,.004,.002); rough=.164; coat=.6; }
    case 12: {
      c=vec3f(.015,.016,.018)*(.66+.68*textureSampleGrad(salt,saltSampler,p.yz*.46,px.yz*.46,py.yz*.46).r);
      rough=.768;
    }
    case 13: { c=vec3f(.339,.357,.372); metal=.812; rough=.27; }
    case 14: { c=vec3f(.335,.007,.004); glow=c*.416; rough=.26; }
    case 16: {
      let scale = vec2f(.242,.088);
      if (textureSampleGrad(atlas,atlasSampler,scale*decal+vec2f(.004,.081),dx*scale,dy*scale).a<.27) { discard; }
      metal=.81; rough=.226; c=vec3f(.85);
    }
    case 17: {
      let scale = vec2f(.744,.233);
      c=textureSampleGrad(atlas,atlasSampler,scale*decal+vec2f(.253,.008),dx*scale,dy*scale).rgb;
      let dots = decal*vec2f(129.,25.);
      let led = 1.-smoothstep(.28,.54,length(fract(dots)-.5));
      glow = c*(1.12+mix(led,.51,smoothstep(.23,.68,129.*(abs(dx.x)+abs(dy.x)))));
    }
    case 18: { c=vec3f(.185,.098,.058); rough=.805; }
    case 19: { c=vec3f(.04,.7,.9); glow=c*1.7; }
    case 20: { c=paint.rgb*.317; metal=.42; rough=.43; }
    case 21: { c=vec3f(.38,.4,.42)*select(1.,.6,touring); metal=.91; rough=.223; }
    case 22, 23: {
      let scale = vec2f(1.,.5);
      let st = decal*scale+vec2f(0.,select(0.,.5,id==22));
      let ink = textureSampleGrad(livery,liverySampler,st,dx*scale,dy*scale);
      if (ink.a<.28) { discard; }
      let dark = 1.-smoothstep(.13,.435,dot(paint.rgb,vec3f(.25,.67,.08)));
      c=mix(ink.rgb,vec3f(.722,.769,.811),select(0.,dark,id==23));
      rough=.527; metal=.114;
    }
    case 26, 28, 30: {
      var scale = vec2f(1.,.25);
      var offset = vec2f(0.,.75);
      if (id==28) { scale=vec2f(.25,.135); offset=vec2f(.25*tile.x,.606-tile.y*.152); }
      if (id==30) { scale=vec2f(1.,.246); offset=vec2f(0.,.002); }
      let ink = textureSampleGrad(graphics,graphicsSampler,offset+decal*scale,dx*scale,dy*scale);
      if (ink.a<.41) { discard; }
      c=ink.rgb;
      let luma = dot(paint.rgb,vec3f(.22,.71,.07));
      if (id==26 && luma>.41) { c*=vec3f(.042,.136,.223); }
      if (id==28 && (p.y>1.89 || luma>.38)) { c=vec3f(.023,.04,.07); }
      rough=.48; metal=.14;
    }
    case 27: { c=vec3f(.292,.082,.007); rough=.187; glow=vec3f(1.,.214,.007)*(.48*state.x+state.z*2.1); }
    case 29: { c=vec3f(.039,.595,.58); metal=.29; rough=.294; }
    case 31: { c=vec3f(.973,.454,.011); metal=.126; rough=.34; }
    case 32: { c=vec3f(.156,.138,.126); metal=.88; rough=.447; }
    case 33: { c=vec3f(.153,.173,.194); metal=.76; rough=.31; }
    default: {}
  }
  if(id==4 || id==5 || id==6 || id==15) { glow*=1.-.93*smoothstep(.24,.73,scuff); }
  return mat3x3f(c,vec3f(rough,metal,coat),glow);
}`);

// Project the reflection into the local axes of the occupied bridge. Evaluate
// this before applying scene fog so reflected railings fade with the vehicle.
const bridgeLamp=wgslFn(lampLookup(true));
const swayLamp=wgslFn(lampSway(true));
const reflectedBridge = wgslFn(`
fn reflectedBridge(rgb: vec3f, world: vec3f, eye: vec3f, n: vec3f, height: f32,
    part: f32, amount: f32, pl: vec4f, qb: vec4f, lighting: vec3f, section: vec4f) -> vec3f {
  let id = i32(part+.5);
  let view = normalize(world-eye);
  let ray = reflect(view,n);
  let regional = section.x>0.;
  let truss = !regional && dot(pl.zw,world.xz-pl.xy)>100.;
  let bridge = select(select(pl,qb,truss),vec4f(0.,0.,1.,0.),regional);
  let axes = mat2x2f(bridge.z,bridge.w,bridge.w,-bridge.z);
  let car = axes*(world.xz-bridge.xy);
  let r = axes*ray.xz;
  let rail=select(14.,select(13.45,-section.y,r.x<0.),regional);
  let crossing = (rail-sign(r.x)*car.x)/max(.08,abs(r.x));
  let y = height+ray.y*crossing;
  let z = car.y+r.y*crossing;
  let aa = 1.-smoothstep(.13,1.9,fwidth(z));
  let upY=max(.08,ray.y);
  let light=car+r*(select(select(11.05,6.28,truss),section.x,regional)-height)/upY;
  let lampAA=1.-smoothstep(.44,2.51,fwidth(light.y));
  var color = rgb;
  if (id==0 || id==1 || id==3 || id==7 || id==13 || id==21 || id==33) {
    let angular = smoothstep(.127,.482,abs(r.x));
    let fresnel = .195+.805*pow(max(0.,1.-abs(dot(n,view))),2.);
    let mask = angular*(1.-smoothstep(36.,81.,distance(world,eye)));
    let guard = 1.-smoothstep(.83,1.32,y);
    let lip = 1.-smoothstep(.02,.182,abs(y-1.26));
    let post = 1.-smoothstep(.015,.21,abs(fract((z+1.5)/3.)*3.-1.5));
    let cable = (1.-smoothstep(.01,.19,abs(fract((z+333.75+9.271)/18.542)*18.542-9.271)))*
      (1.-smoothstep(322.,493.,abs(z)))*(1.-smoothstep(5.,42.,y));
    let metal = lip+post*aa*.72*smoothstep(.443,.891,y)*(1.-smoothstep(1.19,1.5,y));
    let tower = (1.-smoothstep(1.1,2.95,abs(abs(z)-333.75)))*(1.-smoothstep(62.,74.,y));
    let horizon = 1.-smoothstep(.012,.069,abs(ray.y-.069));
    let k = mask*amount;
    var silhouette = max(.54*guard,max(.84*aa*cable,.74*tower));
    let sag = 2.6+70.*pow(clamp(abs(z)/333.75,0.,1.),2.);
    let mainLine = (1.-smoothstep(.16,.58,abs(y-sag)))*aa;
    silhouette = max(silhouette,mainLine*.82);
    let extent=select(426.9,section.w,regional);
    if(regional) {silhouette=.54*guard;}
    if (truss || (regional && extent>0.)) {
      let lattice = abs(fract((z+8.5)/17.)*17.-8.5);
      let inclined = abs(fract((z+.61*y+8.5)/17.)*17.-8.5);
      silhouette=max(.54*guard,max(.85*(1.-smoothstep(.43,.9,lattice)),.71*(1.-smoothstep(.18,.6,inclined)))*aa*step(abs(z-section.z),extent));
    }
    color *= 1.-k*silhouette;
    color += vec3f(.49,.424,.36)*k*fresnel*(metal*.91+horizon*.64);
    let sky = smoothstep(-.035,.103,ray.y);
    let tint = mix(vec3f(.446,.352,.233),vec3f(.17,.227,.312),smoothstep(.048,.49,ray.y));
    color += tint*sky*amount*fresnel*(1.-mask*silhouette)*(.353+.181*amount);
    var lamp=bridgeLamp(light.y,light.x,0.,truss,lighting.x);
    if(regional) {
      let coast=section.x>10. && section.y>0.;
      let pitch=select(48.,96.,coast);
      lamp.z=floor(light.y/pitch+.5)*pitch;
      lamp.x=select(11.6,section.y+1.85,light.x<0.);
      lamp.w=select(1.,0.,coast && light.x<0.);
    }
    if(lighting.z>0. && lamp.w>0. && abs(light.y-lamp.z)<1.15){
      lamp.x+=lampSway(lamp.z,truss,lighting.y,lighting.z);
    }
    let glint=(1.-smoothstep(.12,1.15,length(light-lamp.xz)))*lamp.w;
    let fade=amount*smoothstep(.08,.31,ray.y)*lampAA;
    color+=vec3f(1.12,.782,.468)*glint*fade*(.41+.66*fresnel);
    if(truss || (regional && extent>0.)) {
      let arch=car+r*(19.-height)/upY;
      let bars=abs(fract(vec3f(arch.y+8.5,arch.y+arch.x*.64,arch.y-arch.x*.64)/17.)*17.-8.5);
      let shade=1.-smoothstep(.19,.97,min(bars.x,min(bars.y,bars.z)+.29));
      color*=1.-.61*fade*shade*(1.-smoothstep(11.,14.,abs(arch.x)))*step(abs(arch.y-section.z),extent);
    }
  }
  if (id==0 || id==7 || id==2 || id==3 || id==10 || id==12 || id==13 || id==21) {
    color *= .295 + .705*smoothstep(.131,.768,height);
  }
  if (id==8 || id==18) { color *= .442; }
  return color;
}`,[bridgeLamp,swayLamp]);

function reflection(rgb, part, amount) {
  const frame = ({c,u}) => vec4(c[0], -c[1], u[1], u[0]);
  const live = getter=>uniform(0).onRenderUpdate(getter);
  const lighting=vec3(live(()=>lampFeed.failure.value),live(()=>deckUniforms.uDTime.value),live(()=>deckUniforms.uQuake.value));
  return reflectedBridge(rgb, positionWorld, cameraPosition, normalWorld, positionGeometry.y,
    part, amount, frame(WORLD.pl), frame(WORLD.qb), lighting, uniform(lampFeed.section.value));
}

const flat = node => varying(node).setInterpolation('flat');

class Coachwork extends MeshPhysicalNodeMaterial {
  constructor(sheets, hero) {
    super({ clearcoat: 1, clearcoatRoughness: .113, envMapIntensity: 1.23 });
    this.sheets = sheets;
    this.controls = hero;
    this.part = flat(attribute('aMat', 'float'));
    const paint = hero ? uniform(hero.uPaintPlate.value) : flat(attribute('aPaint','vec4'));
    this.state = hero ? uniform(hero.uState.value) : attribute('aState','vec4');
    const maps = sheets.flatMap(sheet => [sheet, sampler(sheet)]);
    this.scuff = varyingProperty('float','vScuff');
    const surface = finish(this.part, positionGeometry, uv(), paint, hero ? this.state : flat(this.state), this.scuff, ...maps).toVar();
    this.colorNode = surface[0];
    this.roughnessNode = surface[1].x;
    this.metalnessNode = surface[1].y;
    this.clearcoatNode = surface[1].z;
    this.emissiveNode = surface[2];
  }

  // Wheels turn in model space before the traffic instance rotates. All
  // instance transforms here are rigid, so normals use the same rotation.
  setupPosition() {
    const axle = attribute('aAxle','vec4');
    const matrix = this.controls ? null : referenceAttribute('instanceMatrix','mat4');
    let wheel;
    if (matrix) {
      const travel=axle.zx.dot(attribute('aRide','vec2'));
      wheel = vec3(travel, 0, matrix[2].z.sign().mul(matrix[3].z).div(axle.y.max(.001)));
    } else {
      const index = axle.w.sub(1).mul(2).add(axle.x.step(0)).clamp(0,3).toInt();
      wheel = uniformArray(this.controls.uWheels.value).element(index);
    }
    const dent=matrix?attribute('aDent','vec4'):uniform(this.controls.uDent.value);
    const fold=matrix?attribute('aFold','vec4'):uniform(this.controls.uFold.value);
    const moved = chassisMotion(positionGeometry, normalGeometry, axle, wheel, this.state.w,dent,fold).toVar();
    this.scuff.assign(moved[2].x);
    positionLocal.assign(matrix ? matrix.mul(vec4(moved[0],1)).xyz : moved[0]);
    normalLocal.assign(matrix ? matrix.mul(vec4(moved[1],0)).xyz : moved[1]);
    return positionLocal;
  }

  setupOutput(builder, light) {
    const rgb = reflection(light.rgb, this.part, this.roughnessNode.mul(-.91).add(1.18));
    return super.setupOutput(builder, vec4(rgb,light.a));
  }
}

export function coachworkMaterial(atlas, salt, livery, graphics) {
  return new Coachwork([atlas, salt, livery, graphics].map(tex => texture(tex)));
}

export function heroMaterial(mat, controls) {
  return new Coachwork(mat.sheets, controls);
}

class GlazingLighting extends PhysicalLightingModel {
  finish({context}) {
    const { outgoingLight, reflectedLight } = context;
    const p = positionGeometry;
    const y = p.y.mul(22);
    const foot = y.fwidth();
    const trace = y.fract().sub(.5).abs().smoothstep(.017,foot.add(.027)).oneMinus()
      .mul(foot.smoothstep(.17,.75).oneMinus()).mul(normalView.z.abs().smoothstep(.51,.67));
    const heater = p.y.lessThanEqual(1.8).and(p.z.greaterThanEqual(1)).select(trace,0);
    const reflected = reflection(outgoingLight, float(1), float(1.26));
    outgoingLight.assign(reflected.add(reflectedLight.indirectSpecular.mul(.53)).add(vec3(.026,.013,.007).mul(heater)));
  }
}

const missingGlass=wgslFn(`
fn missingGlass(p: vec3f, split: vec4f, mask: texture_2d<f32>, smp: sampler) -> f32 {
  let footprint=length(fwidth(p));
  if (split.w<=0.) { return 0.; }
  let d=(p-split.xyz)/split.w;
  let q=select(d.xy,d.zy,abs(split.x)>.67 && abs(split.z)<1.62);
  let st=.5+q*length(d)/max(.0001,4.8*length(q));
  let lod=log2(max(1.,footprint*48./split.w));
  let fracture=textureSampleLevel(mask,smp,st,lod);
  if (fracture.r<.5) { discard; }
  return fracture.g;
}`);

export function glazingMaterial(pane,pattern) {
  const glass = new MeshStandardNodeMaterial({ color: 0x1a2631, roughness: .088, metalness: .13,
    transparent: true, opacity: .64, depthWrite: false, envMapIntensity: 1.68, side: DoubleSide });
  glass.forceSinglePass = true;
  glass.setupLightingModel = () => new GlazingLighting();
  const view = cameraPosition.sub(positionWorld).normalize();
  const mask=texture(pattern);
  const cut=missingGlass(positionGeometry,pane?uniform(pane):flat(attribute('aPane','vec4')),mask,sampler(mask)).toVar();
  glass.opacityNode = normalWorld.dot(view).abs().oneMinus().saturate().pow(3).mul(.41).add(.64).add(cut.mul(.38)).saturate();
  glass.emissiveNode = vec3(.56,.75,.83).mul(cut);
  return glass;
}

const lightSpill = wgslFn(`
fn lightSpill(st: vec2f, deck: vec2f, lamp: vec4f, gear: vec4f) -> vec4f {
  let len = lamp.w;
  let z = (.5-st.y)*(len+5.4);
  let d = vec2f(abs(st.x-.5)*2.76,abs(z)/(len*.66));
  let a = (1.-smoothstep(.52,.933,d.x))*(1.-smoothstep(.683,.984,d.y));
  var axleDistance = min(abs(z-gear.x),abs(z-gear.y));
  if (len>14.) { axleDistance=min(abs(z+6.974),min(abs(abs(z+1.914)-.601),abs(abs(z-6.904)-.659))); }
  let tireDist = vec2f(abs(st.x-.5)*gear.w-gear.z,axleDistance*.79);
  let tires = 1.-smoothstep(.104,.279,length(tireDist));
  let shade = min(.968,.838*a+.75*tires);
  let end = abs(z)-len*.5;
  let lit = smoothstep(-.41,.064,end)*(1.-smoothstep(.077,2.63,end));
  let dx = d.x-.483;
  let streak=.52+.48*sin(56.*deck.y+sin(1.73*deck.x+deck.y*11.));
  let spot=lit*(exp2(-dx*dx*19.)*.73+exp2(-dx*dx*136.)*(.46+.81*streak));
  let fleck = fract(sin(dot(floor(deck*vec2f(79.,122.)),vec2f(12.41,75.31)))*9351.);
  let spill = select(vec3f(.083,.069,.052)*lamp.x,vec3f(.058,.0007,.0003)*(.35+lamp.y*3.),z>0.) +
    vec3f(.123,.031,.002)*lamp.z;
  let alpha = max(shade,spot*.318);
  return vec4f(vec3f(.0009,.0012,.0021)+spill*spot*(.77+.35*fleck)/max(.011,alpha),alpha);
}`);

export function contactMaterial(uniforms) {
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  // VehicleSet changes the active uniforms when the player swaps bridges.
  mat.uniforms = uniforms;
  const bridgeArray = key => uniformArray(uniforms[key].value).onRenderUpdate((_, node) => {
    node.array = mat.uniforms[key].value;
  });
  const cuts = bridgeArray('uGapRect'), ages = bridgeArray('uGapOpen');
  const deck = vec2(positionLocal.z.negate(),positionLocal.x);
  mat.fragmentNode = Fn(() => {
    Loop(8, ({i}) => {
      const g = cuts.element(i);
      const inside = deck.x.greaterThan(g.x).and(deck.x.lessThan(g.y))
        .and(deck.y.greaterThan(g.z)).and(deck.y.lessThan(g.w));
      inside.and(ages.element(i).greaterThan(.13)).discard();
    });
    return lightSpill(uv(), deck, flat(attribute('aContact','vec4')), flat(attribute('aTires','vec4')));
  })();
  return mat;
}
