/** Describe your own merchandise and get a preview. Ordering it waits for card payment. */
import { useMutation } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Field, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { tr } from '@/i18n/tr';

interface Proposal { proposalId: string; products: { info: { title: string; description?: string; thumbnailUrl: string } }[] }

function Designer() {
  const [text, setText] = useState('');
  const make = useMutation({
    mutationFn: (previous?: string) => api<Proposal>(`/merch/custom/${previous ? 'refine' : 'propose'}`, {
      body: previous ? { proposal_id: previous, feedback: text.trim() } : { prompt: text.trim() },
    }),
    onSuccess: () => setText(''),
  });
  useLeaveIfDisabled(make.error);
  const info = make.data?.products[0]?.info;

  return (
    <>
      {info ? (
        <>
          <Image source={info.thumbnailUrl} style={{ height: 320 }} contentFit="contain" />
          <Body>{info.title}</Body>
          <Muted>{info.description}</Muted>
          <Muted>{tr('Ordering your design isn’t available in the app yet.')}</Muted>
        </>
      ) : null}
      <Field label={info ? 'What should change?' : 'What would you like?'} value={text} onChangeText={setText} multiline placeholder={info ? 'Make it more red' : 'A black team shirt with a lightning bolt'} />
      <Problem error={make.error} />
      <Button label={info ? 'UPDATE PREVIEW' : 'MAKE A PREVIEW'} disabled={!text.trim()} busy={make.isPending} onPress={() => make.mutate(make.data?.proposalId)} />
    </>
  );
}

export default function DesignScreen() {
  return (
    <Screen title={tr('Design your own')}>
      <SignedIn why={tr('Sign in to design your own merchandise.')}><Designer /></SignedIn>
    </Screen>
  );
}
