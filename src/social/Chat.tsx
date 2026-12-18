/** Messages of a channel, direct thread or room: the server gives all three the same shape. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Body, Button, Field, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import { useSession } from '@/state/session';
import { useAct, useBlocked, when } from './api';

interface Message { id: string; user_id: string; display_name?: string; text: string; created_at: string }

export function Chat({ path }: { path: string }) {
  const { signedIn } = useSession();
  const [text, setText] = useState('');
  const blocked = useBlocked();
  const messages = useQuery({ queryKey: ['chat', path], queryFn: () => api<{ items: Message[] }>(path), refetchInterval: 4000 });
  const send = useAct('chat');
  const shown = (messages.data?.items ?? [])
    .filter(m => !blocked.has(m.user_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <>
      <Field value={text} onChangeText={setText} placeholder="Write a message" maxLength={1000} multiline />
      <Button
        label="SEND" busy={send.isPending} disabled={!text.trim()}
        onPress={() => {
          if (!requireSignIn(signedIn)) return;
          send.mutate(() => api(path, { body: { text: text.trim() } }).then(() => setText('')));
        }}
      />
      <Problem error={send.error ?? messages.error} />
      {messages.isLoading ? <Loading /> : null}
      {messages.data && !shown.length ? <Muted>No messages yet.</Muted> : null}
      {shown.map(m => (
        <View key={m.id}>
          <PlayerName userId={m.user_id} name={m.display_name || 'Fan'} after={`  ·  ${when(m.created_at)}`} />
          <Body>{m.text}</Body>
        </View>
      ))}
    </>
  );
}
