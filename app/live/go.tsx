/** Go live from the camera, the screen (with its sound) or OBS. The server says who may. */
import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
import { Body, Button, Chip, Field, Heading, Muted, Problem, requireSignIn, Screen, SignedIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { goLive, useCanGoLive, type LiveSource } from '@/live/api';
import { LiveCall, type Call } from '@/social/LiveCall';
import { api } from '@/api/http';
import { tr } from '@/i18n/tr';

function Form() {
  const { signedIn } = useSession();
  const { sport: sport0, game: game0, matchId } = useLocalSearchParams<{ sport?: string; game?: string; matchId?: string }>();
  const can = useCanGoLive();
  const [title, setTitle] = useState('');
  const [source, setSource] = useState<LiveSource>('camera');
  const [game, setGame] = useState(game0 ?? '');
  const [rights, setRights] = useState(false);
  const [priv, setPriv] = useState(false);
  const [call, setCall] = useState<Call | null>(null);
  const [live, setLive] = useState<{ id: string; obs?: { rtmpUrl?: string; streamKey?: string } } | null>(null);
  const start = useMutation({
    mutationFn: () => goLive({ title: title.trim(), sport: sport0, game: game.trim().toLowerCase() || undefined, matchId, source, visibility: priv ? 'private' : 'public', rightsConfirmed: rights }),
    onSuccess: r => { setLive({ id: r.id, obs: 'obs' in r ? r.obs : undefined }); if ('call' in r && r.call) setCall(r.call); },
  });
  const end = useMutation({ mutationFn: () => api(`/live/streams/${encodeURIComponent(live!.id)}/end`, { method: 'POST' }), onSuccess: () => { setCall(null); setLive(null); } });
  const denied = can.data && (can.data.eligible === false || can.data.allowed === false);
  return (
    <>
      {denied ? <Muted>{can.data?.message ?? can.data?.reason ?? tr('Going live is not open to this account yet.')}</Muted> : null}
      <Field label={tr('Title')} value={title} onChangeText={setTitle} maxLength={80} />
      <Heading>{tr('What to share')}</Heading>
      <Wrap>
        <Chip label={tr('Camera')} on={source === 'camera'} onPress={() => setSource('camera')} />
        {/* A phone browser view cannot capture the screen; the website can. */}
        {Platform.OS === 'web' ? <Chip label={tr('Share screen')} on={source === 'screen'} onPress={() => setSource('screen')} /> : null}
        <Chip label="OBS" on={source === 'obs'} onPress={() => setSource('obs')} />
      </Wrap>
      <Field label={tr('Game (optional), such as valorant or cs2')} value={game} onChangeText={setGame} autoCapitalize="none" maxLength={30} />
      <Wrap><Chip label={tr('Only people with the link')} on={priv} onPress={() => setPriv(v => !v)} /></Wrap>
      {matchId ? <Chip label={tr('The video and audio are mine')} on={rights} onPress={() => setRights(v => !v)} /> : null}
      <Button label={tr('GO LIVE')} busy={start.isPending} disabled={!title.trim() || (!!matchId && !rights) || !!denied}
        onPress={() => requireSignIn(signedIn) && start.mutate()} />
      <Problem error={start.error ?? end.error} />
      {live?.obs ? (
        <>
          <Heading>{tr('Put these in OBS')}</Heading>
          <Body>{tr('Server')}: {live.obs.rtmpUrl}</Body>
          <Body>{tr('Stream key')}: {live.obs.streamKey}</Body>
        </>
      ) : null}
      {live ? <Button secondary label={tr('END STREAM')} busy={end.isPending} onPress={() => end.mutate()} /> : null}
      <LiveCall call={call} onClose={() => setCall(null)} />
    </>
  );
}

export default function GoLive() {
  return <Screen title={tr('Go live')} wide={720}><SignedIn why={tr('Sign in to go live.')}><Form /></SignedIn></Screen>;
}
