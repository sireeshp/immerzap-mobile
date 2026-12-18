/**
 * 360° view-dependent streaming: a low-resolution sphere with sound plays all
 * the time, and only the high-resolution tiles in front of the viewer are
 * fetched and drawn over it. See media_jobs.py for what the server cuts.
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';

export interface TileSet {
  rootUrl: string;
  /** Playlist of the whole sphere, low resolution, with audio. */
  base: string;
  cols: number;
  rows: number;
  tiles: { id: string; col: number; row: number; yawMin: number; yawMax: number; pitchMin: number; pitchMax: number; playlist: string }[];
}

/** `null` when the video has not been tiled, so the full video plays. */
export function useTiles(contentId: string | undefined) {
  const query = useQuery({
    queryKey: ['tiles', contentId],
    queryFn: ({ signal }) =>
      api<TileSet>(`/content/${encodeURIComponent(contentId!)}/tiles`, { signal })
        .then(t => (t?.rootUrl && t.base && t.tiles?.length ? t : null))
        .catch(() => null),
    enabled: !!contentId,
    staleTime: 5 * 60 * 1000,
  });
  return { tiles: query.data ?? undefined, loading: query.isLoading };
}

export const HLS_SCRIPT = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js';

/** Runs inside the player page, where `v` is the base video (the clock and the sound). */
export function tileScript(set: TileSet, startAt: number): string {
  // "<" must not close the script tag early.
  const json = JSON.stringify(set).replace(/</g, '\\u003c');
  return `
(function(){
  var set = ${json};
  var v = document.getElementById('m');
  var T = window.AFRAME && AFRAME.THREE;
  var live = {};
  var failed = false;

  function fail(){
    if (failed) return;
    failed = true;
    clearInterval(timer);
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ kind: 'tiles_failed' }));
  }

  function attach(video, path, at){
    var url = set.rootUrl + path;
    video.disableRemotePlayback = true;
    if (window.Hls && Hls.isSupported()) {
      var hls = new Hls({ startPosition: at, maxBufferLength: 8, backBufferLength: 4 });
      hls.on(Hls.Events.ERROR, function(_, data){ if (data.fatal) fail(); });
      hls.loadSource(url);
      hls.attachMedia(video);
      return hls;
    }
    if (!video.canPlayType('application/vnd.apple.mpegurl')) { fail(); return null; }
    video.src = url;
    return null;
  }

  function open(tile, sphere){
    var video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.crossOrigin = 'anonymous';
    var hls = attach(video, tile.playlist, v.currentTime);
    var texture = new T.VideoTexture(video);
    texture.colorSpace = T.SRGBColorSpace;
    var mesh = new T.Mesh(
      // The same sphere as the base one, cut to this tile, just inside it.
      new T.SphereGeometry(sphere.geometry.parameters.radius * 0.99, 24, 24,
        tile.col * 2 * Math.PI / set.cols, 2 * Math.PI / set.cols,
        tile.row * Math.PI / set.rows, Math.PI / set.rows),
      new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide, toneMapped: false }));
    mesh.visible = false;
    sphere.add(mesh);
    return { video: video, hls: hls, texture: texture, mesh: mesh, unseen: 0 };
  }

  function close(id, sphere){
    var t = live[id];
    delete live[id];
    sphere.remove(t.mesh);
    t.mesh.geometry.dispose();
    t.mesh.material.dispose();
    t.texture.dispose();
    if (t.hls) t.hls.destroy();
    t.video.removeAttribute('src');
    t.video.load();
  }

  // Which tiles are in view, worked out in the base sphere's own coordinates.
  function inView(camera, sphere){
    var d = camera.getWorldDirection(new T.Vector3());
    var p = sphere.worldToLocal(d.add(sphere.getWorldPosition(new T.Vector3()))).normalize();
    var yaw = ((Math.atan2(p.z, -p.x) / (2 * Math.PI) + 1) % 1) * 360 - 180;
    var pitch = 90 - Math.acos(Math.max(-1, Math.min(1, p.y))) * 180 / Math.PI;
    var half = 60;
    return set.tiles.filter(function(t){
      var centre = (t.yawMin + t.yawMax) / 2;
      var dyaw = Math.abs((yaw - centre + 540) % 360 - 180) - (t.yawMax - t.yawMin) / 2;
      var dp = Math.max(t.pitchMin - pitch, pitch - t.pitchMax, 0);
      return dp <= half && (dyaw <= half || Math.abs(pitch) > 90 - half);
    });
  }

  function tick(){
    var el = document.querySelector('a-videosphere');
    var scene = document.querySelector('a-scene');
    var sphere = el && el.getObject3D && el.getObject3D('mesh');
    if (!sphere || !scene.camera || v.readyState < 1) return;
    var want = {};
    inView(scene.camera, sphere).forEach(function(tile){
      want[tile.id] = true;
      live[tile.id] = live[tile.id] || open(tile, sphere);
    });
    Object.keys(live).forEach(function(id){
      var t = live[id], video = t.video;
      // Kept for two seconds after it leaves the view, in case the viewer looks back.
      t.unseen = want[id] ? 0 : t.unseen + 1;
      if (t.unseen > 8) return close(id, sphere);
      var drift = video.currentTime - v.currentTime;
      if (video.readyState >= 1 && !video.seeking && Math.abs(drift) > 0.3) {
        video.currentTime = v.currentTime + (v.paused ? 0 : 0.15);
      }
      video.playbackRate = Math.max(0.9, Math.min(1.1, 1 - drift));
      if (v.paused || v.seeking || v.readyState < 3) { if (!video.paused) video.pause(); }
      else if (video.paused) { var p = video.play(); if (p) p.catch(function(){}); }
      // Out of step or not ready: the base sphere shows instead.
      t.mesh.visible = video.readyState >= 2 && !video.seeking && Math.abs(drift) <= 0.15;
    });
  }

  var timer;
  if (!T) return fail();
  attach(v, set.base, ${startAt > 0 ? startAt : -1});
  v.addEventListener('error', fail);
  setTimeout(function(){ if (v.readyState < 1) fail(); }, 15000);
  timer = setInterval(tick, 250);
})();`;
}
