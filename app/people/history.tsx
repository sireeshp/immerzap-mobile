/** What you watched, saved as a favourite, and your replays and downloads. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Empty, go, Loading, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { enc, useAct } from '@/social/api';
import { removeFromAccount } from '@/downloads/saved';

interface Item {
  contentId: string; moduleId: string; info?: { title?: string; subtitle?: string };
}
/** Replay and download rows are stored as they are, so their names may be in either style. */
interface Saved { id?: string; contentId?: string; content_id?: string; moduleId?: string; module_id?: string; title?: string; info?: Item['info'] }

type Tab = 'history' | 'favorites' | 'replays' | 'downloads';
const SCREEN = { history: 'screen_history', favorites: 'screen_favorites', replays: 'screen_replays', downloads: 'screen_downloads' };
const PATHS = { history: '/user/history', favorites: '/me/favorites', replays: '/me/replays', downloads: '/me/downloads' };

function Lists({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const list = useQuery({
    queryKey: [tab],
    queryFn: async () => {
      const { items } = await api<{ items: Saved[] }>(PATHS[tab]);
      return {
        items: items.map((i, n) => ({
          contentId: i.contentId ?? i.content_id ?? '', moduleId: i.moduleId ?? i.module_id ?? 'saved',
          info: i.info ?? { title: i.title }, key: i.id ?? i.contentId ?? i.content_id ?? String(n),
        })),
      };
    },
    refetchOnMount: 'always',
  });
  const act = useAct('favorites', 'engagement', 'replays', 'downloads');

  return (
    <>
      <Wrap>
        <Chip label="Watch history" on={tab === 'history'} onPress={() => setTab('history')} />
        <Chip label="Favourites" on={tab === 'favorites'} onPress={() => setTab('favorites')} />
        <Chip label="Replays" on={tab === 'replays'} onPress={() => setTab('replays')} />
        <Chip label="Downloads" on={tab === 'downloads'} onPress={() => setTab('downloads')} />
      </Wrap>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error ?? act.error} />
      {list.data && !list.data.items.length ? <Empty screenId={SCREEN[tab]}>Nothing here yet.</Empty> : null}
      {list.data?.items.map(i => (
        <Card key={i.key} title={i.info?.title || i.contentId || 'Video'} detail={i.info?.subtitle}
          onPress={i.moduleId && i.contentId ? () => go(`/detail/${enc(i.moduleId)}/${enc(i.contentId)}`) : undefined}>
          {tab === 'replays' || tab === 'downloads' ? (
            <Wrap>
              <Chip label="Remove" onPress={() => act.mutate(() => removeFromAccount(tab, i.contentId))} />
            </Wrap>
          ) : null}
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
