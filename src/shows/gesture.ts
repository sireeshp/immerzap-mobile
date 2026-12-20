/** Finger and phone movements turned into the numbers the server takes. */

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, Math.round(n)));

/** An angle kept between -180 and 180. */
export const wrapYaw = (deg: number) => {
  const turned = ((deg + 180) % 360 + 360) % 360 - 180;
  return turned === -180 && deg > 0 ? 180 : turned;
};

/**
 * A flick upward: sideways travel is where it goes, length how high, speed how hard.
 * `width` is the pad's, so the same flick means the same on any phone. Too short or
 * not upward is not a shot.
 */
export function swipeShot(dx: number, dy: number, ms: number, width: number) {
  if (-dy < width * 0.12 || width <= 0) return null;
  const speed = Math.hypot(dx, dy) / Math.max(ms, 16);
  return {
    x: clamp((dx / (width * 0.4)) * 100, -100, 100),
    y: clamp((-dy / width) * 130 - 30, -100, 100),
    power: clamp(30 + speed * 35, 30, 100),
  };
}

/** A place on a square target: x and y from -100 to 100, up is positive. */
export const aimAt = (px: number, py: number, size: number) => ({
  x: clamp((px / size) * 200 - 100, -100, 100),
  y: clamp(100 - (py / size) * 200, -100, 100),
});

/** How much of the circle the view shows at once, and how far up and down. */
export const VIEW_YAW = 90;
export const VIEW_PITCH = 60;

/** Dragging the view: the world follows the finger, so left of the drag looks right. */
export const dragView = (from: { yaw: number; pitch: number }, dx: number, dy: number, width: number, height: number) => ({
  yaw: wrapYaw(from.yaw - (dx / width) * VIEW_YAW),
  pitch: clamp(from.pitch + (dy / height) * VIEW_PITCH, -30, 30),
});

/** The direction of a point touched in the view. */
export const pointInView = (view: { yaw: number; pitch: number }, px: number, py: number, width: number, height: number) => ({
  yaw: Math.round(wrapYaw(view.yaw + (px / width - 0.5) * VIEW_YAW)),
  pitch: clamp(view.pitch - (py / height - 0.5) * VIEW_PITCH, -90, 90),
});

/** A sharp change in how hard the phone is being moved, in g: a wave of the lightstick. */
export function waveDetector(threshold = 0.7, restMs = 250) {
  let before = 1;
  let last = -Infinity;
  return ({ x, y, z }: { x: number; y: number; z: number }, at: number) => {
    const now = Math.hypot(x, y, z);
    const jolt = Math.abs(now - before);
    before = now;
    if (jolt < threshold || at - last < restMs) return false;
    last = at;
    return true;
  };
}
