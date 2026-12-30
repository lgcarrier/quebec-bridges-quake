import * as THREE from 'three';
import { PANE } from '../sim/shards.js';
import { box, tube } from './trim.js';

export const PILLAR = { x:.85, y:1.522, z:-.61, pitch:.666, rake:.044 };
const pillarZ = y => PILLAR.z + (y-PILLAR.y)*Math.tan(PILLAR.pitch);
export const SIDE = { sill:1.149, roof:1.716, post:.76, front:y=>pillarZ(y)+.048 };

// The glass is steeper than the padded A-pillars. Span the varying depth
// between them in car space, keeping the glass and its impacts on one plane.
export function glazingFrame(g,m) {
  const sill = PANE.up - .5*PANE.height*Math.cos(PANE.pitch);
  const front = y => -PANE.forward + (y-PANE.up)*Math.tan(PANE.pitch);
  const roof = SIDE.roof-.009;
  const half = PANE.width*.5;

  // Recessed rubber foot, defroster ledge and the upper headlining return.
  box(g,m.shadow,PANE.width+.036,.042,.092,0,sill-.017,front(sill)+.017,.008);
  box(g,m.plastic,PANE.width+.008,.012,.025,0,sill-.001,front(sill)+.009,.005);
  box(g,m.black,1.81,.027,.119,0,sill-.019,front(sill)+.084,.011);
  box(g,m.shadow,1.745,.073,.098,0,roof+.029,front(roof)+.021,.013);
  const nose=front(roof)+.018;
  box(g,m.cloth,1.682,.078,.87-nose,0,roof+.039,(.87+nose)/2,.028);
  for(const s of [-1,1]){
    const bottom=1.13, top=roof+.048;
    // Taper a rounded moulding from the inside edge of the seal into the
    // upholstered pillar. The two outer faces overlap the glass on each side.
    const trim = box(g,m.black,.085,top-bottom,.24,0,0,0,.012).geometry;
    const p=trim.attributes.position;
    for(let i=0;i<p.count;i++) {
      const y=(bottom+top)*.5+p.getY(i), t=.5+p.getZ(i)/.24;
      const z=THREE.MathUtils.lerp(front(y)-.027,pillarZ(y)+.018,t);
      const x=half-PILLAR.rake*(y-sill)-.022*t;
      p.setXYZ(i,s*x+p.getX(i),y,z);
    }
    trim.computeVertexNormals();
    const edge=[sill-.017,1.4,roof+.02].map(y=>[s*(half-PILLAR.rake*(y-sill)-.041),y,front(y)+.011]);
    tube(g,m.shadow,edge,.009,4,10);
    // Door surround and rear post enclose the side glass at full head turn.
    box(g,m.shadow,.049,.057,1.235,s*.803,roof+.004,.178,.015);
    box(g,m.cloth,.077,.07,1.257,s*.792,roof+.014,.19,.02);
    box(g,m.shadow,.088,.688,.133,s*.858,1.436,SIDE.post+.039,.019,0,0,s*.15);
    box(g,m.cloth,.083,.671,.119,s*.819,1.436,SIDE.post+.045,.023,0,0,s*.15);
  }
}
