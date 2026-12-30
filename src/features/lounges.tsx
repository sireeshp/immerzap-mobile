/** Sponsor lounges: branded spaces that open for a match. Step inside, claim the drops the sponsor offers, and visit their page. Free to enter. */
import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Empty, Heading, Loading, Muted, Problem, requireSignIn } from '@/components/ui';
import { enc, useAct, when } from '@/social/api';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface LoungeCard { contentId: string; info: { title: string; subtitle?: string; tagline?: string | null; thumbnailUrl?: string | null; sponsor?: string | null } }
interface Drop { dropId: string; title: string; imageUrl?: string | null; endsAt?: string; claimed: boolean }
interface Entered { sessionId: string; heartbeatSeconds: number; lounge: { sponsor?: string | null; brand?: { tagline?: string }; cta: { url: string; label: string }; drops: Drop[] } }
interface Claim { coupon?: { code?: string; [k: string]: unknown } | string | null; firstClaim?: boolean }

function Inside({ id, title, entered, leave }: { id: string; title: string; entered: Entered; leave: () => void }) {
  const act = useAct();
  const [claimed, setClaimed] = useState<Record<string, Claim>>({});
  const [copied, setCopied] = useState<string>();
  // The lounge counts a visit only while the app keeps saying it is there.
  useEffect(() => {
    const t = setInterval(() => { api(`/lounges/${enc(id)}/heartbeat`, { method: 'POST' }).catch(() => undefined); }, Math.max(10, entered.heartbeatSeconds) * 1000);
    return () => clearInterval(t);
  }, [id, entered.heartbeatSeconds]);
  const L = entered.lounge;
  const code = (c?: Claim) => (typeof c?.coupon === 'string' ? c.coupon : c?.coupon?.code);
  const visit = () => act.mutate(async () => {
    await api(`/lounges/${enc(id)}/intent`, { body: { action: 'cta_click' } }).catch(() => undefined);
    await WebBrowser.openBrowserAsync(L.cta.url).catch(() => undefined);
  });
  return (
    <>
      <Heading>{title}</Heading>
      <Muted>{[L.sponsor ? `${tr('Sponsored by')} ${L.sponsor}` : '', L.brand?.tagline ?? ''].filter(Boolean).join(' · ')}</Muted>
      {!L.drops.length ? <Empty>{tr('This lounge has no drops to claim right now.')}</Empty> : null}
      {L.drops.map(d => {
        const got = claimed[d.dropId], c = code(got);
        return (
          <Card key={d.dropId} title={d.title} detail={d.endsAt ? `${tr('Ends')} ${when(d.endsAt)}` : undefined} image={d.imageUrl}>
            {c ? <Button secondary label={copied === d.dropId ? `\u2713 ${tr('COPIED')}` : `${tr('COPY CODE')} ${c}`} onPress={async () => { await Clipboard.setStringAsync(c); setCopied(d.dropId); }} /> : null}
            {d.claimed || got ? <Muted>{`\u2713 ${tr('Claimed')}`}</Muted>
              : <Button label={tr('CLAIM')} busy={act.isPending} onPress={() => act.mutate(async () => { const r = await api<Claim>(`/lounges/${enc(id)}/drops/${enc(d.dropId)}/claim`, { method: 'POST' }); setClaimed(s => ({ ...s, [d.dropId]: r })); })} />}
          </Card>
        );
      })}
      {L.cta?.url ? <Button secondary label={(L.cta.label || tr('VISIT SPONSOR')).toUpperCase()} busy={act.isPending} onPress={visit} /> : null}
      <Problem error={act.error} />
      <Button secondary label={tr('LEAVE LOUNGE')} onPress={() => { api(`/lounges/${enc(id)}/leave`, { method: 'POST' }).catch(() => undefined); leave(); }} />
    </>
  );
}

export default function Lounges({ matchId }: FeatureProps) {
  const { signedIn } = useSession();
  const enter = useAct();
  const [inside, setInside] = useState<{ id: string; title: string; entered: Entered }>();
  const list = useQuery({ queryKey: ['lounges', matchId ?? ''], queryFn: () => api<{ items: LoungeCard[] }>(`/lounges${matchId ? `?matchId=${enc(matchId)}` : ''}`), refetchInterval: 60_000 });
  if (inside) return <Inside {...inside} leave={() => setInside(undefined)} />;
  return (
    <>
      <Muted>{tr('A sponsor opens a lounge for a match. Step inside to see what they have on and claim their drops. Entering is free.')}</Muted>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.data.items.length ? <Empty>{tr('No lounge is open right now. They appear around big matches.')}</Empty> : null}
      {(list.data?.items ?? []).map(l => (
        <Card key={l.contentId} title={l.info.title} detail={[l.info.subtitle, l.info.tagline].filter(Boolean).join(' · ')} image={l.info.thumbnailUrl}>
          <Button label={tr('ENTER LOUNGE')} busy={enter.isPending} onPress={() => { if (requireSignIn(signedIn)) enter.mutate(async () => setInside({ id: l.contentId, title: l.info.title, entered: await api<Entered>(`/lounges/${enc(l.contentId)}/enter`, { method: 'POST' }) })); }} />
        </Card>
      ))}
      <Problem error={enter.error} />
    </>
  );
}
