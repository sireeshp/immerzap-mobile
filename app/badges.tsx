/** Badges you earn by playing. They cannot be bought. */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/api/http';
import { useSession } from '@/state/session';
import { Card, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { tr } from '@/i18n/tr';

interface Badge { collectableId?: string; id?: string; title?: string; name?: string; how?: string; rarity?: string; imageUrl?: string; owned?: boolean; earnedAt?: string }

export default function BadgesScreen() {
  const { signedIn } = useSession();
  const mine = useQuery({ queryKey: ['badges'], queryFn: () => api<{ items: Badge[] }>('/me/collectables'), enabled: signedIn });
  useLeaveIfDisabled(mine.error);
  const items = mine.data?.items ?? [];
  const got = items.filter(b => b.owned).length;
  const sorted = useMemo(() => [...(mine.data?.items ?? [])].sort((a, b) => Number(!!b.owned) - Number(!!a.owned)), [mine.data]);
  return (
    <Screen
      title={tr('Badges')}
      list={{
        data: signedIn ? sorted : [],
        key: (b, i) => b.collectableId ?? b.id ?? String(i),
        render: b => (
          <Card image={b.imageUrl} title={b.title ?? b.name ?? 'Badge'}
            detail={[b.owned ? `Earned${b.earnedAt ? ` ${new Date(b.earnedAt).toLocaleDateString()}` : ''}` : 'Not yet', b.rarity, b.how].filter(Boolean).join(' · ')} />
        ),
      }}
    >
      <SignedIn why={tr('Sign in to see your badges.')}>
        {mine.isLoading ? <Loading /> : null}
        <Problem error={mine.error} />
        {mine.data ? <Muted>{`${got} of ${items.length} earned. You get these by playing; they cannot be bought.`}</Muted> : null}
      </SignedIn>
    </Screen>
  );
}
