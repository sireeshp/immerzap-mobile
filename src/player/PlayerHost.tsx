/**
 * Single entry point for any kind of playback. Resolves PlayerKind from
 * ContentInfo (with optional user override) and mounts the right renderer.
 *
 * AR modes intentionally render a "coming soon" card for now — when Viro is
 * added these branches swap to PlayerARGiant / PlayerARTable / etc.
 */

import { WIDE_COLUMN } from '@/theme/roomy';
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { resolvePlayer, availableModes, type PlayerKind } from './resolvePlayer';
import { DubTrack } from './Dubbing';
import { PlayerFlat } from './PlayerFlat';
import { PlayerImmersive, type ImmersiveEvent } from './PlayerImmersive';
import { cueAt, useCues } from './captions';
import { useTiles } from './tiles';
import type { ContentInfo } from '@/types/content';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Props {
  info: ContentInfo;
  uri: string;
  accent?: string;
  onEvent?: (e: ImmersiveEvent) => void;
  /** Where to begin, in seconds. */
  startAt?: number;
  /** WebVTT file to draw over the video. */
  captionUrl?: string;
  /** A soundtrack to play in place of the video's own (flat video only). */
  dubUrl?: string;
  /** Silence the video: something else is speaking. */
  muted?: boolean;
  /** A finger is on the 360° video. */
  onTouching?: (touching: boolean) => void;
}

const MODE_LABELS: Record<PlayerKind, string> = {
  flat: '2D',
  sphere360: '360°',
  sphere180: '180°',
  cubemap: 'CUBE',
  stereo_tb: 'STEREO',
  stereo_sbs: 'STEREO',
  ar_giant: 'AR 200"',
  ar_palm: 'AR PALM',
  ar_table: 'AR TABLE',
  ar_drop: 'AR DROP',
};

export function PlayerHost({ info, uri, accent = colors.brand, onEvent, startAt, captionUrl, onTouching, dubUrl, muted }: Props) {
  const [time, setTime] = useState(startAt ?? 0);
  const cues = useCues(captionUrl);
  const caption = captionUrl ? cueAt(cues.data, time) : '';
  // Switching between 2D and 360 makes a new player, which should carry on from here.
  const position = useRef(startAt ?? 0);

  const [playing, setPlaying] = useState(false);

  // The video a browser could not show in the 360° view, if it is the one on screen.
  const [flattened, setFlattened] = useState<string>();

  function handle(e: ImmersiveEvent) {
    // A browser needs the video host's permission to wrap a video round the viewer. Without it
    // the video can still be watched flat, which is better than a page that does nothing.
    if (e.kind === 'error' && Platform.OS === 'web' && isImmersive) return setFlattened(uri);
    if (e.kind === 'play' || e.kind === 'pause') setPlaying(e.kind === 'play');
    if (e.kind === 'progress') {
      position.current = e.current;
      setTime(e.current);
    }
    onEvent?.(e);
  }

  const { width } = useWindowDimensions();
  const [override, setOverride] = useState<PlayerKind | undefined>();
  const flat = flattened === uri;
  const resolved = useMemo(() => resolvePlayer(info, { override: flat ? 'flat' : override }), [info, override, flat]);
  const modes = useMemo(() => availableModes(info), [info]);

  const isImmersive = ['sphere360', 'sphere180', 'cubemap', 'stereo_tb', 'stereo_sbs'].includes(resolved);
  const isAR = resolved.startsWith('ar_');

  // The video on screen belongs to the page's content; ads play flat, so never ask for them.
  const { contentId } = useLocalSearchParams<{ contentId?: string }>();
  const tiled = useTiles(resolved === 'sphere360' && !info.stereo && /^https:/.test(uri) ? contentId : undefined);

  // Aspect from window. Immersive player wants a generous 16:9 box.
  const h = Math.round(((Math.min(width, WIDE_COLUMN) - 32) * 9) / 16);

  return (
    <View>
      <View>
      {isAR ? (
        <ARComingSoon mode={resolved as PlayerKind} accent={accent} />
      ) : tiled.loading ? (
        <View style={{ height: h }} />
      ) : isImmersive ? (
        <PlayerImmersive
          info={info}
          uri={uri}
          mode={resolved as any}
          height={h}
          onEvent={handle}
          startAt={position.current}
          onTouching={onTouching}
          tiles={tiled.tiles}
        />
      ) : (
        <PlayerFlat uri={uri} accent={accent} onEvent={handle} startAt={position.current} muted={muted || !!dubUrl} />
      )}
        {caption && !isAR ? (
          // Above the player's own controls; touches pass through to the video.
          <View pointerEvents="none" style={[styles.caption, { bottom: isImmersive ? 64 : 48 }]}>
            <Text style={styles.captionText}>{caption}</Text>
          </View>
        ) : null}
      </View>

      {flat ? <Text style={styles.note}>{tr('The 360° view can’t be shown in this browser yet, so the video is playing flat.')}</Text> : null}

      {dubUrl && !isImmersive && !isAR ? <DubTrack url={dubUrl} time={time} playing={playing} /> : null}

      {modes.length > 1 && (
        <View style={styles.modeRow}>
          {modes.map(m => {
            const active = m === resolved;
            return (
              <Pressable
                key={m}
                onPress={() => setOverride(m)}
                style={[
                  styles.modeChip,
                  active && { borderColor: accent, backgroundColor: `${accent}22` },
                ]}
              >
                <Text style={[styles.modeChipText, active && { color: accent }]}>
                  {MODE_LABELS[m]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function ARComingSoon({ mode, accent }: { mode: PlayerKind; accent: string }) {
  const label =
    mode === 'ar_giant'
      ? '200" AR cinema'
      : mode === 'ar_table'
      ? 'Watch on your table'
      : mode === 'ar_palm'
      ? 'Watch on your palm'
      : 'AR experience';
  return (
    <View style={[styles.arCard, { borderColor: `${accent}66` }]}>
      <MaterialIcons name="view-in-ar" size={36} color={accent} />
      <Text style={[styles.arTitle, { color: accent }]}>{label}</Text>
      <Text style={styles.arBody}>
        {tr('Available in the next release. Tap a different mode below to watch now.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.textMuted, fontSize: sizes.s, paddingHorizontal: spacing.l, marginTop: spacing.s },
  caption: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  captionText: {
    color: '#fff', backgroundColor: 'rgba(0,0,0,0.75)', fontSize: sizes.m, textAlign: 'center',
    paddingHorizontal: spacing.s, paddingVertical: 2,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.s,
    paddingHorizontal: spacing.l,
    marginTop: spacing.m,
  },
  modeChip: {
    paddingHorizontal: spacing.m,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeChipText: {
    color: colors.textMuted,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  arCard: {
    marginHorizontal: spacing.l,
    padding: spacing.l,
    borderRadius: radius.lg,
    borderWidth: 1,
    backgroundColor: colors.ink,
    alignItems: 'center',
    gap: spacing.s,
    minHeight: 220,
    justifyContent: 'center',
  },
  arTitle: {
    fontSize: sizes.l,
    ...typography.title,
  },
  arBody: {
    color: colors.textMuted,
    fontSize: sizes.s,
    textAlign: 'center',
    ...typography.body,
  },
});
