/** Predict the XI: before the squads are out, name who you expect to play, and keep drafts of a team the server turns into a real one. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteParams } from '@/components/sheetContext';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, go, Heading, Loading, Muted, PlayerPhoto, Problem, requireSignIn, Screen, Wrap } from '@/components/ui';
import { useLockedAction } from '@/components/UpgradeCard';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

type P = { key: string; name: string; photoUrl?: string | null; role?: string; side?: string; likelihood?: number; fans?: number; credits?: number };
type Side = { team?: string; basedOn?: number; players: P[] };
type Draft = { draftId: string; name?: string; status?: string; teamId?: string; players?: string[]; captain?: string; viceCaptain?: string; result?: { kept?: number; message?: string; replaced?: { outName?: string; inName?: string; role?: string }[] } };
type Probable = {
  announced?: boolean; closed?: boolean; note?: string; pointsPerHit?: number; perfectSideBonus?: number; playersUrl?: string;
  sides?: { home?: Side; away?: Side } | null;
  constraints?: { size?: number };
  myGuess?: { home?: string[]; away?: string[]; status?: string; hits?: number; points?: number } | null;
  myDrafts?: Draft[];
  ai?: { plan?: string; perMatch?: number; used?: number; left?: number };
};
type Suggest = { players: string[]; captain: string; viceCaptain: string; reasons?: string[]; indicative?: number };

/** Every player, grouped by role, the likeliest first inside each group. */
const ORDER = ['wicketkeeper', 'keeper', 'goalkeeper', 'batter', 'batsman', 'defender', 'all-rounder', 'allrounder', 'midfielder', 'bowler', 'forward', 'attacker'];
function byRole(players: P[]): [string, P[]][] {
  const groups = new Map<string, P[]>();
  for (const p of players) groups.set(p.role ?? 'Players', [...(groups.get(p.role ?? 'Players') ?? []), p]);
  const rank = (r: string) => { const i = ORDER.indexOf(r.toLowerCase()); return i < 0 ? 99 : i; };
  return [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).map(([r, l]) => [r, [...l].sort((x, y) => (y.likelihood ?? 0) - (x.likelihood ?? 0))]);
}

const pct = (n?: number) => (n == null ? '' : `${Math.round(n * 100)}%`);

export default function PredictXi() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  const id = decodeURIComponent(matchId ?? '');
  const { signedIn } = useSession();
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['fantasy', id, 'probable', signedIn], enabled: !!id, queryFn: () => api<Probable>(`/fantasy/matches/${encodeURIComponent(id)}/probable`) });
  const d = q.data;
  const size = d?.constraints?.size ?? 11;
  const [guess, setGuess] = useState<{ home: string[]; away: string[] }>({ home: [], away: [] });
  const [seeded, setSeeded] = useState(false);
  useEffect(() => { if (d && !seeded) { setGuess({ home: d.myGuess?.home ?? [], away: d.myGuess?.away ?? [] }); setSeeded(true); } }, [d, seeded]);
  const toggle = (side: 'home' | 'away', key: string) => setGuess(g => {
    const have = g[side];
    if (have.includes(key)) return { ...g, [side]: have.filter(k => k !== key) };
    return have.length >= size ? g : { ...g, [side]: [...have, key] };
  });
  const save = useMutation({
    mutationFn: () => api(`/fantasy/matches/${encodeURIComponent(id)}/xi-guess`, { method: 'PUT', body: guess }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['fantasy', id, 'probable'] }),
  });
  const [pinned, setPinned] = useState<string[]>([]);
  const [strategy, setStrategy] = useState<'balanced' | 'safe'>('balanced');
  const suggest = useMutation({ mutationFn: () => api<Suggest>(`/fantasy/matches/${encodeURIComponent(id)}/drafts/suggest`, { body: { strategy, pinned } }) });
  const keep = useMutation({
    mutationFn: (s: Suggest) => api(`/fantasy/matches/${encodeURIComponent(id)}/drafts`, { body: { name: 'AI draft', players: s.players, captain: s.captain, viceCaptain: s.viceCaptain, backups: [] } }),
    onSuccess: () => { suggest.reset(); client.invalidateQueries({ queryKey: ['fantasy', id, 'probable'] }); },
  });
  const drop = useMutation({
    mutationFn: (draftId: string) => api(`/fantasy/drafts/${encodeURIComponent(draftId)}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['fantasy', id, 'probable'] }),
  });
  const names = new Map<string, string>();
  for (const s of [d?.sides?.home, d?.sides?.away]) for (const p of s?.players ?? []) names.set(p.key, p.name);
  const photos = new Map<string, string | null | undefined>();
  for (const sd of [d?.sides?.home, d?.sides?.away]) for (const p of sd?.players ?? []) photos.set(p.key, p.photoUrl);
  const people = (keys: string[]) => <Wrap>{keys.map(k => <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><PlayerPhoto url={photos.get(k)} name={nm(k)} size={24} /><Muted>{nm(k)}</Muted></View>)}</Wrap>;
  const nm = (k?: string) => (k ? names.get(k) ?? k.replace(/^(home|away):/, '') : '');
  const sides = (['home', 'away'] as const).map(k => [k, d?.sides?.[k]] as const).filter(([, s]) => s);
  const anyPlayers = sides.some(([, s]) => s!.players.length);
  const locked = !!d?.closed;
  // Predict the XI is free; the AI team suggestions and drafts are part of Fantasy (a plan feature).
  const aiLock = useLockedAction('fantasy');
  // Squads announced: the real-player team builder takes over.
  const squadsOut = !!d && (d.announced || (!!d.closed && !d.sides));

  return (
    <Screen title={tr('Predict the XI')} backTo={`/match/${encodeURIComponent(id)}`}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {squadsOut ? (
        <>
          <Body>{tr('The squads are out. Pick your team from the real players.')}</Body>
          <Button label={tr('BUILD YOUR TEAM')} onPress={() => go(d!.playersUrl ?? `/fantasy/${encodeURIComponent(id)}`)} />
        </>
      ) : d ? (
        <>
          {d.note ? <Muted>{d.note}</Muted> : null}
          <Muted>{tr('Name who you expect to play. Each right name pays')} {d.pointsPerHit ?? 10} {tr('points')}{d.perfectSideBonus ? `, and a whole side right pays ${d.perfectSideBonus} more` : ''}{tr('. Nothing is staked.')}</Muted>
          {d.myGuess?.status === 'scored' ? <Card title={tr('Your guess was scored')} detail={`${d.myGuess.hits ?? 0} right · ${d.myGuess.points ?? 0} points`} /> : null}
          {!anyPlayers ? <Muted>{tr('No likely players yet. They appear once recent squads are known.')}</Muted> : null}
          {sides.map(([k, s]) => s!.players.length ? (
            <Card key={k} title={`${s!.team ?? k} · ${guess[k].length}/${size}`} detail={s!.basedOn ? `Based on ${s!.basedOn} recent squads` : undefined}>
              <View style={{ gap: spacing.s }}>
                {byRole(s!.players).map(([role, list]) => (
                  <View key={role} style={{ width: '100%', gap: 6 }}>
                    <Muted>{role} · {list.length}</Muted>
                    <Wrap>
                      {list.map(p => (
                        <Chip key={p.key} photo={p.photoUrl} photoName={p.name} label={`${p.name}${p.likelihood != null ? ` · ${pct(p.likelihood)}` : ''}`} on={guess[k].includes(p.key)} disabled={locked} onPress={() => toggle(k, p.key)} />
                      ))}
                    </Wrap>
                  </View>
                ))}
              </View>
            </Card>
          ) : null)}
          {anyPlayers && !locked ? <Button label={signedIn ? 'SAVE MY XI' : 'SIGN IN TO SAVE'} busy={save.isPending} onPress={() => (requireSignIn(signedIn) ? save.mutate() : undefined)} /> : null}
          {save.isSuccess ? <Muted>{tr('Saved. You can change it until the squad is announced.')}</Muted> : null}
          <Problem error={save.error} />

          {anyPlayers && signedIn ? (
            <>
              <Heading>{tr('Draft a team early')}</Heading>
              <Muted>{d.ai?.perMatch != null ? `AI suggestions on your plan: ${d.ai.left ?? d.ai.perMatch} left for this match. ` : ''}{tr('Tap players above to pin them, then ask for a team built around them.')}</Muted>
              <Wrap>
                <Chip label={tr('Balanced')} on={strategy === 'balanced'} onPress={() => setStrategy('balanced')} />
                <Chip label={tr('Safe')} on={strategy === 'safe'} onPress={() => setStrategy('safe')} />
              </Wrap>
              <Wrap>
                {[...(d.sides?.home?.players ?? []), ...(d.sides?.away?.players ?? [])].filter(p => pinned.includes(p.key) || guess.home.includes(p.key) || guess.away.includes(p.key)).slice(0, 22).map(p => (
                  <Chip key={p.key} photo={p.photoUrl} photoName={p.name} label={`${pinned.includes(p.key) ? '📌 ' : ''}${p.name}`} on={pinned.includes(p.key)} onPress={() => setPinned(x => (x.includes(p.key) ? x.filter(k => k !== p.key) : [...x, p.key]))} />
                ))}
              </Wrap>
              <Button secondary label={aiLock.locked ? `🔒 ${tr('SUGGEST A TEAM')}` : tr('SUGGEST A TEAM')} busy={suggest.isPending} onPress={aiLock.guard(() => suggest.mutate())} />{aiLock.node}
              <Problem error={suggest.error} />
              {suggest.data ? (
                <Card title={tr('Suggested team')} detail={`Captain ${nm(suggest.data.captain)} · Vice ${nm(suggest.data.viceCaptain)}`}>
                  {people(suggest.data.players)}
                  {(suggest.data.reasons ?? []).slice(0, 4).map((r, i) => <Muted key={i}>{r}</Muted>)}
                  <Button label={tr('KEEP AS A DRAFT')} busy={keep.isPending} onPress={() => keep.mutate(suggest.data!)} />
                  <Problem error={keep.error} />
                </Card>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      {(d?.myDrafts ?? []).length ? <Heading>{tr('My drafts')}</Heading> : null}
      {(d?.myDrafts ?? []).map(x => (
        <Card key={x.draftId} title={x.name ?? 'Draft'} detail={x.status === 'converted' ? 'Now a real team' : x.status === 'review' ? 'Needs a look' : 'Waiting for the squad'}>
          {x.players?.length ? people(x.players) : null}
          {x.status === 'converted' && x.result?.replaced?.length ? <Muted>{tr('Changed:')} {x.result.replaced.map(r => `${r.outName} → ${r.inName}`).join('; ')}</Muted> : null}
          {x.status === 'review' && x.result?.message ? <Muted>{x.result.message}</Muted> : null}
          {x.status === 'converted' || x.status === 'review' ? <Button secondary label={tr('OPEN FANTASY')} onPress={() => go(`/fantasy/${encodeURIComponent(id)}`)} /> : <Button secondary label={tr('DELETE')} busy={drop.isPending} onPress={() => drop.mutate(x.draftId)} />}
        </Card>
      ))}
    </Screen>
  );
}
