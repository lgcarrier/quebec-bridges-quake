// Shared source for both surface shaders. Panels keep their physical
// coordinates, including the refuge areas used to get around a breach.
export function regionPaint(layout,wgsl=false) {
  const code={
    reversible:`yel=band(x,.12,.25,aa)+band(x,.38,.51,aa);
      edge=band(x,-6.78,-6.63,aa)+band(x,11.86,12.01,aa);
      dash=(band(x,-3.48,-3.33,aa)+band(x,4.47,4.62,aa)+band(x,8.12,8.27,aa))*stripe;`,
    divided:`dash=band(at,4.47,4.62,aa)*stripe; edge=band(at,8.12,8.27,aa);`,
    twin:`yel=band(at,4.47,4.62,aa); edge=band(at,11.86,12.01,aa);`,
    single:`yel=band(at,4.47,4.62,aa); dash=0.; edge=band(at,8.12,8.27,aa);`,
    coast:`dash=0.; edge=band(at,.86,1.,aa)+band(at,8.12,8.27,aa);`
  }[layout] ?? '';
  return wgsl ? code.replaceAll('band(','roadBand(').replaceAll('yel=','yellow=')
    .replaceAll('(at,','(t,').replaceAll('(x,','(p.x,') : code.replaceAll('(x,','(vDeck.y,');
}

// Longitudinal bearing bars and recessed transverse ties. Blend to the
// average coverage where a cell falls below a pixel to avoid moiré.
export function steelGrate(wgsl=false) {
  const source=`
    float gMask = (1.-smoothstep(517.6,518.,abs(s)))*smoothstep(1.4,1.48,at)*(1.-smoothstep(11.6,11.68,at));
    vec2 cells = vec2(at*15.,s*6.);
    vec2 aaCell = max(fwidth(cells),vec2(.001));
    vec2 rate = vec2(.125,.059);
    vec2 distCell = abs(fract(cells)-.5);
    vec2 grid = mix(1.-smoothstep(rate-aaCell*.5,rate+aaCell*.5,distCell),2.*rate,smoothstep(vec2(.36),vec2(.94),aaCell));
    float panelJoint = 1.-smoothstep(.012,.031+min(.065,fwidth(at)),abs(fract(at*.5)-.5)*2.);
    float coverage = max(panelJoint,max(grid.x,grid.y*.67));
    vec3 bar = vec3(.27,.256,.237)*(.55+.33*grit+.24*track);
    col=mix(col,mix(vec3(.018,.021,.025),bar,coverage),gMask);
    gWet=mix(gWet,.18+.49*coverage,gMask);
  `;
  return wgsl ? source.replace(/(float|vec[23]) (\w+) =/g,'let $2 =').replaceAll('vec2(','vec2f(')
    .replaceAll('vec3(','vec3f(').replaceAll(/\bat\b/g,'t').replaceAll('gWet','wet').replace('1.-smoothstep(rate','vec2f(1.)-smoothstep(rate') : source;
}
