/** Stadium Pulse: the crowd's heartbeat for a live match, from one number the server computes (level 0..1). Shown as a meter; read-only. */
import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { Card, Loading, Muted, Problem } from '@/components/ui';
import { enc } from '@/social/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';
import { opensWhenLive, usePhase } from './matchStatus';

interface Pulse { level: number; bpm: number; crowdVolume: number; reason: string; enabled: boolean; asOf?: string; signals?: { picksInWindow?: number; listeners?: number } }
const WHY: Record<string, string> = {
  quiet: 'A quiet spell', building: 'Tension is building', chase_tight: 'A tight chase', final_over: 'The final over', late_close_game: 'A close finish', result_decided: 'The result is decided',
  crowd_locking: 'The crowd is locking in picks', break: 'A break in play',
};

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: colors.textMuted, fontSize: sizes.s }}>{label}</Text>
        <Text style={{ color: colors.text, fontSize: sizes.s, fontWeight: '800' }}>{`${Math.round(value * 100)}%`}</Text>
      </View>
      <View style={{ height: 12, borderRadius: radius.pill, backgroundColor: colors.void, overflow: 'hidden' }}>
        <View style={{ width: `${Math.max(0, Math.min(100, value * 100))}%`, height: 12, backgroundColor: value > 0.66 ? colors.live : colors.predict }} />
      </View>
    </View>
  );
}

export default function PulseFeature({ matchId }: FeatureProps) {
  const phase = usePhase(matchId);
  const q = useQuery({ queryKey: ['pulse', matchId], enabled: !!matchId, retry: false, refetchInterval: 10_000, queryFn: () => api<Pulse>(`/pulse/match/${enc(matchId!)}`) });
  if (!matchId) return <Muted>{tr('Open a live match to feel the pulse.')}</Muted>;
  if (q.isLoading) return <Loading />;
  const d = q.data;
  const idle = !d || !d.enabled || d.reason === 'not_live' || d.reason === 'unknown_match';
  return (
    <View style={{ gap: spacing.s }}>
      <Muted>{tr('The crowd\'s heartbeat: one live number from the match situation, recent events and how many people are picking. It rises at big moments.')}</Muted>
      <Problem error={q.error} />
      {d && !d.enabled ? <Muted>{tr('Stadium Pulse is not switched on right now.')}</Muted> : idle ? <Muted>{tr(phase === 'finished' ? 'This match has finished.' : opensWhenLive('upcoming'))}</Muted> : null}
      {d && !idle ? (
        <Card title={`${d.bpm} ${tr('beats a minute')}`} detail={tr(WHY[d.reason] ?? 'Live')}>
          <Meter label={tr('Excitement')} value={d.level} />
          <Meter label={tr('Crowd roar')} value={d.crowdVolume} />
          {d.signals?.listeners ? <Muted>{`${d.signals.listeners} ${tr('watching along')}`}</Muted> : null}
        </Card>
      ) : null}
    </View>
  );
}
