/** Search videos (by title or by what is said), people and athletes. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useFeatures } from '@/api/client';
import { api } from '@/api/http';
import { Card, Chip, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { personName, useUserSearch, type Person } from '@/social/PeoplePicker';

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
      {found.data && !found.data.results.length ? <Muted>No videos with that in the title or description.</Muted> : null}
      {found.data?.results.map(i => <Card key={i.contentId} title={i.info?.title ?? 'Video'} detail={i.info?.subtitle} onPress={() => open(i)} />)}
      {spoken.data?.items.length ? <Heading>Said in a video</Heading> : null}
      {spoken.data?.items.slice(0, 10).map(hit => <Said key={`${hit.contentId}-${hit.startSeconds}`} hit={hit} />)}
    </>
  );
}

// Sections that have their own screen; the rest search for their name.
const SECTIONS: Record<string, { path: string; feature?: string }> = {
  live_sports: { path: '/live' }, betting: { path: '/betting', feature: 'betting' }, fantasy: { path: '/fantasy', feature: 'fantasy' },
  shop: { path: '/shop/products', feature: 'shop' }, nft: { path: '/collectables', feature: 'nft' }, social: { path: '/social/feed', feature: 'social' },
};

function Browse({ onSearch }: { onSearch: (term: string) => void }) {
  const features = useFeatures();
  const list = useQuery({ queryKey: ['categories'], queryFn: () => api<{ items?: Category[] } | Category[]>('/browse/categories') });
  const items = (Array.isArray(list.data) ? list.data : list.data?.items ?? [])
    .filter(c => features[SECTIONS[c.id]?.feature ?? ''] !== false);
  if (!items.length) return null;
  return (
    <>
      <Heading>Browse</Heading>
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
      <Heading>People you could follow</Heading>
      {list.data.items.map(p => <Card key={p.userId} icon="person-add" title={personName(p)} onPress={() => go(`/people/${enc(p.userId)}`)} />)}
    </>
  );
}

function People({ q }: { q: string }) {
  const found = useUserSearch(q);
  if (q.length < 2) {
    return (
      <>
        <Muted>Type at least 2 characters.</Muted>
        <Suggested />
      </>
    );
  }
  return (
    <>
      {found.isLoading ? <Loading /> : null}
      <Problem error={found.error} />
      {found.data && !found.data.items.length ? <Muted>Nobody found.</Muted> : null}
      {found.data?.items.map(p => (
        <Card key={p.userId} icon="person" title={personName(p)} detail={p.handle ? `@${p.handle}` : null} onPress={() => go(`/people/${enc(p.userId)}`)} />
      ))}
    </>
  );
}

function Athletes({ q }: { q: string }) {
  const found = useQuery({ queryKey: ['athletes', q], queryFn: () => api<{ items: Athlete[] }>(`/athletes?q=${enc(q)}`) });
  return (
    <>
      {found.isLoading ? <Loading /> : null}
      <Problem error={found.error} />
      {found.data && !found.data.items.length ? <Muted>No athletes found.</Muted> : null}
      {found.data?.items.map(a => (
        <Card key={a.athleteId} icon="star-outline" title={a.displayName ?? 'Athlete'} detail={a.sport} onPress={() => go(`/talent/channel/${enc(a.athleteId)}`)} />
      ))}
    </>
  );
}

const TABS = ['Videos', 'People', 'Athletes'] as const;

export default function SearchScreen() {
  // `?q=` arrives from a spoken search.
  const asked = useLocalSearchParams<{ q?: string }>().q ?? '';
  const [text, setText] = useState(asked);
  const [q, setQ] = useState(asked);
  useEffect(() => { if (asked) { setText(asked); setQ(asked); } }, [asked]);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Videos');
  // Wait for a pause in typing before asking.
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const trending = useQuery({ queryKey: ['trending'], queryFn: () => api<string[]>('/search/trending') });

  return (
    <Screen title="Search">
      <Field value={text} onChangeText={setText} placeholder="Search" autoFocus returnKeyType="search" />
      <Wrap>{TABS.map(t => <Chip key={t} label={t} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {!q && tab === 'Videos' && trending.data?.length ? (
        <>
          <Heading>Trending</Heading>
          <Wrap>{trending.data.map(term => <Chip key={term} label={term} onPress={() => { setText(term); setQ(term); }} />)}</Wrap>
        </>
      ) : null}
      {!q && tab === 'Videos' ? <Browse onSearch={term => { setText(term); setQ(term); }} /> : null}
      {tab === 'Videos' ? <Videos q={q} /> : null}
      {tab === 'People' ? <SignedIn why="Sign in to find people."><People q={q} /></SignedIn> : null}
      {tab === 'Athletes' ? <Athletes q={q} /> : null}
    </Screen>
  );
}
