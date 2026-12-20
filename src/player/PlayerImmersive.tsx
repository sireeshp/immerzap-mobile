/**
 * Renders a 360 / 180 / cubemap / stereo player by mounting an A-Frame
 * scene inside a WebView. Forwards interesting events to RN via
 * onMessage → onEvent callback.
 *
 * Permissions: iOS needs DeviceMotion permission for the gyro to work.
 * A-Frame's `device-orientation-permission-ui` displays the OS prompt the
 * first time. Make sure `NSMotionUsageDescription` is in Info.plist.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { File } from 'expo-file-system';
import { downloadsDir } from '@/downloads/offline';
import { StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview';

// react-native-webview 14 types don't resolve against RN 0.88 JSX typings yet.
const WebView = RNWebView as unknown as React.ComponentType<React.ComponentProps<typeof RNWebView> & { ref?: React.Ref<RNWebView> }>;
import * as WebBrowser from 'expo-web-browser';
import { buildImmersiveHtml } from './buildImmersiveHtml';
import { sphereDrawingScript, type Drawing } from './sphereDrawing';
import type { TileSet } from './tiles';
import { savedLookMode, saveLookMode, type LookMode } from './lookMode';
import type { PlayerKind } from './resolvePlayer';
import type { ContentInfo } from '@/types/content';
import { colors, radius } from '@/theme/tokens';

export type ImmersiveEvent =
  | { kind: 'loaded' }
  | { kind: 'play' }
  | { kind: 'pause' }
  | { kind: 'ended' }
  | { kind: 'error'; code?: number }
  | { kind: 'progress'; current: number; duration: number }
  | { kind: 'quartile'; q: 25 | 50 | 75 }
  | { kind: 'enter_vr' }
  | { kind: 'exit_vr' }
  | { kind: 'vr_toggle'; on: boolean }
  | { kind: 'recenter' }
  | { kind: 'hotspot'; idx: number; label: string; url: string };

interface Props {
  info: ContentInfo;
  uri: string;
  mode: Extract<PlayerKind, 'sphere360' | 'sphere180' | 'cubemap' | 'stereo_tb' | 'stereo_sbs'>;
  height: number;
  onEvent?: (e: ImmersiveEvent) => void;
  /** In a watch party: follow the host's play state and position. */
  sync?: { playing: boolean; positionSec?: number };
  /** Where to begin, in seconds. */
  startAt?: number;
  /** Set when this video has been cut into tiles on the server. */
  tiles?: TileSet;
  /** True while a finger is on the video, so the page behind can stop scrolling. */
  onTouching?: (touching: boolean) => void;
  /** Lines to show on the video (360° only). */
  drawing?: Drawing;
  /** Set to let a finger draw; gets each line as it is finished. */
  onStroke?: (points: { x: number; y: number }[]) => void;
}

export function PlayerImmersive({ info, uri: fullUri, mode, height, onEvent, sync, startAt, tiles, onTouching, drawing, onStroke }: Props) {
  const ref = useRef<RNWebView>(null);
  // If tiled playback fails on this phone, the full video plays instead.
  const [failed, setFailed] = useState<TileSet>();
  const tiled =
    tiles && tiles !== failed && mode === 'sphere360' && !info.stereo && !fullUri.startsWith('file://') ? tiles : undefined;
  const uri = tiled ? tiled.rootUrl + tiled.base : fullUri;
  const isImage = useMemo(
    () => /\.(jpe?g|png|webp)(\?|$)/i.test(uri),
    [uri],
  );

  const offline = uri.startsWith('file://');
  // Read once per page: the page switches modes itself.
  const lookMode = useMemo(savedLookMode, [uri, mode]);
  // Read only when the source changes: progress must not rebuild the page.
  const begin = useMemo(() => startAt, [uri, mode]);
  // A full-video fallback has a new `uri`, so it begins where the tiles stopped.
  const html = useMemo(
    () =>
      buildImmersiveHtml({
        uri,
        mode,
        stereo: info.stereo,
        posterUrl: info.posterUrl ?? info.thumbnailUrl,
        hotspots: info.hotspots,
        cubeFaces: info.cubeFaces,
        isImage,
        offline,
        startAt: begin,
        tiles: tiled,
        lookMode,
      }),
    [uri, mode, info.stereo, info.posterUrl, info.thumbnailUrl, info.hotspots, info.cubeFaces, isImage, offline, tiled],
  );

  // A downloaded video can only be read by a page loaded from the same folder.
  const [pageUri, setPageUri] = useState<string>();
  useEffect(() => {
    if (!offline) return;
    let active = true;
    const page = new File(downloadsDir(), 'player.html');
    setPageUri(undefined);
    page.write(html).then(() => active && setPageUri(page.uri));
    return () => {
      active = false;
    };
  }, [offline, html]);

  // Online: give the page the video's own origin, because the video host sends
  // no CORS header and WebGL cannot use a cross-origin video without one.
  const source = offline
    ? pageUri
      ? { uri: pageUri }
      : undefined
    : { html, baseUrl: /^https?:\/\/[^/]+/.exec(uri)?.[0] ?? 'https://immerzap-player.local/' };

  useEffect(() => {
    if (!sync) return;
    ref.current?.injectJavaScript(`(function () {
      var v = document.getElementById('m');
      if (!v || v.tagName !== 'VIDEO') return;
      var at = ${sync.positionSec ?? -1};
      if (at >= 0 && Math.abs(v.currentTime - at) > 1.5) v.currentTime = at;
      ${sync.playing ? 'if (v.paused) v.play();' : 'if (!v.paused) v.pause();'}
    })(); true;`);
  }, [sync?.playing, sync?.positionSec]);

  // Sent again once the page reports the video is there.
  const [loads, setLoads] = useState(0);
  const drawn = useRef(false);
  const inked = JSON.stringify(drawing ?? null);
  useEffect(() => {
    if (!drawing && !onStroke && !drawn.current) return;
    drawn.current = true;
    ref.current?.injectJavaScript(sphereDrawingScript(drawing ?? {}, !!onStroke));
  }, [inked, !!onStroke, loads]);

  if (!source) return <View style={[styles.wrap, { height }]} />;

  function handleMessage(e: WebViewMessageEvent) {
    let msg: ImmersiveEvent | { kind: 'tiles_failed' } | { kind: 'look'; mode: LookMode } | { kind: 'stroke'; points: { x: number; y: number }[] } | null = null;
    try {
      msg = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (!msg) return;
    if (msg.kind === 'tiles_failed') return setFailed(tiles);
    if (msg.kind === 'look') return saveLookMode(msg.mode);
    if (msg.kind === 'stroke') return onStroke?.(msg.points);
    if (msg.kind === 'loaded') setLoads(n => n + 1);
    if (msg.kind === 'hotspot' && msg.url) {
      WebBrowser.openBrowserAsync(msg.url).catch(() => undefined);
    }
    onEvent?.(msg);
  }

  return (
    <View
      style={[styles.wrap, { height }]}
      onTouchStart={() => onTouching?.(true)}
      onTouchEnd={() => onTouching?.(false)}
      onTouchCancel={() => onTouching?.(false)}
    >
      <WebView
        scrollEnabled={false}
        nestedScrollEnabled
        ref={ref}
        originWhitelist={['*']}
        source={source}
        {...(offline && {
          allowFileAccess: true,
          allowFileAccessFromFileURLs: true,
          allowUniversalAccessFromFileURLs: true,
          allowingReadAccessToURL: downloadsDir().uri,
        })}
        style={styles.web}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        // Required on Android for autoplay on some OEM builds
        allowsProtectedMedia
        mixedContentMode="always"
        // Reduce flash of white on first paint
        androidLayerType="hardware"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    backgroundColor: '#000',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  web: { flex: 1, backgroundColor: '#000' },
});
