/**
 * Flat 2D player wrapper around expo-video.
 * Emits quartile + lifecycle events compatible with PlayerImmersive.
 */

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEventListener } from 'expo';
import { colors, radius } from '@/theme/tokens';
import type { ImmersiveEvent } from './PlayerImmersive';

interface Props {
  uri: string;
  posterUrl?: string;
  accent?: string;
  /** Optional explicit aspect override (e.g. 9 / 16 for portrait). */
  aspectRatio?: number;
  onEvent?: (e: ImmersiveEvent) => void;
}

export function PlayerFlat({ uri, accent = colors.brand, aspectRatio, onEvent }: Props) {
  const [w, setW] = useState(0);
  const fired = useRef({ q25: false, q50: false, q75: false });

  const player = useVideoPlayer(uri, p => {
    p.loop = false;
    p.timeUpdateEventInterval = 1; // sec
    p.play();
  });

  // Status / playback events
  useEventListener(player, 'statusChange', ({ status, error }) => {
    if (status === 'readyToPlay') onEvent?.({ kind: 'loaded' });
    if (status === 'error' && error) onEvent?.({ kind: 'error' });
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    onEvent?.({ kind: isPlaying ? 'play' : 'pause' });
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    const dur = player.duration ?? 0;
    if (!dur || !isFinite(dur)) return;
    const p = currentTime / dur;
    onEvent?.({ kind: 'progress', current: currentTime, duration: dur });
    if (!fired.current.q25 && p >= 0.25) {
      fired.current.q25 = true;
      onEvent?.({ kind: 'quartile', q: 25 });
    }
    if (!fired.current.q50 && p >= 0.5) {
      fired.current.q50 = true;
      onEvent?.({ kind: 'quartile', q: 50 });
    }
    if (!fired.current.q75 && p >= 0.75) {
      fired.current.q75 = true;
      onEvent?.({ kind: 'quartile', q: 75 });
    }
    if (p >= 0.98 && dur > 0) {
      onEvent?.({ kind: 'ended' });
    }
  });

  // Cleanup
  useEffect(() => {
    return () => {
      try {
        player.pause();
      } catch {
        /* noop */
      }
    };
  }, [player]);

  function onLayout(e: LayoutChangeEvent) {
    setW(e.nativeEvent.layout.width);
  }

  // Derive height from intrinsic video size if known, else aspect prop, else 16:9
  const ratio =
    aspectRatio ??
    (player.videoSize?.width && player.videoSize?.height
      ? player.videoSize.height / player.videoSize.width
      : 9 / 16);
  const h = w > 0 ? w * ratio : 220;

  return (
    <View onLayout={onLayout} style={[styles.frame, { height: h, borderColor: `${accent}66` }]}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls
        allowsFullscreen
        allowsPictureInPicture
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    marginHorizontal: 16,
    backgroundColor: '#000',
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
