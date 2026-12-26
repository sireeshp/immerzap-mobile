/** A hosted match. The server picks every turn and holds it back by your stream delay. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useVideoPlayer } from 'expo-video';
import { Linking, Share } from 'react-native';
import { useState } from 'react';
import { api, ApiError, type Request } from '@/api/http';
import { useChannel } from '@/api/realtime';
import { Body, Button, Card, Chip, go, Heading, leave, Loading, Muted, Problem, useLeaveIfDisabled, Windowed, Wrap } from '@/components/ui';
import { hostScore, languageName, type HostOptions, type HostSession, type Turn } from '@/host/api';
import { confirm } from '@/shop/api';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

function TurnCard({ turn, busy, onAnswer, onListen }: { turn: Turn; busy: boolean; onAnswer: (option: number) => void; onListen: (url: string) => void }) {
  const open = turn.secondsLeft > 0 && turn.yourAnswer === null;
  const clip = turn.moment?.clipUrl ?? turn.moment?.videoUrl;
  const settled = turn.correct !== undefined && turn.correct !== null;
  return (
    <Card title={turn.text} detail={[
      turn.points ? `${turn.points} points` : null,
      open ? `${turn.secondsLeft}s to answer` : null,
      turn.void ? 'No one scores' : settled ? (turn.yourAnswer === turn.correct ? 'You got it' : `Answer: ${turn.options[turn.correct!]}`) : null,
    ].filter(Boolean).join(' · ') || null}>
      {turn.options.length ? (
        <Wrap>{turn.options.map((o, i) => <Chip key={i} label={o} on={turn.yourAnswer === i} disabled={!open || busy} onPress={() => onAnswer(i)} />)}</Wrap>
      ) : null}
      {turn.audioUrl ? <Button secondary label={tr('LISTEN')} onPress={() => onListen(turn.audioUrl!)} /> : null}
      {clip?.startsWith('https://') ? <Button secondary label={tr('WATCH THE CLIP')} onPress={() => Linking.openURL(clip)} /> : null}
      {turn.games?.length ? <Button secondary label={tr('PLAY A QUICK GAME')} onPress={() => go('/shows')} /> : null}
      {turn.products?.map(p => p.productId ? <Button key={p.placementId} secondary label={tr('SEE THE MERCHANDISE')} onPress={() => go(`/shop/${enc(p.productId!)}`)} /> : null)}
    </Card>
  );
}

/** A hosted match. `onEnd` is what to do once it is ended for everyone. */
export function HostPlay({ id, onEnd = leave }: { id: string; onEnd?: () => void }) {
  const client = useQueryClient();
  const path = `/match-host/sessions/${enc(id)}`;
  const key = ['host', id];
  const [voice, setVoice] = useState(false);
  const options = useQuery({ queryKey: ['host-options'], queryFn: () => api<HostOptions>('/match-host/options') });
  const session = useQuery({
    queryKey: [...key, voice],
    queryFn: () => api<HostSession>(`${path}${voice ? '?voice=true' : ''}`),
    // Polled even with the socket up: a delayed stream sees each turn later than the server tells.
    refetchInterval: q => (q.state.data && q.state.data.status !== 'live' ? false : (q.state.data?.refreshSec ?? 5) * 1000),
    placeholderData: previous => previous,
  });
  const s = session.data;
  const refresh = () => client.invalidateQueries({ queryKey: key });
  useChannel(s?.channel, frame => { if (frame.type === 'changed') refresh(); });
  const act = useMutation({ mutationFn: ({ to, ...req }: Request & { to: string }) => api(to, req), onSettled: refresh });
  const player = useVideoPlayer(null);
  const listen = (url: string) => { player.replaceAsync(url).then(() => player.play()).catch(() => undefined); };
  useLeaveIfDisabled(session.error, act.error);

  // Opened from a link or a shared code, not yet a member.
  if (!s && session.error instanceof ApiError && session.error.message === 'Join the session first') {
    return (
      <>
        <Problem error={act.error} />
        <Button label={tr('JOIN THIS SESSION')} busy={act.isPending} onPress={() => act.mutate({ to: `${path}/join`, body: {} })} />
      </>
    );
  }
  if (!s) return session.error ? <Problem error={session.error} /> : <Loading />;
  const prefs = (body: object) => act.mutate({ to: `${path}/me`, method: 'PUT', body });

  return (
    <>
      <Card title={`${s.match.home} ${hostScore(s.match.score)} ${s.match.away}`}
        detail={[s.match.finished ? 'Full time' : s.match.clock, s.match.simulated && 'Simulated match', s.status === 'ended' && 'Session ended'].filter(Boolean).join(' · ')} />
      <Button secondary label={`INVITE FRIENDS · CODE ${s.code}`} onPress={() => Share.share({ message: `Join my match on Immerzap. Code: ${s.code}` })} />
      {s.watchCode ? <Button secondary label={tr('WATCH TOGETHER')} onPress={() => go(`/watch/${enc(s.watchCode!)}`)} /> : null}
      <Problem error={session.error ?? act.error} />

      <Windowed items={[...s.turns].reverse()} step={15} noun="turns" render={t => (
        <TurnCard key={t.seq} turn={t} busy={act.isPending} onListen={listen}
          onAnswer={option => act.mutate({ to: `${path}/turns/${t.seq}/answer`, body: { option } })} />
      )} />
      {!s.turns.length ? <Muted>{tr('The host will speak up shortly.')}</Muted> : null}

      <Heading>{tr('Standings')}</Heading>
      <Windowed items={s.standings} noun="players" render={p => <Body key={p.userId}>{`${p.rank}. ${p.name} · ${p.points}`}</Body>} />
      {s.you.fantasy ? <Muted>{`Your fantasy team${s.you.fantasy.name ? ` ${s.you.fantasy.name}` : ''}: ${s.you.fantasy.points} points`}</Muted> : null}

      <Heading>{tr('Your stream is behind by')}</Heading>
      <Wrap>
        {[0, 10, 20, 30, 45, 60].filter(n => n <= (options.data?.maxDelaySeconds ?? 30)).map(n => (
          <Chip key={n} label={n ? `${n}s` : 'Not behind'} on={s.you.delaySeconds === n} onPress={() => prefs({ delaySeconds: n })} />
        ))}
      </Wrap>
      <Heading>{tr('Language')}</Heading>
      <Wrap>{options.data?.languages.map(l => <Chip key={l} label={languageName(l)} on={s.you.language === l} onPress={() => prefs({ language: l })} />)}</Wrap>
      {options.data?.voice ? <Chip label={tr('Spoken host')} on={voice} onPress={() => setVoice(!voice)} /> : null}
      {s.you.isHost && s.status === 'live' ? (
        <Button secondary label={tr('END FOR EVERYONE')} busy={act.isPending}
          onPress={() => confirm('End this session?', 'It stops for everyone.', () => act.mutate({ to: path, method: 'DELETE' }, { onSuccess: onEnd }))} />
      ) : null}
    </>
  );
}
