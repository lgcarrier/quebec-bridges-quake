// Two-frame temporal super-sampling over the MSAA resolve. Keep just one
// original HDR frame: no recursive blur in the mirrors or on fleeing cars.
import { Matrix4, Vector2, Vector3, Quaternion } from 'three';

export class TemporalPair {
  constructor() {
    this.previous = new Matrix4();
    this.reproject = new Matrix4();
    this.texel = new Vector2();
    this.eye = new Vector3();
    this.rotation = new Quaternion();
    this.weight = 0;
    this.reset();
  }
  reset() {
    this.key = null;
    this.phase = 0;
    this.weight = 0;
  }
  begin(camera, key, seconds, {w,h}) {
    camera.updateMatrixWorld();
    const valid = this.key === key && seconds >= this.time && seconds-this.time < .11 &&
      this.eye.distanceToSquared(camera.position) < 16 &&
      Math.abs(this.rotation.dot(camera.quaternion)) > .9994;
    this.weight = valid ? .48 : 0;
    this.eye.copy(camera.position);
    this.rotation.copy(camera.quaternion);
    this.time = seconds;
    this.key = key;
    this.phase = valid ? 1-this.phase : 0;
    this.texel.set(1/w,1/h);
    // Use unjittered matrices: align scene motion, retaining the difference
    // between subpixel sample locations. Ignore the first frame after cuts.
    if (valid) this.reproject.copy(this.previous).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    else this.reproject.identity();
    this.previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const shift = this.phase ? .34 : -.34;
    const p = camera.projectionMatrix;
    p.elements[8] += shift/w;
    p.elements[9] -= shift/h;
    camera.projectionMatrixInverse.copy(p).invert();
  }
}
