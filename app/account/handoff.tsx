/** Carry on here with what was open in the headset, using the code it shows. */
import { useMutation } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api/http';
import type { HandoffState } from '@/components/Handoff';
import { Button, Field, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

function Claim() {
  const [code, setCode] = useState('');
  const claim = useMutation({
    mutationFn: async () => {
      const { state } = await api<{ state: HandoffState }>(`/me/handoff/${enc(code.trim())}/claim`, { body: {} });
      if (state.roomId) {
        // The same account joining keeps the seat and score.
        await api(`/game-shows/rooms/${enc(state.roomId)}/join`, { body: {} });
        router.replace(`/shows/room/${enc(state.roomId)}` as Href);
      } else {
        // The server finds the item by its own id; the shelf only helps.
        const at = Math.floor(state.positionSeconds ?? 0);
        router.replace(`/detail/${enc(state.screenState?.moduleId || '_')}/${enc(state.contentId!)}${at ? `?resume=${at}` : ''}` as Href);
      }
    },
  });
  return (
    <>
      <Muted>{tr('In the headset, choose to continue on your phone, then type the code exactly as it shows.')}</Muted>
      <Field label={tr('Headset code')} value={code} onChangeText={t => { setCode(t); claim.reset(); }} autoCapitalize="none" autoCorrect={false} />
      <Problem error={claim.error} />
      <Button label={tr('CONTINUE HERE')} busy={claim.isPending} disabled={!code.trim()} onPress={() => claim.mutate()} />
    </>
  );
}

export default function HandoffScreen() {
  return (
    <Screen title={tr('Continue from headset')}>
      <SignedIn why={tr('Sign in with the same account as your headset.')}><Claim /></SignedIn>
    </Screen>
  );
}
