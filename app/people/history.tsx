/** What you watched and what you saved as a favourite. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Empty, go, Loading, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { enc, useAct } from '@/social/api';

interface Item { contentId: string; moduleId: string; info?: { title?: string; subtitle?: string } }

type Tab = 'history' | 'favorites';
const SCREEN = { history: 'screen_history', favorites: 'screen_favorites' };

function Lists({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const list = useQuery({
    queryKey: [tab],
    queryFn: () => api<{ items: Item[] }>(tab === 'history' ? '/user/history' : '/me/favorites'),
    refetchOnMount: 'always',
  });
  const act = useAct('favorites', 'engagement');

  return (
    <>
      <Wrap>
        <Chip label="Watch history" on={tab === 'history'} onPress={() => setTab('history')} />
        <Chip label="Favourites" on={tab === 'favorites'} onPress={() => setTab('favorites')} />
      </Wrap>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error ?? act.error} />
      {list.data && !list.data.items.length ? <Empty screenId={SCREEN[tab]}>Nothing here yet.</Empty> : null}
      {list.data?.items.map(i => (
        <Card key={i.contentId} title={i.info?.title ?? i.contentId} detail={i.info?.subtitle}
          onPress={() => go(`/detail/${enc(i.moduleId)}/${enc(i.contentId)}`)}>
          {tab === 'favorites' ? (
            <Wrap>
              <Chip label="Remove" onPress={() => act.mutate(() => api(`/content/${enc(i.contentId)}/favorite`, { method: 'DELETE' }))} />
            </Wrap>
          ) : null}
        </Card>
      ))}
    </>
  );
}

export default function HistoryScreen() {
  const [tab, setTab] = useState<Tab>('history');
  return (
    <Screen title="History and favourites" screenId={SCREEN[tab]}>
      <SignedIn why="Sign in to see what you watched and saved."><Lists tab={tab} setTab={setTab} /></SignedIn>
    </Screen>
  );
}
