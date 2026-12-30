import { WebGLRenderTarget, HalfFloatType } from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const resolve = /* glsl */ `
  uniform sampler2D tHistory, tDepth;
  uniform mat4 uReproject;
  uniform vec2 uTexel;
  uniform float uHistoryWeight;
  uniform vec2 uNearFar;
  vec3 resolvePair(vec3 current, vec2 coord) {
    float depth = texture2D(tDepth,coord).r;
    #ifdef LOG_Z
      float z = exp2(depth*log2(uNearFar.y+1.))-1.;
      float ndc = (uNearFar.y+uNearFar.x-2.*uNearFar.x*uNearFar.y/max(z,.001))/(uNearFar.y-uNearFar.x);
      bool cabin = z<2.;
    #else
      float ndc = depth;
      bool cabin = depth>.0275;
    #endif
    vec4 p = uReproject*vec4(coord*2.-1.,ndc,1.);
    vec2 old = cabin ? coord : .5*p.xy/max(.001,p.w)+.5;
    vec3 history = texture2D(tHistory,old).rgb;
    vec2 dx = vec2(uTexel.x,0.), dy = vec2(0.,uTexel.y);
    vec3 a = texture2D(tDiffuse,coord+dx).rgb, b = texture2D(tDiffuse,coord-dx).rgb;
    vec3 c = texture2D(tDiffuse,coord+dy).rgb, d = texture2D(tDiffuse,coord-dy).rgb;
    vec3 low = min(current,min(min(a,b),min(c,d)));
    vec3 high = max(current,max(max(a,b),max(c,d)));
    vec3 delta = abs(history-current)/(.055+abs(current)+abs(history));
    float reject = smoothstep(.15,.68,max(delta.x,max(delta.y,delta.z)));
    float motion = smoothstep(1.,12.,length((old-coord)/uTexel));
    float trust = (1.-reject*(.58+.42*motion))*(1.-motion*.67);
    return mix(current,clamp(history,low,high),all(lessThan(abs(old-.5),vec2(.5))) ? uHistoryWeight*trust : 0.);
  }
`;

// Grade in the same draw, then retain the input before OutputPass reuses it.
export class TemporalGrade extends ShaderPass {
  constructor(shader, pair, camera, logDepth) {
    super(shader);
    this.pair=pair;
    this.target=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false});
    this.target.texture.name='Temporal history';
    Object.assign(this.uniforms, {
      tHistory:{value:this.target.texture}, tDepth:{value:null},
      uReproject:{value:pair.reproject}, uTexel:{value:pair.texel},
      uNearFar:{value:[camera.near,camera.far]}, uHistoryWeight:{value:0}
    });
    if (logDepth) this.material.defines.LOG_Z=1;
    this.material.fragmentShader=shader.fragmentShader
      .replace('void main()',resolve+'void main()')
      .replace('// temporal','c = resolvePair(c,vUv);');
  }
  setSize(w,h) {
    this.target.setSize(Math.floor(w),Math.floor(h));
    this.pair.reset();
  }
  render(renderer,write,read) {
    renderer.initRenderTarget(this.target);
    this.uniforms.tDepth.value=read.depthTexture;
    this.uniforms.uHistoryWeight.value=this.pair.weight;
    super.render(renderer,write,read);
    renderer.copyTextureToTexture(read.texture,this.target.texture);
  }
  dispose() {
    this.target.dispose();
    super.dispose();
  }
}
