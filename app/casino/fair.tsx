/** Provably fair: the seed's fingerprint is shown before play, the seed after changing it. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { api } from '@/api/http';
import { useCasinoGames } from './index';
import { Button, Chip, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Body, Wrap } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Fair { serverSeedHash: string; clientSeed: string; nextNonce?: number }

function Seed({ label, value }: { label: string; value: string | number }) {
  // Which value was copied, so a changed one offers itself again.
  const [copied, setCopied] = useState<string>();
  const text = String(value);
  return (
    <>
      <Heading>{label}</Heading>
      <Text selectable style={{ color: colors.text }}>{value}</Text>
      <Wrap>
        <Chip label={copied === text ? 'Copied' : `Copy ${label.toLowerCase()}`} on={copied === text}
          onPress={() => { Clipboard.setStringAsync(text).then(() => setCopied(text)).catch(() => undefined); }} />
      </Wrap>
    </>
  );
}

/** A fingerprint is the SHA-256 of its seed. */
const matches = async (seed: string, hash: string) =>
  (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, seed.trim())) === hash.trim().toLowerCase();

/** Works a past round out again from its seeds, on the server's own rules. */
function Recompute({ serverSeed }: { serverSeed: string }) {
  const games = useCasinoGames();
  const [gameId, setGameId] = useState('');
  const [clientSeed, setClientSeed] = useState('');
  const [nonce, setNonce] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const game = games.data?.items.find(g => g.gameId === gameId);
  const names = Object.keys(game?.params ?? {});
  const run = useMutation({
    mutationFn: () => api<{ serverSeedHash: string; outcome: unknown; dealOnly: boolean }>('/casino/fair/verify', {
      body: {
        gameId, serverSeed: serverSeed.trim(), clientSeed: clientSeed.trim(), nonce: Number(nonce),
        params: Object.fromEntries(names.map(n => [n, asValue(picked[n] ?? '')]).filter(([, v]) => v !== '')),
      },
    }),
  });
  const change = (set: (v: string) => void) => (v: string) => { set(v); run.reset(); };
  if (!games.data?.items.length) return null;
  return (
    <>
      <Heading>{tr('Work a round out again')}</Heading>
      <Muted>{tr('Uses the revealed server seed above. Take your seed and the round number from My rounds.')}</Muted>
      <Wrap>{games.data.items.map(g => <Chip key={g.gameId} label={g.name} on={g.gameId === gameId} onPress={() => { setGameId(g.gameId); setPicked({}); run.reset(); }} />)}</Wrap>
      <Field label={tr('Your seed for that round')} value={clientSeed} onChangeText={change(setClientSeed)} autoCapitalize="none" autoCorrect={false} />
      <Field label={tr('Round number')} value={nonce} onChangeText={change(setNonce)} keyboardType="number-pad" />
      {names.map(n => <Field key={n} label={`${n} (${game!.params[n]})`} value={picked[n] ?? ''} onChangeText={v => { setPicked(old => ({ ...old, [n]: v })); run.reset(); }} autoCapitalize="none" autoCorrect={false} />)}
      <Problem error={run.error} />
      <Button secondary label={tr('WORK IT OUT')} busy={run.isPending} disabled={!game || !serverSeed.trim() || !clientSeed.trim() || !/^\d+$/.test(nonce)} onPress={() => run.mutate()} />
      {run.data ? (
        <>
          <Seed label={run.data.dealOnly ? 'The deal' : 'Result'} value={JSON.stringify(run.data.outcome)} />
          <Seed label={tr('Fingerprint of that seed')} value={run.data.serverSeedHash} />
        </>
      ) : null}
    </>
  );
}

/** Numbers and lists are typed as JSON; anything else is text. */
function asValue(text: string): unknown {
  const value = text.trim();
  try { return JSON.parse(value); } catch { return value; }
}

function Fairness() {
  const client = useQueryClient();
  const [seed, setSeed] = useState('');
  const fair = useQuery({ queryKey: ['casino', 'fair'], queryFn: () => api<Fair>('/casino/fair'), gcTime: 0 });
  const rotate = useMutation({
    mutationFn: () => api<Fair & { revealedServerSeed: string }>('/casino/fair/rotate', { body: { clientSeed: seed.trim() || null } }),
    onSuccess: async r => {
      setSeed('');
      // The seed now shown must be the one whose fingerprint was on screen before.
      const before = fair.data?.serverSeedHash;
      setChecked(before ? (await matches(r.revealedServerSeed, before)) : undefined);
      client.invalidateQueries({ queryKey: ['casino', 'fair'] });
    },
  });
  useLeaveIfDisabled(fair.error, rotate.error);
  const [checked, setChecked] = useState<boolean>();
  const [revealed, setRevealed] = useState('');
  const [fingerprint, setFingerprint] = useState('');
  const check = useMutation({ mutationFn: () => matches(revealed, fingerprint) });

  return (
    <>
      <Muted>{tr('Every result comes from a secret server seed, your seed and a round number. The server shows the secret seed\'s fingerprint before you play, and the seed itself when you change it, so past rounds can be checked.')}</Muted>
      {fair.isLoading ? <Loading /> : null}
      {fair.data ? (
        <>
          <Seed label={tr('Server seed fingerprint (SHA-256)')} value={fair.data.serverSeedHash} />
          <Seed label={tr('Your seed')} value={fair.data.clientSeed} />
          {fair.data.nextNonce != null ? <Seed label={tr('Next round number')} value={fair.data.nextNonce} /> : null}
        </>
      ) : null}
      {rotate.data ? <Seed label={tr('Previous server seed, now revealed')} value={rotate.data.revealedServerSeed} /> : null}
      <Field label={tr('Your new seed (optional)')} value={seed} onChangeText={setSeed} maxLength={64} autoCapitalize="none" />
      <Problem error={fair.error ?? rotate.error} />
      <Button secondary label={tr('CHANGE SEEDS')} busy={rotate.isPending} onPress={() => rotate.mutate()} />
      {checked !== undefined ? <Body>{checked ? 'Checked: it matches the fingerprint you were shown before.' : 'It does not match the fingerprint shown before. Please report this to support.'}</Body> : null}

      <Heading>{tr('Check any seed')}</Heading>
      <Field label={tr('Revealed server seed')} value={revealed} onChangeText={v => { setRevealed(v); check.reset(); }} autoCapitalize="none" autoCorrect={false} />
      <Field label={tr('Fingerprint it was shown with')} value={fingerprint} onChangeText={v => { setFingerprint(v); check.reset(); }} autoCapitalize="none" autoCorrect={false} />
      <Button secondary label={tr('CHECK')} disabled={!revealed.trim() || !fingerprint.trim()} busy={check.isPending} onPress={() => check.mutate()} />
      {check.data !== undefined ? <Body>{check.data ? 'They match.' : 'They do not match.'}</Body> : null}

      <Recompute serverSeed={revealed || rotate.data?.revealedServerSeed || ''} />
    </>
  );
}

export default function FairScreen() {
  return (
    <Screen title={tr('Fair play')}>
      <SignedIn why={tr('Sign in to see your seeds.')}><Fairness /></SignedIn>
    </Screen>
  );
}
