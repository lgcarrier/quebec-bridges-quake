// Evaluated in the page by Playwright. Reject a silent fallback when measuring
// a specific API, even if it would otherwise produce perfectly usable frames.
export function rendererInfo() {
  if (GAME.error) throw new Error(GAME.error);
  const renderer = GAME.renderer;
  const native = renderer.backend?.isWebGPUBackend === true;
  const backend = native ? 'webgpu' : 'webgl';
  const requested = new URLSearchParams(location.search).get('renderer');
  if (requested && requested !== 'auto' && backend !== requested) {
    throw new Error(requested + ' requested, got ' + backend + ' (' + GAME.graphics?.fallback + ')');
  }
  if (native) {
    const info = renderer.backend.device.adapterInfo;
    if (info?.isFallbackAdapter) throw new Error('Software WebGPU adapter');
    return { backend, renderer: [info?.vendor, info?.architecture, info?.description].filter(Boolean).join(' ') };
  }
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) throw new Error('Expected a WebGL 2 context');
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return { backend, renderer: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) };
}
