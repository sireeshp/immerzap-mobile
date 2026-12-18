/** Provably fair: the seed's fingerprint is shown before play, the seed after changing it. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text } from 'react-native';
import { api } from '@/api/http';
import { Button, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { colors } from '@/theme/tokens';

interface Fair { serverSeedHash: string; clientSeed: string; nextNonce?: number }

const Seed = ({ label, value }: { label: string; value: string | number }) => (
  <>
    <Heading>{label}</Heading>
    <Text selectable style={{ color: colors.text }}>{value}</Text>
  </>
);

function Fairness() {
  const client = useQueryClient();
  const [seed, setSeed] = useState('');
  const fair = useQuery({ queryKey: ['casino', 'fair'], queryFn: () => api<Fair>('/casino/fair'), gcTime: 0 });
  const rotate = useMutation({
    mutationFn: () => api<Fair & { revealedServerSeed: string }>('/casino/fair/rotate', { body: { clientSeed: seed.trim() || null } }),
    onSuccess: () => { setSeed(''); client.invalidateQueries({ queryKey: ['casino', 'fair'] }); },
  });
  useLeaveIfDisabled(fair.error, rotate.error);

  return (
    <>
      <Muted>Every result comes from a secret server seed, your seed and a round number. The server shows the secret seed's fingerprint before you play, and the seed itself when you change it, so past rounds can be checked.</Muted>
      {fair.isLoading ? <Loading /> : null}
      {fair.data ? (
        <>
          <Seed label="Server seed fingerprint (SHA-256)" value={fair.data.serverSeedHash} />
          <Seed label="Your seed" value={fair.data.clientSeed} />
          {fair.data.nextNonce != null ? <Seed label="Next round number" value={fair.data.nextNonce} /> : null}
        </>
      ) : null}
      {rotate.data ? <Seed label="Previous server seed, now revealed" value={rotate.data.revealedServerSeed} /> : null}
      <Field label="Your new seed (optional)" value={seed} onChangeText={setSeed} maxLength={64} autoCapitalize="none" />
      <Problem error={fair.error ?? rotate.error} />
      <Button secondary label="CHANGE SEEDS" busy={rotate.isPending} onPress={() => rotate.mutate()} />
    </>
  );
}

export default function FairScreen() {
  return (
    <Screen title="Fair play">
      <SignedIn why="Sign in to see your seeds."><Fairness /></SignedIn>
    </Screen>
  );
}
