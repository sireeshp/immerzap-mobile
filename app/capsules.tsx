/** Time capsules: seal a take that opens when it comes true (a player's centuries, a team's unbeaten run). Fun and bragging rights only. */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Empty, Field, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Capsule {
  capsuleId: string; status: 'sealed' | 'unlocked' | 'missed' | string; text: string; held?: boolean; public?: boolean; daysSealed?: number; badge?: string | null;
  unlocksOn: { subject?: string; statName?: string; threshold?: number; season?: string; deadline?: string; condition?: string };
  progress?: { current?: number; target?: number } | null; author?: { displayName?: string };
}
const STATS: [string, string][] = [['b100', 'centuries'], ['b50', 'fifties'], ['bRuns', 'runs'], ['wWkts', 'wickets'], ['b6', 'sixes'], ['b4', 'fours']];
const goal = (u: Capsule['unlocksOn']) => `${u.subject ?? ''}${u.threshold ? ` ${u.threshold}` : ''}${u.statName ? ` ${u.statName}` : ''}${u.season ? ` in ${u.season}` : ''}`.trim();

function CapsuleCard({ c }: { c: Capsule }) {
  const open = c.status === 'unlocked';
  return (
    <View style={[styles.card, open && { borderColor: '#31C48D' }]}>
      <Text style={styles.small}>{open ? `OPENED · sealed ${c.daysSealed ?? 0} days${c.badge ? ' · Prophet' : ''}` : c.status === 'missed' ? 'MISSED' : 'SEALED'}{c.held ? ' · in review' : ''}</Text>
      <Text style={styles.t}>{c.status === 'sealed' && c.author?.displayName !== 'You' ? 'A sealed take' : c.text}</Text>
      <Text style={styles.small}>{tr('Opens when:')} {goal(c.unlocksOn)}{c.unlocksOn.deadline ? ` · by ${c.unlocksOn.deadline}` : ''}</Text>
      {c.progress && c.progress.target ? <Text style={styles.small}>{tr('Progress')} {c.progress.current ?? 0} {tr('of')} {c.progress.target}</Text> : null}
      {c.author?.displayName && c.author.displayName !== 'You' ? <Text style={styles.small}>{tr('by')} {c.author.displayName}</Text> : null}
    </View>
  );
}

function Seal({ done }: { done: () => void }) {
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const [stat, setStat] = useState('b100');
  const [threshold, setThreshold] = useState('');
  const [season, setSeason] = useState('');
  const [isPublic, setPublic] = useState(true);
  const seal = useMutation({
    mutationFn: () => api('/capsules', { body: { text: text.trim(), public: isPublic, unlocksOn: { kind: 'event', subject: subject.trim(), condition: 'player_stat_threshold', stat, threshold: Number(threshold) || undefined, season: season.trim() || undefined } } }),
    onSuccess: done,
  });
  const ok = text.trim().length > 0 && subject.trim().length > 0 && Number(threshold) > 0;
  return (
    <View style={styles.card}>
      <Field label={tr('Your take')} value={text} onChangeText={setText} multiline maxLength={5000} />
      <Field label={tr('Player or team')} value={subject} onChangeText={setSubject} maxLength={80} />
      <View style={styles.chips}>{STATS.map(([id, label]) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: stat === id }} style={[styles.chip, stat === id && styles.on]} onPress={() => setStat(id)}><Text style={styles.t}>{label}</Text></Pressable>)}</View>
      <Field label={tr('How many')} value={threshold} onChangeText={setThreshold} keyboardType="number-pad" maxLength={6} />
      <Field label={tr('Season (optional, like 2026)')} value={season} onChangeText={setSeason} maxLength={12} />
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: isPublic }} onPress={() => setPublic(v => !v)}><Text style={styles.t}>{isPublic ? '☑' : '☐'} {tr('Show it publicly once it comes true')}</Text></Pressable>
      <Problem error={seal.error} />
      <Button label={tr('SEAL IT')} disabled={!ok} busy={seal.isPending} onPress={() => seal.mutate()} />
    </View>
  );
}

function Body() {
  const client = useQueryClient();
  const [tab, setTab] = useState<'mine' | 'public'>('mine');
  const [form, setForm] = useState(false);
  const mine = useQuery({ queryKey: ['capsules', 'mine'], queryFn: () => api<{ items: Capsule[]; note?: string; limits?: { maxOpen?: number } }>('/capsules/mine') });
  const pub = useInfiniteQuery({ queryKey: ['capsules', 'public'], enabled: tab === 'public', initialPageParam: '', getNextPageParam: (l: { nextCursor?: string | null }) => l.nextCursor ?? undefined,
    queryFn: ({ pageParam }) => api<{ items: Capsule[]; nextCursor?: string | null }>(`/capsules/public${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`) });
  const items = tab === 'mine' ? (mine.data?.items ?? []) : (pub.data?.pages.flatMap(p => p.items) ?? []);
  return (
    <Screen title={tr('Time capsules')} wide={720} list={{
      data: items,
      key: c => c.capsuleId,
      render: c => <CapsuleCard c={c} />,
      onEnd: () => { if (tab === 'public' && pub.hasNextPage && !pub.isFetchingNextPage) pub.fetchNextPage(); },
      empty: (tab === 'mine' ? mine.data : pub.data) ? <Empty>{tab === 'mine' ? 'No capsules yet. Seal a take and see if you were right.' : 'Nothing has come true yet.'}</Empty> : null,
      footer: tab === 'public' && pub.hasNextPage ? <Button secondary label={tr('MORE')} busy={pub.isFetchingNextPage} onPress={() => pub.fetchNextPage()} /> : null,
    }}>
      <Muted>{mine.data?.note ?? 'Time Capsules are for fun and bragging rights. Nothing here has a cash value.'}</Muted>
      <View style={styles.chips}>{(['mine', 'public'] as const).map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={[styles.chip, tab === t && styles.on]} onPress={() => setTab(t)}><Text style={styles.t}>{t === 'mine' ? 'My capsules' : 'Came true'}</Text></Pressable>)}</View>
      {tab === 'mine' ? (form ? <Seal done={() => { setForm(false); client.invalidateQueries({ queryKey: ['capsules'] }); }} /> : <Button label={tr('SEAL A NEW TAKE')} onPress={() => setForm(true)} />) : null}
      {(tab === 'mine' ? mine.isLoading : pub.isLoading) ? <Loading /> : null}
      <Problem error={mine.error ?? pub.error} />
    </Screen>
  );
}

export default function Capsules() {
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <Body />;
  return <Screen title={tr('Time capsules')} wide={720}><SignedIn why={tr('Sign in to seal a take.')}><></></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { minHeight: 40, paddingHorizontal: spacing.m, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  on: { borderColor: colors.predict, backgroundColor: `${colors.predict}33` },
});
