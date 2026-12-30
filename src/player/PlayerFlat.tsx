/**
 * Flat 2D player wrapper around expo-video (SDK 56).
 * Emits quartile + lifecycle events compatible with PlayerImmersive.
 *
 * SDK 56 note: `useEventListener` was removed from `expo`. We now subscribe
 * directly with `player.addListener(eventName, handler)` inside a useEffect.
 */

import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { videoColors as colors, radius } from '@/theme/tokens';
import type { ImmersiveEvent } from './PlayerImmersive';

interface Props {
  uri: string;
  posterUrl?: string;
  accent?: string;
  /** Optional explicit aspect override (e.g. 9 / 16 for portrait). */
  aspectRatio?: number;
  onEvent?: (e: ImmersiveEvent) => void;
  /** In a watch party: follow the host's play state and position. */
  sync?: { playing: boolean; positionSec?: number };
  /** Where to begin, in seconds. */
  startAt?: number;
  /** A dub is playing instead of the video's own sound. */
  muted?: boolean;
  /** Laid over the picture, the same size as it. */
  overlay?: React.ReactNode;
}

export function PlayerFlat({ uri, accent = colors.brand, aspectRatio, onEvent, sync, startAt, muted, overlay }: Props) {
  const [w, setW] = useState(0);
  const [intrinsic, setIntrinsic] = useState<{ width: number; height: number } | null>(null);
  const fired = useRef({ q25: false, q50: false, q75: false, ended: false });

  const player = useVideoPlayer(uri, p => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.25; // sec; captions need it this often
    p.play();
  });

  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  // Subscribe to player events. addListener returns an EventSubscription
  // with .remove(); we collect them and clean up on unmount.
  const startAtRef = useRef(startAt);
  startAtRef.current = startAt;

  useEffect(() => {
    const subs: Array<{ remove: () => void }> = [];
    // Read as the player is made: on a quality change this is where the last one was.
    let seekTo = startAtRef.current;
    // In a browser the play() made with the player is lost, as there is no video element yet.
    let start = Platform.OS === 'web';

    subs.push(
      player.addListener('statusChange', payload => {
        const status = (payload as any)?.status ?? payload;
        const error = (payload as any)?.error;
        if (status === 'readyToPlay') {
          if (seekTo) player.currentTime = seekTo;
          seekTo = 0;
          if (start) player.play();
          start = false;
          onEventRef.current?.({ kind: 'loaded' });
        }
        if (status === 'error' && error) onEventRef.current?.({ kind: 'error' });
      }),
    );

    subs.push(
      player.addListener('playingChange', payload => {
        const isPlaying = (payload as any)?.isPlaying ?? false;
        onEventRef.current?.({ kind: isPlaying ? 'play' : 'pause' });
      }),
    );

    subs.push(
      player.addListener('timeUpdate', payload => {
        const currentTime = (payload as any)?.currentTime ?? 0;
        const dur = player.duration ?? 0;
        if (!dur || !isFinite(dur)) return;
        const p = currentTime / dur;
        onEventRef.current?.({ kind: 'progress', current: currentTime, duration: dur });

        if (!fired.current.q25 && p >= 0.25) {
          fired.current.q25 = true;
          onEventRef.current?.({ kind: 'quartile', q: 25 });
        }
        if (!fired.current.q50 && p >= 0.5) {
          fired.current.q50 = true;
          onEventRef.current?.({ kind: 'quartile', q: 50 });
        }
        if (!fired.current.q75 && p >= 0.75) {
          fired.current.q75 = true;
          onEventRef.current?.({ kind: 'quartile', q: 75 });
        }
        if (!fired.current.ended && p >= 0.98 && dur > 0) {
          fired.current.ended = true;
          onEventRef.current?.({ kind: 'ended' });
        }
      }),
    );

    // Some SDK 56 builds expose 'sourceLoad' or 'videoSizeChange' for intrinsic size
    subs.push(
      player.addListener('sourceLoad' as any, (payload: any) => {
        const vs = (payload as any)?.videoSize;
        if (vs?.width && vs?.height) setIntrinsic({ width: vs.width, height: vs.height });
      }),
    );

    return () => {
      subs.forEach(s => {
        try {
          s.remove();
        } catch {
          /* noop */
        }
      });
      try {
        player.pause();
      } catch {
        /* noop */
      }
    };
  }, [player]);

  useEffect(() => {
    player.muted = !!muted;
  }, [player, muted]);

  useEffect(() => {
    if (!sync) return;
    if (sync.positionSec !== undefined && Math.abs(player.currentTime - sync.positionSec) > 1.5) {
      player.currentTime = sync.positionSec;
    }
    if (sync.playing) player.play();
    else player.pause();
  }, [player, sync?.playing, sync?.positionSec]);

  function onLayout(e: LayoutChangeEvent) {
    setW(e.nativeEvent.layout.width);
  }

  // Derive height from intrinsic video size if known, else aspect prop, else 16:9
  const ratio =
    aspectRatio ??
    (intrinsic ? intrinsic.height / intrinsic.width : 9 / 16);
  const h = w > 0 ? w * ratio : 220;

  return (
    <View onLayout={onLayout} style={[styles.frame, { height: h, borderColor: `${accent}66` }]}>
      <VideoView
        player={player}
        // A browser's video element keeps its own size unless told otherwise.
        style={[StyleSheet.absoluteFill, styles.fill]}
        contentFit="contain"
        nativeControls
        allowsPictureInPicture
      />
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  frame: {
    marginHorizontal: 16,
    backgroundColor: '#000',
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
});