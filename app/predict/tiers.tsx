/** Question levels and drops, as the server lists them. Everything here is earned or a plan: nothing that opens a level can be bought with Play Points. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { appRoute } from '@/api/navigation';
import { Button, go, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Missing { type: string; text: string; earn?: { route?: string } }
interface Tier { tierId: string; name: string; description?: string; multiplier?: number; rewardShields?: number; unlocked: boolean; missing?: Missing[] }
interface Drop {
  dropId: string; title: string; description?: string; period?: string; progress?: { current: number; target: number };
  state: 'in_progress' | 'claimable' | 'claimed' | 'sold_out' | 'ended'; endsAt?: string | null; stockLeft?: number | null;
  reward?: { type?: string; label?: string }; claim?: { route: string };
}
const STATE: Record<string, string> = { in_progress: 'In progress', claimable: 'Ready to claim', claimed: 'Claimed', sold_out: 'All taken', ended: 'Ended' };

function DropCard({ d }: { d: Drop }) {
  const client = useQueryClient();
  const claim = useMutation({ mutationFn: () => api(d.claim!.route, { body: {} }), onSuccess: () => { client.invalidateQueries({ queryKey: ['challenge-drops'] }); client.invalidateQueries({ queryKey: ['challenge-tiers'] }); } });
  const pct = d.progress ? Math.min(100, Math.round((d.progress.current / Math.max(1, d.progress.target)) * 100)) : 0;
  return (
    <View style={styles.card}>
      <View style={styles.between}><Text style={styles.title}>{d.title}</Text><Text style={[styles.tag, d.state === 'claimable' && { color: colors.win }]}>{tr(STATE[d.state] ?? d.state)}</Text></View>
      {d.description ? <Muted>{d.description}</Muted> : null}
      {d.progress ? <><View style={styles.bar}><View style={[styles.fill, { width: `${pct}%` }]} /></View><Text style={styles.small}>{`${d.progress.current} / ${d.progress.target}`}</Text></> : null}
      {d.reward?.label ? <Text style={styles.small}>{`${tr('Reward')}: ${d.reward.label}`}</Text> : null}
      {d.stockLeft != null ? <Text style={styles.small}>{`${d.stockLeft} ${tr('left')}`}</Text> : null}
      {d.state === 'claimable' && d.claim ? <Button label={tr('CLAIM')} busy={claim.isPending} onPress={() => claim.mutate()} /> : null}
      <Problem error={claim.error} />
    </View>
  );
}

function Body() {
  const tiers = useQuery({ queryKey: ['challenge-tiers'], retry: false, queryFn: () => api<{ enabled?: boolean; tiers: Tier[] }>('/challenges/tiers') });
  const drops = useQuery({ queryKey: ['challenge-drops'], retry: false, queryFn: () => api<{ enabled?: boolean; items: Drop[] }>('/challenges/drops') });
  if (tiers.isLoading || drops.isLoading) return <Loading />;
  return (
    <View style={{ gap: spacing.m }}>
      <Problem error={tiers.error ?? drops.error} />
      {tiers.data?.tiers?.length ? <Heading>{tr('Levels')}</Heading> : null}
      {(tiers.data?.tiers ?? []).map(t => (
        <View key={t.tierId} style={[styles.card, t.unlocked && { borderColor: colors.win }]}>
          <View style={styles.between}><Text style={styles.title}>{t.name}</Text><Text style={[styles.tag, t.unlocked && { color: colors.win }]}>{t.unlocked ? tr('Unlocked') : tr('Locked')}</Text></View>
          {t.description ? <Muted>{t.description}</Muted> : null}
          <Text style={styles.small}>{[t.multiplier && t.multiplier > 1 ? `${t.multiplier}x ${tr('Play Points')}` : null, t.rewardShields ? `+${t.rewardShields} ${tr('shields')}` : null].filter(Boolean).join(' · ')}</Text>
          {(t.missing ?? []).filter(m => m.type !== 'sign_in').map((m, i) => (
            <View key={i} style={{ gap: spacing.xs }}>
              <Text style={styles.small}>{m.text}</Text>
              {m.earn?.route ? <Button secondary label={tr('HOW TO GET IT')} onPress={() => go(appRoute(m.earn!.route!))} /> : null}
            </View>
          ))}
        </View>
      ))}
      {drops.data?.items?.length ? <Heading>{tr('Drops')}</Heading> : null}
      {(drops.data?.items ?? []).map(d => <DropCard key={d.dropId} d={d} />)}
      <Muted>{tr('Levels and drops are earned by playing. Play Points have no cash value.')}</Muted>
    </View>
  );
}

export default function Tiers() {
  return <Screen title={tr('Levels and drops')} dialogTitle={tr('Levels and drops')}><SignedIn why={tr('Sign in to see levels and drops.')}><Body /></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  title: { flex: 1, color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  tag: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', textTransform: 'uppercase' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  bar: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.brand },
});
