/** Badges you earn by playing. They cannot be bought. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Card, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';

interface Badge { collectableId?: string; id?: string; title?: string; name?: string; how?: string; rarity?: string; imageUrl?: string; owned?: boolean; earnedAt?: string }

function Badges() {
  const mine = useQuery({ queryKey: ['badges'], queryFn: () => api<{ items: Badge[] }>('/me/collectables') });
  useLeaveIfDisabled(mine.error);
  const items = mine.data?.items ?? [];
  const got = items.filter(b => b.owned).length;
  return (
    <>
      {mine.isLoading ? <Loading /> : null}
      <Problem error={mine.error} />
      {mine.data ? <Muted>{`${got} of ${items.length} earned. You get these by playing; they cannot be bought.`}</Muted> : null}
      {[...items].sort((a, b) => Number(!!b.owned) - Number(!!a.owned)).map((b, i) => (
        <Card key={b.collectableId ?? b.id ?? i} image={b.imageUrl} title={b.title ?? b.name ?? 'Badge'}
          detail={[b.owned ? `Earned${b.earnedAt ? ` ${new Date(b.earnedAt).toLocaleDateString()}` : ''}` : 'Not yet', b.rarity, b.how].filter(Boolean).join(' · ')} />
      ))}
    </>
  );
}

export default function BadgesScreen() {
  return (
    <Screen title="Badges">
      <SignedIn why="Sign in to see your badges."><Badges /></SignedIn>
    </Screen>
  );
}
