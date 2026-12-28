/** Live sessions (hangouts, pods, star sessions, concerts) and open watch rooms. */
import { OfferSlot } from '@/offers/OfferSlot';
import { FeatureUpgrade } from '@/components/UpgradeCard';
import { useRouteParams } from '@/components/sheetContext';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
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
interface Room { id: string; name: string; participant_count?: number; vip?: boolean }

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

/** A chat room with voice. "VIP" gives everyone in it video; the server says whether this plan may, and answers 402 with its own card when not. */
function NewRoomForm({ onBrowse }: { onBrowse: () => void }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [vip, setVip] = useState(false);
  const { sport, game } = useRouteParams<{ sport?: string; game?: string }>();
  // While a name is typed, rooms that already match it are offered first.
  const [typed, setTyped] = useState('');
  useEffect(() => { const h = setTimeout(() => setTyped(name.trim()), 350); return () => clearTimeout(h); }, [name]);
  const like = useQuery({ queryKey: ['rooms', 'like', typed], queryFn: () => api<{ items: Room[]; total?: number }>(`/rooms?q=${encodeURIComponent(typed)}&limit=3`), enabled: typed.length >= 2, retry: false });
  const total = like.data?.total ?? like.data?.items.length ?? 0;
  const make = useMutation({
    mutationFn: () => api<Room>('/rooms', { body: { name: name.trim(), description: null, is_public: true, content_id: null, max_participants: 50, ...(sport ? { sport } : {}), ...(game ? { game } : {}), ...(vip ? { vip: true } : {}) } }),
    onSuccess: r => { setName(''); client.invalidateQueries({ queryKey: ['rooms'] }); go(`/rooms/${enc(r.id)}`); },
  });
  return (
    <>
      <Field label={tr('Room name')} value={name} onChangeText={setName} maxLength={60} />
      {typed.length >= 2 && total > 0 ? (
        <>
          <Muted>{`${total} ${total === 1 ? tr('existing room matches') : tr('existing rooms match')}: ${tr('join one instead?')}`}</Muted>
          {(like.data?.items ?? []).slice(0, 3).map(r => <Card key={r.id} icon={r.vip ? 'videocam' : 'chat'} title={r.name} detail={`${r.participant_count ?? 0} ${tr('here')}`} onPress={() => go(`/rooms/${enc(r.id)}`)} />)}
          {total > 3 ? <Button secondary label={tr('SEE ALL')} onPress={onBrowse} /> : null}
        </>
      ) : null}
      <Wrap>
        <Chip label={tr('VIP room: video for everyone')} on={vip} onPress={() => setVip(v => !v)} />
      </Wrap>
      <Button label={tr('CREATE ROOM')} busy={make.isPending} disabled={!name.trim()} onPress={() => requireSignIn(signedIn) && make.mutate()} />
      <Problem error={make.error} />
      <Button secondary label={tr('BROWSE PUBLIC ROOMS')} onPress={onBrowse} />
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
      <Problem error={act.error} />
    </>
  );
}

function OpenRooms() {
  const { sport, game } = useRouteParams<{ sport?: string; game?: string }>();
  const filter = [sport && `sport=${encodeURIComponent(sport)}`, game && `game=${encodeURIComponent(game)}`].filter(Boolean).join('&');
  const rooms = useQuery({ queryKey: ['rooms', filter], queryFn: () => api<{ items: Room[] }>(`/rooms${filter ? `?${filter}` : ''}`) });
  if (!rooms.data?.items.length) return null;
  return (
    <>
      <Heading>{tr('Open rooms')}</Heading>
      {rooms.data.items.map(r => (
        <Card key={r.id} icon={r.vip ? 'videocam' : 'chat'} title={r.name} detail={[r.vip ? tr('VIP room, video for everyone') : null, `${r.participant_count ?? 0} here`].filter(Boolean).join(' · ')} onPress={() => go(`/rooms/${enc(r.id)}`)} />
      ))}
    </>
  );
}

function RoomsList({ onCreate }: { onCreate: () => void }) {
  const gate = useGate();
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
        footer: <View style={{ gap: spacing.m }}><FeatureUpgrade feature="vip_room" /><OfferSlot surface="rooms" />{sessions.isLoading ? <Loading /> : null}<Problem error={sessions.error} />{gate('watch_rooms') ? <OpenRooms /> : null}</View>,
      }}
    >
          <View style={{ gap: spacing.m }}>
            <MatchRooms />
            <JoinRow onCreate={onCreate} />
            {items.length ? <Heading>{tr('Watch parties and sessions')}</Heading> : null}
          </View>
        
    </Screen>
  );
}

/** Tapping Create room opens the form on its own; the public list is one tap away. */
function CreateRoom({ onBrowse }: { onBrowse: () => void }) {
  const [more, setMore] = useState(false);
  return (
    <Screen title={tr('Create a room')} wide={720}>
      <NewRoomForm onBrowse={onBrowse} />
      <Wrap><Chip label={tr('More ways to host: hangouts, pods, concerts')} on={more} onPress={() => setMore(m => !m)} /></Wrap>
      {more ? <CreateSheet /> : null}
      <Muted>{tr('To host a watch-along for one match, open the match and choose Together.')}</Muted>
    </Screen>
  );
}

export default function RoomsScreen() {
  const { sport, game, create: wantCreate } = useRouteParams<{ sport?: string; game?: string; create?: string }>();
  const [creating, setCreating] = useState(!!(sport || game || wantCreate));
  return creating ? <CreateRoom onBrowse={() => setCreating(false)} /> : <RoomsList onCreate={() => setCreating(true)} />;
}
