/** Rivalry: who you beat and who beats you, invites to friends for a match, and the matches to play it on. Free picks, Points only. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { makeLink, shareTo } from '@/share/api';
import { api } from '@/api/http';
import { Button, Card, Chip, Empty, go, Heading, Loading, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { useChallenges } from '@/predict/api';
import { ChallengeCard, SignedIn } from '@/predict/parts';
import { enc } from '@/social/api';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { ContentItem } from '@/types/content';

interface Rival {
  userId: string; displayName?: string | null; youWon: number; theyWon: number; ties: number;
  streak: { holder: 'you' | 'them' | null; length: number }; isNemesis: boolean; youAreTheirNemesis: boolean; lossesToNemesis: number;
  revenges: number; revengePoints: number; recent: { matchId: string; result: 'won' | 'lost' | 'tie'; at?: string }[];
}
interface Me { enabled: boolean; nemesis: Rival | null; rivals: Rival[]; youAreNemesisOf: Rival[]; rules: { lossesForNemesis: number; revengeMultiplier: number }; note?: string }

const TABS = ['Summary', 'Rivals', 'Invite', 'Live', 'Upcoming'] as const;
type Tab = (typeof TABS)[number];
const nameOf = (r: { userId: string; displayName?: string | null }) => r.displayName || tr('A friend');

function useMatches() {
  return useQuery({ queryKey: ['matches', 'rivalry'], queryFn: () => api<{ items?: ContentItem[] }>('/sports/matches'), refetchInterval: 60_000 });
}
const matchesOf = (items: ContentItem[] | undefined) => (items ?? []).filter(i => i.contentType === 'betting.event' && i.info?.betting?.matchId);
const isLive = (i: ContentItem) => i.info?.isLive === true || i.info?.betting?.status === 'live';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={{ flex: 1, minWidth: 90, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.m, gap: 2 }}>
      <Text style={{ color: colors.text, fontSize: sizes.xl, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' }}>{label.toUpperCase()}</Text>
    </View>
  );
}

function Form({ r }: { r: Rival }) {
  return (
    <Wrap>
      {r.recent.slice(0, 8).map((x, n) => (
        <Text key={`${x.matchId}-${n}`} style={{ color: x.result === 'won' ? colors.win : x.result === 'lost' ? colors.live : colors.textMuted, fontWeight: '800', fontSize: sizes.s }}>{x.result === 'won' ? 'W' : x.result === 'lost' ? 'L' : 'T'}</Text>
      ))}
    </Wrap>
  );
}

function Summary({ me, toInvite }: { me: Me; toInvite: () => void }) {
  const won = me.rivals.reduce((a, r) => a + r.youWon, 0), lost = me.rivals.reduce((a, r) => a + r.theyWon, 0), ties = me.rivals.reduce((a, r) => a + r.ties, 0);
  const revenges = me.rivals.reduce((a, r) => a + r.revenges, 0), pts = me.rivals.reduce((a, r) => a + r.revengePoints, 0);
  return (
    <>
      <Wrap><Stat label={tr('Wins')} value={won} /><Stat label={tr('Losses')} value={lost} /><Stat label={tr('Ties')} value={ties} /></Wrap>
      <Wrap><Stat label={tr('Revenges')} value={revenges} /><Stat label={tr('Revenge points')} value={pts} /><Stat label={tr('Rivals')} value={me.rivals.length} /></Wrap>
      {me.nemesis ? (
        <Card title={`${tr('Your Nemesis')}: ${nameOf(me.nemesis)}`} detail={`${tr('They have beaten you')} ${me.nemesis.lossesToNemesis} ${tr('matches in a row')}`}>
          <Muted>{`${tr('Beat them in a match you both pick and your points are multiplied by')} ${me.rules.revengeMultiplier}.`}</Muted>
          <Button label={tr('INVITE THEM TO A MATCH')} onPress={toInvite} />
        </Card>
      ) : <Muted>{`${tr('You get a Nemesis when a friend beats you')} ${me.rules.lossesForNemesis} ${tr('matches in a row. Then beating them pays a Revenge Multiplier of')} ${me.rules.revengeMultiplier}x.`}</Muted>}
      {me.youAreNemesisOf.length ? <Muted>{`${tr('You are the Nemesis of')} ${me.youAreNemesisOf.map(nameOf).join(', ')}.`}</Muted> : null}
      {!me.rivals.length ? <><Empty>{tr('Predict the same matches as friends to start a rivalry.')}</Empty><Button label={tr('INVITE A FRIEND TO A MATCH')} onPress={toInvite} /></> : null}
    </>
  );
}

function Rivals({ me, challenge }: { me: Me; challenge: (p: Person) => void }) {
  if (!me.rivals.length) return <Empty>{tr('No rivalries yet. They start when you and a friend pick the same matches.')}</Empty>;
  return (
    <>
      {me.rivals.map(r => (
        <Card key={r.userId} title={`${nameOf(r)}${r.isNemesis ? ` · ${tr('Nemesis')}` : ''}`}
          detail={`${r.youWon} ${tr('won')} · ${r.theyWon} ${tr('lost')} · ${r.ties} ${tr('tied')}${r.streak.holder ? ` · ${r.streak.holder === 'you' ? tr('you lead by') : tr('they lead by')} ${r.streak.length}` : ''}`}>
          <Form r={r} />
          <Button secondary label={tr('CHALLENGE')} onPress={() => challenge({ userId: r.userId, displayName: r.displayName })} />
        </Card>
      ))}
    </>
  );
}

function Invite({ me, matches, friend, setFriend, match, setMatch }: { me: Me; matches: ContentItem[]; friend?: Person; setFriend: (p?: Person) => void; match?: string; setMatch: (m?: string) => void }) {
  const { user } = useSession();
  const following = useQuery({ queryKey: ['following', user?.userId], queryFn: () => api<{ items: Person[] }>(`/users/${enc(user!.userId)}/following`), enabled: !!user });
  const incoming = useChallenges();
  const friends = [...me.rivals.map(r => ({ userId: r.userId, displayName: r.displayName })), ...(following.data?.items ?? [])].filter((p, i, a) => a.findIndex(x => x.userId === p.userId) === i);
  const chosen = matches.find(m => m.info?.betting?.matchId === match);
  return (
    <>
      <Heading>{tr('1. Choose a friend')}</Heading>
      <Wrap>{friends.slice(0, 20).map(p => <Chip key={p.userId} label={personName(p)} on={friend?.userId === p.userId} onPress={() => setFriend(friend?.userId === p.userId ? undefined : p)} />)}</Wrap>
      <PeoplePicker label={tr('Find someone else')} picked={friend ? [friend.userId] : []} onPick={p => setFriend(friend?.userId === p.userId ? undefined : p)} />
      <Heading>{tr('2. Choose a match')}</Heading>
      {!matches.length ? <Muted>{tr('No matches right now.')}</Muted> : null}
      <Wrap>{matches.slice(0, 24).map(m => <Chip key={m.contentId} label={m.info?.title ?? 'Match'} on={match === m.info?.betting?.matchId} onPress={() => setMatch(match === m.info?.betting?.matchId ? undefined : m.info?.betting?.matchId)} />)}</Wrap>
      <Button label={friend && chosen ? `${tr('SEND INVITE TO')} ${personName(friend).toUpperCase()}` : tr('CHOOSE A FRIEND AND A MATCH')} disabled={!friend || !match}
        onPress={() => go(`/predict/create?matchId=${enc(match!)}&invite=${enc(friend!.userId)}&inviteName=${enc(personName(friend!))}`)} />
      <Heading>{tr('Invitations to you')}</Heading>
      {incoming.isLoading ? <Loading /> : null}
      {incoming.data && !incoming.data.length ? <Muted>{tr('No invitations right now.')}</Muted> : null}
      {(incoming.data ?? []).map(c => <ChallengeCard key={c.challengeId} c={c} />)}
    </>
  );
}

function MatchList({ items, empty, invite }: { items: ContentItem[]; empty: string; invite: (matchId: string) => void }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <>
      {items.map(m => {
        const id = m.info!.betting!.matchId!;
        return (
          <Card key={m.contentId} title={m.info?.title ?? 'Match'} detail={[m.info?.subtitle, m.info?.badgeLabel].filter(Boolean).join(' · ')} onPress={() => go(`/match/${enc(id)}`)}>
            <Button secondary label={tr('INVITE A FRIEND')} onPress={() => invite(id)} />
          </Card>
        );
      })}
    </>
  );
}

const STEPS = ['Predict the same matches as a friend.', 'Your rivalry starts and the score is kept.', 'Beat your Nemesis to earn a Revenge Multiplier.'];

function HowItWorks() {
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('How it works')}</Heading>
      <View style={st.list}>
        {STEPS.map((t, i) => (
          <View key={t} style={[st.step, i < STEPS.length - 1 && st.line]}>
            <View style={st.num}><Text style={st.numText}>{i + 1}</Text></View>
            <Text style={st.stepText}>{tr(t)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const Foot = () => <Text style={st.foot}>{tr('Rivalries only count between friends and circle-mates. Play Points have no cash value.')}</Text>;

/** What a rivalry looks like, with made-up people, so the first visit makes sense. */
function Sample() {
  return (
    <View style={{ gap: spacing.s }}>
      <Card title="Sample friend" detail={`3 ${tr('won')} · 1 ${tr('lost')} · 0 ${tr('tied')} · ${tr('you lead by')} 2`}><Text style={st.foot}>W W L W</Text></Card>
      <Text style={st.foot}>{tr('Sample, not a real person.')}</Text>
    </View>
  );
}

function EmptyHome({ pick, invite }: { pick: () => void; invite: () => void }) {
  const [sample, setSample] = useState(false);
  return (
    <>
      <View style={st.hero}>
        <Text style={st.heroTitle}>{tr('No rivalry yet')}</Text>
        <Text style={st.heroText}>{tr('Predict the same matches as friends to start a rivalry.')}</Text>
        <Button label={tr('Pick matches')} onPress={pick} />
        <Button secondary label={tr('Invite a friend')} onPress={invite} />
        <Text style={st.link} onPress={() => setSample(v => !v)}>{sample ? tr('Hide the sample') : tr('See how a rivalry will look')}</Text>
        {sample ? <Sample /> : null}
      </View>
      <HowItWorks />
      <Foot />
    </>
  );
}

/** Choose the match to play the rivalry on. */
function PickMatches({ matches, match, setMatch, next }: { matches: ContentItem[]; match?: string; setMatch: (m?: string) => void; next: () => void }) {
  return (
    <>
      <Muted>{tr('Predict the same matches as friends to start a rivalry.')}</Muted>
      {!matches.length ? <Empty>{tr('No matches right now. They show here when fixtures open.')}</Empty> : null}
      <View style={st.list}>
        {matches.slice(0, 24).map((m, i) => {
          const id = m.info!.betting!.matchId!;
          const on = match === id;
          return (
            <Pressable key={m.contentId} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setMatch(on ? undefined : id)} style={[st.matchRow, i < Math.min(matches.length, 24) - 1 && st.line, on && st.matchOn]}>
              <View style={st.matchHead}><Text style={st.small}>{`${tr('Match')} ${i + 1}`}</Text><Text style={st.small}>{[m.info?.subtitle, isLive(m) ? tr('Live') : ''].filter(Boolean).join(' · ')}</Text></View>
              <Text style={st.matchTitle}>{`${on ? '\u2713 ' : ''}${m.info?.title ?? tr('Match')}`}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button label={match ? tr('Continue') : tr('Choose a match')} disabled={!match} onPress={next} />
      <Foot />
    </>
  );
}

/** Share a link, or pick from friends. */
function InviteFriend({ me, match, friend, setFriend, pickMatch }: { me: Me; match?: string; friend?: Person; setFriend: (p?: Person) => void; pickMatch: () => void }) {
  const { user } = useSession();
  const following = useQuery({ queryKey: ['following', user?.userId], queryFn: () => api<{ items: Person[] }>(`/users/${enc(user!.userId)}/following`), enabled: !!user });
  const link = useQuery({ queryKey: ['rivalry-link', user?.userId], enabled: !!user, staleTime: 300_000, retry: false, queryFn: () => makeLink('profile', user!.userId, 'Join me on Immerzap. Predict the same matches and let us start a rivalry.') });
  const [copied, setCopied] = useState(false);
  const friends = [...me.rivals.map(r => ({ userId: r.userId, displayName: r.displayName, rival: true })), ...(following.data?.items ?? []).map(p => ({ ...p, rival: false }))].filter((p, i, a) => a.findIndex(x => x.userId === p.userId) === i);
  const l = link.data;
  const invite = (p: Person) => {
    if (!match) { setFriend(p); pickMatch(); return; }
    go(`/predict/create?matchId=${enc(match)}&invite=${enc(p.userId)}&inviteName=${enc(personName(p))}`);
  };
  return (
    <>
      <Muted>{tr('Rivalries start when you both predict the same matches.')}</Muted>
      <View style={st.hero}>
        <Text style={st.kicker}>{tr('YOUR INVITE LINK')}</Text>
        <View style={st.linkRow}>
          <Text style={st.linkBox} numberOfLines={1}>{l?.url ?? (link.isLoading ? '…' : tr('Sign in to get your link'))}</Text>
          <Pressable accessibilityRole="button" style={st.copy} disabled={!l} onPress={async () => { await Clipboard.setStringAsync(l!.url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            <Text style={st.copyText}>{copied ? `\u2713 ${tr('Copied')}` : tr('Copy link')}</Text>
          </Pressable>
        </View>
        <Wrap>
          <Chip label={tr('Messages')} disabled={!l} onPress={() => shareTo(l!, 'sms')} />
          <Chip label="WhatsApp" disabled={!l} onPress={() => shareTo(l!, 'whatsapp')} />
          <Chip label={tr('Email')} disabled={!l} onPress={() => { Linking.openURL(`mailto:?subject=${enc('Join me on Immerzap')}&body=${enc(l!.share.copy)}`).catch(() => undefined); }} />
        </Wrap>
      </View>
      <Heading>{tr('Or pick from your friends')}</Heading>
      <PeoplePicker label={tr('Find someone else')} picked={friend ? [friend.userId] : []} onPick={p => invite(p)} />
      {!friends.length ? <Muted>{tr('Follow people to see them here.')}</Muted> : (
        <View style={st.list}>
          {friends.slice(0, 20).map((p, i) => (
            <View key={p.userId} style={[st.friend, i < Math.min(friends.length, 20) - 1 && st.line]}>
              <View style={{ flex: 1 }}><Text style={st.matchTitle}>{personName(p)}</Text><Text style={st.small}>{p.rival ? tr('Rival') : tr('Friend')}</Text></View>
              <Pressable accessibilityRole="button" style={st.invite} onPress={() => invite(p)}><Text style={st.inviteText}>{tr('Invite')}</Text></Pressable>
            </View>
          ))}
        </View>
      )}
      {match ? <Muted>{tr('Invites go with the match you chose.')}</Muted> : <Muted>{tr('Tap Invite and you will choose the match next.')}</Muted>}
      <Foot />
    </>
  );
}

type View_ = 'home' | 'pick' | 'invite';

function Body() {
  const [view, setView] = useState<View_>('home');
  const [tab, setTab] = useState<Tab>('Summary');
  const [friend, setFriend] = useState<Person>();
  const [match, setMatch] = useState<string>();
  const me = useQuery({ queryKey: ['rivalries', 'me'], queryFn: () => api<Me>('/rivalries/me'), retry: false });
  const matches = useMatches();
  const all = matchesOf(matches.data?.items);
  const live = all.filter(isLive), soon = all.filter(m => !isLive(m));
  if (me.isLoading) return <Loading />;
  if (!me.data) return <Problem error={me.error} />;
  if (me.data.enabled === false) return <Empty>{tr('Rivalry is switched off right now.')}</Empty>;
  const inviteFor = (matchId: string) => { setMatch(matchId); setTab('Invite'); setView('home'); };
  const back = <Wrap><Chip label={`\u2190 ${tr('Back')}`} onPress={() => setView('home')} /></Wrap>;
  if (view === 'pick') return <>{back}<PickMatches matches={all} match={match} setMatch={setMatch} next={() => { if (friend && match) go(`/predict/create?matchId=${enc(match)}&invite=${enc(friend.userId)}&inviteName=${enc(personName(friend))}`); else setView('invite'); }} /></>;
  if (view === 'invite') return <>{back}<InviteFriend me={me.data} match={match} friend={friend} setFriend={setFriend} pickMatch={() => setView('pick')} /></>;
  if (!me.data.rivals.length && !me.data.nemesis && tab === 'Summary') return <EmptyHome pick={() => setView('pick')} invite={() => setView('invite')} />;
  return (
    <>
      <Wrap>{TABS.map(t => <Chip key={t} label={tr(t)} on={tab === t} onPress={() => setTab(t)} />)}</Wrap>
      {tab === 'Summary' ? <Summary me={me.data} toInvite={() => { if (me.data!.nemesis) setFriend({ userId: me.data!.nemesis.userId, displayName: me.data!.nemesis.displayName }); setView('pick'); }} /> : null}
      {tab === 'Rivals' ? <Rivals me={me.data} challenge={p => { setFriend(p); setView('pick'); }} /> : null}
      {tab === 'Invite' ? <Invite me={me.data} matches={all} friend={friend} setFriend={setFriend} match={match} setMatch={setMatch} /> : null}
      {tab === 'Live' ? <><Problem error={matches.error} /><MatchList items={live} empty={tr('No live matches right now.')} invite={inviteFor} /></> : null}
      {tab === 'Upcoming' ? <><Problem error={matches.error} /><MatchList items={soon} empty={tr('No matches coming up right now.')} invite={inviteFor} /></> : null}
    </>
  );
}

const st = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.l, gap: spacing.m },
  heroTitle: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  heroText: { color: colors.textMuted, fontSize: sizes.m, lineHeight: 22 },
  kicker: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1.5 },
  link: { color: colors.brand, fontSize: sizes.m, fontWeight: '700' },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m },
  num: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  numText: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '700' },
  stepText: { color: colors.text, fontSize: sizes.m, flex: 1 },
  foot: { color: colors.textDim, fontSize: sizes.xs, lineHeight: 18 },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  matchRow: { padding: spacing.m, gap: spacing.xs },
  matchOn: { backgroundColor: colors.surfaceHi },
  matchHead: { flexDirection: 'row', justifyContent: 'space-between' },
  matchTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  linkRow: { flexDirection: 'row', gap: spacing.s, alignItems: 'center' },
  linkBox: { flex: 1, color: colors.text, backgroundColor: colors.void, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.m, fontSize: sizes.s },
  copy: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingVertical: spacing.s + 2, paddingHorizontal: spacing.l },
  copyText: { color: colors.void, fontWeight: '800', fontSize: sizes.s },
  friend: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m },
  invite: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: spacing.s, paddingHorizontal: spacing.l },
  inviteText: { color: colors.text, fontWeight: '700', fontSize: sizes.s },
});

export default function RivalryScreen() {
  return (
    <Screen title={tr('Rivalry')}>
      <Muted>{tr('Beat your Nemesis for a Revenge Multiplier.')}</Muted>
      <SignedIn what="your rivalries"><Body /></SignedIn>
    </Screen>
  );
}
