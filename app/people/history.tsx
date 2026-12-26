/** What you watched, saved as a favourite, and your replays and downloads. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Card, Chip, Empty, go, Loading, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct } from '@/social/api';
import { removeFromAccount } from '@/downloads/saved';
import { tr } from '@/i18n/tr';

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
    <Screen title={tr('History and favourites')} screenId={SCREEN[tab]} list={{
      data: list.data?.items ?? [],
      key: i => i.key,
      render: i => (
        <Card title={i.info?.title || i.contentId || 'Video'} detail={i.info?.subtitle}
          onPress={i.moduleId && i.contentId ? () => go(`/detail/${enc(i.moduleId)}/${enc(i.contentId)}`) : undefined}>
          {tab === 'replays' || tab === 'downloads' ? (
            <Wrap>
              <Chip label={tr('Remove')} onPress={() => act.mutate(() => removeFromAccount(tab, i.contentId))} />
            </Wrap>
          ) : null}
          {tab === 'favorites' ? (
            <Wrap>
              <Chip label={tr('Remove')} onPress={() => act.mutate(() => api(`/content/${enc(i.contentId)}/favorite`, { method: 'DELETE' }))} />
            </Wrap>
          ) : null}
        </Card>
      ),
      empty: list.data ? <Empty screenId={SCREEN[tab]}>{tr('Nothing here yet.')}</Empty> : null,
    }}>
      <Wrap>
        <Chip label={tr('Watch history')} on={tab === 'history'} onPress={() => setTab('history')} />
        <Chip label={tr('Favourites')} on={tab === 'favorites'} onPress={() => setTab('favorites')} />
        <Chip label={tr('Replays')} on={tab === 'replays'} onPress={() => setTab('replays')} />
        <Chip label={tr('Downloads')} on={tab === 'downloads'} onPress={() => setTab('downloads')} />
      </Wrap>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error ?? act.error} />
    </Screen>
  );
}

export default function HistoryScreen() {
  const [tab, setTab] = useState<Tab>('history');
  const { signedIn, ready } = useSession();
  if (ready && signedIn) return <Lists tab={tab} setTab={setTab} />;
  return (
    <Screen title={tr('History and favourites')} screenId={SCREEN[tab]}>
      <SignedIn why={tr('Sign in to see what you watched and saved.')}><></></SignedIn>
    </Screen>
  );
}
