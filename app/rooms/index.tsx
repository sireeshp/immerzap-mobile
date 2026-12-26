/** Live sessions (hangouts, pods, star sessions, concerts) and open watch rooms. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { useGate } from '@/api/gate';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, Wrap, Empty } from '@/components/ui';
import { useContainer } from '@/api/client';
import { useSession } from '@/state/session';
import { enc, useAct, when } from '@/social/api';
import { tr } from '@/i18n/tr';

export interface LiveSession {
  id: string; hostId: string; kind: string; title: string; contentId?: string | null; scheduledAt?: string | null;
  tierRequired?: string | null; eventId?: string | null; maxParticipants: number; participantCount: number;
  private: boolean; brand?: { name: string } | null; status: string; inviteCode?: string | null;
}
interface Room { id: string; name: string; participant_count?: number }

export const KIND_NAMES: Record<string, string> = {
  hangout: 'VIP hangout', vip_pod: 'VIP pod', pod: 'Group pod', star_session: 'Star session', concert: 'Concert',
  party: 'Watch party', diaspora: 'Community watch', rerun: 'Rerun',
};
export const openSession = (id: string, invite?: string | null) => go(`/rooms/session/${enc(id)}${invite ? `?invite=${enc(invite)}` : ''}`);

type RoomItem = { contentId: string; info?: { title?: string; subtitle?: string; audienceCount?: number; badgeLabel?: string; ai?: boolean; matchId?: string }; action?: { route?: string; method?: string; body?: { code?: string } } };

/** Rooms for the matches on today: the AI rooms and public fan rooms, live matches first (the server's `match_rooms` module). */
function MatchRooms() {
  const { signedIn } = useSession();
  const social = useContainer('container_social');
  const items = ((social.data?.modules ?? []).find(m => m.moduleId === 'match_rooms')?.items ?? []) as unknown as RoomItem[];
  const act = useAct('rooms');
  const open = (r: RoomItem) => act.mutate(async () => {
    const code = r.action?.body?.code;
    if (code) { if (!requireSignIn(signedIn)) return; await api('/fanrooms/join', { body: { code } }); }
    go(`/fanroom/${enc(r.contentId)}`);
  });
  return (
    <>
      <Heading>{tr('Rooms for today\'s matches')}</Heading>
      {social.isLoading && !items.length ? <Loading /> : null}
      <Problem error={act.error} />
      {!social.isLoading && !items.length ? <Muted>{tr('No match rooms open yet. They open a few hours before a match.')}</Muted> : null}
      {items.map(r => (
        <Card key={r.contentId} icon={r.info?.ai ? 'smart-toy' : 'groups'} title={r.info?.title ?? 'Room'}
          detail={[r.info?.badgeLabel, r.info?.subtitle, r.info?.audienceCount ? `${r.info.audienceCount} here` : null].filter(Boolean).join(' · ')}
          onPress={() => open(r)} />
      ))}
    </>
  );
}

/** One compact row for a code; nothing else is shown until it is wanted. */
function JoinRow({ onCreate }: { onCreate: () => void }) {
  const { signedIn } = useSession();
  const [code, setCode] = useState('');
  const act = useAct('rooms');
  const [id, inviteCode] = code.trim().split(':');
  const join = () => requireSignIn(signedIn) && act.mutate(async () => {
    // A pasted watch-party invite is "id:code"; anything else is a room code.
    if (inviteCode) return openSession(id!, inviteCode);
    try {
      const r = await api<{ roomId?: string; id?: string }>('/fanrooms/join', { body: { code: code.trim() } });
      setCode('');
      go(`/fanroom/${enc((r.roomId ?? r.id)!)}`);
    } catch {
      const room = await api<Room>('/rooms/join-by-code', { body: { inviteCode: code.trim() } });
      setCode('');
      go(`/rooms/${enc(room.id)}`);
    }
  });
  return (
    <>
      <View style={{ flexDirection: 'row', gap: spacing.s, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field placeholder={tr('Have a code?')} value={code} onChangeText={setCode} autoCapitalize="characters" /></View>
        <Button secondary label={tr('JOIN')} busy={act.isPending} disabled={!code.trim()} onPress={join} />
        <Button label={tr('START A ROOM')} onPress={onCreate} />
      </View>
      <Problem error={act.error} />
    </>
  );
}

function CreateSheet() {
  const { signedIn } = useSession();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('hangout');
  const act = useAct('cowatch');
  return (
    <>
      <Heading>{tr('Create')}</Heading>
      <Wrap>
        {['hangout', 'vip_pod', 'pod', 'star_session', 'concert'].map(k => <Chip key={k} label={KIND_NAMES[k]!} on={kind === k} onPress={() => setKind(k)} />)}
      </Wrap>
      <Field label={kind === 'pod' ? 'Group or brand name' : 'Title'} value={title} onChangeText={setTitle} maxLength={60} />
      <Button label={tr('START')} busy={act.isPending} disabled={!title.trim()}
        onPress={() => requireSignIn(signedIn) && act.mutate(async () => {
          const name = title.trim();
          const made = await api<LiveSession>('/cowatch', { body: { kind, title: name, ...(kind === 'pod' ? { brand: { name } } : {}) } });
          setTitle('');
          openSession(made.id, made.inviteCode);
        })} />
      <Muted>{tr('To host a watch-along for one match, open the match and choose Together.')}</Muted>
      <Problem error={act.error} />
    </>
  );
}

function OpenRooms() {
  const rooms = useQuery({ queryKey: ['rooms'], queryFn: () => api<{ items: Room[] }>('/rooms') });
  if (!rooms.data?.items.length) return null;
  return (
    <>
      <Heading>{tr('Open rooms')}</Heading>
      {rooms.data.items.map(r => (
        <Card key={r.id} icon="chat" title={r.name} detail={`${r.participant_count ?? 0} here`} onPress={() => go(`/rooms/${enc(r.id)}`)} />
      ))}
    </>
  );
}

export default function RoomsScreen() {
  const gate = useGate();
  const [create, setCreate] = useState(false);
  const sessions = useQuery({ queryKey: ['cowatch'], queryFn: () => api<{ items: LiveSession[] }>('/cowatch') });
  const items = sessions.data?.items ?? [];
  return (
    <Screen
      title={tr('Live rooms')}
      list={{
        data: items,
        key: s => s.id,
        render: s => (
          <Card icon="groups" title={s.title}
            detail={[KIND_NAMES[s.kind] ?? s.kind, s.scheduledAt ? when(s.scheduledAt) : s.status, `${s.participantCount}/${s.maxParticipants}`].join(' · ')}
            onPress={() => openSession(s.id)} />
        ),
        footer: <View style={{ gap: spacing.m }}>{sessions.isLoading ? <Loading /> : null}<Problem error={sessions.error} />{gate('watch_rooms') ? <OpenRooms /> : null}</View>,
      }}
    >
          <View style={{ gap: spacing.m }}>
            <MatchRooms />
            <JoinRow onCreate={() => setCreate(c => !c)} />
            {create ? <CreateSheet /> : null}
            {items.length ? <Heading>{tr('Watch parties and sessions')}</Heading> : null}
          </View>
        
    </Screen>
  );
}
