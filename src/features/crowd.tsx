/** Crowd sentiment: what fans, top predictors and verified analysts are picking, per question. Read-only; groups too small to show are hidden by the server. */
import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { Card, go, Button, Loading, Muted, Problem, SignedIn } from '@/components/ui';
import { enc } from '@/social/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Group { available: boolean; participants?: number; options?: { optionId: string; label: string; percent: number }[] }
interface Market { marketKey: string; name: string; crowd: Group; topPredictors?: Group; verifiedAnalysts?: Group }
interface Crowd {
  enabled?: boolean; fog?: boolean; message?: string; headline?: { text: string } | null; markets?: Market[]; splitUnlocked?: boolean; requiredPlan?: string | null;
  topDefinition?: string; depth?: { upgrade?: { message?: string } };
}

function Bars({ title, g }: { title: string; g?: Group }) {
  if (!g) return null;
  if (!g.available) return <Muted>{`${title}: ${tr('not enough picks yet to show')}`}</Muted>;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' }}>{`${title} · ${g.participants ?? 0}+ ${tr('players')}`}</Text>
      {(g.options ?? []).map(o => (
        <View key={o.optionId} style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.text, fontSize: sizes.s }}>{o.label}</Text>
            <Text style={{ color: colors.text, fontSize: sizes.s, fontWeight: '800' }}>{`${Math.round(o.percent)}%`}</Text>
          </View>
          <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.void, overflow: 'hidden' }}>
            <View style={{ width: `${Math.max(0, Math.min(100, o.percent))}%`, height: 8, backgroundColor: colors.predict }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Body({ matchId }: { matchId: string }) {
  const q = useQuery({ queryKey: ['crowd', matchId], retry: false, refetchInterval: 15_000, queryFn: () => api<Crowd>(`/predictions/matches/${enc(matchId)}/crowd`) });
  if (q.isLoading) return <Loading />;
  const d = q.data;
  if (d?.fog) return <Muted>{d.message ?? tr('You are in Fog-of-War for this match, so the crowd is hidden.')}</Muted>;
  return (
    <View style={{ gap: spacing.s }}>
      <Problem error={q.error} />
      {d && d.enabled === false ? <Muted>{tr('Crowd sentiment is not switched on right now.')}</Muted> : null}
      {d?.headline ? <Card title={d.headline.text} /> : null}
      {d?.enabled !== false && !(d?.markets ?? []).length && !q.error ? <Muted>{tr('Nothing to show yet. It fills in as people make their picks, before and during the match.')}</Muted> : null}
      {(d?.markets ?? []).map(m => (
        <Card key={m.marketKey} title={m.name}>
          <Bars title={tr('Everyone')} g={m.crowd} />
          {d?.splitUnlocked ? <><Bars title={tr('Top predictors')} g={m.topPredictors} /><Bars title={tr('Verified analysts')} g={m.verifiedAnalysts} /></> : null}
        </Card>
      ))}
      {d && d.enabled !== false && !d.splitUnlocked ? (
        <>
          <Muted>{d.depth?.upgrade?.message ?? `${tr('Top predictors and verified analysts open on the')} ${d.requiredPlan ?? tr('Plus')} ${tr('plan or above.')}`}</Muted>
          <Button secondary label={tr('SEE PLANS')} onPress={() => go('/billing')} />
        </>
      ) : d?.topDefinition ? <Muted>{`${tr('Top predictors')}: ${d.topDefinition}`}</Muted> : null}
      <Muted>{tr('Anonymous groups only. No names are ever shown.')}</Muted>
    </View>
  );
}

export default function CrowdFeature({ matchId }: FeatureProps) {
  if (!matchId) return <Muted>{tr('Open a match to see where the crowd stands.')}</Muted>;
  return <SignedIn why={tr('Sign in to see the crowd.')}><Body matchId={matchId} /></SignedIn>;
}
