/**
 * Renders a 360 / 180 / cubemap / stereo player by mounting an A-Frame
 * scene inside a WebView. Forwards interesting events to RN via
 * onMessage → onEvent callback.
 *
 * Permissions: iOS needs DeviceMotion permission for the gyro to work.
 * A-Frame's `device-orientation-permission-ui` displays the OS prompt the
 * first time. Make sure `NSMotionUsageDescription` is in Info.plist.
 */

import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { buildImmersiveHtml } from './buildImmersiveHtml';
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
}

export function PlayerImmersive({ info, uri, mode, height, onEvent }: Props) {
  const ref = useRef<WebView>(null);
  const isImage = useMemo(
    () => /\.(jpe?g|png|webp)(\?|$)/i.test(uri),
    [uri],
  );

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
      }),
    [uri, mode, info.stereo, info.posterUrl, info.thumbnailUrl, info.hotspots, info.cubeFaces, isImage],
  );

  function handleMessage(e: WebViewMessageEvent) {
    let msg: ImmersiveEvent | null = null;
    try {
      msg = JSON.parse(e.nativeEvent.data) as ImmersiveEvent;
    } catch {
      return;
    }
    if (!msg) return;
    if (msg.kind === 'hotspot' && msg.url) {
      WebBrowser.openBrowserAsync(msg.url).catch(() => undefined);
    }
    onEvent?.(msg);
  }

  return (
    <View style={[styles.wrap, { height }]}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://immerzap-player.local/' }}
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
