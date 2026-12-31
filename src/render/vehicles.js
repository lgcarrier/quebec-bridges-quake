import { narrowRoad } from '../sim/regions.js';
// Near traffic shares the player's physical paint shader, with independently batched
// tinted panes. The lower LODs keep the same dimensions, lights and collision centres.
import * as T from 'three';
import { gpu } from './backend.js';
import { CAR, TYPES, rng } from '../sim/sim.js';
import { roadDisp, roadY } from '../sim/constants.js';
import { WORLD } from './frame.js';
import { deckUniforms, qbUniforms } from './deckShader.js';
import { lampFeed, lampLookup, lampSway } from './bridgeLamps.js';
import { coachwork, trafficModel, runningGear } from './coachwork.js';
import { vehicleWeather } from './vehicleWeather.js';
import { fleetDamage, fractureMap } from './vehicleDamage.js';

function markings() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const plates = ['L3S 401', 'S07 TNC', 'F32 JLE', 'A28 SHQ', 'Q19 WNT', 'R13 CFG', 'X19 LAU',
    'P48 HJM', 'B63 NDE', 'C32 TEL', 'D62 QNB', 'V15 LER'];
  plates.forEach((plate, i) => {
    g.save(); g.translate((i % 4) * 512, Math.floor(i / 4) * 256);
    g.fillStyle = '#f3f4eb'; g.fillRect(0, 0, 512, 256);
    g.lineWidth = 6; g.strokeStyle = '#1b3471'; g.strokeRect(7, 7, 498, 242);
    g.fillStyle = '#122958'; g.font = 'bold 43px Georgia'; g.fillText('⚜ Québec', 256, 41);
    g.font = 'bold 132px Arial'; g.fillText(plate, 256, 139, 456);
    g.font = 'italic bold 34px Georgia'; g.fillText('Je me souviens', 256, 223);
    for (const x of [62,450]) for (const y of [31,225]) {
      g.beginPath(); g.arc(x, y, 8, 0, 2 * Math.PI); g.fill();
    }
    g.restore();
  });
  g.font = 'bold 60px Arial'; g.fillStyle = '#ffffff'; g.fillText('B O R É A L', 256, 896, 460);
  g.fillStyle = '#091018'; g.fillRect(512, 768, 1536, 256);
  g.fillStyle = '#ffba48'; g.font = 'bold 182px monospace'; g.fillText('800  STE-FOY', 1280, 908);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Original painted-on transfers, shared by the delivery vans and articulated trucks.
function fleetLivery() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const g = canvas.getContext('2d');
  g.textBaseline = 'middle';
  for (const [i, brand, service] of [[0,'ESTUAIRE','T R A N S P O R T'],[1,'TRAVERSE','S E R V I C E   M O B I L E']]) {
    g.save(); g.translate(0,256*i);
    g.fillStyle = i ? '#d24a23' : '#23506e';
    for (const [x,y] of [[17,93],[63,134],[109,175]]) {
      g.beginPath();
      g.moveTo(x,y); g.lineTo(x+67,y-58); g.lineTo(x+157,y-58);
      g.lineTo(x+90,y); g.closePath(); g.fill();
    }
    g.fillStyle = '#182334'; g.font = 'italic 900 138px Arial';
    g.fillText(brand,284,110,723);
    g.font='bold 49px Arial'; g.fillText(service,293,206,673);
    g.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Printed side advertising, fleet insignia and unique unit stencils in three
// horizontal bands. All artwork is original and generated once at startup.
function fleetGraphics() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f7fcf5'; g.font='italic 900 127px Arial';
  g.fillText('DEUX RIVES',234,155,746);
  g.fillStyle = '#64d8cf';
  g.font='bold 38px Arial'; g.fillText('T R A N S P O R T   C O L L E C T I F',242,208,735);
  for (let i=0;i<3;i++) {
    g.strokeStyle = i===1 ? '#57e0cc' : '#ecfaff'; g.lineWidth = 19;
    g.beginPath();g.moveTo(23,89+i*38);
    g.bezierCurveTo(59,25+i*38,119,132+i*38,192,68+i*38);
    g.stroke();
  }
  g.fillStyle='#ffffff';g.font='bold 102px monospace';g.textAlign='center';
  for(let i=0;i<12;i++) g.fillText(String(2116+23*i),128+i%4*256,350+Math.floor(i/4)*156,231);
  const sky=g.createLinearGradient(0,768,1024,1005);
  sky.addColorStop(0,'#1b4274'); sky.addColorStop(.53,'#237e93');sky.addColorStop(1,'#f89957');
  g.fillStyle=sky;g.fillRect(0,768,1024,256);
  g.fillStyle='#ffe89d';g.beginPath();g.arc(817,903,79,0,Math.PI*2);g.fill();
  for(let j=0;j<3;j++){
    g.fillStyle=['#c5e3e3','#468a9e','#17425b'][j];
    g.beginPath();g.moveTo(0,1024);
    for(let i=0;i<=13;i++)g.lineTo(i*91,983+j*28-Math.sin(i*3.18+j*2.05)*23-(i>6?Math.abs(Math.sin(i*.84+j*.37))*(131-j*24):0));
    g.lineTo(1024,1024);g.fill();
  }
  g.fillStyle='#122c43';
  for (let j=0;j<24;j++){
    const x=552+j*21, roof=926+Math.sin(j*.7)*39;
    for(let i=0;i<4;i++){
      const w=5+i*4;
      g.beginPath();g.moveTo(x,roof+i*16);g.lineTo(x-w,roof+i*21+29);g.lineTo(x+w,roof+i*21+29);g.fill();
    }
  }
  g.fillStyle='#ffffff';g.font='bold 39px Arial';g.fillText('L E S   N U I T S   D E',238,839);
  g.font='italic 900 102px Georgia';g.fillText('CHARLEVOIX',284,937,507);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4;
  return tex;
}

// Repeating data texture. Independent octaves give salt specks, splash patterns and
// fine flake highlights below the sill. Mipmaps filter the texture on distant cars.
function weathering() {
  const random = rng(291), side = 256, data = new Uint8Array(side * side);
  for (let j = 0; j < data.length; j++) data[j] = random() * 255;
  const tex = new T.DataTexture(data, side, side, T.RedFormat);
  tex.minFilter = T.LinearMipMapLinearFilter; tex.magFilter = T.LinearFilter;
  tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}

const varyings = /* glsl */ `
  flat varying float vMat;
  varying vec3 vObj; varying vec2 vDecal;
  varying float vScuff;
  flat varying vec4 vPaint; flat varying vec4 vState;
`;
const motion = /* glsl */ `
  attribute float aMat;
  attribute vec4 aAxle;
  #ifdef USE_INSTANCING
    attribute vec4 aPaint;
    attribute vec4 aState;
    attribute vec4 aDent, aFold;
    attribute vec2 aRide;
  #else
    uniform vec4 uPaintPlate;
    uniform vec4 uState;
    uniform vec4 uDent, uFold;
    uniform vec3 uWheels[4];
  #endif
  mat2 turn(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c,s,-s,c);
  }
  vec3 moveWheel(vec3 p, bool isNormal) {
    if (aAxle.w == 0.0) return p;
    #ifdef USE_INSTANCING
      // Approximate travelled distance along a straight lane. Stopped wheels stay stopped.
      float travel=dot(aAxle.zx,aRide);
      vec3 suspension = vec3(travel,0.,sign(instanceMatrix[2].z) * instanceMatrix[3].z / aAxle.y);
    #else
      int wheel = int((aAxle.w - 1.) * 2. + step(0.,aAxle.x));
      vec3 suspension = uWheels[wheel];
    #endif
    if (!isNormal) p -= aAxle.xyz;
    p.yz = turn(suspension.z) * p.yz;
    p.xz = turn(suspension.y) * p.xz;
    if (!isNormal) p += aAxle.xyz + vec3(0., suspension.x, 0.);
    return p;
  }
  // xz hit location, crush force, and impact axis in the undeformed body.
  void compressPanel(inout vec3 q, vec4 hit) {
    if (hit.z<=0.) return;
    vec2 d=position.xz-hit.xy;
    vec2 axis=mix(vec2(1.,0.),vec2(0.,1.),hit.w);
    float r=length(d*(.74+.56*axis));
    float a=(1.-smoothstep(.08,1.03,r))*(1.-smoothstep(.78,1.22,position.y))*hit.z;
    float rib=sin(11.*position.y+8.2*d.x-5.2*d.y)*cos(6.2*position.y+9.*d.y);
    q.xz-=sign(hit.xy)*axis*a*(.21+.087*rib+.084*hit.w);
    q.y+=a*(.097*rib+.068*smoothstep(.55,1.,position.y));
    vScuff=max(vScuff,a);
  }
`;

// Supplement the prefiltered sky with a cheap analytic reflection of the receding deck
// edge, posts and suspension hangers. Project the *reflected* world ray into the bridge
// frame, so bands run across curved glass and body panels as the camera and cars move.
function bridgeReflection(shader) {
  const { c, u } = WORLD.pl;
  const qb = WORLD.qb;
  shader.uniforms.uTruss = { value: new T.Vector4(qb.c[0],-qb.c[1],qb.u[1],qb.u[0]) };
  shader.uniforms.uLampFail = lampFeed.failure;
  shader.uniforms.uSection = lampFeed.section;
  shader.uniforms.uDTime = deckUniforms.uDTime;
  shader.uniforms.uQuake = deckUniforms.uQuake;
  shader.uniforms.uBridge = { value: new T.Vector4(c[0], -c[1], u[1], u[0]) };
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
    uniform vec4 uBridge, uTruss, uSection;
    uniform float uLampFail, uDTime, uQuake;
    ${lampLookup()}
    ${lampSway()}
    vec3 railReflection(vec3 color, vec3 p, vec3 n, float height, float amount) {
      vec3 dir = normalize(p);
      vec3 ray = (vec4(reflect(-dir,n),0.)*viewMatrix).xyz;
      vec2 origin = cameraPosition.xz - (vec4(p,0.)*viewMatrix).xz - uBridge.xy;
      mat2 axes = mat2(uBridge.z, uBridge.w, uBridge.w, -uBridge.z);
      vec2 car = axes * origin;
      bool regional=uSection.x>0.;
      bool truss=!regional && car.x>100.;
      if(regional){
        axes=mat2(1.,0.,0.,-1.);
        car=axes*(origin+uBridge.xy);
      } else if(truss) {
        axes=mat2(uTruss.z,uTruss.w,uTruss.w,-uTruss.z);
        car=axes*(origin+uBridge.xy-uTruss.xy);
      }
      vec2 r = axes * ray.xz;
      float rail=regional ? (r.x<0.?-uSection.y:13.45) : 14.;
      float distanceToRail = (rail-sign(r.x)*car.x)/max(.08,abs(r.x));
      float y = height + ray.y * distanceToRail;
      float z = car.y + r.y * distanceToRail;
      float angular = smoothstep(.127,.482,abs(r.x));
      float fresnel = .195+.805*pow(1.-abs(dot(n,dir)),2.);
      float mask=angular*(1.-smoothstep(36.,81.,length(p)));
      float guard = 1.-smoothstep(.83,1.32,y);
      float lip = 1.-smoothstep(.02,.182,abs(y-1.26));
      float post = 1.-smoothstep(.015,.21,abs(mod(z+1.5,3.)-1.5));
      float cable = (1.-smoothstep(.01,.19,abs(mod(z+333.75+9.271,18.542)-9.271)))*
        (1.-smoothstep(322.,493.,abs(z)))*(1.-smoothstep(5.,42.,y));
      float aa = 1.-smoothstep(.13,1.9,fwidth(z));
      float metal = lip+post*aa*.72*smoothstep(.443,.891,y)*(1.-smoothstep(1.19,1.5,y));
      // Near tower legs reflected in metal and glazing. The silhouette moves with
      // the actual bridge coordinates instead of following the camera.
      float tower = (1.-smoothstep(1.1,2.95,abs(abs(z)-333.75))) * (1.-smoothstep(62.,74.,y));
      float horizon = 1.-smoothstep(.012,.069,abs(ray.y-.069));
      float k = mask*amount;
      float silhouette = max(.54*guard,max(.84*aa*cable,.74*tower));
      // Also reflect the heavy, sagging main cable in the side glass.
      float sag = 2.6 + 70.*pow(clamp(abs(z)/333.75,0.,1.),2.);
      float mainLine = (1.-smoothstep(.16,.58,abs(y-sag)))*aa;
      silhouette = max(silhouette, mainLine*.82);
      float extent=regional ? uSection.w : 426.9;
      if(regional) silhouette=.54*guard;
      if (truss || (regional && extent>0.)) {
        float lattice=abs(mod(z+8.5,17.)-8.5);
        float inclined=abs(mod(z+.61*y+8.5,17.)-8.5);
        silhouette=max(.54*guard,max(.85*(1.-smoothstep(.43,.9,lattice)),.71*(1.-smoothstep(.18,.6,inclined)))*aa*step(abs(z-uSection.z),extent));
      }
      color *= 1.-k*silhouette;
      color += vec3(.49,.424,.36)*k*fresnel*(metal*.91+horizon*.64);
      // Retain a strong reflected horizon on clearcoat even in the cooler fill light.
      float sky=smoothstep(-.035,.103,ray.y);
      vec3 tint=mix(vec3(.446,.352,.233),vec3(.17,.227,.312),smoothstep(.048,.49,ray.y));
      color += tint*sky*amount*fresnel*(1.-mask*silhouette)*(.353+.181*amount);
      // Project the upward ray onto the lamp row and, on the railway bridge,
      // the overhead lattice. Fade where the reflected footprint gets too large.
      float upY=max(.08,ray.y);
      vec2 light=car+r*((regional?uSection.x:truss?6.28:11.05)-height)/upY;
      vec4 lamp=bridgeLamp(light.y,light.x,0.,truss,uLampFail);
      if(regional) {
        bool coast=uSection.x>10. && uSection.y>0.;
        float pitch=coast ? 96. : 48.;
        lamp.z=floor(light.y/pitch+.5)*pitch;
        lamp.x=light.x<0. ? uSection.y+1.85 : 11.6;
        lamp.w=coast && light.x<0. ? 0. : 1.;
      }
      if(uQuake>0. && lamp.w>0. && abs(light.y-lamp.z)<1.15)
        lamp.x+=lampSway(lamp.z,truss,uDTime,uQuake);
      float glint=(1.-smoothstep(.12,1.15,length(light-lamp.xz)))*lamp.w;
      float fade=amount*smoothstep(.08,.31,ray.y)*(1.-smoothstep(.44,2.51,fwidth(light.y)));
      color+=vec3(1.12,.782,.468)*glint*fade*(.41+.66*fresnel);
      if(truss || (regional && extent>0.)) {
        vec2 arch=car+r*(19.-height)/upY;
        vec3 bars=abs(mod(vec3(arch.y+8.5,arch.y+arch.x*.64,arch.y-arch.x*.64),17.)-8.5);
        float shade=1.-smoothstep(.19,.97,min(bars.x,min(bars.y,bars.z)+.29));
        color*=1.-.61*fade*shade*(1.-smoothstep(11.,14.,abs(arch.x)))*step(abs(arch.y-uSection.z),extent);
      }
      return color;
    }`);
}

export function vehicleMaterial() {
  const atlas = markings(), salt = weathering(), livery = fleetLivery(), graphics = fleetGraphics();
  if (gpu) return gpu.coachworkMaterial(atlas, salt, livery, graphics);
  const mat = new T.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .113, envMapIntensity: 1.23 });
  mat.customProgramCacheKey = () => 'coachwork';
  mat.onBeforeCompile = sh => {
    bridgeReflection(sh);
    sh.uniforms.uGraphics = { value: graphics }; sh.uniforms.uLivery = { value: livery }; sh.uniforms.uAtlas = { value: atlas }; sh.uniforms.uSalt = { value: salt };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + varyings + motion)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = moveWheel(objectNormal,true);')
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = moveWheel(position, false);
        vMat = aMat; vObj = position; vDecal = uv;
        #ifdef USE_INSTANCING
          vPaint = aPaint; vState = aState;
        #else
          vPaint = uPaintPlate; vState = uState;
        #endif
        vScuff=0.;
        if (vState.w > 0. && aAxle.w < .5 && position.y < 1.22) {
          #ifdef USE_INSTANCING
            compressPanel(transformed,aDent); compressPanel(transformed,aFold);
          #else
            compressPanel(transformed,uDent); compressPanel(transformed,uFold);
          #endif
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + varyings + '\nuniform sampler2D uAtlas, uSalt, uLivery, uGraphics;')
      .replace('#include <color_fragment>', /* glsl */ `
        int id = int(vMat + .5);
        // Each sedan keeps its own rear light and wheel finish across LOD switches.
        bool touring = mod(vPaint.a,2.)<.5;
        if (id==24) id=touring?11:5;
        if (id==25) {
          if(!touring && abs(vObj.x)<.41) discard;
          id=touring?5:15;
        }
        vec3 c = vPaint.rgb, glow = vec3(0.);
        float coat = 0., rough = .5, metal = 0.;
        if (id == 0 || id == 7) {
          if(id == 7) c=vec3(.72,.73,.74);
          // Unfold each corner along the perimeter. A single planar
          // projection stretches the salt into lines on opposing fenders.
          float arc=abs(vObj.x)-abs(vObj.z)+dot(vObj.xz,vec2(.13,.11));
          vec2 uv = vec2(arc+.239*vPaint.a, vObj.y);
          float fleck = texture2D(uSalt,uv*2.13).r;
          float salt = .54*texture2D(uSalt,uv*.694).r + .3*texture2D(uSalt,uv*.117).r + .16*fleck;
          float exposure=.43+.47*fract(vPaint.a*.712+.84);
          float belt=vObj.y-.52*(salt-.5)-.13*exposure;
          float grime=(1.-smoothstep(.23,.765,belt))*clamp((salt-.097)*1.45,0.,1.);
          float streaks=texture2D(uSalt,uv*vec2(.197,.009)).r;
          float runoff=(1.-smoothstep(.7,2.59,vObj.y))*pow(streaks,3.)*.196;
          float chalk=(1.-smoothstep(.33,1.01,belt))*smoothstep(.43,.79,salt)*(.37+.52*streaks);
          float dirt=clamp(exposure*(.81*grime+.41*chalk+runoff)+vScuff*.45,0.,1.);
          vec3 crust=mix(vec3(.115,.094,.074),vec3(.396,.37,.323),clamp(chalk+salt*.29,0.,1.));
          c=mix(c*(.93+fleck*.14), crust, dirt);
          float scar=smoothstep(.08,.53,vScuff)*smoothstep(.28,.69,fleck);
          c=mix(c,vec3(.169,.167,.161)*(.21+streaks*2.1),scar);
          rough=.166+.043*fleck+.57*dirt; metal=.587*(1.-dirt)+.29*scar; coat=1.-dirt;
        }
        else if (id == 1) { c = vec3(.011,.018,.027); rough=.102; coat=.53; }
        else if (id == 2) { c = vec3(.019,.021,.024); rough=.65; }
        else if (id == 3) { c = vec3(.557,.56,.579); metal=.94; rough=.201; }
        else if (id == 4) { c = vec3(.688); rough=.132; glow=vec3(1.,.926,.784)*(.17+vState.x*3.02); }
        else if (id == 5 || id == 15) {
          c = vec3(.23,.004,.003); rough=.18;
          glow=vec3(1.,.009,.003)*((id==5 ? .12+vState.x*1.045 : .015)+vState.y*4.73);
        }
        else if (id == 6) { c=vec3(.193,.041,.009); rough=.21; glow=vec3(1.,.248,.005)*vState.z*8.4; }
        else if (id == 8) { c=vec3(.016,.014,.013); rough=.89; }
        else if (id == 9) {
          vec2 tile = vec2(mod(vPaint.a,4.),3.-floor(vPaint.a/4.));
          c=texture2D(uAtlas,(tile+mix(vec2(.012),vec2(.988),vDecal))*.25).rgb;
          glow=c*.144;
        }
        else if (id == 10) { c=vec3(.004); rough=.849; }
        else if (id == 11) { c=vec3(.127,.004,.002); rough=.164; coat=.6; }
        else if (id == 12) { c=vec3(.015,.016,.018)*(.66+.68*texture2D(uSalt,vObj.yz*.46).r); rough=.768; }
        else if (id == 13) { c=vec3(.339,.357,.372); metal=.812; rough=.27; }
        else if (id == 14) { c=vec3(.335,.007,.004); glow=c*.416; rough=.26; }
        else if (id == 16) {
          if (texture2D(uAtlas,vec2(.242,.088)*vDecal+vec2(.004,.081)).a < .27) discard;
          metal=.81; rough=.226; c=vec3(.85);
        }
        else if (id == 17) { c=texture2D(uAtlas,vec2(.744,.233)*vDecal+vec2(.253,.008)).rgb;
          vec2 dots=vDecal*vec2(129.,25.);
          float led=1.-smoothstep(.28,.54,length(fract(dots)-.5));
          glow=c*(1.12+mix(led,.51,smoothstep(.23,.68,fwidth(dots.x)))); }
        else if (id == 18) { c=vec3(.185,.098,.058); rough=.805; }
        else if (id == 19) { c=vec3(.04,.7,.9); glow=c*1.7; }
        else if (id == 20) { c=vPaint.rgb*.317; metal=.42; rough=.43; }
        else if (id == 21) { c=vec3(.38,.4,.42)*(touring?.6:1.); metal=.91; rough=.223; }
        else if(id==22 || id==23) {
          vec2 st = vec2(vDecal.x, .5*(vDecal.y+(id==22 ? 1. : 0.)));
          vec4 ink = texture2D(uLivery,st);
          if(ink.a < .28) discard;
          float dark=1.-smoothstep(.13,.435,dot(vPaint.rgb,vec3(.25,.67,.08)));
          c=mix(ink.rgb,vec3(.722,.769,.811),id==23 ? dark : 0.);
          rough=.527; metal=.114;
        }
        else if(id==26 || id==28 || id==30) {
          vec2 st=vec2(vDecal.x, .75+.25*vDecal.y);
          if(id==28) {
            vec2 tile=vec2(mod(vPaint.w,4.),floor(vPaint.w/4.));
            st=vec2((tile.x+vDecal.x)*.25, .741-tile.y*.152-(1.-vDecal.y)*.135);
          }
          if(id==30) st=vec2(vDecal.x,.002+.246*vDecal.y);
          vec4 ink=texture2D(uGraphics,st);
          if(ink.a<.41) discard;
          c=ink.rgb;
          if(id==26 && dot(vPaint.rgb,vec3(.22,.71,.07))>.41) c*=vec3(.042,.136,.223);
          if(id==28 && (vObj.y>1.89 || dot(vPaint.rgb,vec3(.22,.71,.07))>.38)) c=vec3(.023,.04,.07);
          rough=.48; metal=.14;
        }
        else if(id==27) { c=vec3(.292,.082,.007); rough=.187; glow=vec3(1.,.214,.007)*(.48*vState.x+vState.z*2.1); }
        else if(id==29) { c=vec3(.039,.595,.58); metal=.29; rough=.294; }
        else if(id==31) { c=vec3(.973,.454,.011); metal=.126; rough=.34; }
        else if(id==32) { c=vec3(.156,.138,.126); metal=.88; rough=.447; }
        else if(id==33) { c=vec3(.153,.173,.194); metal=.76; rough=.31; }
        if(id==4 || id==5 || id==6 || id==15) glow*=1.-.93*smoothstep(.24,.73,vScuff);
        diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= coat;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        if(id==0 || id==1 || id==3 || id==7 || id==13 || id==21 || id==33)
          outgoingLight = railReflection(outgoingLight,vViewPosition,normal,vObj.y,1.18-rough*.91);
        // Local cavity occlusion on the wheel wells, lower trim, glass gaskets and interior.
        if (id==0 || id==7 || id==2 || id==3 || id==10 || id==12 || id==13 || id==21)
          outgoingLight *= .295 + .705*smoothstep(.131,.768,vObj.y);
        if (id==8 || id==18) outgoingLight *= .442;
        #include <opaque_fragment>`);
  };
  return mat;
}

function glassMaterial(pane) {
  if (gpu) return gpu.glazingMaterial(pane,fractureMap());
  const glass = new T.MeshStandardMaterial({ color: 0x1a2631, roughness: .088, metalness: .13,
    transparent: true, opacity: .64, depthWrite: false, envMapIntensity: 1.68, side: T.DoubleSide });
  glass.forceSinglePass = true;
  glass.onBeforeCompile = sh => {
    bridgeReflection(sh);
    if(pane) sh.uniforms.uPane={value:pane};
    sh.uniforms.uFracture={value:fractureMap()};
    // Heat traces on rear windscreens only, fading to the pixel footprint.
    sh.vertexShader = `
      varying vec3 vPane; flat varying vec4 vBreak;
      #ifdef USE_INSTANCING
        attribute vec4 aPane;
      #else
        uniform vec4 uPane;
      #endif
    `+sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vPane=position;
      #ifdef USE_INSTANCING
        vBreak=aPane;
      #else
        vBreak=uPane;
      #endif`);
    sh.fragmentShader = 'uniform sampler2D uFracture; varying vec3 vPane; flat varying vec4 vBreak;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      float y=vPane.y*22.;
      float traces = step(vPane.y,1.8) * (1.-smoothstep(.017,.027+fwidth(y),abs(fract(y)-.5))) * (1.-smoothstep(.17,.75,fwidth(y)));
      outgoingLight=railReflection(outgoingLight,vViewPosition,normal,vPane.y,1.26);
      outgoingLight += .53*reflectedLight.indirectSpecular;
      outgoingLight+=vec3(.026,.013,.007)*traces*step(1.,vPane.z)*smoothstep(.51,.67,abs(normal.z));
      diffuseColor.a += pow(1.-abs(dot(normalize(vViewPosition),normal)),3.)*.41;
      float footprint=length(fwidth(vPane));
      if(vBreak.w>0.) {
        vec3 d=(vPane-vBreak.xyz)/vBreak.w;
        vec2 p=abs(vBreak.x)>.67 && abs(vBreak.z)<1.62 ? d.zy : d.xy;
        vec2 st=.5+p*length(d)/max(.0001,4.8*length(p));
        float lod=log2(max(1.,footprint*48./vBreak.w));
        vec2 fracture=textureLod(uFracture,st,lod).rg;
        if(fracture.r<.5) discard;
        float cut=fracture.g;
        outgoingLight+=vec3(.56,.75,.83)*cut;
        diffuseColor.a=min(1.,diffuseColor.a+.38*cut);
      }
      #include <opaque_fragment>`);
  };
  return glass;
}

// One batched ambient contact pass, tracking deck grade, lateral motion and open gaps.
// Slight elevation accounts for linear interpolation across four-metre roadway panels.
function contactShadows(parent, capacity, uniforms) {
  const geo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  geo.setAttribute('aContact', new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
  geo.setAttribute('aTires', new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
  const mat = gpu ? gpu.contactMaterial(uniforms) : new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv, vDeck; flat varying vec4 vContact, vTires;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aContact, aTires;
      void main(){
        vContact=aContact; vTires=aTires;
        vec4 p = instanceMatrix*vec4(position,1.);
        vDeck = vec2(-p.z,p.x); vUv = uv;
        gl_Position=projectionMatrix*modelViewMatrix*p;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv, vDeck; flat varying vec4 vContact, vTires;
      uniform vec4 uGapRect[8]; uniform float uGapOpen[8];
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        // Local +Z is aft. Reuse the contact pass for short, diffuse reflections
        // from lamps on salted asphalt, with one envelope per traffic instance.
        float len=vContact.w;
        float z=(.5-vUv.y)*(len+5.4);
        vec2 d=vec2(abs(vUv.x-.5)*2.76,abs(z)/(len*.66));
        float a=(1.-smoothstep(.52,.933,d.x))*(1.-smoothstep(.683,.984,d.y));
        float axleDistance=min(abs(z-vTires.x),abs(z-vTires.y));
        if (len>14.) axleDistance=min(abs(z+6.974),min(abs(abs(z+1.914)-.601),abs(abs(z-6.904)-.659)));
        vec2 tireDist=vec2(abs(vUv.x-.5)*vTires.w-vTires.z,axleDistance*.79);
        float tires=1.-smoothstep(.104,.279,length(tireDist));
        for (int i=0; i<8; i++){
          vec4 g=uGapRect[i];
          if(uGapOpen[i]>.13 && vDeck.x>g.x && vDeck.x<g.y && vDeck.y>g.z && vDeck.y<g.w) discard;
        }
        float shade=min(.968,.838*a+.75*tires);
        float end=abs(z)-len*.5;
        float lit=smoothstep(-.41,.064,end)*(1.-smoothstep(.077,2.63,end));
        float dx=d.x-.483;
        float streak=.52+.48*sin(56.*vDeck.y+sin(1.73*vDeck.x+vDeck.y*11.));
        float spot=lit*(exp2(-dx*dx*19.)*.73+exp2(-dx*dx*136.)*(.46+.81*streak));
        float fleck=fract(sin(dot(floor(vDeck*vec2(79.,122.)),vec2(12.41,75.31)))*9351.);
        vec3 spill=z>0. ? vec3(.058,.0007,.0003)*(.35+vContact.y*3.) : vec3(.083,.069,.052)*vContact.x;
        spill+=vec3(.123,.031,.002)*vContact.z;
        float alpha=max(shade,spot*.318);
        gl_FragColor=vec4(vec3(.0009,.0012,.0021)+spill*spot*(.77+.35*fleck)/max(.011,alpha),alpha);
      }`,
  });
  const mesh = new T.InstancedMesh(geo, mat, capacity);
  mesh.name = 'Vehicle contact'; mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = -1;
  parent.add(mesh);
  return mesh;
}

function instances(parent, geo, mat, count, name, cast) {
  const mesh = new T.InstancedMesh(geo, mat, count);
  mesh.name = name; mesh.castShadow = cast; mesh.receiveShadow = true;
  mesh.frustumCulled = false; mesh.count = 0;
  parent.add(mesh);
  return mesh;
}

export class VehicleSet {
  constructor(parent, counts, mat) {
    this.types = {}; this.meshes = []; this.glass = glassMaterial();
    const total = Object.values(counts).reduce((n, v) => n + v, 0);
    this.contact = contactShadows(parent, total + 1, deckUniforms);
    this.heroGear=runningGear('suv',true);
    this.weather=vehicleWeather(parent);
    this.damage=fleetDamage(parent,this.types);
    mat.heroImpact=this.damage.hero;
    const models={alpine:'suv',sport:'suv',wagon:'sedan'};
    for (const model of [...Object.keys(counts),...Object.keys(models)]) {
      const type=models[model]??model, n=counts[type];
      if (!n) continue;
      const gear=runningGear(type);
      this.types[model] = [0, 1, 2].map(lod => {
        const { solid, glazing } = coachwork(type, lod, false, model);
        const body = instances(parent, solid, mat, n, model + ' LOD ' + lod, lod < 2);
        // Keep all instance attributes in one binding on eight-slot WebGPU devices.
        const properties=new T.InstancedInterleavedBuffer(new Float32Array(n*18),18).setUsage(T.DynamicDrawUsage);
        for (const [k,name] of ['aPaint','aState','aDent','aFold'].entries())
          solid.setAttribute(name,new T.InterleavedBufferAttribute(properties,4,k*4));
        solid.setAttribute('aRide',new T.InterleavedBufferAttribute(properties,2,16));
        this.meshes.push(body);
        if(glazing) glazing.setAttribute('aPane',new T.InstancedBufferAttribute(new Float32Array(n*4),4));
        const glass = glazing && instances(parent, glazing, this.glass, n, model + ' windows', false);
        if (glass) this.meshes.push(glass);
        return { body, glass, gear };
      });
    }
    this.matrix = new T.Matrix4(); this.quat = new T.Quaternion();
    this.rot = new T.Euler(0, 0, 0, 'YXZ'); this.pos = new T.Vector3(); this.scale = new T.Vector3(); this.color = new T.Color();
    this.disp = {dy: 0, dl: 0};
  }
  impact(e,state) { this.damage.impact(e,state); }
  reset() { this.damage.reset(); }
  begin(s, time, car, route='pl', remoteFocus=null) {
    this.weather.begin(time);
    this.damage.update(time);
    this.remoteFocus = remoteFocus;
    if (!gpu && this.route !== route) this.contact.material.needsUpdate = true;
    this.route = route;
    this.contact.material.uniforms = narrowRoad(route) ? qbUniforms : deckUniforms;
    this.s = s; this.time = time;
    for (const mesh of this.meshes) mesh.count = 0;
    this.contact.count = 0;
    if (car && !car.air && !car.fall) {
      const q = deckUniforms.uQuake.value;
      roadDisp(this.route,s, car.t, time, q, this.disp);
      this.pos.set(car.t + this.disp.dl, roadY(this.route,s,car.t,time,q), -s);
      this.align(s, car.t, car.psi, 0, 0);
      this.matrix.compose(this.pos,this.quat,this.scale.set(1,1,1));
      this.weather.emit(this.matrix,'suv',311,0,car.vx,car.t,this.heroGear);
      this.shadow(CAR,this.heroGear,1,car.brake>.1?1:0,0);
    }
  }
  align(s, x, h, pitch, roll) {
    const q = deckUniforms.uQuake.value;
    const dz = (roadY(this.route,s+1,x,this.time,q) - roadY(this.route,s-1,x,this.time,q)) * .5;
    const dx = (roadY(this.route,s,x+1,this.time,q) - roadY(this.route,s,x-1,this.time,q)) * .5;
    const cs = Math.cos(h), sn = Math.sin(h);
    this.rot.set(pitch + Math.atan(dz*cs + dx*sn), -h, roll + Math.atan(dx*cs - dz*sn));
    this.quat.setFromEuler(this.rot);
  }
  shadow(dims, gear, head, brake, amber) {
    const shadow = this.contact;
    this.pos.y += .027;
    this.matrix.compose(this.pos, this.quat, this.scale.set(dims.wid * 2.121, 1, dims.len + 5.4));
    shadow.geometry.attributes.aContact.setXYZW(shadow.count,head,brake,amber,dims.len);
    shadow.geometry.attributes.aTires.setXYZW(shadow.count,gear.axles[0],gear.axles.at(-1),gear.track,this.scale.x);
    shadow.setMatrixAt(shadow.count++, this.matrix);
  }
  push(type, x, y, z, h, pitch, roll, paint, state, id = 0, falling = false, otherTransform = null, speed = 0) {
    const center = otherTransform ? this.remoteFocus : this.s;
    const distance = center === null ? Infinity : Math.abs(z + center);
    const lod = distance < 29 || (falling && distance<125) ? 0 : distance < 119 ? 1 : 2;
    const { body, glass, gear } = this.types[trafficModel(type,id)][lod];
    const damage = !otherTransform && this.damage.forTraffic(type,id,state[3]>0,h);
    this.pos.set(x, y, z);
    const grounded=!falling && !otherTransform && lod<2;
    // Limit body lean to the available suspension stroke. The deck grade
    // still applies to the entire vehicle, including tire contact patches.
    if (grounded) {
      const {axles,track}=gear;
      const travel=Math.max(-axles[0],axles.at(-1))*Math.abs(pitch)+track*Math.abs(roll);
      const limit=gear.stroke;
      if(travel>limit){ pitch*=limit/travel; roll*=limit/travel; }
      this.align(-z,x,h,pitch,roll);
    }
    else this.quat.setFromEuler(this.rot.set(pitch, -h, roll));
    this.matrix.compose(this.pos, this.quat, this.scale.set(1, 1, 1));
    if (otherTransform) this.matrix.premultiply(otherTransform);
    const i = body.count++;
    body.setMatrixAt(i, this.matrix);
    if (glass) {
      glass.setMatrixAt(glass.count++, this.matrix);
      const hole = damage?.pane;
      if(hole) glass.geometry.attributes.aPane.setXYZW(i,hole.x,hole.y,hole.z,hole.w);
      else glass.geometry.attributes.aPane.setXYZW(i,0,0,0,0);
    }
    this.color.set(paint); // Three.js already converts hex from sRGB into linear.
    body.geometry.attributes.aPaint.setXYZW(i, this.color.r, this.color.g, this.color.b, id % 11 + 1);
    const {aState,aDent,aFold,aRide}=body.geometry.attributes;
    aRide.setXY(i,grounded ? pitch : 0,grounded ? -roll : 0);
    const dent=damage?.dent, fold=damage?.fold;
    if(dent) aDent.setXYZW(i,dent.x,dent.y,dent.z,dent.w);
    else aDent.setXYZW(i,0,0,0,0);
    if(fold) aFold.setXYZW(i,fold.x,fold.y,fold.z,fold.w);
    else aFold.setXYZW(i,0,0,0,0);
    aState.setXYZW(i, state[0], state[1], state[2], Math.max(state[3],dent?.z??0,fold?.z??0));
    if(!falling && !state[3]) this.weather.emit(this.matrix,type,id,distance,speed,x,gear);
    if (grounded) {
      this.rot.x-=pitch; this.rot.z-=roll;
      this.quat.setFromEuler(this.rot);
      this.shadow(TYPES[type],gear,state[0],state[1],state[2]);
    }
  }
  end() {
    this.weather.end();
    this.contact.instanceMatrix.needsUpdate = true;
    this.contact.geometry.attributes.aContact.needsUpdate = true;
    this.contact.geometry.attributes.aTires.needsUpdate = true;
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      const attrs = mesh.geometry.attributes;
      if (attrs.aPaint) attrs.aPaint.needsUpdate=true;
      if (attrs.aPane) attrs.aPane.needsUpdate=true;
    }
  }
}

export function buildHero(mat) {
  const uni = {
    uPaint: { value: new T.Color(0.32, .03, .035) },
    uPaintPlate: { value: new T.Vector4() },
    uState: { value: new T.Vector4(1, 0, 0, 0) },
    uDent: { value:mat.heroImpact.dent },
    uFold: { value:mat.heroImpact.fold },
    uWheels: { value: Array.from({ length: 4 }, () => new T.Vector3()) },
  };
  const m = gpu ? gpu.heroMaterial(mat, uni) : mat.clone();
  if (!gpu) {
    m.customProgramCacheKey = () => 'hero-suv';
    m.onBeforeCompile = (sh, r) => { Object.assign(sh.uniforms, uni); mat.onBeforeCompile(sh, r); };
  }
  const { solid, glazing } = coachwork('suv', 0, true);
  const mesh = new T.Mesh(solid, m); mesh.name = 'Boréal'; mesh.castShadow = mesh.receiveShadow = true;
  const windows = new T.Mesh(glazing, glassMaterial(mat.heroImpact.pane));
  mesh.add(windows);
  mesh.userData.uni = uni;
  mesh.userData.update = (car) => {
    const c = uni.uPaint.value;
    uni.uPaintPlate.value.set(c.r, c.g, c.b, 0);
    uni.uWheels.value.forEach((v, i) => {
      const wheel = car.wheels[i];
      v.set(wheel.travel, wheel.angle, -wheel.spin);
    });
  };
  return mesh;
}
