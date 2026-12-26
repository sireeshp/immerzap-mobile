/** One paid-entry game: what it costs, the questions, and your entry. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessNotice, useAccess } from '@/api/access';
import { api, ApiError } from '@/api/http';
import { Body, Button, go, Loading, money, Muted, Problem, requireSignIn, Screen } from '@/components/ui';
import { Questions, typedAnswers, type Question } from '@/play/Questions';
import { useSession } from '@/state/session';
import { enc } from '@/social/api';
import { type PaidGame, useMyPaidGames } from '.';
import { tr } from '@/i18n/tr';

export default function PaidGameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const client = useQueryClient();
  const access = useAccess().paid_games;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const game = useQuery({ queryKey: ['paid-games', id], queryFn: () => api<PaidGame>(`/paid-games/${enc(id)}`), refetchInterval: 15_000 });
  const mine = useMyPaidGames().data?.items.find(g => g.gameId === id);
  const g = game.data ?? mine;
  const value = (q: Question) => answers[q.id] ?? String(mine?.myAnswers?.[q.id] ?? '');
  const enter = useMutation({
    mutationFn: () => api(`/paid-games/${enc(id)}/enter`, { body: { answers: typedAnswers(g!.questions, value) } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['paid-games'] }),
  });

  const entering = !!g && !mine && g.status === 'open' && Date.parse(g.closesAt) > Date.now() && !!access?.show;
  // Guests are sent to sign in when they press the button.
  const blocked = !access?.allowed && access?.needs !== 'sign_in';

  return (
    <Screen title={g?.title ?? 'Paid game'}>
      {!g && game.isLoading ? <Loading /> : null}
      {!g ? <Problem error={game.error} /> : null}
      {g ? (
        <>
          <Body>{`Entry ${money(g.entryFeeMinorUnits, g.currency)} from your wallet`}</Body>
          <Muted>{`Prize ${money(g.prizeMinorUnits, g.currency)} · service fee ${g.platformFeePercent}% · ${g.players}${g.maxPlayers ? ` of ${g.maxPlayers}` : ''} playing · needs ${g.minPlayers}\nCloses ${new Date(g.closesAt).toLocaleString()}`}</Muted>
          <AccessNotice feature="paid_games" />
          {mine ? (
            <Body>{mine.refunded ? 'Your entry was refunded.' : mine.wonMinorUnits ? `You won ${money(mine.wonMinorUnits, mine.currency)}.` : `You are in this game. ${mine.score ?? 0} points.`}</Body>
          ) : null}
          {entering ? (
            <>
              <Questions questions={g.questions} value={value} onChange={(q, v) => setAnswers(a => ({ ...a, [q]: v }))} />
              <Problem error={enter.error} />
              {enter.error instanceof ApiError && enter.error.status === 402 ? <Button secondary label={tr('OPEN WALLET')} onPress={() => go('/people/wallet')} /> : null}
              <Button
                label={`ENTER FOR ${money(g.entryFeeMinorUnits, g.currency)}`} busy={enter.isPending}
                disabled={blocked || g.questions.some(q => value(q) === '')}
                onPress={() => requireSignIn(signedIn) && enter.mutate()}
              />
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
