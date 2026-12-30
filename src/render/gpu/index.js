// Single lazy boundary. No WebGPU or node-material code runs on the WebGL path.
export { WebGPURenderer, PMREMGenerator, MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
export { positionWorld, materialColor, texture } from 'three/tsl';
export { applyFog, skyMaterial } from './atmosphere.js';
export { deckMaterial, towerMaterial, trussMaterial } from './bridges.js';
export { buildingMaterial, foliageMaterial, streetlights } from './city.js';
export { concretePlume, particleQuads, sprayMaterial, flurryMaterial, shaftMaterial } from './particles.js';
export { winterFabric } from './people.js';
export { createPipeline } from './pipeline.js';
export { landMaterial } from './terrain.js';
export { coachworkMaterial, heroMaterial, glazingMaterial, contactMaterial, wakeMaterial } from './vehicleMaterials.js';
export { riverMaterial } from './water.js';
export { impactMaterial } from './windshield.js';
