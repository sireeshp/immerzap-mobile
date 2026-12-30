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
    <View style={[styles.card, open && { borderColor: colors.win }]}>
      <Text style={styles.small}>{open ? `OPENED · sealed ${c.daysSealed ?? 0} days${c.badge ? ' · Prophet' : ''}` : c.status === 'missed' ? 'MISSED' : 'SEALED'}{c.held ? ' · in review' : ''}</Text>
      <Text style={styles.t}>{c.status === 'sealed' && c.author?.displayName !== 'You' ? 'A sealed take' : c.text}</Text>
      <Text style={styles.small}>{tr('Opens when:')} {goal(c.unlocksOn)}{c.unlocksOn.deadline ? ` · by ${c.unlocksOn.deadline}` : ''}</Text>
      {c.progress && c.progress.target ? <Text style={styles.small}>{tr('Progress')} {c.progress.current ?? 0} {tr('of')} {c.progress.target}</Text> : null}
      {c.author?.displayName && c.author.displayName !== 'You' ? <Text style={styles.small}>{tr('by')} {c.author.displayName}</Text> : null}
    </View>
  );
}

const NOUN: Record<string, string> = { b100: 'centuries', b50: 'fifties', bRuns: 'runs', wWkts: 'wickets', b6: 'sixes', b4: 'fours' };
const THIS_YEAR = new Date().getFullYear();

/** Steps: who, what, how many, which season, then the take (written for you, editable). */
function Seal({ done }: { done: () => void }) {
  const [subject, setSubject] = useState('');
  const [stat, setStat] = useState('b100');
  const [threshold, setThreshold] = useState(5);
  const [season, setSeason] = useState(String(THIS_YEAR));
  const [edited, setEdited] = useState<string>();
  const [isPublic, setPublic] = useState(true);
  const auto = subject.trim() ? `${subject.trim()} will get ${threshold} ${NOUN[stat] ?? stat} in ${season}.` : '';
  const text = edited ?? auto;
  const seal = useMutation({
    mutationFn: () => api('/capsules', { body: { text: text.trim(), public: isPublic, unlocksOn: { kind: 'event', subject: subject.trim(), condition: 'player_stat_threshold', stat, threshold, season } } }),
    onSuccess: done,
  });
  const ok = text.trim().length > 0 && subject.trim().length > 0 && threshold > 0;
  return (
    <View style={styles.card}>
      <Heading>{tr('1. Who is it about?')}</Heading>
      <Field label={tr('A player or a team')} value={subject} onChangeText={setSubject} maxLength={80} />
      <Heading>{tr('2. What will they do?')}</Heading>
      <View style={styles.chips}>{STATS.map(([id, label]) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: stat === id }} style={[styles.chip, stat === id && styles.on]} onPress={() => setStat(id)}><Text style={styles.t}>{tr(label)}</Text></Pressable>)}</View>
      <Heading>{tr('3. How many?')}</Heading>
      <View style={[styles.chips, { alignItems: 'center' }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Fewer')} style={styles.chip} onPress={() => setThreshold(n => Math.max(1, n - 1))}><Text style={styles.t}>−</Text></Pressable>
        <Text style={[styles.t, { minWidth: 48, textAlign: 'center', fontSize: sizes.xl }]}>{threshold}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('More')} style={styles.chip} onPress={() => setThreshold(n => n + 1)}><Text style={styles.t}>+</Text></Pressable>
        <Pressable accessibilityRole="button" style={styles.chip} onPress={() => setThreshold(n => n + 10)}><Text style={styles.t}>+10</Text></Pressable>
      </View>
      <Heading>{tr('4. In which season?')}</Heading>
      <View style={styles.chips}>{[THIS_YEAR, THIS_YEAR + 1, THIS_YEAR + 2].map(y => <Pressable key={y} accessibilityRole="button" accessibilityState={{ selected: season === String(y) }} style={[styles.chip, season === String(y) && styles.on]} onPress={() => setSeason(String(y))}><Text style={styles.t}>{y}</Text></Pressable>)}</View>
      <Heading>{tr('5. Your take')}</Heading>
      <Field label={tr('Written for you from the steps above. Change it if you like.')} value={text} onChangeText={setEdited} multiline maxLength={5000} />
      {ok ? <Muted>{`${tr('It opens when')} ${goal({ subject: subject.trim(), threshold, statName: NOUN[stat], season })}. ${tr('We check the real stats for you.')}`}</Muted> : <Muted>{tr('Fill in a name to see when it opens.')}</Muted>}
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: isPublic }} onPress={() => setPublic(v => !v)}><Text style={styles.t}>{isPublic ? '☑' : '☐'} {tr('Show it publicly once it comes true')}</Text></Pressable>
      <Problem error={seal.error} />
      <Button label={tr('SEAL IT')} disabled={!ok} busy={seal.isPending} onPress={() => seal.mutate()} />
      <Muted>{tr('A sealed take cannot be edited or deleted. Free, for bragging rights.')}</Muted>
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
      <Muted>{tr('Predict a whole season, not one match. For example: "Kohli will score 5 centuries in 2027". Seal it now. When the real stats show it came true, you earn the Prophet badge. Nothing here has a cash value.')}</Muted>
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
