/**
 * The script that draws on a 360° video inside the player page, and reads lines drawn with a finger.
 * x,y are fractions of the whole video frame (yaw -180..180, pitch 90..-90). The shapes hang on the
 * video's own sphere, so they stay on the picture however the sphere is turned or mirrored.
 */
import type { Line, Marker } from '@/watch/SharedScreen';

export interface Drawing { lines?: Line[]; markers?: Marker[] }

export function sphereDrawingScript(drawing: Drawing, draw: boolean): string {
  const data = JSON.stringify({ lines: drawing.lines ?? [], markers: drawing.markers ?? [] }).replace(/</g, '\\u003c');
  return `(function () {
  if (!window.__draw) window.__draw = (function () {
    var active = false, stroke = null, shown = null, latest = null, waiting = null;
    function mesh() {
      var el = document.querySelector('a-videosphere');
      return el && el.getObject3D && el.getObject3D('mesh');
    }
    function radius(m) { return (m.geometry.parameters && m.geometry.parameters.radius) || 500; }
    function place(T, p, r) {
      var a = p.x * 2 * Math.PI, b = p.y * Math.PI;
      return new T.Vector3(-r * Math.cos(a) * Math.sin(b), r * Math.cos(b), r * Math.sin(a) * Math.sin(b));
    }
    function path(T, points, r) {
      var out = [];
      for (var i = 1; i < points.length; i++) {
        var from = points[i - 1], to = points[i], dx = to.x - from.x;
        // The short way round, across the back of the video if need be.
        if (dx > 0.5) dx -= 1;
        if (dx < -0.5) dx += 1;
        for (var s = i === 1 ? 0 : 1; s <= 4; s++) {
          out.push(place(T, { x: from.x + dx * s / 4, y: from.y + (to.y - from.y) * s / 4 }, r));
        }
      }
      return out;
    }
    function render(all) {
      var m = mesh(), T = window.AFRAME && window.AFRAME.THREE;
      if (!m || !T) { waiting = waiting || setTimeout(function () { waiting = null; render(latest); }, 500); latest = all; return; }
      if (shown) m.remove(shown);
      shown = new T.Group();
      var r = radius(m) * 0.98;
      var ink = new T.MeshBasicMaterial({ color: 0xffd94d, side: T.DoubleSide, depthTest: false });
      function add(geometry) { var x = new T.Mesh(geometry, ink); x.renderOrder = 10; shown.add(x); return x; }
      all.lines.forEach(function (line) {
        var pts = path(T, line.points, r);
        if (pts.length > 1) add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), pts.length * 2, r * 0.004, 6));
      });
      all.markers.forEach(function (p) { add(new T.SphereGeometry(r * 0.015, 12, 12)).position.copy(place(T, p, r)); });
      m.add(shown);
    }
    // Where on the video a finger is: the ray from the camera, met with the video's sphere.
    function pick(touch) {
      var m = mesh(), T = window.AFRAME && window.AFRAME.THREE, scene = document.querySelector('a-scene');
      if (!m || !T || !scene.camera) return null;
      var box = scene.canvas.getBoundingClientRect();
      var far = new T.Vector3((touch.clientX - box.left) / box.width * 2 - 1, 1 - (touch.clientY - box.top) / box.height * 2, 0.5)
        .unproject(scene.camera);
      var from = m.worldToLocal(scene.camera.getWorldPosition(new T.Vector3()));
      var dir = m.worldToLocal(far).sub(from).normalize();
      var r = radius(m), along = from.dot(dir);
      var hit = from.add(dir.multiplyScalar(-along + Math.sqrt(Math.max(0, along * along - from.lengthSq() + r * r))));
      var u = Math.atan2(hit.z, -hit.x) / (2 * Math.PI);
      return { x: (u + 1) % 1, y: Math.acos(Math.max(-1, Math.min(1, hit.y / r))) / Math.PI };
    }
    function add(touch) {
      var p = pick(touch);
      if (!p || stroke.length >= 60) return;
      var last = stroke[stroke.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.008) stroke.push(p);
    }
    function on(type, fn) {
      // Caught before the player's own look controls, so drawing does not turn the view.
      window.addEventListener(type, function (e) {
        if (!active || !e.target || e.target.tagName !== 'CANVAS') return;
        e.stopPropagation();
        e.preventDefault();
        fn(e);
      }, { capture: true, passive: false });
    }
    on('touchstart', function (e) { stroke = []; add(e.touches[0]); });
    on('touchmove', function (e) { if (stroke) add(e.touches[0]); });
    on('touchend', function () {
      if (stroke && stroke.length > 1) window.ReactNativeWebView.postMessage(JSON.stringify({ kind: 'stroke', points: stroke }));
      stroke = null;
    });
    return { set: function (all, draw) { active = draw; latest = all; render(all); } };
  })();
  window.__draw.set(${data}, ${draw});
})(); true;`;
}
