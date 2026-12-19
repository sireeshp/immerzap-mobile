/** One collectable. Owners can list it, unlist it or send it; nobody pays for one here. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, type Request } from '@/api/http';
import { Body, Button, Field, Heading, leave, Loading, money, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { confirm } from '@/shop/api';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useSession } from '@/state/session';
import type { Nft } from '.';

export default function CollectableScreen() {
  const raw = useLocalSearchParams<{ id: string }>().id;
  const id = encodeURIComponent(raw);
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [price, setPrice] = useState('');
  const [to, setTo] = useState<Person>();
  const item = useQuery({ queryKey: ['nft', raw], queryFn: () => api<Nft>(`/nft/${id}`) });
  const holdings = useQuery({ queryKey: ['nft-holdings'], queryFn: () => api<{ items: Nft[] }>('/nft/holdings/me'), enabled: signedIn });
  const act = useMutation({
    mutationFn: ({ path, ...req }: Request & { path: string }) => api(path, req),
    onSuccess: () => client.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('nft') }),
  });
  useLeaveIfDisabled(item.error);
  const n = item.data;
  const owned = !!holdings.data?.items.some(h => h.id === raw);
  const listed = n?.status === 'listed';
  const minor = Math.round(Number(price.replace(',', '.')) * 100);

  return (
    <Screen title={n?.title || 'Collectable'}>
      {item.isLoading ? <Loading /> : null}
      <Problem error={item.error ?? act.error} />
      {n ? (
        <>
          {n.image_url ? <Image source={n.image_url} style={{ height: 320 }} contentFit="contain" /> : null}
          {listed && n.price_minor ? <Body>{`Listed at ${money(n.price_minor, n.currency)}`}</Body> : null}
          {!owned ? <Muted>Not sold in the app yet.</Muted> : listed ? (
            <Button secondary label="REMOVE LISTING" busy={act.isPending} onPress={() => act.mutate({ path: `/nft/listings/${id}`, method: 'DELETE' })} />
          ) : (
            <>
              <Heading>Sell</Heading>
              <Field label="Price (USD)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
              <Button label="LIST FOR SALE" disabled={!(minor > 0)} busy={act.isPending} onPress={() => act.mutate({ path: `/nft/${id}/list`, body: { price_minor_units: minor, currency: 'USD' } })} />
              <Heading>Send</Heading>
              <PeoplePicker label="Who is it for?" picked={to ? [to.userId] : []} onPick={p => setTo(to?.userId === p.userId ? undefined : p)} />
              <Button
                secondary label={to ? `SEND TO ${personName(to).toUpperCase()}` : 'SEND'} disabled={!to} busy={act.isPending}
                onPress={() => to && confirm('Send this collectable?', `It goes to ${personName(to)}${to.handle ? ` (@${to.handle})` : ''} and you cannot take it back.`, () =>
                  act.mutate({ path: `/nft/${id}/transfer`, body: { to_address: to.userId } }, { onSuccess: leave }))}
              />
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}
