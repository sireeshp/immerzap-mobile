/** The 360° drawing script, run against a small stand-in for the parts of three.js it uses. */
import { sphereDrawingScript } from '@/player/sphereDrawing';

class Vec {
  constructor(public x = 0, public y = 0, public z = 0) {}
  clone() { return new Vec(this.x, this.y, this.z); }
  copy(v: Vec) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  add(v: Vec) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v: Vec) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  dot(v: Vec) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  lengthSq() { return this.dot(this); }
  multiplyScalar(n: number) { this.x *= n; this.y *= n; this.z *= n; return this; }
  normalize() { return this.multiplyScalar(1 / Math.sqrt(this.lengthSq())); }
  unproject() { return this.copy(aim); }
}

/** Where the finger's ray points. */
let aim = new Vec();

function run() {
  const listeners: Record<string, (e: any) => void> = {};
  const posted: any[] = [];
  const meshes: { geometry: any; position: Vec }[] = [];
  const groups: any[] = [];
  class Mesh { position = new Vec(); renderOrder = 0; constructor(public geometry: any) { meshes.push(this); } }
  const THREE = {
    Vector3: Vec,
    Group: class { children: any[] = []; add(c: any) { this.children.push(c); } },
    Mesh,
    MeshBasicMaterial: class {},
    TubeGeometry: class { constructor(public curve: any) {} },
    SphereGeometry: class {},
    CatmullRomCurve3: class { constructor(public points: Vec[]) {} },
    DoubleSide: 2,
  };
  const sphere = { geometry: { parameters: { radius: 100 } }, add: (g: any) => groups.push(g), remove: jest.fn(), worldToLocal: (v: Vec) => v };
  const window: any = {
    AFRAME: { THREE },
    addEventListener: (type: string, fn: (e: any) => void) => { listeners[type] = fn; },
    ReactNativeWebView: { postMessage: (m: string) => posted.push(JSON.parse(m)) },
  };
  const scene = {
    camera: { getWorldPosition: (v: Vec) => v },
    canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 }) },
  };
  const document = { querySelector: (q: string) => (q === 'a-scene' ? scene : { getObject3D: () => sphere }) };
  const evaluate = (script: string) => new Function('window', 'document', 'setTimeout', script)(window, document, () => 0);
  const touch = (type: string, target = 'CANVAS') => {
    const e = { target: { tagName: target }, touches: [{ clientX: 1, clientY: 1 }], stopPropagation: jest.fn(), preventDefault: jest.fn() };
    listeners[type]!(e);
    return e;
  };
  return { evaluate, touch, posted, meshes, groups, sphere };
}

it('puts a point on the sphere where the same finger picks it up again', () => {
  const page = run();
  for (const point of [{ x: 0.5, y: 0.5 }, { x: 0.1, y: 0.3 }, { x: 0.9, y: 0.8 }]) {
    page.evaluate(sphereDrawingScript({ markers: [{ ...point, side: 'ball' }] }, true));
    const placed = page.meshes[page.meshes.length - 1]!.position;
    aim = placed.clone();
    page.touch('touchstart');
    aim = placed.clone().add(new Vec(0, -30, 0));
    page.touch('touchmove');
    page.touch('touchend');
    const stroke = page.posted[page.posted.length - 1];
    expect(stroke.kind).toBe('stroke');
    expect(stroke.points[0].x).toBeCloseTo(point.x, 5);
    expect(stroke.points[0].y).toBeCloseTo(point.y, 5);
  }
});

it('leaves touches to the player when not drawing, and on its buttons', () => {
  const page = run();
  page.evaluate(sphereDrawingScript({}, false));
  expect(page.touch('touchstart').stopPropagation).not.toHaveBeenCalled();
  page.evaluate(sphereDrawingScript({}, true));
  expect(page.touch('touchstart', 'BUTTON').stopPropagation).not.toHaveBeenCalled();
  expect(page.touch('touchstart').stopPropagation).toHaveBeenCalled();
});

it('takes a line the short way across the back of the video', () => {
  const page = run();
  page.evaluate(sphereDrawingScript({ lines: [{ points: [{ x: 0.95, y: 0.5 }, { x: 0.05, y: 0.5 }] }] }, false));
  const curve = page.meshes[0]!.geometry.curve;
  // The back of the video is where x is 0 or 1: +x on this sphere's axis is -r*cos(0).
  expect(curve.points.every((p: Vec) => p.x < -90)).toBe(true);
});
