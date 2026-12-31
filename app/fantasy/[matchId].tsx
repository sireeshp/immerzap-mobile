/** One match: build a team (captain, vice), join the contests, follow the standings. */
import { FantasyCoach } from '@/fantasy/FantasyCoach';
import { OfferSlot } from '@/offers/OfferSlot';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useContext } from 'react';
import { SheetContext, useRouteParams } from '@/components/sheetContext';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { fixture, whenWords, type Contest, type MyEntry, type FantasyDetail, type Standings, type Team } from '@/fantasy/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

function Contests({ matchId, team, focus }: { matchId: string; team?: Team; focus?: string }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['fantasy', matchId, 'contests'], queryFn: () => api<{ items: Contest[] }>(`/fantasy/matches/${matchId}/contests`), enabled: signedIn });
  const [open, setOpen] = useState<string | undefined>(focus);
  const board = useQuery({ queryKey: ['fantasy', 'standings', open], queryFn: () => api<Standings>(`/fantasy/contests/${open}/standings?limit=20`), enabled: !!open, refetchInterval: 15_000 });
  const join = useMutation({
    mutationFn: (c: Contest) => api(`/fantasy/contests/${c.contestId}/join`, { body: { teamIds: [team!.teamId] } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['fantasy'] }); },
  });
  const [name, setName] = useState('');
  const make = useMutation({
    mutationFn: () => api<Contest>('/fantasy/contests', { body: { matchId: decodeURIComponent(matchId), name: name.trim(), kind: 'private', currency: 'points', entryFee: 0, maxEntries: 20 } }),
    onSuccess: () => { setName(''); client.invalidateQueries({ queryKey: ['fantasy', matchId, 'contests'] }); },
  });
  if (!signedIn) return null;
  const items = list.data?.items ?? [];
  return (
    <>
      <Heading>{tr('Contests')}</Heading>
      <Problem error={list.error ?? join.error ?? make.error} />
      {list.data && !items.length ? <Muted>{tr('No contests yet. They open once the squads are announced; you can make a private one for friends.')}</Muted> : null}
      {items.map(c => (
        <Card key={c.contestId} title={c.name} detail={[c.entryFee ? `${c.entryFee} ${c.currency}` : 'Free', `${c.entries}/${c.maxEntries} in`, c.prizePool ? `Prize ${c.prizePool}` : null, c.code ? `Code ${c.code}` : null, c.beginner ? (c.beginnerNote ?? 'For newer players') : null].filter(Boolean).join(' · ')} onPress={() => setOpen(open === c.contestId ? undefined : c.contestId)}>
          {open === c.contestId ? (
            <>
              {c.status === 'open' && !c.locked ? (
                <Button label={team ? 'JOIN WITH MY TEAM' : 'SAVE A TEAM FIRST'} disabled={!team || c.spotsLeft <= 0} busy={join.isPending} onPress={() => join.mutate(c)} />
              ) : null}
              {board.isLoading ? <Loading /> : null}
              {board.data?.standings.length ? <Muted>{board.data.standings.map(s => `${s.rank}. ${s.user}${s.me ? ' (you)' : ''} ${s.points} pts`).join('\n')}</Muted> : null}
            </>
          ) : null}
        </Card>
      ))}
      <Field label={tr('New private contest')} value={name} onChangeText={setName} maxLength={80} placeholder={tr('Contest name')} />
      <Button secondary label={tr('CREATE CONTEST')} disabled={!name.trim()} busy={make.isPending} onPress={() => make.mutate()} />
    </>
  );
}

/** What a match that has started offers: the server names the actions; building a team is closed. */
function Locked({ m, matchId, view, setView }: { m: FantasyDetail; matchId: string; view?: string; setView: (v?: string) => void }) {
  const { signedIn } = useSession();
  const sheet = useContext(SheetContext);
  const mine = useQuery({ queryKey: ['fantasy', 'entries', matchId], queryFn: () => api<{ items?: MyEntry[] }>(`/fantasy/me/entries?matchId=${matchId}`), enabled: signedIn && view === 'my_teams' });
  const pts = useQuery({ queryKey: ['fantasy', matchId, 'points'], queryFn: () => api<any>(`/fantasy/matches/${matchId}/points`), enabled: view === 'points' });
  const rows: string[] = view === 'points'
    ? ((pts.data?.items ?? pts.data?.players ?? (Array.isArray(pts.data) ? pts.data : [])) as any[]).map(r => [r.name ?? r.player ?? r.title, r.points != null ? `${r.points} pts` : null].filter(Boolean).join('  '))
    : (mine.data?.items ?? []).map(e => `${e.teamName ?? tr('Team')} · ${e.contest}${e.rank ? ` · #${e.rank}` : ''}${e.points != null ? ` · ${e.points} pts` : ''}`);
  return (
    <>
      <Body>{m.lockedNote ?? tr('Teams are closed: the match has started.')}</Body>
      <Wrap>
        {(m.actions ?? []).map(a => (
          <Chip key={a.actionId} label={a.label} on={view === a.actionId} onPress={() => {
            if (a.type === 'OpenScreen' && a.actionId === 'next') { if (!sheet?.open(a.route ?? '/fantasy/matches')) go(a.route ?? '/fantasy/matches'); return; }
            setView(view === a.actionId ? undefined : a.actionId);
          }} />
        ))}
      </Wrap>
      {view === 'my_teams' && !signedIn ? <Muted>{tr('Sign in to see your teams.')}</Muted> : null}
      {mine.isLoading || pts.isLoading ? <Loading /> : null}
      <Problem error={mine.error ?? pts.error} />
      {(view === 'my_teams' || view === 'points') && !mine.isLoading && !pts.isLoading && !rows.length ? <Muted>{tr('Nothing here yet.')}</Muted> : null}
      {rows.map((r, i) => <Body key={i}>{r}</Body>)}
    </>
  );
}

export default function FantasyMatchScreen() {
  const [view, setView] = useState<string | undefined>();
  const sheet = useContext(SheetContext);
  const { matchId: raw, contest } = useRouteParams<{ matchId: string; contest?: string }>();
  const matchId = encodeURIComponent(raw);
  const { signedIn } = useSession();
  const client = useQueryClient();
  const match = useQuery({
    queryKey: ['fantasy', matchId],
    queryFn: () => api<FantasyDetail>(`/fantasy/matches/${matchId}`),
    refetchInterval: q => (q.state.data?.locked && !q.state.data.finished ? 5_000 : 30_000),
  });
  const teams = useQuery({ queryKey: ['fantasy', matchId, 'teams'], queryFn: () => api<{ items: Team[] }>(`/fantasy/matches/${matchId}/teams`), enabled: signedIn });
  const [picked, setPicked] = useState<string[]>([]);
  const [captain, setCaptain] = useState('');
  const [vice, setVice] = useState('');
  const [editing, setEditing] = useState<string | undefined>();
  useLeaveIfDisabled(match.error);

  const m = match.data;
  const mine = teams.data?.items ?? [];
  const current = mine.find(t => t.teamId === editing) ?? mine[0];
  const key = current ? `${current.teamId}|${current.players.join()}|${current.captain}|${current.viceCaptain}` : '';
  useEffect(() => {
    if (!current) return;
    setPicked(current.players); setCaptain(current.captain ?? ''); setVice(current.viceCaptain ?? '');
  }, [key]);

  const save = useMutation({
    mutationFn: () => {
      const body = { players: picked, captain, viceCaptain: vice };
      return current ? api<Team>(`/fantasy/matches/${matchId}/teams/${current.teamId}`, { method: 'PUT', body }) : api<Team>(`/fantasy/matches/${matchId}/teams`, { body });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['fantasy', matchId, 'teams'] }),
  });

  const open = !!m && !m.locked && !m.finished && m.playersAnnounced;
  const c = m?.constraints;
  const size = c?.size ?? 11;
  const pool = (m?.players ?? []).filter(p => p.playing && !p.unavailable);
  const spent = pool.filter(p => picked.includes(p.id)).reduce((sum, p) => sum + (p.credits ?? 0), 0);
  const toggle = (id: string) => {
    if (picked.includes(id)) {
      setPicked(picked.filter(p => p !== id));
      if (captain === id) setCaptain('');
      if (vice === id) setVice('');
    } else if (picked.length < size) setPicked([...picked, id]);
  };
  const show = open ? pool : pool.filter(p => picked.includes(p.id));

  return (
    <Screen title={m ? fixture(m) : 'Match'} dialogTitle={tr('Fantasy')} list={{
      data: show, key: p => p.id,
      render: p => (
        <Card
          icon={picked.includes(p.id) ? 'check-circle' : 'radio-button-unchecked'}
          avatar={<PlayerAvatar name={p.name} url={p.image} color={(p.side === 'home' ? m?.home : m?.away)?.color} />}
          title={`${p.name}${captain === p.id ? ' (C)' : vice === p.id ? ' (VC)' : ''}`}
          detail={`${p.role} · ${p.side === 'home' ? m?.home.short ?? m?.home.name : m?.away.short ?? m?.away.name} · ${open ? `${p.credits ?? '?'} credits${p.selectedByPct ? ` · ${Math.round(p.selectedByPct)}% pick` : ''}` : `${p.points ?? 0} points`}`}
          onPress={open ? () => toggle(p.id) : undefined}
        >
          {open && picked.includes(p.id) ? (
            <Wrap>
              <Chip label={tr('Captain 2x')} on={captain === p.id} onPress={() => { setCaptain(p.id); if (vice === p.id) setVice(''); }} />
              <Chip label={tr('Vice 1.5x')} on={vice === p.id} onPress={() => { setVice(p.id); if (captain === p.id) setCaptain(''); }} />
            </Wrap>
          ) : null}
        </Card>
      ),
      footer: (
        <>
          {open ? (
            <>
              {mine.length > 1 ? <Wrap>{mine.map((t, i) => <Chip key={t.teamId} label={t.name || `Team ${t.number ?? i + 1}`} on={t.teamId === current?.teamId} onPress={() => setEditing(t.teamId)} />)}</Wrap> : null}
              <Problem error={save.error} />
              {current ? <FantasyCoach matchId={matchId} teamId={current.teamId} /> : null}
              {save.isSuccess ? <Muted>{tr('Team saved.')}</Muted> : null}
              <Button
                label={current ? 'SAVE TEAM' : 'CREATE TEAM'} busy={save.isPending}
                disabled={signedIn && (picked.length !== size || !captain || !vice)}
                onPress={() => requireSignIn(signedIn) && save.mutate()}
              />
            </>
          ) : null}
          {!m?.locked || view === 'contests' ? <Contests matchId={matchId} team={current} focus={contest} /> : null}
        </>
      ),
    }}>
      {match.isLoading ? <Loading /> : null}
      <Problem error={match.error ?? teams.error} />
      <OfferSlot surface="fantasy" matchId={decodeURIComponent(matchId)} />
      {m ? <Muted>{[m.league, whenWords(m)].filter(Boolean).join(' · ')}</Muted> : null}
      {m?.locked ? <Locked m={m} matchId={matchId} view={view} setView={setView} /> : null}
      {m && !m.locked && !m.playersAnnounced ? <><Muted>{m.note ?? 'Teams not announced yet.'}</Muted><Button secondary label={tr('PREDICT THE XI')} onPress={() => (sheet?.open(`/fantasy/xi/${matchId}`) ? undefined : go(`/fantasy/xi/${matchId}`))} /></> : null}
      {current?.points != null && !open ? <Body>{tr('Your team:')} {current.points} {tr('points')}</Body> : null}
      {open && c ? (
        <Muted>
          {picked.length}/{size} {tr('picked ·')} {spent}/{c.budget} {tr('credits · at most')} {c.max_per_team} {tr('from one team.')}{'\n'}
          {Object.entries(c.roles).map(([role, [low, high]]) => `${role} ${pool.filter(p => p.role === role && picked.includes(p.id)).length} (${low}-${high})`).join('  ')}
        </Muted>
      ) : null}
    </Screen>
  );
}
