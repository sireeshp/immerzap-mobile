/** The Home cards: a quick pick ("Today's picks") and a match tile (live, upcoming with a bell, or finished). All fields come from the server's flat `info`. */
import { MaterialIcons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { go, Problem, requireSignIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContentItem } from '@/types/content';
import { tr } from '@/i18n/tr';

interface Team { name?: string; short?: string; imageUrl?: string | null; score?: string | number | null }
const enc = encodeURIComponent;
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(n));

function when(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  if (d.toDateString() === new Date().toDateString()) return `${tr('Today')} · ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} · ${time}`;
}

export function Crest({ team, size = 28 }: { team: Team; size?: number }) {
  const code = (team.short ?? (team.name ?? "").slice(0, 3)).toUpperCase();
  return (
    <View style={[styles.crest, { width: size, height: size, borderRadius: size / 2 }]}>
      {team.imageUrl ? <Image source={{ uri: team.imageUrl }} style={{ width: size, height: size }} contentFit="cover" /> : <Text style={[styles.crestText, { fontSize: code.length > 2 ? 8 : 10 }]}>{code}</Text>}
    </View>
  );
}

const TeamRow = ({ team, score }: { team: Team; score?: boolean }) => (
  <View style={styles.team}>
    <Crest team={team} />
    <Text style={styles.teamName} numberOfLines={1}>{team.name}</Text>
    {score && team.score != null && team.score !== '' ? <Text style={styles.score}>{String(team.score)}</Text> : null}
  </View>
);

/** A "pick.quick" item: one question, two or three answers, free to answer. */
export function QuickPickCard({ item }: { item: ContentItem }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const i = item.info ?? {};
  const options: { optionId: string; label: string }[] = i.options ?? [];
  const [chosen, setChosen] = useState<string | null>(i.viewerChoice ?? null);
  const save = useMutation({
    mutationFn: (optionId: string) => api('/betting/bets', { body: { selections: [{ selectionId: optionId }] } }),
    onSuccess: (_, optionId) => { setChosen(optionId); client.invalidateQueries({ queryKey: ['predictions'] }); client.invalidateQueries({ queryKey: ['me', 'play'] }); },
  });
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.small} numberOfLines={2}>{[i.match, when(i.startsAt)].filter(Boolean).join(' · ')}</Text>
        {i.rewardPoints ? <Text style={styles.pts}>+{i.rewardPoints} {tr('pts')}</Text> : null}
      </View>
      <Text style={styles.question}>{i.question ?? i.title}</Text>
      <View style={styles.options}>
        {options.map(o => {
          const on = chosen === o.optionId;
          return (
            <Pressable key={o.optionId} accessibilityRole="button" accessibilityState={{ selected: on }} disabled={!!chosen || save.isPending}
              onPress={() => requireSignIn(signedIn) && save.mutate(o.optionId)} style={[styles.option, on && styles.optionOn, !!chosen && !on && { opacity: 0.5 }]}>
              <Text style={[styles.optionText, on && { color: colors.textInverse }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Problem error={save.error} />
    </View>
  );
}

/** A match as a compact tile. */
export function MatchTile({ item }: { item: ContentItem }) {
  const { signedIn } = useSession();
  const i = item.info ?? {};
  const teams = (i.teams ?? []) as Team[];
  const state: string = i.state ?? 'upcoming';
  const id: string = i.matchId ?? '';
  const [reminded, setReminded] = useState<boolean>(!!i.reminded);
  const bell = useMutation({
    mutationFn: () => api<{ reminded: boolean }>(`/sports/matches/${enc(id)}/reminder`, reminded ? { method: 'DELETE' } : { body: {} }),
    onSuccess: r => setReminded(r.reminded),
  });
  const open = () => id && go(`/match/${enc(id)}`);
  const live = state === 'live';
  return (
    <Pressable accessibilityRole="button" onPress={open} style={styles.card}>
      <View style={styles.head}>
        {live ? <Text style={styles.live}>{tr('LIVE')}</Text> : <Text style={styles.small}>{state === 'finished' ? `${tr('Full time')} · ${when(i.startsAt).split(' · ')[0]}` : when(i.startsAt)}</Text>}
        {live ? <Text style={styles.small}>{i.sportLabel}</Text> : null}
        {state === 'upcoming' && id.startsWith('sp_') ? (
          <Pressable accessibilityRole="button" accessibilityLabel={reminded ? tr('Remove reminder') : tr('Remind me')} hitSlop={8}
            onPress={() => requireSignIn(signedIn) && bell.mutate()}>
            <MaterialIcons name={reminded ? 'notifications-active' : 'notifications-none'} size={20} color={reminded ? colors.brand : colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {teams.slice(0, 2).map((t, n) => <TeamRow key={n} team={t} score={live || state === 'finished'} />)}
      {live && i.viewers ? <Text style={[styles.small, typography.mono]}>{compact(i.viewers)} {tr('watching')}</Text> : null}
      <View style={styles.actions}>
        {live ? (
          <>
            <Pressable accessibilityRole="button" onPress={open} style={[styles.btn, { flex: 1 }]}><Text style={styles.btnText}>{tr('Watch')}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={open} style={[styles.btn, styles.btnOn, { flex: 1 }]}><Text style={[styles.btnText, { color: colors.textInverse }]}>{tr('Pick')}</Text></Pressable>
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={open} style={[styles.btn, { flex: 1 }]}><Text style={styles.btnText}>{state === 'finished' ? tr(i.highlightsContentId ? 'Highlights' : 'Result') : tr('Pick')}</Text></Pressable>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: 300, flexShrink: 0, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s, marginRight: spacing.m },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.s, minHeight: 24 },
  small: { color: colors.textMuted, fontSize: sizes.s, flexShrink: 1 },
  live: { color: colors.text, backgroundColor: colors.live, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  pts: { color: colors.immersive, borderWidth: 1, borderColor: `${colors.predict}88`, backgroundColor: `${colors.predict}22`, fontSize: sizes.s, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  team: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  teamName: { flex: 1, color: colors.text, fontSize: sizes.l, fontWeight: '700' },
  score: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  crest: { backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  crestText: { color: colors.text, fontWeight: '800' },
  question: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  options: { flexDirection: 'row', gap: spacing.s },
  option: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderHi, paddingHorizontal: spacing.s },
  optionOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  optionText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing.s, marginTop: spacing.xs },
  btn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi },
  btnOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  btnText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
});
