/** Join a creator's watch-along room by its code, or open one you are already in. */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Field, go, Heading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { useMyRooms, useRoomPreview, type FanRoom } from '@/share/fanroom';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

function Body() {
  const { code: given } = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(String(given ?? '').toUpperCase());
  const { signedIn } = useSession();
  const preview = useRoomPreview(code);
  const mine = useMyRooms(signedIn);
  const client = useQueryClient();
  const join = useMutation({
    mutationFn: () => api<FanRoom>('/fanrooms/join', { body: { code: code.trim() } }),
    onSuccess: r => { client.invalidateQueries({ queryKey: ['fanroom', 'mine'] }); router.replace(`/fanroom/${encodeURIComponent(r.roomId)}` as Href); },
  });
  const p = preview.data;
  return (
    <>
      <Field label={tr('Room code')} value={code} onChangeText={t => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} autoCapitalize="characters" autoCorrect={false} />
      {p ? (
        <View style={[styles.card, { borderColor: p.brand?.color ?? colors.border }]}>
          <Text style={styles.name}>{p.name}</Text>
          {p.tagline ? <Muted>{p.tagline}</Muted> : null}
          <Muted>{tr('Hosted by')} {p.hostName ?? 'a creator'} · {p.members} {tr('in the room')}</Muted>
          {p.sponsor ? <Muted>{tr('Sponsored by')} {p.sponsor.name}{p.sponsor.reward ? `: ${p.sponsor.reward}` : ''}</Muted> : null}
        </View>
      ) : code.length >= 4 && preview.error ? <Problem error={preview.error} /> : null}
      <Problem error={join.error} />
      <Button label={tr('JOIN ROOM')} busy={join.isPending} disabled={!p} onPress={() => join.mutate()} />
      {mine.data?.length ? (
        <>
          <Heading>{tr('Your rooms')}</Heading>
          {mine.data.map(r => <Card key={r.roomId} title={r.name} detail={`${r.members} in the room${r.code ? ` · code ${r.code}` : ''}`} onPress={() => go(`/fanroom/${encodeURIComponent(r.roomId)}`)} />)}
        </>
      ) : null}
    </>
  );
}

export default function JoinRoom() {
  return <Screen title={tr('Watch-along rooms')} wide={720}><SignedIn why={tr('Sign in to join a room.')}><Body /></SignedIn></Screen>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 2, padding: spacing.l, gap: spacing.s },
  name: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
});
