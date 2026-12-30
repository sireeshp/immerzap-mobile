import { openAssistant } from '@/ai/Assistant';
/**
 * The Play tab (first tab of every match): what to do before, during and after, the stream dropdown and how to add your own stream,
 * the AI-hosted rooms, and everything you have going on this match. All of it comes from `GET /sports/matches/{id}/play`.
 * The server's shapes are read defensively: whatever is missing is not drawn.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Chip, Field, go, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import type { MatchExperience, MatchStream } from './api';
import { Embed, ImmerzapStream } from './Around';
import { makeLink, shareLink } from '@/share/api';
import { showTab } from './Tabs';
import { showInSheet } from './MatchSheet';
import { tr } from '@/i18n/tr';

/** In a dialog over the match when it can be (the score stays in view), otherwise its own page. */
const sheetOrGo = (path: string) => (showInSheet(path) ? undefined : go(path));

type Field_ = string | { name?: string; key?: string; label?: string; type?: string; required?: boolean; options?: (string | { value: string; label?: string })[] };
interface GuideItem { id: string; kind: 'collect' | 'allow' | string; label: string; why?: string; feature?: string; fields?: Field_[]; body?: Record<string, unknown>; opens?: string; closes?: string; available?: boolean; call?: { method?: string; route?: string } }
interface Option { id: string; kind?: string; label?: string; by?: string; platform?: string; official?: boolean; language?: string; viewers?: number; embed?: MatchStream['embed']; watch?: MatchStream['watch'] }
interface AiRoom { roomId: string; name?: string; members?: number; code?: string; join?: string | { code?: string; body?: { code?: string } } }
interface Item_ { pickId?: string; entryId?: string; roomId?: string; challengeId?: string; battleId?: string; id?: string; label?: string; contest?: string; name?: string; title?: string; teamName?: string; match?: string }
interface Bucket { count?: number; items?: Item_[]; url?: string }
const itemId = (i: Item_) => i.pickId ?? i.entryId ?? i.roomId ?? i.challengeId ?? i.battleId ?? i.id;
const itemTitle = (i: Item_) => i.label ?? i.contest ?? i.name ?? i.title ?? i.teamName ?? i.match;
export interface PlayData {
  guide?: { phase?: 'before' | 'during' | 'after'; current?: GuideItem[]; phases?: Record<string, GuideItem[]> };
  streamPicker?: { options?: Option[]; defaultId?: string; empty?: string; offer?: { route?: string; fields?: Field_[] } };
  aiRooms?: AiRoom[];
  mine?: Record<string, Bucket | number | undefined> & { total?: number };
}

const nameOf = (f: Field_) => (typeof f === 'string' ? f : f.name ?? f.key ?? '');
const labelOf = (f: Field_) => (typeof f === 'string' ? f.replace(/([A-Z])/g, ' $1').toLowerCase() : f.label ?? nameOf(f));

export const usePlay = (data: MatchExperience, on = true) =>
  useQuery<PlayData>({
    queryKey: ['match', data.matchId, 'play', data.revision > 0 ? 'rev' : 0],
    enabled: on && !(data as { play?: PlayData }).play && !!data.matchId,
    staleTime: 30_000, retry: false,
    queryFn: () => api<PlayData>(data.resources.play ?? `/sports/matches/${enc(data.matchId)}/play`),
    initialData: (data as { play?: PlayData }).play,
  });

/** An item the server marks unavailable, or that opens later, is drawn locked. */
const locked = (it: GuideItem) => it.available === false || (it.available !== true && !!it.opens);

/** Where an item that only opens something leads. Unknown ones point at the Together tab, where rooms and challenges are. */
async function open(it: GuideItem, matchId: string) {
  const f = `${it.feature ?? ''} ${it.id}`.toLowerCase();
  if (/predict_xi|draft_team|ai_draft|xi_planner/.test(f)) return sheetOrGo(`/fantasy/xi/${enc(matchId)}`);
  if (/hit_?or_?miss|hitormiss/.test(f)) return sheetOrGo(`/hitormiss/${enc(matchId)}`);
  if (/fantasy/.test(f)) return sheetOrGo(`/fantasy/${enc(matchId)}`);
  if (/pick|predict|wrap|result/.test(f)) return showTab('predict');
  if (/share/.test(f)) { await shareLink(await makeLink('match', matchId)); return; }
  if (/room|battle|challenge|invite/.test(f)) return showTab('together');
  showTab('together');
}

/** The app's own forms for what the guide asks to collect; anything else gets a plain form made from the server's `fields`. */
/** Typed text into the types the server wants: yes/no and numbers. */
const coerce = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'rightsConfirmed' ? /^(true|yes|y|1)$/i.test(x) : k === 'seconds' ? Number(x) : x]));

function CollectForm({ it, matchId, done }: { it: GuideItem; matchId: string; done: () => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const send = useMutation({
    // The route already names the match; `body` is the server's template, and what is typed goes into it.
    mutationFn: () => api(it.call!.route!, { method: (it.call?.method ?? 'POST') as 'POST', body: { ...(it.body ?? {}), ...coerce(vals) } }),
    onSuccess: done,
  });
  return (
    <View style={styles.form}>
      {(it.fields ?? []).map(f => (
        <Field key={nameOf(f)} label={labelOf(f)} value={vals[nameOf(f)] ?? ''} onChangeText={v => setVals(s => ({ ...s, [nameOf(f)]: v }))} autoCapitalize="none" />
      ))}
      <Button label={it.label} busy={send.isPending} onPress={() => send.mutate()} />
      <Problem error={send.error} />
    </View>
  );
}

function Guide({ data, play }: { data: MatchExperience; play: PlayData }) {
  const { signedIn } = useSession();
  const [form, setForm] = useState<string>();
  // An item that only jumps to another tab is the tab bar's job: keep what opens a dialog, a form or a share.
  const doesSomething = (it: GuideItem) => it.kind !== 'allow' || /predict_xi|draft_team|ai_draft|xi_planner|hit_?or_?miss|hitormiss|fantasy|share/.test(`${it.feature ?? ''} ${it.id}`.toLowerCase());
  const items = (play.guide?.current ?? []).filter(doesSomething);
  if (!items.length) return null;
  const m = data.matchId;
  const run = (it: GuideItem) => {
    if (locked(it)) return;
    const route = it.call?.route ?? '';
    if (!requireSignIn(signedIn)) return;
    if (it.kind === 'allow') { open(it, m).catch(() => undefined); return; }
    // What the app already has forms for:
    if (/fanrooms/.test(route)) return sheetOrGo(`/fanroom/new?matchId=${enc(m)}`);
    if (/predictions\/community/.test(route)) return sheetOrGo(`/predict/create?matchId=${enc(m)}`);
    if (/invites/.test(route)) return sheetOrGo(`/invite?kind=match&target=${enc(m)}`);
    if (/ai\/chat/.test(route)) return openAssistant();
    // The TV delay control sits under the score, always in view.
    if (/stream-delay/.test(route)) return;
    if (/probable|xi-guess|drafts/.test(route)) return sheetOrGo(`/fantasy/xi/${enc(m)}`);
    if (/hitormiss/.test(route)) return sheetOrGo(`/hitormiss/${enc(m)}`);
    if (/fantasy/.test(route)) return sheetOrGo(`/fantasy/${enc(m)}`);
    if (/\/challenges$/.test(route)) return sheetOrGo(`/predict/create?matchId=${enc(m)}`);
    setForm(f => (f === it.id ? undefined : it.id));
  };
  return (
    <View style={{ gap: spacing.s }}>
      <Text style={styles.h}>{tr(play.guide?.phase === 'after' ? 'After the match' : play.guide?.phase === 'before' ? 'Before the start' : 'Right now')}</Text>
      {items.map(it => (
        <View key={it.id} style={[styles.card, locked(it) && { opacity: 0.55 }]}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: locked(it) }} onPress={() => run(it)} style={{ gap: 2 }}>
            <Text style={styles.t}>{it.label}</Text>
            {locked(it) ? <Text style={styles.small}>{it.opens ? `Opens ${it.opens.replace(/^until /, 'when ')}` : 'Not available yet'}</Text> : it.why ? <Text style={styles.small}>{it.why}{it.closes ? ` · ${it.closes}` : ''}</Text> : null}
          </Pressable>
          {form === it.id ? <CollectForm it={it} matchId={m} done={() => setForm(undefined)} /> : null}
        </View>
      ))}
    </View>
  );
}

const asStream = (o: Option): MatchStream => ({ kind: o.kind === 'immerzap' ? 'immerzap' : 'embed', id: o.id, title: o.label, embed: o.embed, watch: o.watch, attribution: [o.by && `Streamed by ${o.by}`, o.platform && `on ${o.platform}`].filter(Boolean).join(' ') || undefined, by: { name: o.by, platform: o.platform, official: o.official } });

function StreamPicker({ play, matchId }: { play: PlayData; matchId: string }) {
  const sp = play.streamPicker;
  const options = sp?.options ?? [];
  const [pick, setPick] = useState<string | undefined>(undefined);
  const [menu, setMenu] = useState(false);
  const [offering, setOffering] = useState(false);
  const { signedIn } = useSession();
  const client = useQueryClient();
  const cur = options.find(o => o.id === (pick ?? sp?.defaultId)) ?? options[0];
  const [vals, setVals] = useState<Record<string, string>>({ platform: 'twitch', rightsConfirmed: 'false' });
  const offer = useMutation({
    mutationFn: () => api(sp!.offer!.route!, { body: { ...vals, rightsConfirmed: vals.rightsConfirmed === 'true' } }),
    onSuccess: () => { setOffering(false); client.invalidateQueries({ queryKey: ['match', matchId, 'play'] }); },
  });
  if (!options.length && !sp?.offer) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Text style={styles.h}>{tr('Watch')}</Text>
      {options.length ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: menu }} style={styles.drop} onPress={() => setMenu(m => !m)}>
            <Text style={styles.t} numberOfLines={1}>{cur?.label ?? 'Choose a stream'}</Text>
            <Text style={styles.small}>{menu ? '▴' : '▾'}</Text>
          </Pressable>
          {menu ? options.map(o => (
            <Pressable key={o.id} accessibilityRole="menuitem" accessibilityState={{ selected: o.id === cur?.id }} style={[styles.opt, o.id === cur?.id && styles.optOn]} onPress={() => { setPick(o.id); setMenu(false); }}>
              <Text style={styles.t} numberOfLines={1}>{o.label}</Text>
              <Text style={styles.small}>{[o.official ? 'Official' : null, o.by, o.platform, o.language, o.viewers ? `${o.viewers} watching` : null].filter(Boolean).join(' · ')}</Text>
            </Pressable>
          )) : null}
          {cur?.embed ? <Embed s={asStream(cur)} /> : cur && (cur.watch || cur.kind === 'immerzap') ? <ImmerzapStream s={asStream(cur)} /> : null}
        </>
      ) : sp?.empty ? <Muted>{sp.empty}</Muted> : null}
      {sp?.offer?.route && signedIn ? (
        <>
          <Button secondary label={offering ? 'Cancel' : 'Add your own stream'} onPress={() => setOffering(o => !o)} />
          {offering ? (
            <View style={styles.form}>
              <Wrap>{['twitch', 'youtube'].map(p => <Chip key={p} label={p === 'twitch' ? 'Twitch' : 'YouTube'} on={vals.platform === p} onPress={() => setVals(v => ({ ...v, platform: p }))} />)}</Wrap>
              <Field label={tr('Channel or video')} value={vals.ref ?? ''} onChangeText={v => setVals(s => ({ ...s, ref: v }))} autoCapitalize="none" />
              <Field label={tr('Title (optional)')} value={vals.title ?? ''} onChangeText={v => setVals(s => ({ ...s, title: v }))} />
              <Chip label={tr('This stream is mine to share')} on={vals.rightsConfirmed === 'true'} onPress={() => setVals(v => ({ ...v, rightsConfirmed: v.rightsConfirmed === 'true' ? 'false' : 'true' }))} />
              <Button label={tr('Offer stream')} busy={offer.isPending} disabled={!vals.ref || vals.rightsConfirmed !== 'true'} onPress={() => offer.mutate()} />
              <Problem error={offer.error} />
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function AiRooms({ rooms }: { rooms: AiRoom[] }) {
  const { signedIn } = useSession();
  const join = useMutation({
    mutationFn: async (r: AiRoom) => {
      // An AI room is public: join it by its id, no code needed (joining twice is fine).
      await api(`/fanrooms/${enc(r.roomId)}/join`, { method: 'POST' });
      return r.roomId;
    },
    onSuccess: id => go(`/fanroom/${enc(id)}`),
  });
  if (!rooms.length) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Text style={styles.h}>{tr('AI rooms')}</Text>
      {rooms.map(r => (
        <Pressable key={r.roomId} accessibilityRole="button" style={styles.card} onPress={() => (requireSignIn(signedIn) ? join.mutate(r) : undefined)}>
          <View style={styles.row}>
            <Text style={styles.badge}>{tr('AI ROOM')}</Text>
            <Text style={[styles.t, { flex: 1 }]} numberOfLines={1}>{r.name}</Text>
            {r.members != null ? <Text style={styles.small}>{r.members} {tr('in')}</Text> : null}
          </View>
        </Pressable>
      ))}
      <Problem error={join.error} />
    </View>
  );
}

const MINE: [string, string][] = [['picks', 'Picks'], ['fantasy', 'Fantasy'], ['rooms', 'Rooms'], ['challenges', 'Challenges'], ['squadBattles', 'Squad battles']];

/** What you have going on: counts, and the first few of each. */
export function MyPlay({ mine }: { mine?: PlayData['mine'] }) {
  const buckets = MINE.map(([k, label]) => [label, mine?.[k] as Bucket | undefined] as const).filter(([, b]) => b && typeof b === 'object' && (b.count ?? b.items?.length ?? 0) > 0);
  if (!buckets.length) return null;
  return (
    <View style={styles.card} testID="my-play">
      <Text style={styles.h}>{tr('My play')}</Text>
      {buckets.map(([label, b]) => (
        <View key={label} style={{ gap: 2 }}>
          <Text style={styles.t}>{label} · {b!.count ?? b!.items?.length}</Text>
          {(b!.items ?? []).slice(0, 3).map((i, n) => <Text key={itemId(i) ?? n} style={styles.small} numberOfLines={1}>{itemTitle(i)}</Text>)}
        </View>
      ))}
    </View>
  );
}

/** The "My play" shelf at the top of the Play container: everything across sports. */
export function MyPlayShelf() {
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: ['me', 'play'], enabled: signedIn, retry: false, staleTime: 60_000, queryFn: () => api<PlayData['mine']>('/sports/me/play') });
  return <MyPlay mine={q.data} />;
}

export function PlayTab({ data }: { data: MatchExperience }) {
  const { signedIn } = useSession();
  const q = usePlay(data);
  const play = q.data;
  if (!play) return q.isLoading ? <Muted>{tr('Loading…')}</Muted> : null;
  return (
    <View style={{ gap: spacing.l }}>
      <Guide data={data} play={play} />
      <StreamPicker play={play} matchId={data.matchId} />
      <AiRooms rooms={play.aiRooms ?? []} />
      {signedIn ? <MyPlay mine={play.mine} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  form: { gap: spacing.s, paddingTop: spacing.s },
  drop: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.m, paddingHorizontal: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface },
  opt: { padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, gap: 2 },
  optOn: { borderColor: colors.predict, backgroundColor: `${colors.predict}22` },
  badge: { color: colors.predict, borderWidth: 1, borderColor: colors.predict, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, fontSize: sizes.xs, fontWeight: '800', overflow: 'hidden' },
});
