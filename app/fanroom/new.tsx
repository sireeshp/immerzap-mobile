/** Host a watch-along room for a match: friends and fans join by code or link and the picks are ranked live. */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Field, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import type { FanRoom } from '@/share/fanroom';

function Body() {
  const { matchId } = useLocalSearchParams<{ matchId?: string }>();
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [color, setColor] = useState('#5B8BFF');
  const make = useMutation({
    mutationFn: () => api<FanRoom>('/fanrooms', { body: { name: name.trim(), matchId: String(matchId), tagline: tagline.trim(), brand: /^#[0-9a-f]{6}$/i.test(color) ? { color } : {} } }),
    onSuccess: r => router.replace(`/fanroom/${encodeURIComponent(r.roomId)}` as Href),
  });
  if (!matchId) return <Muted>Open a match and choose "Host a watch-along" there.</Muted>;
  return (
    <>
      <Muted>Pin your room link while you stream. Fans watch the match with you and their picks are ranked live.</Muted>
      <Field label="Room name" value={name} onChangeText={setName} maxLength={60} />
      <Field label="One line about it (optional)" value={tagline} onChangeText={setTagline} maxLength={100} />
      <Field label="Colour (like #5B8BFF)" value={color} onChangeText={setColor} autoCapitalize="none" maxLength={7} />
      <Problem error={make.error} />
      <Button label="CREATE ROOM" busy={make.isPending} disabled={name.trim().length < 3} onPress={() => make.mutate()} />
    </>
  );
}

export default function NewRoom() {
  return <Screen title="Host a watch-along" wide={720}><SignedIn why="Sign in to host a room."><Body /></SignedIn></Screen>;
}
