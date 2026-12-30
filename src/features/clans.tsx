/** Clans: join or start a clan of friends, play the weekly Clan vs Clan War, climb the table and dress the clan. Wars are scored in Play Points. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, Field, Heading, Loading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc, useAct, when } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, sizes } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Clan {
  id: string; name: string; tag: string; description?: string; sport?: string; visibility?: string; members: number; slots?: number; maxSlots?: number; full?: boolean;
  rating: number; wins?: number; losses?: number; draws?: number; joined?: boolean; role?: string | null; code?: string;
  crest?: { id: string; imageUrl: string }; banner?: { id: string; imageUrl: string };
}
interface Config { enabled: boolean; warsEnabled: boolean; createCredits: number; baseSlots: number; maxSlots: number; slotPackSize: number; slotPackCredits: number; minWarMembers: number; note?: string }
interface Member { userId: string; displayName: string; role: string; weekPoints: number; isCurrentUser: boolean }
interface War { week: string; status: string; yourScore: number; opponentScore: number; opponent: { name: string } | null; bye: boolean; result: string | null; endsAt?: string }
interface Cosmetic { id: string; name: string; imageUrl: string; credits: number }

const TABS = ['My clan', 'Discover', 'Standings', 'Cosmetics'] as const;
type Tab = (typeof TABS)[number];
const record = (c: Clan) => `${c.wins ?? 0} ${tr('won')} · ${c.losses ?? 0} ${tr('lost')} · ${c.draws ?? 0} ${tr('drawn')}`;

/** ISO week like 2026-W52 for the current week, the form the standings ask for. */
function thisWeek(): string {
  const d = new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return `${d.getUTCFullYear()}-W${String(Math.ceil(((+d - +first) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}

function Create({ cfg, signedIn }: { cfg?: Config; signedIn: boolean }) {
  const act = useAct('clans');
  const [name, setName] = useState(''), [tag, setTag] = useState(''), [about, setAbout] = useState(''), [open, setOpen] = useState(true), [code, setCode] = useState('');
  const need = (fn: () => void) => { if (requireSignIn(signedIn)) fn(); };
  return (
    <>
      <Muted>{tr('You are not in a clan yet. Join one from Discover, use an invite code, or start your own.')}</Muted>
      <Card title={tr('Join with a code')}>
        <Field label={tr('Invite code')} value={code} onChangeText={setCode} autoCapitalize="characters" />
        <Button label={tr('JOIN CLAN')} disabled={!code.trim()} busy={act.isPending} onPress={() => need(() => act.mutate(() => api('/clans/join', { body: { code: code.trim() } })))} />
      </Card>
      <Card title={tr('Start a clan')} detail={cfg ? `${tr('Costs')} ${cfg.createCredits} ${tr('Credits')} · ${tr('room for')} ${cfg.baseSlots} ${tr('players to start')}` : undefined}>
        <Field label={tr('Clan name (3 to 30 letters)')} value={name} onChangeText={setName} maxLength={30} />
        <Field label={tr('Short tag (up to 5)')} value={tag} onChangeText={setTag} maxLength={5} autoCapitalize="characters" />
        <Field label={tr('About the clan')} value={about} onChangeText={setAbout} maxLength={200} multiline />
        <Wrap><Chip label={tr('Public')} on={open} onPress={() => setOpen(true)} /><Chip label={tr('Private: join by code')} on={!open} onPress={() => setOpen(false)} /></Wrap>
        <Button label={tr('CREATE CLAN')} disabled={name.trim().length < 3} busy={act.isPending}
          onPress={() => need(() => act.mutate(() => api('/clans', { body: { name: name.trim(), tag: tag.trim(), description: about.trim(), public: open } })))} />
      </Card>
      <Problem error={act.error} />
    </>
  );
}

function MyClan({ clan, cfg }: { clan: Clan; cfg?: Config }) {
  const act = useAct('clans');
  const members = useQuery({ queryKey: ['clans', 'members', clan.id], queryFn: () => api<{ items: Member[] }>(`/clans/${enc(clan.id)}/members`) });
  const war = useQuery({ queryKey: ['clans', 'war', clan.id], queryFn: () => api<{ war: War | null; message?: string | null; endsAt: string }>(`/clans/${enc(clan.id)}/war`), refetchInterval: 60_000 });
  const owner = clan.role === 'owner';
  const w = war.data?.war;
  return (
    <>
      <Card title={`${clan.name}${clan.tag ? ` [${clan.tag}]` : ''}`} detail={`${clan.members}/${clan.slots ?? '?'} ${tr('players')} · ${tr('rating')} ${clan.rating} · ${record(clan)}`}>
        {clan.description ? <Muted>{clan.description}</Muted> : null}
        {owner && clan.code ? <Muted>{`${tr('Invite code')}: ${clan.code}`}</Muted> : null}
      </Card>
      <Heading>{tr('This week\u2019s war')}</Heading>
      {war.isLoading ? <Loading /> : null}
      {war.data && !w ? <Muted>{war.data.message ?? tr('No war this week yet.')}</Muted> : null}
      {w ? (
        <Card title={w.bye ? tr('Bye week: no opponent') : `${tr('You')} ${w.yourScore} \u2013 ${w.opponentScore} ${w.opponent?.name ?? ''}`}
          detail={w.result ? `${tr('Result')}: ${tr(w.result)}` : `${tr('Live until')} ${when(w.endsAt ?? war.data?.endsAt)}`}>
          {cfg ? <Muted>{`${tr('Clans need')} ${cfg.minWarMembers} ${tr('players to be drawn into a war. Your picks this week add Play Points to your clan.')}`}</Muted> : null}
        </Card>
      ) : null}
      <Heading>{tr('Roster')}</Heading>
      <Problem error={members.error} />
      {(members.data?.items ?? []).map(m => (
        <View key={m.userId} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.text, fontSize: sizes.m, fontWeight: m.isCurrentUser ? '800' : '500' }}>{`${m.displayName}${m.role === 'owner' ? ` · ${tr('owner')}` : ''}`}</Text>
          <Text style={{ color: colors.textMuted, fontSize: sizes.m }}>{`${m.weekPoints} ${tr('pts this week')}`}</Text>
        </View>
      ))}
      {owner && cfg && clan.slots != null && clan.slots < cfg.maxSlots ? (
        <Button secondary label={`${tr('ADD')} ${cfg.slotPackSize} ${tr('SLOTS')} · ${cfg.slotPackCredits} ${tr('CREDITS')}`} busy={act.isPending} onPress={() => act.mutate(() => api(`/clans/${enc(clan.id)}/slots`, { body: { packs: 1 } }))} />
      ) : null}
      <Button secondary label={owner ? tr('CLOSE CLAN') : tr('LEAVE CLAN')} busy={act.isPending}
        onPress={() => act.mutate(() => api(`/clans/${enc(clan.id)}/${owner ? 'close' : 'leave'}`, { method: 'POST' }))} />
      {owner ? <Muted>{tr('Closing removes the clan for everyone. To hand it over, ask the clan to pick a new owner first.')}</Muted> : null}
      <Problem error={act.error} />
    </>
  );
}

function Discover({ mine, signedIn }: { mine: boolean; signedIn: boolean }) {
  const [q, setQ] = useState(''), [sort, setSort] = useState<'popular' | 'new' | 'rating'>('popular');
  const act = useAct('clans');
  const list = useQuery({ queryKey: ['clans', 'discover', q, sort], queryFn: () => api<{ items: Clan[] }>(`/clans/discover?q=${enc(q)}&sort=${sort}&limit=30`) });
  return (
    <>
      <Field label={tr('Search clans')} value={q} onChangeText={setQ} />
      <Wrap>{(['popular', 'new', 'rating'] as const).map(s => <Chip key={s} label={tr(s === 'popular' ? 'Popular' : s === 'new' ? 'Newest' : 'Top rated')} on={sort === s} onPress={() => setSort(s)} />)}</Wrap>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {list.data && !list.data.items.length ? <Empty>{tr('No clans match yet. Start the first one from My clan.')}</Empty> : null}
      {(list.data?.items ?? []).map(c => (
        <Card key={c.id} title={`${c.name}${c.tag ? ` [${c.tag}]` : ''}`} detail={`${c.members}/${c.slots ?? '?'} ${tr('players')} · ${tr('rating')} ${c.rating}${c.sport ? ` · ${c.sport}` : ''}`}>
          {c.description ? <Muted>{c.description}</Muted> : null}
          {c.joined ? <Muted>{tr('You are in this clan.')}</Muted>
            : <Button label={c.full ? tr('FULL') : mine ? tr('LEAVE YOUR CLAN FIRST') : tr('JOIN')} disabled={c.full || mine} busy={act.isPending}
                onPress={() => { if (requireSignIn(signedIn)) act.mutate(() => api(`/clans/${enc(c.id)}/join`, { method: 'POST' })); }} />}
        </Card>
      ))}
      <Problem error={act.error} />
    </>
  );
}

function Standings() {
  const [weekly, setWeekly] = useState(false);
  const week = thisWeek();
  const t = useQuery({ queryKey: ['clans', 'standings', weekly], queryFn: () => api<{ items: (Clan & { rank: number; score?: number; isYourClan: boolean })[] }>(`/clans/standings${weekly ? `?week=${week}` : ''}`) });
  return (
    <>
      <Muted>{tr('Three rating points for a war win, one for a draw.')}</Muted>
      <Wrap><Chip label={tr('All time')} on={!weekly} onPress={() => setWeekly(false)} /><Chip label={tr('This week')} on={weekly} onPress={() => setWeekly(true)} /></Wrap>
      {t.isLoading ? <Loading /> : null}
      <Problem error={t.error} />
      {t.data && !t.data.items.length ? <Empty>{weekly ? tr('No wars have been drawn this week yet.') : tr('No clans are ranked yet.')}</Empty> : null}
      {(t.data?.items ?? []).map(c => (
        <Card key={c.id} title={`#${c.rank} ${c.name}${c.isYourClan ? ` · ${tr('your clan')}` : ''}`} detail={weekly ? `${tr('War score')} ${c.score ?? 0}` : `${tr('rating')} ${c.rating} · ${record(c)}`} />
      ))}
    </>
  );
}

function Cosmetics({ clan }: { clan: Clan | null }) {
  const act = useAct('clans');
  const cat = useQuery({ queryKey: ['clans', 'cosmetics'], queryFn: () => api<{ crests: Cosmetic[]; banners: Cosmetic[] }>('/clans/cosmetics') });
  const owner = clan?.role === 'owner';
  const group = (kind: 'crest' | 'banner', items: Cosmetic[], current?: string) => (
    <>
      <Heading>{tr(kind === 'crest' ? 'Crests' : 'Stadium banners')}</Heading>
      {!items.length ? <Empty>{tr('None on sale right now.')}</Empty> : null}
      {items.map(i => (
        <Card key={i.id} title={i.name} detail={`${i.credits} ${tr('Credits')}`} image={i.imageUrl || undefined}>
          {owner && clan ? <Button secondary={i.id !== current} label={i.id === current ? tr('EQUIPPED') : tr('BUY AND EQUIP')} disabled={i.id === current} busy={act.isPending}
            onPress={() => act.mutate(() => api(`/clans/${enc(clan.id)}/cosmetics`, { body: { kind, cosmeticId: i.id } }))} /> : null}
        </Card>
      ))}
    </>
  );
  return (
    <>
      <Muted>{owner ? tr('Crests and banners show your clan off. One the clan already owns is equipped free.') : tr('Only a clan owner can buy and equip these.')}</Muted>
      {cat.isLoading ? <Loading /> : null}
      <Problem error={cat.error} />
      {cat.data ? <>{group('crest', cat.data.crests, clan?.crest?.id)}{group('banner', cat.data.banners, clan?.banner?.id)}</> : null}
      <Problem error={act.error} />
    </>
  );
}

export default function Clans(_: FeatureProps) {
  const { signedIn } = useSession();
  const [tab, setTab] = useState<Tab>('My clan');
  const cfg = useQuery({ queryKey: ['clans', 'config'], queryFn: () => api<Config>('/clans/config') });
  const mine = useQuery({ queryKey: ['clans', 'mine'], enabled: signedIn, queryFn: () => api<{ clan: Clan | null }>('/clans/mine') });
  const clan = mine.data?.clan ?? null;
  if (cfg.data && cfg.data.enabled === false) return <Empty>{tr('Clans are switched off right now.')}</Empty>;
  return (
    <>
      <Muted>{tr('A clan is a team of friends. Every week two clans meet in a Clan vs Clan War, scored from everyone\u2019s picks in Play Points.')}</Muted>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'My clan' ? (!signedIn ? <Create cfg={cfg.data} signedIn={false} /> : mine.isLoading ? <Loading /> : mine.error ? <Problem error={mine.error} /> : clan ? <MyClan clan={clan} cfg={cfg.data} /> : <Create cfg={cfg.data} signedIn />) : null}
      {tab === 'Discover' ? <Discover mine={!!clan} signedIn={signedIn} /> : null}
      {tab === 'Standings' ? <Standings /> : null}
      {tab === 'Cosmetics' ? <Cosmetics clan={clan} /> : null}
    </>
  );
}
