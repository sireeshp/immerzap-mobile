/** Squad battles on one match: start one from a room you host, take a rival's challenge with its code, and pick ball by ball. Points only. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouteParams } from '@/components/sheetContext';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { useMyRooms } from '@/share/fanroom';
import { showInSheet } from '@/match/sheetOpener';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Side { roomId: string | null; name: string | null; health: number; maxHealth: number; squad: number; streak: number; multiplier: number }
interface Battle {
  battleId: string; matchId: string; sport: string; status: 'open' | 'live' | 'finished' | 'cancelled' | string; sides: { a: Side; b: Side };
  winner?: string | null; choices?: string[]; code?: string; lastBall?: unknown; you?: { side: 'a' | 'b' | null; picks: number; pending: string | null; reward: number };
}

const CHOICE: Record<string, string> = { dot: 'Dot ball', runs: 'Runs', boundary: 'Boundary', wicket: 'Wicket', goal: 'Goal', card: 'Card', quiet: 'Quiet' };

function Health({ s, mine }: { s: Side; mine: boolean }) {
  const pct = Math.max(0, Math.min(100, Math.round((s.health / (s.maxHealth || 1)) * 100)));
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.text, fontWeight: '800' }}>{`${s.name ?? tr('Waiting for a rival')}${mine ? ` · ${tr('your side')}` : ''}`}</Text>
      <View style={{ height: 10, borderRadius: radius.pill ?? 99, backgroundColor: colors.void, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: 10, backgroundColor: pct > 35 ? colors.win : colors.live }} />
      </View>
      <Text style={{ color: colors.textMuted, fontSize: sizes.xs }}>{`${s.health} / ${s.maxHealth} · ${s.squad} ${tr('players')}${s.streak ? ` · ${tr('streak')} ${s.streak}` : ''}`}</Text>
    </View>
  );
}

function One({ b }: { b: Battle }) {
  const client = useQueryClient();
  const [copied, setCopied] = useState(false);
  const live = useQuery({ queryKey: ['squad', b.battleId], enabled: b.status === 'live', refetchInterval: 4000, queryFn: () => api<Battle>(`/squad-battles/${enc(b.battleId)}`), initialData: b });
  const cur = live.data ?? b;
  const done = () => { client.invalidateQueries({ queryKey: ['squad'] }); };
  const join = useMutation({ mutationFn: (side: 'a' | 'b') => api(`/squad-battles/${enc(b.battleId)}/join`, { body: { side } }), onSuccess: done });
  const pick = useMutation({ mutationFn: (choice: string) => api(`/squad-battles/${enc(b.battleId)}/pick`, { body: { choice } }), onSuccess: done });
  const cancel = useMutation({ mutationFn: () => api(`/squad-battles/${enc(b.battleId)}/cancel`, { method: 'POST' }), onSuccess: done });
  const side = cur.you?.side;
  return (
    <Card title={`${cur.sides.a.name ?? tr('Room')} ${tr('v')} ${cur.sides.b.name ?? '…'}`} detail={cur.status === 'finished' ? `${tr('Finished')}${cur.winner ? ` · ${tr('winner')} ${cur.sides[cur.winner as 'a' | 'b']?.name ?? ''}` : ''}` : cur.status}>
      <Health s={cur.sides.a} mine={side === 'a'} />
      <Health s={cur.sides.b} mine={side === 'b'} />
      {cur.status === 'open' && cur.code ? (
        <>
          <Muted>{tr('Give this code to the host of the rival room. The battle starts when they accept.')}</Muted>
          <Button secondary label={copied ? `\u2713 ${tr('COPIED')}` : `${tr('COPY CODE')} ${cur.code}`} onPress={async () => { await Clipboard.setStringAsync(cur.code!); setCopied(true); setTimeout(() => setCopied(false), 2000); }} />
          <Button secondary label={tr('CANCEL BATTLE')} busy={cancel.isPending} onPress={() => cancel.mutate()} />
        </>
      ) : null}
      {cur.status === 'live' && !side ? (
        <Wrap><Button label={`${tr('JOIN')} ${cur.sides.a.name ?? 'A'}`} busy={join.isPending} onPress={() => join.mutate('a')} /><Button secondary label={`${tr('JOIN')} ${cur.sides.b.name ?? 'B'}`} busy={join.isPending} onPress={() => join.mutate('b')} /></Wrap>
      ) : null}
      {cur.status === 'live' && side ? (
        <>
          <Muted>{cur.you?.pending ? `${tr('Your pick for the next ball')}: ${CHOICE[cur.you.pending] ?? cur.you.pending}` : tr('Pick what happens next. Right picks hurt the other room.')}</Muted>
          <Wrap>{(cur.choices ?? []).map(c => <Chip key={c} label={tr(CHOICE[c] ?? c)} on={cur.you?.pending === c} onPress={() => pick.mutate(c)} />)}</Wrap>
        </>
      ) : null}
      {cur.status === 'finished' && cur.you?.reward ? <Muted>{`${tr('You earned')} ${cur.you.reward} ${tr('points')}`}</Muted> : null}
      <Problem error={join.error ?? pick.error ?? cancel.error} />
    </Card>
  );
}

function Body({ matchId }: { matchId: string }) {
  const { user } = useSession();
  const client = useQueryClient();
  const mine = useQuery({ queryKey: ['squad', 'mine'], queryFn: () => api<{ items?: Battle[] } | Battle[]>('/squad-battles/mine').then(r => (Array.isArray(r) ? r : r.items ?? [])), refetchInterval: 15_000 });
  const rooms = useMyRooms(true);
  const open = useQuery({ queryKey: ['squad', 'open', matchId], queryFn: () => api<{ items?: { battleId: string; roomName: string }[] } | { battleId: string; roomName: string }[]>(`/squad-battles/open?matchId=${enc(matchId)}`).then(r => (Array.isArray(r) ? r : r.items ?? [])) });
  const [room, setRoom] = useState<string>();
  const [code, setCode] = useState('');
  const myRooms = (rooms.data ?? []).filter(r => r.matchId === matchId && r.hostId === user?.userId && r.status !== 'closed');
  const chosen = room ?? myRooms[0]?.roomId;
  const reload = () => client.invalidateQueries({ queryKey: ['squad'] });
  const start = useMutation({ mutationFn: () => api('/squad-battles', { body: { roomId: chosen } }), onSuccess: reload });
  const accept = useMutation({ mutationFn: () => api('/squad-battles/accept', { body: { code: code.trim().toUpperCase(), roomId: chosen } }), onSuccess: () => { setCode(''); reload(); } });
  const here = (mine.data ?? []).filter(b => b.matchId === matchId && b.status !== 'cancelled');
  return (
    <>
      <Muted>{tr('Two fan rooms on this match fight ball by ball. Free, Points only. Stay on the match: the score stays above.')}</Muted>
      {mine.isLoading ? <Loading /> : null}
      {here.map(b => <One key={b.battleId} b={b} />)}

      <Heading>{tr('Start or accept a battle')}</Heading>
      {!myRooms.length ? (
        <>
          <Muted>{tr('A battle is between rooms, and only the host of a room can start one. You do not host a room on this match yet.')}</Muted>
          <Button label={tr('CREATE A ROOM FOR THIS MATCH')} onPress={() => { const p = `/fanroom/new?matchId=${enc(matchId)}`; if (!showInSheet(p)) go(p); }} />
        </>
      ) : (
        <>
          <Muted>{tr('Fight with this room:')}</Muted>
          <Wrap>{myRooms.map(r => <Chip key={r.roomId} label={r.name} on={chosen === r.roomId} onPress={() => setRoom(r.roomId)} />)}</Wrap>
          <Button label={tr('START A BATTLE')} busy={start.isPending} disabled={!chosen} onPress={() => start.mutate()} />
          <Field label={tr('Got a rival\u2019s code? Enter it to accept')} value={code} onChangeText={setCode} autoCapitalize="characters" maxLength={12} />
          <Button secondary label={tr('ACCEPT THE CHALLENGE')} busy={accept.isPending} disabled={!code.trim() || !chosen} onPress={() => accept.mutate()} />
          <Problem error={start.error ?? accept.error} />
        </>
      )}

      <Heading>{tr('Waiting for a rival')}</Heading>
      {(open.data ?? []).length ? <Muted>{tr('These rooms have a challenge open. Ask their host for the code.')}</Muted> : <Muted>{tr('No open challenges on this match yet.')}</Muted>}
      {(open.data ?? []).map(o => <Card key={o.battleId} title={o.roomName} detail={tr('Waiting for a rival room')} />)}
    </>
  );
}

export default function SquadBattles() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  return <Screen title={tr('Squad battles')}><SignedIn why={tr('Sign in to start or join a squad battle.')}><Body matchId={decodeURIComponent(matchId ?? '')} /></SignedIn></Screen>;
}
