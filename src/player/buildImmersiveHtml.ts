/**
 * Builds the A-Frame HTML for an immersive video player inside a WebView.
 *
 * Supports:
 *   - 360 equirectangular video / image
 *   - 180 hemisphere
 *   - cubemap (6-face)
 *   - top-bottom and side-by-side stereo
 *   - gyroscope (default on mobile) + touch-drag
 *   - Cardboard split-screen VR mode
 *   - hotspot taps → postMessage back to RN
 *   - play / pause / progress events bridged to RN
 *
 * Why WebView + A-Frame: the user already shipped this in browser; A-Frame
 * handles iOS DeviceMotion permission flow + Cardboard rendering for free
 * without pulling Viro/expo-three.
 */

import type { Hotspot, CubeFace } from '@/types/content';
import type { PlayerKind } from './resolvePlayer';
import type { LookMode } from './lookMode';
import { HLS_SCRIPT, tileScript, type TileSet } from './tiles';

export interface ImmersiveHtmlInput {
  uri: string;
  mode: Extract<PlayerKind, 'sphere360' | 'sphere180' | 'cubemap' | 'stereo_tb' | 'stereo_sbs'>;
  stereo?: boolean;
  posterUrl?: string;
  hotspots?: Hotspot[];
  cubeFaces?: CubeFace[];
  /** True if `uri` is an image (jpg/png), not video. */
  isImage?: boolean;
  /** Page and video are local files; load libraries from the same folder. */
  offline?: boolean;
  /** Initial yaw rotation in degrees (camera default). */
  initialYaw?: number;
  /** Where the video begins, in seconds. */
  startAt?: number;
  /** Fetch only the tiles in view instead of the whole video (mono 360° only). */
  tiles?: TileSet;
  /** Gyroscope and drag, or drag only. */
  lookMode?: LookMode;
}

export function buildImmersiveHtml(input: ImmersiveHtmlInput): string {
  const {
    uri,
    mode,
    stereo,
    posterUrl,
    hotspots = [],
    cubeFaces = [],
    isImage = false,
    initialYaw = 0,
    offline = false,
    startAt = 0,
    tiles,
    lookMode = 'motion',
  } = input;

  const escUri = escapeAttr(uri);
  const escPoster = posterUrl ? escapeAttr(posterUrl) : '';

  // Pick the primary scene primitive
  const sceneInner = (() => {
    if (mode === 'cubemap') {
      return buildCubemap(cubeFaces);
    }
    if (mode === 'sphere180') {
      // Hemisphere via a-videosphere with theta-length=180
      return isImage
        ? `<a-sky src="#m" rotation="0 -90 0" theta-length="90"></a-sky>`
        : `<a-videosphere src="#m" rotation="0 -90 0" theta-length="90"></a-videosphere>`;
    }
    if (mode === 'stereo_tb' || mode === 'stereo_sbs') {
      // Use stereo-component-style attributes via a-frame "stereo" component
      const eye = mode === 'stereo_tb' ? 'topbottom' : 'sidebyside';
      return `<a-videosphere src="#m" stereo="eye:left;mode:${eye}"></a-videosphere>`;
    }
    // 360 default
    return isImage
      ? `<a-sky src="#m"></a-sky>`
      : `<a-videosphere src="#m"></a-videosphere>`;
  })();

  // With tiles, the script gives the video its stream.
  const assetTag = isImage
    ? `<img id="m" crossorigin="anonymous" src="${escUri}" />`
    : `<video id="m" ${offline ? '' : 'crossorigin="anonymous"'} webkit-playsinline playsinline preload="metadata" ${escPoster ? `poster="${escPoster}"` : ''} ${tiles ? '' : `src="${escUri}"`}></video>`;

  const hotspotMarkup = hotspots
    .map((h, i) => {
      const r = 4.9; // just inside the videosphere
      const yaw = (h.yaw ?? 0) * (Math.PI / 180);
      const pitch = (h.pitch ?? 0) * (Math.PI / 180);
      const x = r * Math.cos(pitch) * Math.sin(yaw);
      const y = r * Math.sin(pitch);
      const z = -r * Math.cos(pitch) * Math.cos(yaw);
      const label = escapeAttr(h.label ?? '');
      const url = escapeAttr(h.actionUrl ?? '');
      return `
        <a-entity position="${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}">
          <a-circle radius="0.18" color="#5B8BFF" opacity="0.85"
            class="hotspot"
            data-idx="${i}" data-label="${label}" data-url="${url}"></a-circle>
          <a-text value="${label}" align="center" position="0 -0.35 0" width="3" color="#fff"></a-text>
        </a-entity>
      `;
    })
    .join('\n');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<style>
  html,body { margin:0; padding:0; height:100%; background:#000; overflow:hidden; touch-action:none; }
  a-scene { width:100vw; height:100vh; }
  .ui {
    position: absolute; left: 0; right: 0; bottom: 0;
    display: flex; gap: 8px; justify-content: center;
    padding: 14px 12px calc(14px + env(safe-area-inset-bottom));
    pointer-events: none; z-index: 10;
  }
  .ui button {
    pointer-events: auto;
    background: rgba(6,7,12,0.65);
    color: #F1F3F8;
    border: 1px solid rgba(255,255,255,0.18);
    border-radius: 999px;
    padding: 10px 14px;
    font: 600 12px/1 -apple-system, system-ui, sans-serif;
    letter-spacing: 1.2px;
    text-transform: uppercase;
  }
  .ui button:active { background: rgba(91,139,255,0.85); }
  .ui.look { top: 0; bottom: auto; justify-content: flex-end; }
  .ui.look button.on { background: rgba(91,139,255,0.85); border-color: #5B8BFF; }
  .toast {
    position: absolute; top: 64px; white-space: nowrap; left: 50%; transform: translateX(-50%);
    background: rgba(6,7,12,0.8); color: #F1F3F8;
    padding: 8px 14px; border-radius: 8px;
    font: 500 12px/1 -apple-system, system-ui, sans-serif;
    letter-spacing: 0.4px;
    z-index: 10;
  }
</style>
<script src="${offline ? 'aframe.min.js' : 'https://aframe.io/releases/1.5.0/aframe.min.js'}"></script>
${offline ? '' : '<script src="https://unpkg.com/aframe-stereo-component@1.1.0/dist/aframe-stereo-component.min.js"></script>'}
${tiles ? `<script src="${HLS_SCRIPT}"></script>` : ''}
</head>
<body>
<div class="toast" id="toast">${lookMode === 'motion' ? 'Turn your phone or drag to look around' : 'Drag to look around'}</div>
<div class="ui look">
  <button id="btn-touch" class="${lookMode === 'touch' ? 'on' : ''}">Touch</button>
  <button id="btn-motion" class="${lookMode === 'motion' ? 'on' : ''}">Gyroscope</button>
</div>
<a-scene
  embedded
  vr-mode-ui="enabled: true"
  device-orientation-permission-ui="enabled: ${lookMode === 'motion'}"
  loading-screen="dotsColor: #5B8BFF; backgroundColor: #06070C"
  renderer="antialias: true; colorManagement: true"
>
  <a-assets timeout="20000">
    ${assetTag}
  </a-assets>

  ${sceneInner}
  ${hotspotMarkup}

  <a-entity camera look-controls="reverseMouseDrag: false; magicWindowTrackingEnabled: ${lookMode === 'motion'}; touchEnabled: true" position="0 1.6 0" rotation="0 ${initialYaw} 0"></a-entity>
</a-scene>

<div class="ui">
  <button id="btn-play">Play / Pause</button>
  <button id="btn-recenter">Recenter</button>
  <button id="btn-vr">Cardboard</button>
</div>

<script>
(function(){
  function post(msg){
    try {
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    } catch (e) {}
  }

  // Hide the toast after 4s
  setTimeout(function(){
    var t = document.getElementById('toast');
    if (t) t.style.display = 'none';
  }, 4000);

  var v = document.getElementById('m');
  var isVideo = v && v.tagName === 'VIDEO';

  // Touch or gyroscope
  var lookMode = '${lookMode}';
  function camera() { return document.querySelector('[camera]'); }
  function applyLook(mode){
    lookMode = mode;
    var cam = camera();
    var controls = cam && cam.components['look-controls'];
    if (controls) {
      cam.setAttribute('look-controls', 'magicWindowTrackingEnabled', mode === 'motion');
      if (controls.magicWindowControls) controls.magicWindowControls.enabled = mode === 'motion';
    }
    document.getElementById('btn-touch').className = mode === 'touch' ? 'on' : '';
    document.getElementById('btn-motion').className = mode === 'motion' ? 'on' : '';
    post({ kind: 'look', mode: mode });
  }
  function useMotion(){
    var D = window.DeviceOrientationEvent;
    // iOS asks, and only in answer to a tap.
    if (D && D.requestPermission) {
      D.requestPermission().then(function(state){ applyLook(state === 'granted' ? 'motion' : 'touch'); })
        .catch(function(){ applyLook('touch'); });
    } else applyLook('motion');
  }
  document.getElementById('btn-touch').addEventListener('click', function(){ applyLook('touch'); });
  document.getElementById('btn-motion').addEventListener('click', useMotion);

  // A-Frame only turns left and right on a finger drag; this adds up and down.
  var lastY = null;
  var scene = document.querySelector('a-scene');
  scene.addEventListener('touchstart', function(e){ lastY = e.touches.length === 1 ? e.touches[0].pageY : null; });
  scene.addEventListener('touchmove', function(e){
    e.preventDefault();
    var cam = camera();
    var controls = cam && cam.components['look-controls'];
    if (lastY === null || !controls || e.touches.length !== 1) return;
    var y = e.touches[0].pageY;
    var limit = Math.PI / 2;
    var pitch = controls.pitchObject.rotation;
    pitch.x = Math.max(-limit, Math.min(limit, pitch.x + (y - lastY) / window.innerHeight * Math.PI / 2));
    lastY = y;
  }, { passive: false });

  // Play / Pause control
  document.getElementById('btn-play').addEventListener('click', function(){
    if (!isVideo) return;
    if (v.paused) { v.play(); post({ kind: 'play' }); }
    else { v.pause(); post({ kind: 'pause' }); }
  });

  // Cardboard / VR mode
  document.getElementById('btn-vr').addEventListener('click', function(){
    if (!scene) return;
    // Cardboard is looked around by turning your head.
    if (!scene.is('vr-mode') && lookMode !== 'motion') useMotion();
    if (scene.is('vr-mode')) scene.exitVR();
    else scene.enterVR();
    post({ kind: 'vr_toggle', on: scene.is('vr-mode') });
  });

  // Recenter
  document.getElementById('btn-recenter').addEventListener('click', function(){
    var cam = document.querySelector('[camera]');
    if (!cam) return;
    cam.setAttribute('rotation', '0 ${initialYaw} 0');
    post({ kind: 'recenter' });
  });

  // Hotspot taps
  document.querySelectorAll('.hotspot').forEach(function(el){
    el.addEventListener('click', function(){
      post({
        kind: 'hotspot',
        idx: parseInt(el.getAttribute('data-idx'), 10),
        label: el.getAttribute('data-label'),
        url: el.getAttribute('data-url'),
      });
    });
  });

  if (isVideo) {
    var startAt = ${Number(startAt) || 0};
    if (startAt > 0) {
      var seek = function(){ v.currentTime = startAt; var p = v.play(); if (p) p.catch(function(){}); };
      if (v.readyState >= 1) seek();
      else v.addEventListener('loadedmetadata', seek, { once: true });
    }
    v.addEventListener('play', function(){ post({ kind: 'play' }); });
    v.addEventListener('pause', function(){ post({ kind: 'pause' }); });
    v.addEventListener('ended', function(){ post({ kind: 'ended' }); });
    ${tiles ? '' : "v.addEventListener('error', function(){ post({ kind: 'error', code: v.error && v.error.code }); });"}

    // Quartile reporting
    var seen = { q25: false, q50: false, q75: false };
    v.addEventListener('timeupdate', function(){
      if (!v.duration || !isFinite(v.duration)) return;
      var p = v.currentTime / v.duration;
      if (!seen.q25 && p >= 0.25) { seen.q25 = true; post({ kind: 'quartile', q: 25 }); }
      if (!seen.q50 && p >= 0.50) { seen.q50 = true; post({ kind: 'quartile', q: 50 }); }
      if (!seen.q75 && p >= 0.75) { seen.q75 = true; post({ kind: 'quartile', q: 75 }); }
      post({ kind: 'progress', current: v.currentTime, duration: v.duration });
    });
  }

  // VR mode events
  document.querySelector('a-scene').addEventListener('enter-vr', function(){ post({ kind: 'enter_vr' }); });
  document.querySelector('a-scene').addEventListener('exit-vr', function(){ post({ kind: 'exit_vr' }); });
  document.querySelector('a-scene').addEventListener('loaded', function(){ post({ kind: 'loaded' }); });
})();
${tiles ? tileScript(tiles, Number(startAt) || 0) : ''}
</script>
</body>
</html>`;
}

function buildCubemap(faces: CubeFace[]): string {
  // Map face IDs to A-Frame primitive arrangement around the origin
  const get = (id: string) => faces.find(f => f.face === id)?.url ?? '';
  const fwd = escapeAttr(get('nz'));
  const back = escapeAttr(get('pz'));
  const left = escapeAttr(get('nx'));
  const right = escapeAttr(get('px'));
  const top = escapeAttr(get('py'));
  const bot = escapeAttr(get('ny'));
  return `
    <a-plane width="10" height="10" position="0 0 -5"  rotation="0 0 0"   src="${fwd}"></a-plane>
    <a-plane width="10" height="10" position="0 0  5"  rotation="0 180 0" src="${back}"></a-plane>
    <a-plane width="10" height="10" position="-5 0 0"  rotation="0 90 0"  src="${left}"></a-plane>
    <a-plane width="10" height="10" position="5 0 0"   rotation="0 -90 0" src="${right}"></a-plane>
    <a-plane width="10" height="10" position="0 5 0"   rotation="90 0 0"  src="${top}"></a-plane>
    <a-plane width="10" height="10" position="0 -5 0"  rotation="-90 0 0" src="${bot}"></a-plane>
  `;
}

function escapeAttr(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
