/** The live picture, when the server has one; the scoreboard overlay and the ball-by-ball timeline stand in when it drops. */
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { apiBase } from '@/api/config';
import { videoColors as colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { MatchExperience } from './api';
import { tr } from '@/i18n/tr';

function Player({ url, onError }: { url: string; onError: () => void }) {
  const player = useVideoPlayer(url, p => { p.play(); });
  useEffect(() => {
    const sub = player.addListener('statusChange', e => { if (e.status === 'error') onError(); });
    return () => sub.remove();
  }, [player, onError]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls />;
}

export function VideoPanel({ data }: { data: MatchExperience }) {
  const v = data.video;
  const [failed, setFailed] = useState(false);
  if (!v?.available) return null;
  const url = v.playbackUrl ? (/^https?:/.test(v.playbackUrl) ? v.playbackUrl : `${apiBase()}${v.playbackUrl}`) : undefined;
  const s = data.scoreboard;
  const behind = v.latencyMs ? Math.round(v.latencyMs / 1000) : 0;
  const home = data.match.teams.find(t => t.teamId === s?.battingTeamId);
  return (
    <View style={styles.box} accessibilityLabel={tr('Live video')}>
      {url && !failed ? <Player url={url} onError={() => setFailed(true)} /> : <View style={styles.off}><Text style={styles.offText}>{tr('Video isn\'t playing. Follow the ball-by-ball below.')}</Text></View>}
      <View style={styles.badges} pointerEvents="none">
        {data.match.status === 'live' ? <Text style={styles.live}>{tr('● LIVE')}</Text> : null}
        {behind ? <Text style={styles.behind}>{tr('About')} {behind}{tr('s behind the data')}</Text> : null}
      </View>
      {s?.runs != null ? (
        <View style={styles.score} pointerEvents="none">
          <Text style={styles.scoreText}>{home?.shortName} {s.runs}/{s.wickets}</Text>
          <Text style={styles.ov}>{s.oversDisplay} {tr('ov')}</Text>
          {s.runsRequired != null ? <Text style={styles.need}>{tr('Need')} {s.runsRequired}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { aspectRatio: 16 / 9, backgroundColor: colors.void, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', justifyContent: 'flex-end' },
  off: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: spacing.l },
  offText: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  badges: { position: 'absolute', top: spacing.m, left: spacing.m, flexDirection: 'row', gap: spacing.s, alignItems: 'center' },
  live: { color: colors.live, backgroundColor: `${colors.live}22`, borderWidth: 1, borderColor: colors.live, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, fontSize: sizes.xs, fontWeight: '800', overflow: 'hidden' },
  behind: { color: colors.textMuted, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, fontSize: sizes.xs, overflow: 'hidden' },
  score: { position: 'absolute', left: spacing.m, bottom: spacing.m, flexDirection: 'row', gap: spacing.s, alignItems: 'baseline', backgroundColor: '#000000B0', borderRadius: radius.md, paddingHorizontal: spacing.m, paddingVertical: 6 },
  scoreText: { color: colors.text, fontSize: sizes.s, ...typography.mono },
  ov: { color: colors.textMuted, fontSize: sizes.xs },
  need: { color: colors.brand, fontSize: sizes.xs, ...typography.mono },
});
