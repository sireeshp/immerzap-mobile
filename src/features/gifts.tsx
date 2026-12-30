/** Gifts: animated effects and Points gifts for people you cheer for, passes and plan time for friends, and what you have been sent. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useSession } from '@/state/session';
import { requireSignIn } from '@/components/ui';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Gift { id: string; name: string; points: number; credits?: number; currency: 'points' | 'credits'; price: number }
interface Offers { effects: Gift[]; passes: { productId: string; title: string; credits: number }[]; plans: { planId: string; name: string; days: number; credits: number }[]; note?: string }
interface Received { points: number; gifts: number; supporters: number; credits?: number; items?: { sender?: string | { displayName?: string | null }; senderName?: string; points?: number; credits?: number; message?: string; at?: string }[] }
const price = (g: { currency: string; price: number }) => `${g.price.toLocaleString()} ${g.currency === 'credits' ? tr('Credits') : tr('points')}`;

export default function Gifts(_: FeatureProps) {
  const { signedIn } = useSession();
  const cat = useQuery({ queryKey: ['gifts'], queryFn: () => api<{ items: Gift[]; note?: string }>('/gifts') });
  const offers = useQuery({ queryKey: ['gifts', 'offers'], queryFn: () => api<Offers>('/gifts/offers') });
  const got = useQuery({ queryKey: ['gifts', 'received'], queryFn: () => api<Received>('/gifts/me/received'), enabled: signedIn });
  const [to, setTo] = useState<Person>();
  const [gift, setGift] = useState<string>();
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState<string>();
  const send = useMutation({
    mutationFn: (v: { path: string; body: Record<string, unknown> }) => api(`/gifts/${v.path}`, { body: { to: to!.userId, message, ...v.body } }),
    onSuccess: () => { setSent(`${tr('Sent to')} ${personName(to!)}`); setMessage(''); },
  });
  const go1 = (path: string, body: Record<string, unknown>) => { setSent(undefined); if (requireSignIn(signedIn) && to) send.mutate({ path, body }); };
  const chosen = cat.data?.items.find(g => g.id === gift);
  return (
    <>
      <Body>{tr('Send a gift to show love. Points gifts cost Play Points; animated effects, passes and plan time cost Credits. Gifts have no cash value.')}</Body>
      <Card title={tr('Gifts you have received')}>
        {(got.data?.items ?? []).slice(0, 10).map((g, i) => <Muted key={i}>{`${typeof g.sender === 'string' ? g.sender : g.sender?.displayName ?? g.senderName ?? tr('A fan')}: ${[g.points ? `${g.points} ${tr('points')}` : '', g.credits ? `${g.credits} ${tr('Credits')}` : ''].filter(Boolean).join(' + ') || tr('a gift')}${g.message ? ` \u201C${g.message}\u201D` : ''}`}</Muted>)}
        {got.data ? <Muted>{got.data.gifts ? `${got.data.gifts} ${tr('gifts')} · ${got.data.supporters} ${tr('supporters')} · ${got.data.points.toLocaleString()} ${tr('points')}${got.data.credits ? ` · ${got.data.credits.toLocaleString()} ${tr('Credits')}` : ''}` : tr('Nothing yet. Gifts sent to you show here.')}</Muted> : signedIn ? <Loading /> : <Muted>{tr('Sign in to see your gifts.')}</Muted>}
      </Card>
      <Heading>{tr('Send to a person')}</Heading>
      <PeoplePicker label={tr('Find them')} picked={to ? [to.userId] : []} onPick={p => { setTo(to?.userId === p.userId ? undefined : p); setSent(undefined); }} />
      {to ? <Muted>{`${tr('Gift to')} ${personName(to)}`}</Muted> : <Muted>{tr('Search for the person first.')}</Muted>}
      <Field label={tr('Message (optional)')} value={message} onChangeText={setMessage} maxLength={100} />
      <Heading>{tr('Effects and Points gifts')}</Heading>
      {cat.isLoading ? <Loading /> : null}
      <Wrap>{(cat.data?.items ?? []).map(g => <Chip key={g.id} label={`${g.name} · ${price(g)}`} on={gift === g.id} onPress={() => setGift(gift === g.id ? undefined : g.id)} />)}</Wrap>
      <Button label={chosen ? `${tr('SEND')} ${chosen.name}` : tr('PICK A GIFT')} disabled={!to || !chosen} busy={send.isPending} onPress={() => go1('to-user', { giftId: gift })} />
      {offers.data?.passes.length ? <Heading>{tr('Season passes (Credits)')}</Heading> : null}
      {(offers.data?.passes ?? []).map(p => (
        <Card key={p.productId} title={p.title} detail={`${p.credits.toLocaleString()} ${tr('Credits')}`}>
          <Button secondary label={tr('GIFT THIS PASS')} disabled={!to} busy={send.isPending} onPress={() => go1('pass', { productId: p.productId })} />
        </Card>
      ))}
      {offers.data?.plans.length ? <Heading>{tr('Plan time (Credits)')}</Heading> : null}
      {(offers.data?.plans ?? []).map(p => (
        <Card key={p.planId} title={`${p.name} · ${p.days} ${tr('days')}`} detail={`${p.credits.toLocaleString()} ${tr('Credits')}`}>
          <Button secondary label={tr('GIFT THIS PLAN')} disabled={!to} busy={send.isPending} onPress={() => go1('plan', { planId: p.planId, days: p.days })} />
        </Card>
      ))}
      <Problem error={cat.error ?? offers.error ?? send.error} />
      {sent && send.isSuccess ? <Body>{`\u2713 ${sent}`}</Body> : null}
      <Muted>{offers.data?.note ?? tr('A gift is a digital perk inside the app. It has no cash value and cannot be cashed out.')}</Muted>
      <Muted>{tr('To cheer a streamer or a room host, send a gift from inside their live stream or room.')}</Muted>
      <Button secondary label={tr('FIND A LIVE STREAM')} onPress={() => go('/live/now')} />
      <Button secondary label={tr('GET CREDITS')} onPress={() => go('/account/plans')} />
    </>
  );
}
