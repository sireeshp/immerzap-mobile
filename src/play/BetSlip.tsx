/** The selections picked so far, with stake and place button. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { useNeedsCheck } from '@/api/access';
import { api, ApiError } from '@/api/http';
import { Body, Button, Card, Field, Heading, money, Muted, Problem, requireSignIn, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { rememberFollowing } from './follow';
import { clearSlip, removeLeg, reprice, useSlip, type Account, type Bet } from './betting';

export function BetSlip({ simulated }: { simulated?: boolean }) {
  const legs = useSlip();
  const client = useQueryClient();
  const { signedIn, user } = useSession();
  const [stake, setStake] = useState('');
  const unchecked = useNeedsCheck('betting');
  // A retry of the same bet reuses its key, so it cannot be placed twice.
  const key = useRef({ of: '', id: '' });
  const units = Math.round(Number(stake) * 100);
  const limits = useQuery({ queryKey: ['betting', 'account'], queryFn: () => api<Account>('/betting/account'), enabled: signedIn }).data;
  const tooFew = units < (limits?.minStake ?? 1);
  const tooMany = !!limits?.maxStake && units > limits.maxStake;
  const tooLong = !!limits?.maxSelections && legs.length > limits.maxSelections;

  const place = useMutation({
    mutationFn: () => {
      const of = `${units}:${legs.map(l => l.selectionId).join()}`;
      if (key.current.of !== of) key.current = { of, id: Crypto.randomUUID() };
      return api<Bet>('/betting/bets', {
        body: { selections: legs.map(l => ({ selectionId: l.selectionId, odds: l.odds })), stakeMinorUnits: units, idempotencyKey: key.current.id },
      });
    },
    onSuccess: () => {
      rememberFollowing(user?.userId, [...new Set(legs.map(l => l.matchId))]);
      key.current = { of: '', id: '' };
      clearSlip();
      setStake('');
      client.invalidateQueries({ queryKey: ['betting'] });
    },
    onError: e => {
      const changed = e instanceof ApiError ? (e.detail as { newOdds?: { selectionId: string; odds: number }[] })?.newOdds : undefined;
      if (changed) reprice(changed);
    },
  });
  useLeaveIfDisabled(place.error);

  if (!legs.length) {
    return place.data ? <Muted>Bet placed. Potential return {money(place.data.potentialReturnMinorUnits, place.data.currency)}.</Muted> : null;
  }
  return (
    <>
      <Heading>Bet slip{simulated ? ' (play chips)' : ''}</Heading>
      {legs.map(l => (
        <Card key={l.selectionId} title={`${l.label} @ ${l.odds.toFixed(2)}`} detail={`${l.match} · ${l.market}\nTap to remove`} onPress={() => removeLeg(l.selectionId)} />
      ))}
      <Body>Combined odds {legs.reduce((o, l) => o * l.odds, 1).toFixed(2)}</Body>
      <Field label="Stake" value={stake} onChangeText={setStake} keyboardType="decimal-pad" />
      {limits?.minStake && limits.maxStake ? <Muted>Stake {money(limits.minStake, '')} to {money(limits.maxStake, '')}.</Muted> : null}
      {tooLong ? <Muted>At most {limits!.maxSelections} selections in one bet.</Muted> : null}
      <Problem error={place.error} />
      <Button label="PLACE BET" busy={place.isPending} disabled={!(units > 0) || tooFew || tooMany || tooLong || unchecked} onPress={() => requireSignIn(signedIn) && place.mutate()} />
    </>
  );
}
