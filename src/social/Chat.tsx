/** Messages of a channel, direct thread, room or live chat. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { useChannel } from '@/api/realtime';
import { PlayerName } from '@/components/PlayerName';
import { Body, Button, Field, Loading, Muted, Problem, requireSignIn, Windowed } from '@/components/ui';
import { useSession } from '@/state/session';
import { useAct, useBlocked, when } from './api';
import { tr } from '@/i18n/tr';

interface Message { id: string; user_id: string; display_name?: string; text: string; created_at: string; hidden?: boolean }
/** Channels, threads and rooms answer with `items`; a video's live chat with `messages` in its own shape. */
interface Page { items?: Message[]; messages?: { messageId: string; userId: string; displayName?: string; text: string; timestamp: string }[] }

const read = (page?: Page): Message[] =>
  page?.items ?? page?.messages?.map(m => ({ id: m.messageId, user_id: m.userId, display_name: m.displayName, text: m.text, created_at: m.timestamp })) ?? [];

export function Chat({ path, maxLength = 1000 }: { path: string; maxLength?: number }) {
  const { signedIn } = useSession();
  const [text, setText] = useState('');
  const blocked = useBlocked();
  // Threads, rooms and channels are pushed over the socket; polling stays as the fallback.
  const [, kind, id] = path.match(/^\/(dms|rooms|channels)\/([^/]+)\/messages/) ?? [];
  const channel = kind ? `${kind === 'dms' ? 'dm' : kind === 'rooms' ? 'room' : 'community'}:${decodeURIComponent(id)}` : undefined;
  const client = useQueryClient();
  const live = useChannel(channel, () => { client.invalidateQueries({ queryKey: ['chat', path] }); });
  const messages = useQuery({ queryKey: ['chat', path], queryFn: () => api<Page>(path), refetchInterval: live ? 20_000 : 4000 });
  const send = useAct('chat');
  const shown = read(messages.data)
    .filter(m => !blocked.has(m.user_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <>
      <Field value={text} onChangeText={setText} placeholder={tr('Write a message')} maxLength={maxLength} multiline />
      <Button
        label={tr('SEND')} busy={send.isPending} disabled={!text.trim()}
        onPress={() => {
          if (!requireSignIn(signedIn)) return;
          send.mutate(() => api(path, { body: { text: text.trim() } }).then(() => setText('')));
        }}
      />
      <Problem error={send.error ?? messages.error} />
      {messages.isLoading ? <Loading /> : null}
      {messages.data && !shown.length ? <Muted>{tr('No messages yet.')}</Muted> : null}
      <Windowed items={shown} step={30} gap={0} noun="older messages" render={m => (
        <View key={m.id}>
          <PlayerName userId={m.user_id} name={m.display_name || 'Fan'} after={`  ·  ${when(m.created_at)}`} />
          <Body>{m.text}</Body>
          {m.hidden ? <Muted>{tr('Waiting for review')}</Muted> : null}
        </View>
      )} />
    </>
  );
}
