/** The pieces the Predict screens share: a challenge, a community question, a leaderboard row, a badge. */
import { showInSheet } from '@/match/sheetOpener';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, go, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { acceptChallenge, answerCommunity, declineChallenge, useSentiment, type Achievements, type Challenge, type Community, type Leader } from './api';
import { tr } from '@/i18n/tr';

const tint = colors.predict;

export function Box({ children, hot }: { children: ReactNode; hot?: boolean }) {
  return <View style={[styles.box, hot && { borderColor: tint }]}>{children}</View>;
}

/** A screen only a signed-in person can use: others get the way in, not an error. */
export function SignedIn({ children, what }: { children: ReactNode; what: string }) {
  const { signedIn } = useSession();
  if (signedIn) return <>{children}</>;
  return <Box><Text style={styles.h}>{tr('Sign in to see')} {what}</Text><Button label={tr('SIGN IN')} onPress={() => requireSignIn(false)} /></Box>;
}

const left = (iso?: string) => {
  if (!iso) return '';
  const m = Math.round((Date.parse(iso) - Date.now()) / 60000);
  return m <= 0 ? 'ending' : m < 60 ? `${m} min left` : `${Math.round(m / 60)} h left`;
};

export function ChallengeCard({ c }: { c: Challenge }) {
  const client = useQueryClient();
  const [pick, setPick] = useState<string>();
  const done = () => client.invalidateQueries({ queryKey: ['predictions'] });
  const accept = useMutation({ mutationFn: () => acceptChallenge(c.challengeId, pick!), onSuccess: done });
  const decline = useMutation({ mutationFn: () => declineChallenge(c.challengeId), onSuccess: done });
  const open = c.status === 'pending' && (c.actions?.includes('accept') ?? true);
  return (
    <Box hot={open}>
      <View style={styles.top}>
        <Text style={styles.from}>{c.createdByName ? `${c.createdByName} challenged you` : 'Friend challenge'}</Text>
        <Text style={styles.small}>{open ? left(c.expiresAt) : c.status}</Text>
      </View>
      <Text style={styles.q}>{c.question}</Text>
      <View style={styles.opts}>
        {c.options.map(o => (
          <Pressable key={o.optionId} disabled={!open} accessibilityRole="button" accessibilityState={{ selected: pick === o.optionId, disabled: !open }}
            style={[styles.opt, pick === o.optionId && { borderColor: tint, backgroundColor: `${tint}22` }]} onPress={() => setPick(o.optionId)}>
            <Text style={styles.optText}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
      <Problem error={accept.error ?? decline.error} />
      {open ? (
        <View style={styles.actions}>
          <View style={{ flex: 1 }}><Button label={tr('ACCEPT')} busy={accept.isPending} disabled={!pick} onPress={() => accept.mutate()} /></View>
          <View style={{ flex: 1 }}><Button secondary label={tr('DECLINE')} busy={decline.isPending} onPress={() => decline.mutate()} /></View>
        </View>
      ) : null}
      {c.participantCount ? <Text style={styles.small}>{c.participantCount} {tr('taking part')}</Text> : null}
    </Box>
  );
}

/** Participation counts only; never shown as a chance of winning. They appear once you have answered. */
function Sentiment({ matchId, p, on }: { matchId: string; p: Community; on: boolean }) {
  const s = useSentiment(matchId, p.predictionId, on);
  if (!on) return null;
  if (s.isLoading) return <Loading />;
  const d = s.data;
  if (!d?.revealed || !d.distribution?.length) return <Text style={styles.small}>{d?.totalParticipants ?? p.participantCount ?? 0} {tr('answered · results show after you answer')}</Text>;
  return (
    <View style={{ gap: 4 }}>
      {d.distribution.map(o => (
        <View key={o.optionId} style={{ gap: 2 }}>
          <View style={styles.top}><Text style={styles.small}>{o.label}</Text><Text style={styles.small}>{o.participantCount} · {Math.round(o.percentage ?? 0)}%</Text></View>
          <View style={styles.track}><View style={{ width: `${o.percentage ?? 0}%`, height: 6, borderRadius: 3, backgroundColor: tint }} /></View>
        </View>
      ))}
      <Text style={styles.small}>{tr('How many people chose each. This is not a forecast.')}</Text>
    </View>
  );
}

export function CommunityCard({ p }: { p: Community }) {
  const client = useQueryClient();
  const { signedIn } = useSession();
  const mine = p.myOptionId ?? p.answer?.optionId ?? undefined;
  const answer = useMutation({
    mutationFn: (optionId: string) => answerCommunity(p.predictionId, optionId),
    onSuccess: () => client.invalidateQueries({ queryKey: ['predictions'] }),
  });
  const closed = p.status !== 'open' && p.status !== 'pending' && p.status !== 'active';
  const pending = p.moderationStatus === 'pending';
  return (
    <Box>
      <View style={styles.top}>
        <Text style={styles.small}>{p.creatorName ? `By ${p.creatorName}` : 'Community'}{p.reward?.value ? ` · +${p.reward.value} pts` : ' · poll'}</Text>
        <Text style={styles.small}>{pending ? 'Waiting for review' : p.status}</Text>
      </View>
      <Text style={styles.q}>{p.question}</Text>
      <View style={styles.opts}>
        {p.options.map(o => (
          <Pressable key={o.optionId} disabled={closed || pending || answer.isPending} accessibilityRole="button" accessibilityState={{ selected: mine === o.optionId }}
            style={[styles.opt, mine === o.optionId && { borderColor: tint, backgroundColor: `${tint}22` }, (closed || pending) && { opacity: 0.5 }]}
            onPress={() => requireSignIn(signedIn) && answer.mutate(o.optionId)}>
            <Text style={styles.optText}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
      <Problem error={answer.error} />
      {p.matchId ? <Sentiment matchId={p.matchId} p={p} on={!!mine || answer.isSuccess} /> : null}
    </Box>
  );
}

export function LeaderRow({ l }: { l: Leader }) {
  return (
    <View style={[styles.leader, l.isCurrentUser && { borderColor: tint, backgroundColor: `${tint}18` }]}>
      <Text style={styles.rank}>{l.rank}</Text>
      <Text style={[styles.optText, { flex: 1 }]} numberOfLines={1}>{l.displayName}{l.streak ? `  ·  ${l.streak} in a row` : ''}</Text>
      <Text style={styles.points}>{l.points.toLocaleString()} {tr('pts')}</Text>
    </View>
  );
}

export function BadgeTile({ b }: { b: Achievements['badges'][number] }) {
  const on = b.status === 'unlocked';
  const pct = b.progress ? Math.min(100, (b.progress.current / Math.max(1, b.progress.target)) * 100) : 0;
  return (
    <View style={[styles.badge, on && { borderColor: b.color ?? tint }, b.status === 'locked' && { opacity: 0.55 }]}>
      <Text style={styles.optText}>{b.name}</Text>
      {b.description ? <Text style={styles.small}>{b.description}</Text> : null}
      {on ? <Text style={[styles.small, { color: b.color ?? tint }]}>{tr('Unlocked')}</Text> : b.progress ? (
        <>
          <View style={styles.track}><View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: tint }} /></View>
          <Text style={styles.small}>{b.progress.current} {tr('of')} {b.progress.target}</Text>
        </>
      ) : <Text style={styles.small}>{tr('Locked')}</Text>}
    </View>
  );
}

export function More({ label, to }: { label: string; to: string }) {
  return <Pressable accessibilityRole="link" onPress={() => { if (!showInSheet(to)) go(to); }}><Text style={styles.more}>{label}</Text></Pressable>;
}
export { Muted };

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s },
  from: { color: tint, fontSize: sizes.s, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  q: { color: colors.text, fontSize: sizes.l, fontWeight: '700' },
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  opt: { flexGrow: 1, flexBasis: 120, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  optText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing.s },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  leader: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  rank: { width: 28, color: colors.textMuted, fontSize: sizes.m, ...typography.mono },
  points: { color: colors.text, fontSize: sizes.m, ...typography.mono },
  badge: { flexGrow: 1, flexBasis: 150, gap: 4, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  more: { color: colors.brand, fontSize: sizes.s, fontWeight: '700' },
});
