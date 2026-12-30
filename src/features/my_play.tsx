/** My play: everything you have going across sports in one place: picks, fantasy teams, fan rooms, challenges and squad battles. Tap one to open its match. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, go, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

type Row = Record<string, any>;
interface Section { count: number; items: Row[]; failed?: boolean; open?: number; won?: number; lost?: number }
interface Play { total: number; picks: Section; fantasy: Section; rooms: Section; challenges: Section; squadBattles: Section }

const KINDS = [
  { key: 'picks', label: 'Picks' }, { key: 'fantasy', label: 'Fantasy' }, { key: 'rooms', label: 'Fan rooms' },
  { key: 'challenges', label: 'Challenges' }, { key: 'squadBattles', label: 'Squad battles' },
] as const;
type Kind = (typeof KINDS)[number]['key'];

/** The title and detail line of one row, from the fields the server sends for that kind. */
function describe(kind: Kind, r: Row): { title: string; detail: string; matchId?: string } {
  if (kind === 'picks') return { title: `${r.label ?? ''}${r.market ? ` · ${r.market}` : ''}`, detail: `${r.match ?? ''} · ${tr(r.result ?? r.status)}${r.pointsEarned ? ` · +${r.pointsEarned} ${tr('Points')}` : ''}`, matchId: r.matchId };
  if (kind === 'fantasy') return { title: r.contest ?? tr('Fantasy contest'), detail: `${r.teamName ?? ''} · ${tr(r.status)}${r.rank ? ` · ${tr('rank')} ${r.rank}` : ''}${r.points != null ? ` · ${r.points} ${tr('pts')}` : ''}`, matchId: r.matchId };
  if (kind === 'rooms') return { title: r.name ?? tr('Fan room'), detail: `${r.members ?? 0} ${tr('members')}${r.hostName ? ` · ${tr('host')} ${r.hostName}` : ''}`, matchId: r.matchId };
  if (kind === 'challenges') return { title: r.title ?? tr('Challenge'), detail: `${r.players ?? 0} ${tr('players')} · ${tr(r.status)}`, matchId: r.match_id };
  return { title: `${r.sides?.a?.name ?? tr('Room')} ${tr('v')} ${r.sides?.b?.name ?? '…'}`, detail: tr(r.status), matchId: r.matchId };
}

export default function MyPlay(_: FeatureProps) {
  const { signedIn } = useSession();
  const [kind, setKind] = useState<Kind>('picks');
  const q = useQuery({ queryKey: ['my-play'], enabled: signedIn, queryFn: () => api<Play>('/sports/me/play'), refetchInterval: 30_000 });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  const sec = q.data[kind];
  return (
    <>
      <Muted>{q.data.total ? `${q.data.total} ${tr('things going on across your matches. Tap one to open its match.')}` : tr('Nothing yet. Pick a match and play: your picks, fantasy teams, rooms and challenges will all show up here.')}</Muted>
      <Wrap>{KINDS.map(k => <Chip key={k.key} label={`${tr(k.label)} (${q.data![k.key]?.count ?? 0})`} on={kind === k.key} onPress={() => setKind(k.key)} />)}</Wrap>
      {kind === 'picks' && sec.count ? <Muted>{`${sec.open ?? 0} ${tr('open')} · ${sec.won ?? 0} ${tr('correct')} · ${sec.lost ?? 0} ${tr('missed')}`}</Muted> : null}
      {sec.failed ? <Muted>{tr('We could not load this part just now. Pull to refresh in a moment.')}</Muted> : null}
      {!sec.count && !sec.failed ? <Empty>{tr('Nothing here yet.')}</Empty> : null}
      {sec.items.map((r, i) => {
        const d = describe(kind, r);
        return <Card key={`${kind}-${i}`} title={d.title} detail={d.detail} onPress={d.matchId ? () => go(`/match/${enc(d.matchId!)}`) : undefined} />;
      })}
      {!q.data.total ? <Button label={tr('FIND A MATCH')} onPress={() => go('/matches')} /> : null}
    </>
  );
}
