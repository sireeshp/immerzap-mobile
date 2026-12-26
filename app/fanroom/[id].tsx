/** A creator's watch-along room: the live table of everyone's picks on the match, the pinned lines and the chat. */
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { Scoreboard } from '@/match/Scoreboard';
import { useMatchExperience } from '@/match/api';
import { enc } from '@/social/api';
import { makeLink, shareLink } from '@/share/api';
import { useRoomBoard, useRoomFeed, type Msg } from '@/share/fanroom';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
const arrow = (n: number) => (n > 0 ? `▲${n}` : n < 0 ? `▼${-n}` : '');

function Line({ m, hi }: { m: Msg; hi?: boolean }) {
  return (
    <View style={[styles.line, hi && { borderColor: '#FFC857', backgroundColor: '#FFC85718' }]}>
      <Text style={styles.who}>{m.display_name ?? 'Someone'}{m.kind === 'pin' ? '  📌' : m.kind === 'shoutout' ? '  📣' : ''}</Text>
      <Text style={styles.say}>{m.text}{m.pick?.label ? `  · ${m.pick.label}` : ''}</Text>
    </View>
  );
}

function Body() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = String(id);
  const feed = useRoomFeed(room);
  const board = useRoomBoard(room);
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [pin, setPin] = useState(false);
  const [table, setTable] = useState(false);
  const say = useMutation({
    mutationFn: () => api(`/fanrooms/${enc(room)}/say`, { body: { text: text.trim(), pin } }),
    onSuccess: () => { setText(''); setPin(false); client.invalidateQueries({ queryKey: ['fanroom', room, 'feed'] }); },
  });
  const link = useMutation({ mutationFn: () => makeLink('room', room), onSuccess: l => shareLink(l) });
  const r = feed.data?.room ?? board.data?.room;
  const match = useMatchExperience(r?.matchId ?? '');
  if (feed.isLoading && !r) return <Loading />;
  if (feed.error && !r) return <Problem error={feed.error} />;
  const color = r?.brand?.color ?? colors.brand;
  return (
    <>
      {match.data ? <Scoreboard data={match.data} /> : null}
      <View style={[styles.head, { borderColor: color }]}>
        <Text style={styles.name}>{r?.name}</Text>
        {r?.tagline ? <Muted>{r.tagline}</Muted> : null}
        <Muted>{r?.hostName ? `Hosted by ${r.hostName} · ` : ''}{r?.members ?? 0} {tr('here')}{r?.code ? ` · code ${r.code}` : ''}</Muted>
        <View style={styles.row}>
          <View style={{ flex: 1 }}><Button label={tr('INVITE FRIENDS')} busy={link.isPending} onPress={() => link.mutate()} /></View>
          {r?.matchId ? <View style={{ flex: 1 }}><Button secondary label={tr('MAKE MY PICKS')} onPress={() => go(`/match/${enc(r.matchId)}`)} /></View> : null}
        </View>
        <Problem error={link.error} />
      </View>

      {feed.data?.pinned.length || feed.data?.shoutouts.length ? (
        <View style={{ gap: spacing.s }}>
          {feed.data.pinned.map(m => <Line key={m.id} m={m} hi />)}
          {feed.data.shoutouts.map(m => <Line key={m.id} m={m} hi />)}
        </View>
      ) : null}

      <Heading>{tr('Chat')}</Heading>
      <View style={{ gap: spacing.s }}>{(feed.data?.items ?? []).slice(-40).map(m => <Line key={m.id} m={m} />)}</View>
      <Field label={tr('Say something')} value={text} onChangeText={setText} maxLength={240} onSubmitEditing={() => { if (text.trim()) say.mutate(); }} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: pin }} onPress={() => setPin(p => !p)}><Text style={styles.pinText}>{pin ? '☑' : '☐'} {tr('Pin this for 5 minutes (100 points)')}</Text></Pressable>
      <Problem error={say.error} />
      <Button label={tr('SEND')} busy={say.isPending} disabled={!text.trim()} onPress={() => say.mutate()} />

      <Pressable accessibilityRole="button" onPress={() => setTable(t => !t)}><Heading>{table ? '▾ Pick table' : '▸ Pick table'}</Heading></Pressable>
      {table ? (<>
      {board.data?.items.length ? board.data.items.slice(0, 20).map(x => (
        <View key={x.userId} style={[styles.rank, board.data?.me?.userId === x.userId && { borderColor: colors.brand, backgroundColor: `${colors.brand}18` }]}>
          <Text style={styles.no}>{x.rank}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.who}>{x.displayName}{x.isHost ? '  HOST' : ''}</Text>
            <Muted>{x.correct} {tr('right ·')} {x.missed} {tr('missed ·')} {x.open} {tr('open')}{x.captain ? ` · captain ${x.captain}` : ''}</Muted>
          </View>
          <Text style={styles.move}>{arrow(x.rankChange)}</Text>
          <Text style={[styles.pts, { color: x.net > 0 ? '#2BD576' : x.net < 0 ? colors.live : colors.text }]}>{signed(x.net)}</Text>
        </View>
      )) : <Muted>{tr('Picks on this match will rank here.')}</Muted>}
      </>) : null}
    </>
  );
}

export default function FanRoomScreen() {
  return <Screen title={tr('Watch-along')} wide={720}><SignedIn why={tr('Sign in to join the room.')}><Body /></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  head: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 2, padding: spacing.l, gap: spacing.s },
  name: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  row: { flexDirection: 'row', gap: spacing.s },
  line: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.m, gap: 2 },
  who: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  say: { color: colors.textMuted, fontSize: sizes.m },
  rank: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent', paddingVertical: 6, paddingHorizontal: spacing.s },
  no: { color: colors.textMuted, width: 24, ...typography.mono },
  move: { color: colors.textDim, fontSize: sizes.xs, width: 32, textAlign: 'right' },
  pts: { fontSize: sizes.m, minWidth: 56, textAlign: 'right', ...typography.mono },
  pinText: { color: colors.textMuted, fontSize: sizes.s },
});
