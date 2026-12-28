/** Search videos (by title or by what is said), people and athletes. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useGate } from '@/api/gate';
import { api } from '@/api/http';
import { Card, Chip, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, Windowed, Wrap } from '@/components/ui';
import { appRoute } from '@/api/navigation';
import { ApiError } from '@/api/http';
import { enc } from '@/social/api';
import { personName, useUserSearch, type Person } from '@/social/PeoplePicker';
import { tr } from '@/i18n/tr';

interface Item { contentId: string; moduleId: string; info?: { title?: string; subtitle?: string } }
interface Spoken { contentId: string; startSeconds: number; text: string }
interface Category { id: string; label: string }
interface Athlete { athleteId: string; displayName?: string; handle?: string | null; sport?: string | null }

const searchContent = (q: string) => api<{ results: Item[] }>(`/search?q=${enc(q)}`);
const open = (i: Item, at?: number) => go(`/detail/${enc(i.moduleId)}/${enc(i.contentId)}${at ? `?resume=${Math.floor(at)}` : ''}`);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A line someone says, with the title of the video it is in. */
function Said({ hit }: { hit: Spoken }) {
  // The hit names the video only; search gives what is needed to open it.
  const video = useQuery({ queryKey: ['search', hit.contentId], queryFn: () => searchContent(hit.contentId) });
  const item = video.data?.results.find(r => r.contentId === hit.contentId);
  if (!item) return null;
  return <Card title={item.info?.title ?? 'Video'} detail={`${clock(hit.startSeconds)}  “${hit.text}”`} onPress={() => open(item, hit.startSeconds)} />;
}

function Videos({ q }: { q: string }) {
  const found = useQuery({ queryKey: ['search', q], queryFn: () => searchContent(q), enabled: !!q });
  const spoken = useQuery({ queryKey: ['search-spoken', q], queryFn: () => api<{ items: Spoken[] }>(`/search/spoken?q=${enc(q)}`), enabled: q.length >= 2 && q.length <= 80 });
  if (!q) return null;
  return (
    <>
      {found.isLoading ? <Loading /> : null}
      <Problem error={found.error} />
      {found.data && !found.data.results.length ? <Muted>{tr('No videos with that in the title or description.')}</Muted> : null}
      <Windowed gap={12} items={found.data?.results ?? []} noun="videos" render={i => <Card key={i.contentId} title={i.info?.title ?? 'Video'} detail={i.info?.subtitle} onPress={() => open(i)} />} />
      {spoken.data?.items.length ? <Heading>{tr('Said in a video')}</Heading> : null}
      {spoken.data?.items.slice(0, 10).map(hit => <Said key={`${hit.contentId}-${hit.startSeconds}`} hit={hit} />)}
    </>
  );
}

interface Hit { id: string; type: string; title: string; subtitle?: string | null; imageUrl?: string | null; badge?: string | null; action?: { route?: string } }
interface Section { id: string; title: string; count?: number; items: Hit[] }
const ICON: Record<string, 'sports-score' | 'emoji-events' | 'groups' | 'person' | 'live-tv' | 'forum' | 'sports-esports' | 'play-circle-outline'> = { match: 'sports-score', series: 'emoji-events', team: 'groups', player: 'person', stream: 'live-tv', room: 'forum', game: 'sports-esports', video: 'play-circle-outline' };

/** Everything the search finds, in sections: matches, leagues, teams, players, live streams, rooms, games, videos. */
function Everything({ q }: { q: string }) {
  const found = useQuery({
    queryKey: ['search-all', q], enabled: q.length >= 2, retry: false,
    queryFn: () => api<{ sections: Section[] }>(`/search/all?q=${enc(q)}`),
  });
  // A server without the new search still searches videos.
  if (found.error instanceof ApiError && found.error.status === 404) return <Videos q={q} />;
  if (q.length < 2) return null;
  const sections = found.data?.sections ?? [];
  return (
    <>
      {found.isLoading ? <Loading /> : null}
      <Problem error={found.error} />
      {found.data && !sections.length ? <Muted>{tr('Nothing found. Try a team, league, player or video.')}</Muted> : null}
      {sections.map(sec => (
        <View key={sec.id} style={{ gap: 8 }}>
          <Heading>{sec.title}</Heading>
          {sec.items.map(i => (
            <Card key={`${i.type}:${i.id}`} icon={ICON[i.type] ?? 'search'} title={i.title} detail={[i.badge, i.subtitle].filter(Boolean).join(' · ') || undefined}
              onPress={() => i.action?.route && go(appRoute(i.action.route))} />
          ))}
        </View>
      ))}
    </>
  );
}

// Sections that have their own screen; the rest search for their name.
const SECTIONS: Record<string, { path: string; feature?: string }> = {
  live_sports: { path: '/live' }, betting: { path: '/betting', feature: 'betting' }, fantasy: { path: '/fantasy', feature: 'fantasy' },
  shop: { path: '/shop/products', feature: 'shop' }, nft: { path: '/collectables', feature: 'nft' }, social: { path: '/social/feed', feature: 'social' },
};

function Browse({ onSearch }: { onSearch: (term: string) => void }) {
  const gate = useGate();
  const list = useQuery({ queryKey: ['categories'], queryFn: () => api<{ items?: Category[] } | Category[]>('/browse/categories') });
  const items = (Array.isArray(list.data) ? list.data : list.data?.items ?? [])
    .filter(c => gate(SECTIONS[c.id]?.feature));
  if (!items.length) return null;
  return (
    <>
      <Heading>{tr('Browse')}</Heading>
      <Wrap>
        {items.map(c => (
          <Chip key={c.id} label={c.label} onPress={() => {
            const section = SECTIONS[c.id];
            if (section) go(section.path);
            else onSearch(c.id === 'vr_360' ? '360' : c.label);
          }} />
        ))}
      </Wrap>
    </>
  );
}

function Suggested() {
  const list = useQuery({ queryKey: ['follow-suggestions'], queryFn: () => api<{ items: Person[] }>('/me/follow-suggestions') });
  if (!list.data?.items.length) return null;
  return (
    <>
      <Heading>{tr('People you could follow')}</Heading>
      <Windowed gap={12} items={list.data.items} noun="people" render={p => <Card key={p.userId} icon="person-add" title={personName(p)} onPress={() => go(`/people/${enc(p.userId)}`)} />} />
    </>
  );
}

function People({ q }: { q: string }) {
  const found = useUserSearch(q);
  if (q.length < 2) {
    return (
      <>
        <Muted>{tr('Type at least 2 characters.')}</Muted>
        <Suggested />
      </>
    );
  }
  return (
    <>
      {found.isLoading ? <Loading /> : null}
      <Problem error={found.error} />
      {found.data && !found.data.items.length ? <Muted>{tr('Nobody found.')}</Muted> : null}
      <Windowed gap={12} items={found.data?.items ?? []} noun="people" render={p => (
        <Card key={p.userId} icon="person" title={personName(p)} detail={p.handle ? `@${p.handle}` : null} onPress={() => go(`/people/${enc(p.userId)}`)} />
      )} />
    </>
  );
}

function Athletes({ q }: { q: string }) {
  const found = useQuery({ queryKey: ['athletes', q], queryFn: () => api<{ items: Athlete[] }>(`/athletes?q=${enc(q)}`) });
  return (
    <>
      {found.isLoading ? <Loading /> : null}
      <Problem error={found.error} />
      {found.data && !found.data.items.length ? <Muted>{tr('No athletes found.')}</Muted> : null}
      <Windowed gap={12} items={found.data?.items ?? []} noun="athletes" render={a => (
        <Card key={a.athleteId} icon="star-outline" title={a.displayName ?? 'Athlete'} detail={a.sport} onPress={() => go(`/talent/channel/${enc(a.athleteId)}`)} />
      )} />
    </>
  );
}

const TABS = ['All', 'People', 'Athletes'] as const;

export default function SearchScreen() {
  // `?q=` arrives from a spoken search.
  const asked = useLocalSearchParams<{ q?: string }>().q ?? '';
  const [text, setText] = useState(asked);
  const [q, setQ] = useState(asked);
  useEffect(() => { if (asked) { setText(asked); setQ(asked); } }, [asked]);
  const [tab, setTab] = useState<(typeof TABS)[number]>('All');
  // Wait for a pause in typing before asking.
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const trending = useQuery({ queryKey: ['trending'], queryFn: () => api<string[]>('/search/trending') });

  return (
    <Screen title={tr('Search')}>
      <Field value={text} onChangeText={setText} placeholder={tr('Search')} autoFocus returnKeyType="search" />
      <Wrap>{TABS.map(t => <Chip key={t} label={t} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {!q && tab === 'All' && trending.data?.length ? (
        <>
          <Heading>{tr('Trending')}</Heading>
          <Wrap>{trending.data.map(term => <Chip key={term} label={term} onPress={() => { setText(term); setQ(term); }} />)}</Wrap>
        </>
      ) : null}
      {!q && tab === 'All' ? <Browse onSearch={term => { setText(term); setQ(term); }} /> : null}
      {tab === 'All' ? <Everything q={q} /> : null}
      {tab === 'People' ? <SignedIn why={tr('Sign in to find people.')}><People q={q} /></SignedIn> : null}
      {tab === 'Athletes' ? <Athletes q={q} /> : null}
    </Screen>
  );
}
