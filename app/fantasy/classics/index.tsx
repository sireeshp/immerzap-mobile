/** Beat the Legend: play fantasy on a real past match and see how it would have scored. Play Points only, no cash value. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Card, Chip, go, Heading, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { colors, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Classic { sport?: string; pack?: string; season?: string; classicId: string; title: string; blurb?: string; imageUrl?: string | null; played?: boolean; yourPercent?: number | null; yourPoints?: number | null }
interface Tier { label: string; fromPercent: number; points: number }
interface Ladder { items: { rank: number; name: string; classicsPlayed: number; averagePercent: number; bestPercent: number }[]; me?: { rank?: number; averagePercent?: number } | null }
interface Pack { pack: string; total: number; played: number; complete?: boolean; classicIds: string[] }
interface Mastery { label: string; level?: number; classicsPlayed: number; averagePercent: number; next?: { label: string; classicsNeeded?: number; averagePercentNeeded?: number } | null }
interface Classics { packs?: Pack[]; mastery?: Mastery | null; enabled?: boolean; items: Classic[]; tiers?: Tier[]; rules?: string; ladder?: Ladder }

export default function Classics() {
  // One chip per sport the server returns; none when there is only one (or the server does not say).
  const [sport, setSport] = useState('');
  const q = useQuery({ queryKey: ['fantasy', 'classics', sport], retry: false, queryFn: () => api<Classics>(`/fantasy/classics${sport ? `?sport=${encodeURIComponent(sport)}` : ''}`) });
  const all = useQuery({ queryKey: ['fantasy', 'classics', ''], retry: false, enabled: !!sport, queryFn: () => api<Classics>('/fantasy/classics') });
  useLeaveIfDisabled(q.error);
  const d = q.data;
  const sports = [...new Set(((sport ? all.data?.items : d?.items) ?? []).map(c => c.sport).filter(Boolean))] as string[];
  return (
    <Screen title={tr('Beat the Legend')}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {d ? <Muted>{typeof d.rules === 'string' ? d.rules : tr('Build a team for a real past match. The Legend is the best possible team for it. See how close you get.')}</Muted> : null}
      {d && d.enabled === false ? <Muted>{tr('Classics are not on right now.')}</Muted> : null}
      {d?.mastery ? (
        <Card title={`${tr('Mastery')}: ${d.mastery.label}`}
          detail={[`${d.mastery.classicsPlayed} ${tr('played')} · ${d.mastery.averagePercent}% ${tr('average')}`,
            d.mastery.next ? `${tr('Next')}: ${d.mastery.next.label}${d.mastery.next.classicsNeeded ? ` · ${d.mastery.next.classicsNeeded} ${tr('more to play')}` : ''}${d.mastery.next.averagePercentNeeded ? ` · ${d.mastery.next.averagePercentNeeded}% ${tr('average needed')}` : ''}` : ''].filter(Boolean).join(' · ')} />
      ) : null}
      {d?.packs?.length ? (
        <View style={{ gap: spacing.xs }}>
          <Heading>{tr('Collections')}</Heading>
          {d.packs.map(k => <Text key={k.pack} style={styles.small}>{`${k.pack}: ${k.played}/${k.total}${k.complete ? ` · ${tr('Complete')}` : ''}`}</Text>)}
        </View>
      ) : null}
      {sports.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s }}><Chip label={tr('All')} on={!sport} onPress={() => setSport('')} />{sports.map(s => <Chip key={s} label={s.charAt(0).toUpperCase() + s.slice(1)} on={sport === s} onPress={() => setSport(s)} />)}</View> : null}
      {(d?.items ?? []).map(c => (
        <Card key={c.classicId} title={c.title} image={c.imageUrl} onPress={() => go(`/fantasy/classics/${encodeURIComponent(c.classicId)}`)}
          detail={[c.pack ? `${c.pack}${c.season ? ` ${c.season}` : ''}` : '', c.blurb, c.played ? `${tr('You')}: ${c.yourPercent ?? 0}%${c.yourPoints != null ? ` · ${c.yourPoints} ${tr('pts')}` : ''}` : tr('Not played')].filter(Boolean).join(' · ')} />
      ))}
      {d?.tiers?.length ? (
        <View style={{ gap: spacing.xs }}>
          <Heading>{tr('Ranks')}</Heading>
          {d.tiers.map(t => <Text key={t.label} style={styles.small}>{`${t.label}: ${t.fromPercent}% ${tr('of the Legend')} · ${t.points} ${tr('Play Points')}`}</Text>)}
        </View>
      ) : null}
      {d?.ladder?.items?.length ? (
        <View style={{ gap: spacing.xs }}>
          <Heading>{tr('Ladder')}</Heading>
          {d.ladder.items.slice(0, 10).map(l => <Text key={l.rank} style={styles.small}>{`${l.rank}. ${l.name} · ${l.averagePercent}% ${tr('average')} · ${l.classicsPlayed} ${tr('played')}`}</Text>)}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ small: { color: colors.textMuted, fontSize: sizes.s } });
