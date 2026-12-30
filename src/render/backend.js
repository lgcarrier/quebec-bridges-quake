// Fixed for the lifetime of a scene. A WebGPU material graph cannot be reused
// by the original WebGLRenderer, including after a failed device initialization.
export let gpu = null;
export const modes = ['auto', 'webgpu', 'webgl'];

export function rendererChoice(query, stored) {
  return [query, stored].find(mode => modes.includes(mode)) ?? 'auto';
}

export async function openRenderer(canvas, status, makeWebGL, failure) {
  let candidate;
  if (status.requested !== 'webgl' && !status.fallback) {
    try {
      if (!navigator.gpu) throw new Error('WebGPU unavailable');
      const native = await import('./gpu/index.js');
      candidate = new native.WebGPURenderer({
        canvas, powerPreference: 'high-performance', alpha: false, reversedDepthBuffer: true,
      });
      await candidate.init();
      const { backend } = candidate;
      // Three can silently switch to its WebGL backend. Our fallback must
      // instead use the original GLSL materials and EffectComposer.
      if (!backend.isWebGPUBackend || !backend.device) throw new Error('WebGPU initialization failed');
      if (backend.device.adapterInfo?.isFallbackAdapter) throw new Error('Software WebGPU adapter');
      candidate.onDeviceLost = failure;
      candidate.onError = failure;
      status.active = 'webgpu';
      gpu = native;
      return candidate;
    } catch (error) {
      status.fallback = error.message || String(error);
      if (candidate) {
        if (candidate.initialized) candidate.dispose();
        // A bound canvas cannot change its context type.
        const fresh = canvas.cloneNode(false);
        canvas.replaceWith(fresh);
        canvas = fresh;
      }
    }
  }
  const renderer = makeWebGL(canvas);
  status.active = 'webgl';
  return renderer;
}
