/**
 * The Invisible Hand (v2), drawn like the design: a match lobby, your secret, then five rounds of
 * brief, pitch, secret offers, respond, market shock and accuse (and a final move in round 5),
 * with a powers panel, your live valuation and an end reveal. The server runs every rule and
 * price; this only shows what it sends and posts the player's move.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { namer, plainName, type Guide, type Room } from './api';

type Counts = Record<string, number>;

const GOODS: { id: string; name: string; icon: string; tone: string }[] = [
  { id: 'gold', name: 'Gold', icon: '🪙', tone: colors.warning },
  { id: 'tea', name: 'Tea', icon: '🍵', tone: colors.win },
  { id: 'spices', name: 'Spices', icon: '🌶', tone: colors.fantasy },
  { id: 'silk', name: 'Silk', icon: '🧵', tone: colors.immersive },
  { id: 'technology', name: 'Technology', icon: '💻', tone: colors.brand },
  { id: 'energy', name: 'Energy', icon: '⚡', tone: colors.vod },
];
const goodOf = (id: string) => GOODS.find(g => g.id === id) ?? { id, name: id, icon: '◆', tone: colors.textMuted };
const PHASES = ['brief', 'pitch', 'offers', 'respond', 'shock', 'accuse'];
const PHASE_TITLE: Record<string, string> = { brief: 'MARKET BRIEF', pitch: 'PITCH', offers: 'SECRET OFFERS', respond: 'RESPOND', shock: 'MARKET SHOCK', accuse: 'ACCUSE', final: 'FINAL ACTION' };
const CLAIMS: { type: string; label: string; hint: string }[] = [
  { type: 'buying', label: 'Buying X', hint: 'Signal that you want to buy' },
  { type: 'crash', label: 'X will crash', hint: 'Predict the price falls' },
  { type: 'pay_well', label: 'I’ll pay well for X', hint: 'Signal a generous price' },
  { type: 'distrust', label: 'Don’t trust X', hint: 'Warn others off a good' },
];
const POWER_HELP: Record<string, string> = {
  shield: 'Protects your Favourite from dropping to 2× if someone accuses you correctly. Play it in Secret Offers.',
  strike: 'Pick a rival. Their sent offers still trade this round but do not move prices.',
  freeze: 'Pick a good. Its price cannot move this round.',
  spyglass: 'Privately see who made one completed trade.',
};

const clock = (s?: number) => (s === undefined ? '·' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const sum = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);
/** The server sends goods as lists (["tea","tea"]); the screens work with counts. */
const toCounts = (v: unknown): Counts => Array.isArray(v) ? (v as string[]).reduce<Counts>((a, g) => ({ ...a, [g]: (a[g] ?? 0) + 1 }), {}) : ((v as Counts) ?? {});
const toList = (c: Counts): string[] => Object.entries(c).flatMap(([g, n]) => Array<string>(n).fill(g));
/** Price history arrives as [{round, prices}]; the table wants a column per round for each good. */
const historyByGood = (h: unknown): Record<string, number[]> => {
  if (!Array.isArray(h)) return (h as Record<string, number[]>) ?? {};
  const out: Record<string, number[]> = {};
  for (const row of h as { prices: Counts }[]) for (const [g, v] of Object.entries(row.prices ?? {})) (out[g] ??= []).push(v);
  return out;
};
/** A host fact is sometimes text and sometimes {good, price}; never draw an object as text. */
const plain = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  const o = v as { good?: string; price?: number; text?: string };
  if (o.text) return String(o.text);
  if (o.good !== undefined) return `${goodOf(String(o.good)).name}${o.price !== undefined ? ` · ${tr('Price')} ${o.price}` : ''}`;
  return '';
};
/** One plain line saying what to do in this step, shown under the round bar. */
const nowLine = (phase: string): string | undefined => ({
  brief: tr('NOW: read the market and tap Ready. Prices and your hand stay on screen.'),
  pitch: tr('NOW: say one thing about one good. It can be a bluff. Everyone sees it.'),
  offers: tr('NOW: send up to two secret swaps. Give a good, ask for a good.'),
  respond: tr('NOW: accept the offers you like. Accept none to keep your hand.'),
  final: tr('NOW: last round. Hold, Double Down or Reverse before prices move.'),
  shock: tr('NOW: nothing to do. Watch the prices move.'),
  accuse: tr('NOW: name a rival and the good you think is their favourite, or skip.'),
})[phase];
const describe = (c: Counts) => Object.entries(c).filter(([, n]) => n > 0).map(([g, n]) => `${n} ${goodOf(g).name}`).join(' + ') || '—';

function Pill({ text, tone = colors.brandHi }: { text: string; tone?: string }) {
  return <View style={[s.pill, { borderColor: `${tone}88`, backgroundColor: `${tone}18` }]}><Text style={[s.pillText, { color: tone }]}>{text}</Text></View>;
}

function Panel({ title, tone, right, children }: { title?: string; tone?: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <View style={[s.panel, tone ? { borderColor: `${tone}88`, backgroundColor: `${tone}12` } : null]}>
      {title || right ? <View style={s.panelHead}><Text style={[s.panelTitle, tone ? { color: tone } : null]}>{title}</Text>{right}</View> : null}
      {children}
    </View>
  );
}

function Avatar({ name, size = 34, tone = colors.brand }: { name: string; size?: number; tone?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: tone, backgroundColor: `${tone}22`, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontWeight: '900', fontSize: size * 0.4 }}>{plainName(name).slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

/** A good as a tappable tile: icon, name and a small line (count, price). */
function GoodTile({ id, line, on, tag, dim, onPress }: { id: string; line?: string; on?: boolean; tag?: string; dim?: boolean; onPress?: () => void }) {
  const g = goodOf(id);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={g.name} disabled={!onPress} onPress={onPress}
      style={[s.tile, on && { borderColor: g.tone, backgroundColor: `${g.tone}1F` }, dim && { opacity: 0.4 }]}>
      <Text style={{ fontSize: 22 }}>{g.icon}</Text>
      <Text style={s.tileName}>{g.name}</Text>
      {line ? <Text style={s.tileLine}>{line}</Text> : null}
      {tag ? <Text style={[s.tileTag, { color: g.tone }]}>{tag}</Text> : null}
    </Pressable>
  );
}

/** Public prices by round, with the move since the last round. */
function Prices({ room }: { room: Room }) {
  const prices: Counts = room.public?.prices ?? {};
  const hist = historyByGood(room.public?.history);
  const cols = Math.max(0, ...Object.values(hist).map(h => h.length - 1));
  return (
    <Panel title={tr('PRICES NOW')} right={<Pill text={`${tr('Range')} ${(room.public?.range ?? [1, 6]).join('–')}`} tone={colors.ar} />}>
      <View style={s.priceHead}>
        <Text style={[s.priceCell, { flex: 2, textAlign: 'left' }]}>{tr('GOOD')}</Text>
        {Array.from({ length: cols }, (_, i) => <Text key={i} style={s.priceCell}>R{i + 1}</Text>)}
        <Text style={[s.priceCell, { flex: 1.4 }]}>{tr('NOW')}</Text>
      </View>
      {GOODS.map(g => {
        const h = hist[g.id] ?? [];
        const now = prices[g.id] ?? h[h.length - 1] ?? 3;
        const prev = h.length > 1 ? h[h.length - 2] : now;
        return (
          <View key={g.id} style={s.priceRow}>
            <Text style={[s.priceName, { flex: 2, color: g.tone }]}>● {g.name}</Text>
            {Array.from({ length: cols }, (_, i) => <Text key={i} style={s.priceCell}>{h[i + 1] ?? '·'}</Text>)}
            <Text style={[s.priceNow, { flex: 1.4, color: now > prev ? colors.win : now < prev ? colors.loss : colors.text }]}>{now}{now > prev ? ' ▲' : now < prev ? ' ▼' : ' ='}</Text>
          </View>
        );
      })}
    </Panel>
  );
}

function Steps({ phase }: { phase: string }) {
  const at = PHASES.indexOf(phase === 'final' ? 'accuse' : phase);
  return <View style={s.steps}>{PHASES.map((p, i) => <View key={p} style={[s.step, i <= at && { backgroundColor: colors.win }, i === at && { backgroundColor: colors.warning }]} />)}</View>;
}

function HowTo({ guide, onClose }: { guide?: Guide; onClose: () => void }) {
  const rounds = [
    ['Brief', 'The AI host shares a line and the public prices. If it is a guess, it is tagged AI Rumour.'],
    ['Pitch', 'Post one structured claim. It becomes public and may be a lie.'],
    ['Offers', 'Secretly offer 1–2 goods for 1–2 goods to a named player, with an optional preset message.'],
    ['Respond', 'Accept or reject incoming offers. If one item is in two accepted deals, keep one.'],
    ['Shock', 'Anonymous trades move prices. Buys minus sells per good, capped at one level per round.'],
    ['Accuse', 'Name one opponent and their Favourite, or skip. Correct accusers score.'],
  ];
  return (
    <View style={{ gap: spacing.m }}>
      <Text style={s.hero}>{tr('Read the market. Hide your hand.')}</Text>
      <Text style={s.body}>{guide?.goal ?? tr('Trade secretly, bluff in public, and finish with the most points after five rounds.')}</Text>
      {rounds.map(([t, d], i) => <Panel key={t}><View style={s.row}><View style={s.stepNo}><Text style={s.stepNoText}>{i + 1}</Text></View><View style={{ flex: 1 }}><Text style={s.bold}>{tr(t)}</Text><Text style={s.body}>{tr(d)}</Text></View></View></Panel>)}
      {guide?.scoring ? <Panel title={tr('SCORING')}><Text style={s.body}>{guide.scoring}</Text></Panel> : null}
      <Button label={tr('CLOSE AND KEEP PLAYING')} onPress={onClose} />
    </View>
  );
}

interface Props {
  room: Room; me: string; busy: boolean; left?: number; host: boolean;
  send: (move: Record<string, unknown>) => void;
  start: () => void; startBusy: boolean;
  invite?: ReactNode; voice?: ReactNode; guide?: Guide;
  onAgain?: () => void;
}

export function InvisibleHand({ room, me, busy, left, host, send, start, startBusy, invite, voice, guide, onAgain }: Props) {
  const name = namer(room.players);
  const pub = room.public ?? {};
  const mine = room.you?.private ?? {};
  const phase = room.phase ?? 'brief';
  const round: number = room.round ?? 1;
  const hand: Counts = mine.hand ?? {};
  const prices: Counts = pub.prices ?? {};
  const fav: string = mine.favourite ?? '';
  const canAct = !!room.you?.yourTurn && !room.you?.moved;
  const key = `${round}:${phase}`;
  const claimOf = (uid: string): string => {
    const c = pub.claims?.[uid] as { type: string; good: string } | undefined;
    return c ? String(pub.claimTypes?.[c.type] ?? c.type).replace('X', goodOf(c.good).name) : '';
  };

  const [view, setView] = useState<'main' | 'hand' | 'powers' | 'help'>('main');
  const [share, setShare] = useState(false);
  const [secretSeen, setSecretSeen] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [claim, setClaim] = useState<{ type?: string; good?: string }>({});
  const [offer, setOffer] = useState<{ to?: string; give: Counts; want: Counts; message?: string; influence?: boolean }>({ give: {}, want: {} });
  const [sent, setSent] = useState<string[]>([]);
  const [accept, setAccept] = useState<Record<string, boolean>>({});
  const [accuse, setAccuse] = useState<{ target?: string; good?: string }>({});
  const [final, setFinal] = useState<{ kind?: 'hold' | 'double_down' | 'reverse'; good?: string }>({});
  const [power, setPower] = useState<{ id?: string; target?: string }>({});
  useEffect(() => { setClaim({}); setOffer({ give: {}, want: {} }); setSent([]); setAccept({}); setAccuse({}); setFinal({}); setPower({}); setView('main'); }, [key]);

  const others = room.players.filter(p => p.userId !== me && !p.left);
  const tag = (p: Room['players'][number]) => (p.ai || p.bot ? (p as { ai_profile?: { difficulty?: string } }).ai_profile?.difficulty ? `AI · ${(p as { ai_profile?: { difficulty?: string } }).ai_profile!.difficulty}` : 'AI' : tr('Human'));

  const frame = (body: ReactNode, head?: ReactNode) => (
    <View style={s.root}>
      <View style={s.top}>
        <Text style={s.title}>{tr('The Invisible Hand')}</Text>
        <View style={s.row}>
          {room.status === 'playing' ? <Pressable accessibilityRole="button" onPress={() => setView(view === 'hand' ? 'main' : 'hand')} style={s.ghost}><Text style={s.ghostText}>{view === 'hand' ? tr('Back') : tr('My hand')}</Text></Pressable> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={tr('How to play')} onPress={() => setView(view === 'help' ? 'main' : 'help')} style={s.helpBtn}><Text style={s.ghostText}>{view === 'help' ? '×' : '?'}</Text></Pressable>
        </View>
      </View>
      {head}
      {view === 'help' ? <HowTo guide={guide} onClose={() => setView('main')} /> : body}
    </View>
  );

  const head = room.status === 'playing' ? (
    <>
      <View style={s.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.kicker}>{tr('ROUND')} {round} {tr('OF')} {room.rounds ?? 5} · {tr(PHASE_TITLE[phase] ?? phase.toUpperCase())}</Text>
          <Text style={s.hint}>{room.title ?? tr('Casual match')}</Text>
        </View>
        {left !== undefined ? <Pill text={clock(left)} tone={left <= 5 ? colors.live : colors.warning} /> : null}
      </View>
      <Steps phase={phase} />
      {nowLine(phase) ? <Text style={s.nowLine}>{nowLine(phase)}</Text> : null}
      {(room.you?.extensionsLeft ?? 0) > 0 && ['pitch', 'offers', 'respond'].includes(phase) ? <Button secondary label={tr('NEED MORE TIME? +15 SECONDS')} busy={busy} onPress={() => send({ extend: true })} /> : null}
    </>
  ) : null;

  // ---------------- Lobby
  if (room.status === 'lobby') {
    const n = room.players.length;
    return frame(
      <>
        <Panel title={tr('ROOM CODE')} right={<Pill text={pub.visibility === 'private' ? tr('Private') : tr('Public')} tone={colors.ar} />}>
          <Text style={s.code} selectable>{room.code}</Text>
          <Text style={s.hint}>{n} {tr('players')} · {tr('4–12 players · 13+ · free to play')}{room.ranked ? ` · ${tr('Ranked')}` : ` · ${tr('Casual, no Rank Points lost')}`}</Text>
          {invite}
        </Panel>
        <Panel title={tr('SEATS')} right={<Pill text={`${n} ${tr('of')} ${pub.seats ?? 12} ${tr('filled')}`} tone={colors.win} />}>
          {room.players.map((p, i) => (
            <View key={p.userId} style={s.seatRow}>
              <Text style={s.seatNo}>{i + 1}</Text>
              <Avatar name={p.name} tone={p.userId === me ? colors.win : colors.brand} />
              <View style={{ flex: 1 }}><Text style={s.bold}>{plainName(p.name)}{p.userId === me ? ` (${tr('You')})` : ''}</Text><Text style={s.hint}>{p.userId === room.hostId ? tr('Host') : ''}</Text></View>
              <Pill text={tag(p)} tone={p.ai || p.bot ? colors.immersive : colors.brandHi} />
            </View>
          ))}
        </Panel>
        {voice}
        {host ? <Button label={n >= 4 ? `${tr('START MATCH')} · ${n} ${tr('PLAYERS')}` : tr('NEED AT LEAST 4 PLAYERS')} disabled={n < 4} busy={startBusy} onPress={start} />
          : <Text style={s.hintC}>{tr('Waiting for the host to start.')}</Text>}
      </>,
    );
  }

  // ---------------- Finished: end reveal
  if (room.status === 'finished') {
    const rv = room.summary ?? room.lastReveal?.reveal ?? {};
    const standings: { userId: string; rank: number; score: number; rankPointsDelta?: number | null; favourite?: string; mission?: { text: string } | string; missionDone?: boolean; biggestBluff?: { text?: string; claim?: { text?: string }; round: number; believedBy: string[] | number } }[] = rv.standings ?? [];
    const mineRow = standings.find(r => r.userId === me);
    const top = standings[0];
    const awards: { title: string; userId: string }[] = rv.awards ?? [];
    return frame(
      <>
        <Panel title={tr('YOUR PLACING')} right={<Pill text={`+${room.you?.score ?? 0} ${tr('Play Points')}`} tone={colors.win} />}>
          <Text style={s.big}>{mineRow ? `${mineRow.rank}${['st', 'nd', 'rd'][mineRow.rank - 1] ?? 'th'}` : '—'}</Text>
          {mineRow ? <Text style={s.body}>{mineRow.score} {tr('final score')}{top && top.userId !== me ? `, ${top.score - mineRow.score} ${tr('behind')} ${name(top.userId)}` : ''}</Text> : null}
          {mineRow?.rankPointsDelta != null && room.ranked ? <Pill text={`${mineRow.rankPointsDelta > 0 ? '+' : ''}${mineRow.rankPointsDelta} ${tr('Rank Points')}`} tone={mineRow.rankPointsDelta >= 0 ? colors.win : colors.loss} /> : <Text style={s.hint}>{tr('Casual, private and AI matches never cost Rank Points.')}</Text>}
          <Text style={s.hint}>{tr('Points have no cash value. Play Points are cosmetic progression only.')}</Text>
        </Panel>
        <Panel title={tr('FINAL STANDINGS')}>
          {standings.map(r => (
            <View key={r.userId} style={[s.seatRow, r.userId === me && { borderColor: colors.win, borderWidth: 1, borderRadius: radius.md, padding: 6 }]}>
              <Text style={s.seatNo}>{r.rank}</Text>
              <View style={{ flex: 1 }}><Text style={s.bold}>{r.userId === me ? tr('You') : name(r.userId)}</Text><Text style={s.hint}>{tag(room.players.find(p => p.userId === r.userId) ?? room.players[0])}</Text></View>
              <Text style={s.score}>{r.score}</Text>
            </View>
          ))}
        </Panel>
        {mineRow ? (
          <Panel title={tr('YOUR SECRETS REVEALED')}>
            <Text style={s.body}>{tr('Favourite')}: {goodOf(mineRow.favourite ?? fav).name}</Text>
            <Text style={s.body}>{tr('Mission')}: {typeof mineRow.mission === 'object' ? mineRow.mission.text : mineRow.mission ?? mine.mission?.text ?? '—'} {mineRow.missionDone ? '✓ +10' : ''}</Text>
          </Panel>
        ) : null}
        {mineRow?.biggestBluff ? (
          <Panel title={tr('BIGGEST BLUFF')} tone={colors.warning} right={<Pill text={`${tr('Round')} ${mineRow.biggestBluff.round}`} tone={colors.warning} />}>
            {(mineRow.biggestBluff.claim?.text ?? mineRow.biggestBluff.text) ? <Text style={s.quote}>“{mineRow.biggestBluff.claim?.text ?? mineRow.biggestBluff.text}”</Text> : null}
            <Text style={s.hint}>{tr('Believed by')} {Array.isArray(mineRow.biggestBluff.believedBy) ? mineRow.biggestBluff.believedBy.length : mineRow.biggestBluff.believedBy} {tr('players')}. {tr('Shared only if you choose to.')}</Text>
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: share }} onPress={() => setShare(!share)} style={s.toggle}>
              <Text style={s.body}>{tr('Share my bluff card')}</Text><Pill text={share ? tr('On') : tr('Off')} tone={share ? colors.win : colors.textDim} />
            </Pressable>
          </Panel>
        ) : null}
        {awards.length ? <Panel title={tr('AWARDS')}>{awards.map((a, i) => <Text key={`${a.title}-${i}`} style={s.body}>🏅 {a.title}: {name(a.userId)}</Text>)}</Panel> : null}
        {onAgain ? <Button label={tr('REMATCH')} onPress={onAgain} /> : null}
      </>,
    );
  }

  // ---------------- Playing

  const valuation = mine.valuation as { plain?: number; projected?: number; favouriteMultiplier?: number; exposed?: boolean } | undefined;

  const handPanel = (
    <>
      <Panel title={`${tr('YOUR HAND')} · ${sum(hand)} ${tr('GOODS')}`} right={<Pill text={tr('Only you see this')} tone={colors.ar} />}>
        <View style={s.grid}>{GOODS.map(g => <GoodTile key={g.id} id={g.id} line={`×${hand[g.id] ?? 0}`} tag={g.id === fav ? tr('Fav') : undefined} on={g.id === fav} dim={!hand[g.id]} />)}</View>
      </Panel>
      {valuation ? (
        <Panel title={tr('YOUR VALUATION')} tone={colors.warning} right={<Pill text={tr('Only you can see this')} tone={colors.warning} />}>
          <View style={s.row}>
            <View style={s.cell}><Text style={s.hint}>{tr('Plain value')}</Text><Text style={s.big}>{valuation.plain ?? 0}</Text></View>
            <Text style={s.big}>→</Text>
            <View style={s.cell}><Text style={s.hint}>{tr('Projected with Favourite')}</Text><Text style={[s.big, { color: colors.warning }]}>{valuation.projected ?? 0}</Text></View>
          </View>
          <Text style={s.hint}>{tr('Favourite')} {goodOf(fav).name} ({valuation.favouriteMultiplier ?? 3}×). {valuation.exposed ? tr('You were exposed: it counts 2×.') : tr('If an opponent exposes it, it drops to 2× unless your Shield protects it.')}</Text>
        </Panel>
      ) : null}
      <Panel title={tr('GOODS, HELD AND PRICE')}>
        {GOODS.map(g => <View key={g.id} style={s.priceRow}><Text style={[s.priceName, { flex: 2, color: g.tone }]}>● {g.name}{g.id === fav ? ` (${tr('Fav')})` : ''}</Text><Text style={s.priceCell}>{hand[g.id] ?? 0}</Text><Text style={s.priceCell}>{prices[g.id] ?? 3}</Text><Text style={s.priceNow}>{(hand[g.id] ?? 0) * (prices[g.id] ?? 3)}</Text></View>)}
      </Panel>
      {mine.mission?.text ? <Panel title={tr('YOUR MISSION')} right={<Pill text="+10" tone={colors.win} />}><Text style={s.body}>{mine.mission.text}</Text></Panel> : null}
    </>
  );

  if (view === 'hand') return frame(handPanel, head);

  // Your secret (round 1, once)
  if (round === 1 && phase === 'brief' && !secretSeen && fav) {
    const g = goodOf(fav);
    return frame(
      <>
        <Text style={s.hero}>{tr('YOUR SECRET')}</Text>
        <Panel tone={colors.ar}><Text style={s.body}>{tr('Only you can see this. Not your table, not even the AI seats. Do not screenshot it or say it out loud.')}</Text></Panel>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Show my secret')} onPressIn={() => setShowSecret(true)} onPressOut={() => setShowSecret(false)}>
          <View style={[s.secret, { borderColor: g.tone }]}>
            {showSecret ? (
              <>
                <Text style={s.hint}>{tr('YOUR SECRET FAVOURITE')}</Text>
                <Text style={{ fontSize: 48 }}>{g.icon}</Text>
                <Text style={[s.big, { color: g.tone }]}>{g.name.toUpperCase()}</Text>
                <Text style={s.body}>3× {tr('value while your secret holds')}</Text>
                {mine.mission?.text ? <Text style={[s.body, { textAlign: 'center' }]}>{tr('Mission')}: {mine.mission.text}</Text> : null}
              </>
            ) : <Text style={s.bold}>{tr('Press and hold to show your secret')}</Text>}
          </View>
        </Pressable>
        <Panel><Text style={s.body}>3× {g.name} {tr('count triple at the end while hidden.')} 2× {tr('if an opponent correctly exposes it.')}</Text></Panel>
        <Button label={tr('READY · I’VE SEEN MY SECRET')} onPress={() => { setSecretSeen(true); if (canAct) send({ ready: true }); }} />
      </>,
      head,
    );
  }

  let body: ReactNode;

  if (phase === 'brief') {
    const host_ = pub.host as { name?: string; line?: unknown; tag?: string; fact?: unknown } | undefined;
    body = (
      <>
        <Text style={s.hero}>{tr('ROUND')} {round} {tr('BRIEF')}</Text>
        <Panel title={tr('MARKET HOST')} right={host_?.tag ? <Pill text={host_.tag === 'rumour' ? tr('AI Rumour · uncertain') : tr('Fact')} tone={host_.tag === 'rumour' ? colors.warning : colors.win} /> : undefined}>
          <View style={s.row}><Avatar name="AI" tone={colors.immersive} /><Text style={[s.quote, { flex: 1 }]}>“{plain(host_?.line) || tr('The market is quiet.')}”</Text></View>
          {plain(host_?.fact) ? <Panel tone={colors.win}><Text style={s.body}>{tr('Host fact')}: {plain(host_?.fact)}</Text></Panel> : null}
          <Text style={s.hint}>{tr('The rumour is a guess, not a fact. The host AI sees only public logs.')}</Text>
        </Panel>
        <Prices room={room} />
        {canAct ? <Button label={tr('CONTINUE TO PITCH')} busy={busy} onPress={() => send({ ready: true })} /> : <Text style={s.hintC}>{tr('The pitch opens in a moment.')}</Text>}
      </>
    );
  } else if (phase === 'pitch') {
    const ok = !!claim.type && !!claim.good;
    body = (
      <>
        <Text style={s.hero}>{tr('MAKE YOUR PITCH')}</Text>
        <Text style={s.body}>{tr('Pick one claim and one good. Everyone sees it. It does not have to be true.')}</Text>
        <Panel title={`1 · ${tr('PICK A GOOD')}`} right={<Text style={s.hint}>{tr('Price now')}</Text>}>
          <View style={s.grid}>{GOODS.map(g => <GoodTile key={g.id} id={g.id} line={`${tr('Price')} ${prices[g.id] ?? 3} · ${tr('hold')} ${hand[g.id] ?? 0}`} on={claim.good === g.id} onPress={() => setClaim(x => ({ ...x, good: g.id }))} />)}</View>
        </Panel>
        <Panel title={`2 · ${tr('WHAT DO YOU SAY ABOUT IT?')}`} right={<Pill text={tr('Structured only')} tone={colors.ar} />}>
          {CLAIMS.map(c => {
            const label = tr(c.label).replace(/\bX\b/, claim.good ? goodOf(claim.good).name : tr('the good'));
            return (
              <Pressable key={c.type} accessibilityRole="button" accessibilityLabel={label} onPress={() => setClaim(x => ({ ...x, type: c.type }))} style={[s.opt, claim.type === c.type && s.optOn]}>
                <Text style={s.bold}>{label}</Text><Text style={s.hint}>{tr(c.hint)}</Text>
              </Pressable>
            );
          })}
        </Panel>
        {Object.keys(pub.claims ?? {}).length ? <Panel title={tr('CLAIMS SO FAR')}>{Object.keys(pub.claims).map(uid => <Text key={uid} style={s.body}>{name(uid)}: “{claimOf(uid)}”</Text>)}</Panel> : null}
        {room.you?.moved ? <Text style={s.hintC}>{tr('Claim posted. Waiting for the others.')}</Text> : (
          <View style={s.row}><View style={{ flex: 1 }}><Button secondary label={tr('SKIP')} busy={busy} onPress={() => send({ skip: true })} /></View><View style={{ flex: 2 }}><Button label={tr('POST CLAIM')} disabled={!ok} busy={busy} onPress={() => send({ claim })} /></View></View>
        )}
      </>
    );
  } else if (phase === 'offers') {
    if (view === 'powers') {
      const held: string[] = (mine.powers ?? []).map((x: unknown) => (typeof x === 'string' ? x : (x as { id: string }).id));
      const powers: { id: string; state: string; how?: string; cost?: string }[] = ['shield', 'strike', 'freeze', 'spyglass'].map(id => ({ id, state: held.includes(id) ? 'ready' : 'locked', how: 'Earned in the match' }));
      const ready = powers.filter(p => p.state === 'ready').length;
      body = (
        <>
          <Text style={s.hero}>{tr('POWERS')}</Text>
          <Text style={s.body}>{tr('Four powers change the table. Earned in the match or given equally to everyone. You may hold two at most and play one per round.')}</Text>
          <Panel tone={ready ? colors.win : undefined}><Text style={s.body}>{ready} {tr('power ready now.')}</Text></Panel>
          {powers.map(p => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.id} disabled={p.state !== 'ready'} onPress={() => setPower({ id: p.id })} style={[s.opt, power.id === p.id && s.optOn, p.state !== 'ready' && { opacity: 0.55 }]}>
              <View style={s.panelHead}><Text style={s.bold}>{p.id.toUpperCase()}</Text><Pill text={p.state === 'ready' ? tr('Earned · Available') : p.state === 'used' ? tr('Used') : tr('Locked')} tone={p.state === 'ready' ? colors.win : colors.textDim} /></View>
              <Text style={s.hint}>{tr(POWER_HELP[p.id] ?? '')}</Text>
              {p.how && p.state === 'locked' ? <Text style={s.hint}>{p.how}</Text> : null}
            </Pressable>
          ))}
          {power.id === 'strike' ? <Panel title={tr('PICK A RIVAL')}>{others.map(p => <Pressable key={p.userId} accessibilityRole="button" accessibilityLabel={plainName(p.name)} onPress={() => setPower(x => ({ ...x, target: p.userId }))} style={[s.opt, power.target === p.userId && s.optOn]}><Text style={s.bold}>{plainName(p.name)}</Text></Pressable>)}</Panel> : null}
          {power.id === 'freeze' ? <Panel title={tr('PICK A GOOD')}><View style={s.grid}>{GOODS.map(g => <GoodTile key={g.id} id={g.id} on={power.target === g.id} onPress={() => setPower(x => ({ ...x, target: g.id }))} />)}</View></Panel> : null}
          <View style={s.row}>
            <View style={{ flex: 1 }}><Button secondary label={tr('BACK')} onPress={() => setView('main')} /></View>
            <View style={{ flex: 2 }}><Button label={power.id ? `${tr('USE')} ${power.id.toUpperCase()}` : tr('PICK A POWER')} disabled={!power.id || ((power.id === 'strike' || power.id === 'freeze') && !power.target)} busy={busy}
              onPress={() => { send({ power: { id: power.id, ...(power.target ? { target: power.target } : {}) } }); setView('main'); }} /></View>
          </View>
        </>
      );
    } else {
      const enough = !!offer.to && sum(offer.give) > 0 && sum(offer.want) > 0 && sum(offer.give) <= 2 && sum(offer.want) <= 2;
      // Why the button is off, in plain words.
      const why = sent.length >= 2 ? tr('You have sent both offers.')
        : !offer.to ? tr('Choose who to send it to (step 1).')
        : sum(offer.give) < 1 ? tr('Choose 1 or 2 goods you give (step 2). You can only give goods you hold.')
        : sum(offer.want) < 1 ? tr('Choose 1 or 2 goods you want (step 3).')
        : sum(offer.give) > 2 || sum(offer.want) > 2 ? tr('At most 2 goods each way.') : '';
      const adjust = (side: 'give' | 'want', id: string, d: number) => setOffer(o => {
        const cur = o[side][id] ?? 0;
        const max = side === 'give' ? hand[id] ?? 0 : 2;
        const next = Math.max(0, Math.min(max, cur + d));
        return { ...o, [side]: { ...o[side], [id]: next } };
      });
      body = (
        <>
          <Panel title={`${tr('YOUR HAND')} · ${sum(hand)} ${tr('GOODS')}`} tone={colors.warning} right={<Pill text={tr('Only you see this')} tone={colors.ar} />}>
            <View style={s.grid}>{GOODS.map(g => <GoodTile key={g.id} id={g.id} line={`×${hand[g.id] ?? 0}`} tag={g.id === fav ? tr('Fav') : undefined} dim={!hand[g.id]} />)}</View>
          </Panel>
          <Text style={s.hero}>{tr('BUILD OFFER')}</Text>
          <Panel title={`1 · ${tr('SEND TO')}`}>
            {others.map(p => (
              <Pressable key={p.userId} accessibilityRole="button" accessibilityLabel={plainName(p.name)} onPress={() => setOffer(o => ({ ...o, to: p.userId }))} style={[s.seatRow, s.opt, offer.to === p.userId && s.optOn]}>
                <Avatar name={p.name} /><View style={{ flex: 1 }}><Text style={s.bold}>{plainName(p.name)}</Text><Text style={s.hint}>{claimOf(p.userId)}</Text></View>
                <Pill text={tag(p)} tone={p.ai || p.bot ? colors.immersive : colors.brandHi} />
              </Pressable>
            ))}
          </Panel>
          {(['give', 'want'] as const).map((side, n) => (
            <Panel key={side} title={`${n + 2} · ${side === 'give' ? tr('YOU GIVE (1–2 GOODS)') : tr('YOU WANT (1–2 GOODS)')}`}>
              {GOODS.map(g => (
                <View key={g.id} style={s.stepper}>
                  <Text style={[s.bold, { flex: 1 }]}>{g.icon} {g.name}{side === 'give' ? ` · ${tr('hold')} ${hand[g.id] ?? 0}` : ''}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${g.name} ${side} minus`} onPress={() => adjust(side, g.id, -1)} style={s.sq}><Text style={s.sqText}>−</Text></Pressable>
                  <Text style={[s.bold, { width: 22, textAlign: 'center' }]}>{offer[side][g.id] ?? 0}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${g.name} ${side} plus`} onPress={() => adjust(side, g.id, 1)} style={s.sq}><Text style={s.sqText}>+</Text></Pressable>
                </View>
              ))}
            </Panel>
          ))}
          <Panel title={`4 · ${tr('PRESET MESSAGE')}`}>
            <View style={s.wrap}>{[...new Set<string>(pub.offerLines ?? [])].map((m: string) => <Pressable key={m} accessibilityRole="button" onPress={() => setOffer(o => ({ ...o, message: o.message === m ? undefined : m }))} style={[s.chip, offer.message === m && s.optOn]}><Text style={s.hint}>{tr(m)}</Text></Pressable>)}</View>
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: !!offer.influence }} disabled={(mine.influence ?? 0) < 1} onPress={() => setOffer(o => ({ ...o, influence: !o.influence }))} style={s.toggle}>
              <Text style={s.body}>{tr('Use an Influence token')} ({mine.influence ?? 0} {tr('left')})</Text><Pill text={offer.influence ? tr('On') : tr('Off')} tone={offer.influence ? colors.win : colors.textDim} />
            </Pressable>
          </Panel>
          <Text style={s.hint}>{tr('Offers are secret. The trade log shows goods, never names.')} {sent.length}/2 {tr('sent')}</Text>
          {sent.map((t, i) => <Text key={i} style={s.hint}>✓ {t}</Text>)}
          {!enough && why && !(room.you?.moved && sent.length >= 2) ? <Text style={s.hintC}>{why}</Text> : null}
          {room.you?.moved && sent.length >= 2 ? <Text style={s.hintC}>{tr('Offers sent. Waiting for the others.')}</Text> : (
            <View style={s.row}>
              <View style={{ flex: 1 }}><Button secondary label={tr('POWERS')} onPress={() => setView('powers')} /></View>
              <View style={{ flex: 2 }}><Button label={tr('SEND OFFER')} disabled={!enough || sent.length >= 2} busy={busy}
                onPress={() => { const o = { to: offer.to, give: toList(offer.give), want: toList(offer.want), ...(offer.message ? { message: offer.message } : {}), ...(offer.influence ? { influence: true } : {}) }; send({ offers: [o] }); setSent(x => [...x, `${plainName(name(offer.to!))}: ${describe(offer.give)} ⇄ ${describe(offer.want)}`]); setOffer({ give: {}, want: {} }); }} /></View>
            </View>
          )}
          {sent.length ? <Button secondary label={tr('DONE SENDING')} busy={busy} onPress={() => send({ skip: true })} /> : <Button secondary label={tr('SKIP OFFERS')} busy={busy} onPress={() => send({ skip: true })} />}
        </>
      );
    }
  } else if (phase === 'respond') {
    const incoming: { offerId: string; from: string; give: Counts; want: Counts; message?: string; usesInfluence?: boolean; conflict?: boolean }[] = (mine.incoming ?? []).map((o: { id?: string; offerId?: string; give: unknown; want: unknown; influence?: boolean; from: string; message?: string }) => ({ ...o, offerId: o.id ?? o.offerId, give: toCounts(o.give), want: toCounts(o.want), usesInfluence: o.influence }));
    const accepted = incoming.filter(o => accept[o.offerId]);
    body = (
      <>
        <View style={s.headRow}><Text style={[s.hero, { flex: 1, textAlign: 'left' }]}>{tr('INCOMING OFFERS')}</Text><Pill text={`${incoming.length - accepted.length} ${tr('waiting')}`} tone={colors.ar} /></View>
        {mine.conflictNote ? <Panel tone={colors.warning}><Text style={s.body}>{mine.conflictNote}</Text></Panel> : null}
        {!incoming.length ? <Panel><Text style={s.body}>{tr('Nobody sent you an offer.')}</Text></Panel> : null}
        {incoming.map(o => {
          const from = room.players.find(p => p.userId === o.from);
          return (
            <Panel key={o.offerId} tone={o.conflict ? colors.warning : undefined}>
              <View style={s.panelHead}>
                <View style={s.row}><Avatar name={name(o.from)} /><View><Text style={s.bold}>{name(o.from)}</Text><Text style={s.hint}>{claimOf(o.from)}</Text></View></View>
                <Pill text={from ? tag(from) : ''} tone={from?.ai || from?.bot ? colors.immersive : colors.brandHi} />
              </View>
              <View style={s.swap}>
                <View style={s.swapSide}><Text style={s.hint}>{tr('SHE GIVES')}</Text><Text style={s.bold}>{describe(o.give)}</Text></View>
                <Text style={s.big}>⇄</Text>
                <View style={s.swapSide}><Text style={s.hint}>{tr('WANTS')}</Text><Text style={s.bold}>{describe(o.want)}</Text></View>
              </View>
              {o.message ? <Pill text={`${tr('Message')}: ${o.message}`} tone={colors.ar} /> : null}
              {o.usesInfluence ? <Pill text={tr('Uses Influence')} tone={colors.warning} /> : null}
              <View style={s.row}>
                <View style={{ flex: 1 }}><Button secondary label={tr('REJECT')} onPress={() => setAccept(a => ({ ...a, [o.offerId]: false }))} /></View>
                <View style={{ flex: 1 }}><Button label={accept[o.offerId] ? `${tr('ACCEPTED')} ✓` : tr('ACCEPT')} onPress={() => setAccept(a => ({ ...a, [o.offerId]: true }))} /></View>
              </View>
            </Panel>
          );
        })}
        {room.you?.moved ? <Text style={s.hintC}>{tr('Deals confirmed. Waiting for the others.')}</Text> : (
          <Button label={tr('CONFIRM DEALS')} busy={busy} onPress={() => send({ accept: incoming.filter(o => accept[o.offerId]).map(o => o.offerId) })} />
        )}
      </>
    );
  } else if (phase === 'shock') {
    const shk = pub.shock as { before?: Counts; after?: Counts; moves?: Counts; trades?: unknown[]; freeze?: string[]; strikePlayed?: boolean } | undefined;
    const sh = shk ? { freeze: shk.freeze?.[0] ? { good: shk.freeze[0] } : null, strikePlayed: shk.strikePlayed, moves: Object.keys(shk.after ?? {}).map(good => ({ good, from: shk.before?.[good] ?? 0, to: shk.after?.[good] ?? 0, count: shk.moves?.[good] ?? 0 })) } : undefined;
    body = (
      <>
        <Pill text={tr('Trades resolved · names stay hidden')} tone={colors.ar} />
        <Text style={s.hero}>{tr('PRICES MOVE')}</Text>
        <Text style={s.body}>{tr('Each price moves one level at most.')} {shk?.trades?.length ?? 0} {(shk?.trades?.length ?? 0) === 1 ? tr('trade went through.') : tr('trades went through.')}</Text>
        {sh?.freeze ? <Panel title={`${tr('A FREEZE IS ACTIVE ON')} ${goodOf(sh.freeze.good).name.toUpperCase()}`} tone={colors.ar}><Text style={s.hint}>{tr('Its price cannot change this round. Nobody is named.')}</Text></Panel> : null}
        {sh?.strikePlayed ? <Panel title={tr('A STRIKE WAS PLAYED THIS ROUND')} tone={colors.loss}><Text style={s.hint}>{tr('Who played it is not revealed.')}</Text></Panel> : null}
        <Panel title={tr('NEW PRICES')}>
          {(sh?.moves ?? []).map(m => (
            <View key={m.good} style={s.moveRow}>
              <View style={{ flex: 1 }}><Text style={[s.bold, { color: goodOf(m.good).tone }]}>● {goodOf(m.good).name}</Text><Text style={s.hint}>{m.count > 0 ? `+${m.count}` : m.count} {tr('net')}</Text></View>
              <Text style={[s.big, { color: m.to > m.from ? colors.win : m.to < m.from ? colors.loss : colors.text }]}>{m.from} → {m.to}</Text>
            </View>
          ))}
          {!sh?.moves?.length ? <Text style={s.hint}>{tr('Calculating the new prices…')}</Text> : null}
        </Panel>
        <Text style={s.hintC}>{tr('Accusations open in a moment.')}</Text>
      </>
    );
  } else if (phase === 'accuse') {
    const ok = !!accuse.target && !!accuse.good;
    body = (
      <>
        <Text style={s.hero}>{tr('NAME A FAVOURITE')}</Text>
        <Text style={s.body}>{tr('Think someone is hoarding a good they secretly love? Accuse them, or skip. One accusation per round.')}</Text>
        <Panel title={`1 · ${tr('PICK AN OPPONENT')}`} right={<Pill text={`${others.length} ${tr('rivals')}`} tone={colors.brandHi} />}>
          {others.map(p => (
            <Pressable key={p.userId} accessibilityRole="button" accessibilityLabel={plainName(p.name)} onPress={() => setAccuse(a => ({ ...a, target: p.userId }))} style={[s.seatRow, s.opt, accuse.target === p.userId && s.optOn]}>
              <Avatar name={p.name} /><View style={{ flex: 1 }}><Text style={s.bold}>{plainName(p.name)} <Text style={s.hint}>{tag(p)}</Text></Text><Text style={s.hint}>{claimOf(p.userId) || tr('No claim this round')}</Text></View>
              <View style={[s.radio, accuse.target === p.userId && { backgroundColor: colors.win, borderColor: colors.win }]} />
            </Pressable>
          ))}
        </Panel>
        <Panel title={`2 · ${tr('THEIR FAVOURITE')}`}><View style={s.grid}>{GOODS.map(g => <GoodTile key={g.id} id={g.id} on={accuse.good === g.id} onPress={() => setAccuse(a => ({ ...a, good: g.id }))} />)}</View></Panel>
        {pub.accusationsResult?.length ? <Panel title={tr('LAST ACCUSATIONS')}>{pub.accusationsResult.map((a: { accuser: string; target: string; good: string | null; correct: boolean }, i: number) => <Text key={i} style={s.body}>{name(a.accuser)} → {name(a.target)} ({a.good ? goodOf(a.good).name : tr('skipped')}): {a.correct ? tr('correct') : tr('wrong')}</Text>)}</Panel> : null}
        <Text style={s.hint}>{tr('AI sees only its own hand plus public logs.')}</Text>
        {room.you?.moved ? <Text style={s.hintC}>{tr('Accusation filed. Waiting for the others.')}</Text> : (
          <View style={s.row}>
            <View style={{ flex: 1 }}><Button secondary label={tr('SKIP')} busy={busy} onPress={() => send({ skip: true })} /></View>
            <View style={{ flex: 2 }}><Button label={ok ? `${tr('ACCUSE')} ${plainName(name(accuse.target!))} ${tr('ON')} ${goodOf(accuse.good!).name.toUpperCase()}` : tr('PICK AN OPPONENT AND A GOOD')} disabled={!ok} busy={busy} onPress={() => send({ accuse: { target: accuse.target, good: accuse.good } })} /></View>
          </View>
        )}
      </>
    );
  } else {
    // final action
    const ok = final.kind === 'hold' || final.kind === 'reverse' || (final.kind === 'double_down' && !!final.good);
    const move = final.kind === 'double_down' ? { final: { type: 'double_down', good: final.good } } : final.kind === 'reverse' ? { final: { type: 'reverse' } } : { final: 'hold' };
    body = (
      <>
        <Text style={s.hero}>{tr('PICK YOUR FINAL MOVE')}</Text>
        <Text style={s.body}>{tr('One choice, locked when you confirm. Choose carefully: it cannot be undone.')}</Text>
        {([
          ['hold', 'HOLD', 'Keep your hand as it is. No risk, no bonus.'],
          ['double_down', 'DOUBLE DOWN', 'Bet on one good you own. If it rises, gain 10 points. If it falls, lose 5.'],
          ['reverse', 'REVERSE', 'Spend both unused Influence tokens. Your sent trades this round move prices the opposite way.'],
        ] as const).map(([k, t, d]) => (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={t} disabled={k === 'reverse' && (mine.influence ?? 0) < 2} onPress={() => setFinal({ kind: k })} style={[s.opt, final.kind === k && s.optOn, k === 'reverse' && (mine.influence ?? 0) < 2 && { opacity: 0.5 }]}>
            <Text style={s.bold}>{tr(t)}</Text><Text style={s.hint}>{tr(d)}</Text>
            {k === 'double_down' ? <View style={s.pills}><Pill text={`${tr('Rises')}: +10`} tone={colors.win} /><Pill text={`${tr('Falls')}: −5`} tone={colors.loss} /></View> : null}
            {k === 'reverse' ? <Text style={s.hint}>{tr('Costs 2 of 2 tokens.')} ({mine.influence ?? 0} {tr('left')})</Text> : null}
          </Pressable>
        ))}
        {final.kind === 'double_down' ? <Panel title={tr('CHOOSE AN OWNED GOOD')}><View style={s.grid}>{GOODS.map(g => <GoodTile key={g.id} id={g.id} line={`×${hand[g.id] ?? 0}`} on={final.good === g.id} dim={!hand[g.id]} onPress={hand[g.id] ? () => setFinal(f => ({ ...f, good: g.id })) : undefined} />)}</View></Panel> : null}
        {room.you?.moved ? <Text style={s.hintC}>{tr('Final move locked. Waiting for the others.')}</Text> : <Button label={final.kind === 'double_down' ? tr('CONFIRM DOUBLE DOWN') : tr('CONFIRM FINAL MOVE')} disabled={!ok} busy={busy} onPress={() => send(move)} />}
      </>
    );
  }

  return frame(
    <>
      {body}
      {voice}
    </>,
    head,
  );
}

const s = StyleSheet.create({
  root: { width: '100%', maxWidth: 430, alignSelf: 'center', borderRadius: radius.xl, padding: spacing.l, gap: spacing.m, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '900' },
  ghost: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 12 },
  ghostText: { color: colors.textMuted, fontWeight: '800', fontSize: sizes.s },
  helpBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kicker: { color: colors.ar, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.2 },
  steps: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.borderHi },
  pill: { borderWidth: 1, borderRadius: radius.pill, paddingVertical: 5, paddingHorizontal: 12, alignSelf: 'flex-start' },
  pillText: { fontSize: sizes.s, fontWeight: '800' },
  pills: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: `${colors.surface}CC`, padding: spacing.m, gap: 8 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  panelTitle: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.5, flexShrink: 1 },
  hero: { color: colors.text, fontSize: sizes.xxl, fontWeight: '900', textAlign: 'center', letterSpacing: 0.5 },
  big: { color: colors.text, fontSize: sizes.xxxl, fontWeight: '900' },
  bold: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  body: { color: colors.textMuted, fontSize: sizes.m },
  quote: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  hintC: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  code: { color: colors.text, fontSize: 30, fontWeight: '900', letterSpacing: 4 },
  score: { color: colors.text, fontSize: sizes.xl, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31%', flexGrow: 1, minWidth: 96, alignItems: 'center', gap: 2, padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface },
  tileName: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
  tileLine: { color: colors.textMuted, fontSize: 10, textAlign: 'center' },
  tileTag: { fontSize: 10, fontWeight: '900' },
  opt: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, padding: 10, backgroundColor: colors.surface, gap: 2 },
  optOn: { borderColor: colors.win, backgroundColor: `${colors.win}14` },
  chip: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: colors.surface },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sq: { width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  sqText: { color: colors.text, fontSize: sizes.xl, fontWeight: '900' },
  seatRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  seatNo: { color: colors.textDim, width: 18, fontWeight: '800' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderHi },
  nowLine: { color: colors.text, fontSize: sizes.m, fontWeight: '700', backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.m, overflow: 'hidden' },
  priceHead: { flexDirection: 'row', alignItems: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
  priceCell: { flex: 1, color: colors.textMuted, fontSize: sizes.s, textAlign: 'center', fontWeight: '700' },
  priceName: { fontWeight: '800', fontSize: sizes.s },
  priceNow: { flex: 1, color: colors.text, fontWeight: '900', textAlign: 'center' },
  cell: { flex: 1, alignItems: 'center' },
  secret: { borderWidth: 2, borderStyle: 'dashed', borderRadius: radius.xl, minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: 6, padding: spacing.l, backgroundColor: colors.surface },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swapSide: { flex: 1, backgroundColor: colors.ink, borderRadius: radius.md, padding: 8, gap: 2 },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  stepNo: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: colors.win, alignItems: 'center', justifyContent: 'center' },
  stepNoText: { color: colors.win, fontWeight: '900' },
});
