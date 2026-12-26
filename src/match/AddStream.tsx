/** Bring your own stream to a match: pick Twitch or YouTube, paste the channel or video, confirm it is yours. Opens in a dialog over the match. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useContext, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { SheetContext, useRouteParams } from '@/components/sheetContext';
import { Body, Button, Chip, Field, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

function Form({ matchId }: { matchId: string }) {
  const sheet = useContext(SheetContext);
  const client = useQueryClient();
  const [v, setV] = useState({ platform: 'twitch', ref: '', title: '', mine: false });
  const send = useMutation({
    mutationFn: () => api(`/sports/matches/${encodeURIComponent(matchId)}/streams`, { body: { platform: v.platform, ref: v.ref.trim(), title: v.title.trim() || undefined, rightsConfirmed: v.mine } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['match', matchId] }); },
  });
  if (send.isSuccess) {
    return (
      <View style={{ gap: spacing.m }}>
        <Body>{tr('Thanks. Your stream is added. If you are not yet approved it waits for a quick review, then it shows in the match\'s stream list.')}</Body>
        <Button label={tr('DONE')} onPress={() => sheet?.close()} />
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.m }}>
      <Muted>{tr('Commentary and watch-alongs are fine. Do not rebroadcast a match feed you do not own.')}</Muted>
      <Wrap>{(['twitch', 'youtube'] as const).map(p => <Chip key={p} label={p === 'twitch' ? 'Twitch' : 'YouTube'} on={v.platform === p} onPress={() => setV(s => ({ ...s, platform: p }))} />)}</Wrap>
      <Field label={v.platform === 'twitch' ? 'Twitch channel' : 'YouTube video or channel'} value={v.ref} onChangeText={ref => setV(s => ({ ...s, ref }))} autoCapitalize="none" />
      <Field label={tr('Title (optional)')} value={v.title} onChangeText={title => setV(s => ({ ...s, title }))} maxLength={80} />
      <Chip label={tr('This stream is mine to share')} on={v.mine} onPress={() => setV(s => ({ ...s, mine: !s.mine }))} />
      <Button label={tr('ADD STREAM')} busy={send.isPending} disabled={!v.ref.trim() || !v.mine} onPress={() => send.mutate()} />
      <Problem error={send.error} />
    </View>
  );
}

export default function AddStream() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  return (
    <Screen title={tr('Bring your stream')}>
      <SignedIn why={tr('Sign in to add your own stream.')}><Form matchId={matchId!} /></SignedIn>
    </Screen>
  );
}
