/**
 * Report, block or mute anyone in a match. The match keeps going and your picks are kept.
 * Block uses the account block list; mute hides that player's table chat on this device;
 * report goes to the server with the room and the person.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Problem } from '@/components/ui';
import { enc } from '@/social/api';
import { useBlocked } from '@/social/api';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { plainName, type Room } from './api';

const REASONS: { id: string; label: string }[] = [{ id: 'abuse', label: 'Abuse' }, { id: 'spam', label: 'Spam' }, { id: 'cheating', label: 'Cheating' }, { id: 'other', label: 'Other' }];

export function SafetySheet({ room, me, muted, onMute, onClose }: { room: Room; me?: string; muted: Set<string>; onMute: (id: string) => void; onClose: () => void }) {
  const blocked = useBlocked();
  const client = useQueryClient();
  const [reporting, setReporting] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const block = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => api(`/users/${enc(id)}/block`, { method: on ? undefined : 'DELETE', body: on ? {} : undefined }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['blocked'] }),
  });
  const report = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api(`/game-shows/rooms/${enc(room.roomId)}/report`, { body: { userId: id, reason } }),
    onSuccess: (_v, a) => { setDone(d => [...d, a.id]); setReporting(null); },
  });
  const others = room.players.filter(p => p.userId !== me && !(p.ai || p.bot));
  return (
    <View style={s.sheet}>
      <Text style={s.h1}>{tr('SAFETY')}</Text>
      <Text style={s.hint}>{tr('Report, block or mute anyone in this match. The match keeps going and your picks are kept.')}</Text>
      <Text style={s.kicker}>{tr('PLAYERS')} · {room.isPublic ? tr('Public room') : tr('Private room')}</Text>
      {others.map(p => (
        <View key={p.userId} style={s.card}>
          <Text style={s.bold}>{plainName(p.name)}</Text>
          <View style={s.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Mute')} ${plainName(p.name)}`} onPress={() => onMute(p.userId)} style={[s.btn, muted.has(p.userId) && { borderColor: colors.warning }]}><Text style={s.btnT}>{muted.has(p.userId) ? tr('Muted') : tr('Mute')}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Block')} ${plainName(p.name)}`} disabled={block.isPending} onPress={() => block.mutate({ id: p.userId, on: !blocked.has(p.userId) })} style={[s.btn, blocked.has(p.userId) && { borderColor: colors.warning }]}><Text style={s.btnT}>{blocked.has(p.userId) ? tr('Blocked') : tr('Block')}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${tr('Report')} ${plainName(p.name)}`} disabled={done.includes(p.userId)} onPress={() => setReporting(reporting === p.userId ? null : p.userId)} style={[s.btn, { borderColor: `${colors.loss}88` }]}><Text style={[s.btnT, { color: colors.loss }]}>{done.includes(p.userId) ? tr('Reported') : tr('Report')}</Text></Pressable>
          </View>
          {reporting === p.userId ? <View style={s.row}>{REASONS.map(r => <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={r.label} disabled={report.isPending} onPress={() => report.mutate({ id: p.userId, reason: r.id })} style={s.btn}><Text style={s.btnT}>{tr(r.label)}</Text></Pressable>)}</View> : null}
        </View>
      ))}
      {!others.length ? <Text style={s.hint}>{tr('No other people in this match, only AI players.')}</Text> : null}
      <Problem error={block.error ?? report.error} />
      <View style={s.card}>
        <Text style={s.bold}>{tr('HOW AI PLAYERS BEHAVE')} <Text style={s.ai}>AI</Text></Text>
        <Text style={s.hint}>{tr('Always labelled AI. Never claim to be human. They can chat in table talk. Their picks count toward the majority.')}</Text>
      </View>
      <Button label={tr('DONE')} onPress={onClose} />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { width: '100%', maxWidth: 430, alignSelf: 'center', gap: spacing.m, padding: spacing.l, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  h1: { color: colors.text, fontSize: 30, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  kicker: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.5 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.m, gap: 8 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  btn: { flexGrow: 1, alignItems: 'center', borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: colors.ink },
  btnT: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
  bold: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  ai: { color: colors.ar, fontSize: 10, fontWeight: '900' },
});
