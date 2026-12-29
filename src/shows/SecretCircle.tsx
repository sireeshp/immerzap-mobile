/**
 * Secret Circle, drawn like the design (secret-circle.pdf): a dark phone-sized table with the
 * players on a ring and a screen for each part of a round: role reveal, night, dawn, talk with
 * an evidence sheet per player, vote, vote locked, result, runoff, spectator and game over.
 * The server runs the rules; this only shows state and sends `{target}` or `{ready}`.
 * Nothing here decides who is out or who won.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Field } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { namer, plainName, type Guide, type Room } from './api';

type Role = 'citizen' | 'seer' | 'infiltrator';
type Mark = 'trust' | 'unsure' | 'doubt';

const ROLE: Record<Role, { title: string; tone: string; icon: string; objective: string; ability: string; tags: string[] }> = {
  citizen: { title: 'CITIZEN', tone: colors.brand, icon: '🛡', tags: ['Talk', 'Watch', 'Vote'], objective: 'Find every hidden infiltrator before they remove everyone else.', ability: 'No night power. By day, talk, watch how people behave, and vote to send one player out.' },
  seer: { title: 'SEER', tone: colors.ar, icon: '👁', tags: ['Check', 'Share', 'Hide'], objective: 'Help the circle find every infiltrator. Share what you learn carefully, because the infiltrators will want to remove you.', ability: 'Check one living player each night. The result is private: only you see it.' },
  infiltrator: { title: 'INFILTRATOR', tone: colors.live, icon: '🕶', tags: ['Blend', 'Remove', 'Deflect'], objective: 'Stay hidden until infiltrators equal the other living players, or all are out.', ability: 'Each night, choose one living player who is not an infiltrator to remove.' },
};
const QUICK = ['I suspect ', 'I was with ', 'Why did you vote '];
const PALETTE = [colors.brand, colors.immersive, colors.ar, colors.vod, colors.live, colors.win, colors.predict, colors.fantasy, colors.warning, colors.brandHi, colors.loss, colors.betting];
const MARK_TEXT: Record<Mark, string> = { trust: 'Trusted', unsure: 'Unsure', doubt: 'Suspicious' };
const MARK_GLYPH: Record<Mark, string> = { trust: '✓', unsure: '•', doubt: '?' };
const clock = (s?: number) => (s === undefined ? '·' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

/** Seconds since `active` became true; 0 while it is false. */
function useSeconds(active: boolean) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!active) { setSecs(0); return; }
    const at = Date.now();
    setSecs(0);
    const timer = setInterval(() => setSecs(Math.floor((Date.now() - at) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return secs;
}

/** How long we have waited for the server, and when it is taking too long. */
function Waiting({ secs, limit }: { secs: number; limit: number }) {
  const late = secs >= Math.min(8, limit);
  return (
    <View style={[s.waiting, late && { borderColor: colors.warning }]} accessibilityRole="alert">
      <Text style={[s.hint, late && { color: colors.warning }]}>{late ? tr('Still waiting for the server…') : tr('Waiting for the server…')} {secs}s / {limit}s</Text>
    </View>
  );
}

function Avatar({ name, color, size = 44, ring, dim }: { name: string; color: string; size?: number; ring?: string; dim?: boolean }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: `${color}33`, borderWidth: 2, borderColor: ring ?? color, alignItems: 'center', justifyContent: 'center' }, dim && { opacity: 0.4 }]}>
      <Text style={{ color: colors.text, fontWeight: '900', fontSize: size * 0.4 }}>{plainName(name).trim().slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

function Pill({ text, tone = colors.brandHi, center }: { text: string; tone?: string; center?: boolean }) {
  return <View style={[s.pill, center && { alignSelf: 'center' }, { borderColor: `${tone}88`, backgroundColor: `${tone}18` }]}><Text style={[s.pillText, { color: tone }]}>{text}</Text></View>;
}

function Panel({ title, tone, children, right }: { title?: string; tone?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={[s.panel, tone ? { borderColor: `${tone}88`, backgroundColor: `${tone}12` } : null]}>
      {title || right ? <View style={s.panelHead}><Text style={[s.panelTitle, tone ? { color: tone } : null]}>{title}</Text>{right}</View> : null}
      {children}
    </View>
  );
}

interface SeatInfo { id: string; name: string; color: string; caption?: string; captionTone?: string; out?: boolean; you?: boolean; picked?: boolean; mark?: Mark; onPress?: () => void }

/** The players on a ring around the middle of the table. */
function Table({ seats, center }: { seats: SeatInfo[]; center: ReactNode }) {
  const size = 350;
  const R = 136;
  return (
    <View style={{ width: size, height: size, alignSelf: 'center', maxWidth: '100%' }}>
      <View style={s.tableDisc}>{center}</View>
      {seats.map((p, i) => {
        const a = (-90 + (360 / seats.length) * i) * (Math.PI / 180);
        const x = size / 2 + R * Math.cos(a) - 36;
        const y = size / 2 + R * Math.sin(a) - 32;
        return (
          <Pressable key={p.id} accessibilityRole={p.onPress ? 'button' : 'text'} accessibilityLabel={`${plainName(p.name)}${p.out ? ', out' : ''}${p.picked ? ', chosen' : ''}`}
            disabled={!p.onPress} onPress={p.onPress} style={[s.seat, { left: x, top: y }]}>
            <View>
              <Avatar name={p.name} color={p.color} size={46} dim={p.out} ring={p.picked ? colors.text : p.you ? colors.brandHi : undefined} />
              {p.mark ? <Text style={s.mark}>{MARK_GLYPH[p.mark]}</Text> : null}
            </View>
            <Text numberOfLines={1} style={[s.seatName, p.picked && { color: colors.text }]}>{p.you ? tr('You') : plainName(p.name)}</Text>
            {p.caption ? <Text style={[s.seatCaption, p.captionTone ? { color: p.captionTone } : null]}>{p.caption}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function Middle({ big, small }: { big: string; small?: string }) {
  return <><Text style={s.midBig}>{big}</Text>{small ? <Text style={s.midSmall}>{small}</Text> : null}</>;
}

function Rings({ tone, children, height = 260 }: { tone: string; children: ReactNode; height?: number }) {
  return (
    <LinearGradient colors={[`${tone}44`, colors.void]} style={[s.ringsCard, { borderColor: tone, minHeight: height }]}>
      <View style={[s.ring, { width: 220, height: 220, borderColor: `${tone}33` }]} />
      <View style={[s.ring, { width: 160, height: 160, borderColor: `${tone}55` }]} />
      {children}
    </LinearGradient>
  );
}

/** Role reveal: hold to read, let go to hide, so a glance over a shoulder gives nothing away. */
function RoleReveal({ role, partners, name, count, onDone, tag }: { role: Role; partners: string[]; name: (id: string) => string; count: string; onDone?: () => void; tag?: string }) {
  const [shown, setShown] = useState(false);
  const r = ROLE[role] ?? ROLE.citizen;
  const tone = shown ? r.tone : colors.immersive;
  return (
    <>
      <Text style={s.hintC}>{tag ?? tr('Before night 1')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Hold to see your role')} onPressIn={() => setShown(true)} onPressOut={() => setShown(false)}>
        <Rings tone={tone} height={290}>
          <View style={[s.roleIcon, { borderColor: tone }]}><Text style={{ fontSize: 28 }}>{shown ? r.icon : '◎'}</Text></View>
          {!shown ? <Pill center text={tr('Hidden')} tone={colors.textMuted} /> : <Pill center text={tr(r.title.charAt(0) + r.title.slice(1).toLowerCase())} tone={r.tone} />}
          <Text style={[s.roleBig, { color: shown ? r.tone : colors.text }]}>{shown ? tr(r.title) : tr('Secret role')}</Text>
          <Text style={s.roleSmall}>{shown ? r.tags.map(tr).join(' · ') : count}</Text>
        </Rings>
      </Pressable>
      <Panel tone={colors.warning}><Text style={s.body}>{tr('Private moment. Do not show your screen or reveal your role to anyone, in the room or in chat.')}</Text></Panel>
      {shown ? (
        <>
          <Panel title={tr('OBJECTIVE')}><Text style={s.body}>{tr(r.objective)}</Text></Panel>
          <Panel title={tr('YOUR ABILITY')}><Text style={s.body}>{tr(r.ability)}</Text></Panel>
          {role === 'infiltrator' && partners.length ? <Panel title={tr('YOUR TEAMMATE')} tone={colors.live}><Text style={s.body}>{partners.map(name).join(', ')}</Text></Panel> : null}
        </>
      ) : <Button secondary label={tr('TAP AND HOLD TO REVEAL')} onPress={() => undefined} />}
      {onDone ? <Button label={tr('CONTINUE TO NIGHT')} onPress={onDone} /> : null}
    </>
  );
}

function HowTo({ guide, onClose }: { guide?: Guide; onClose: () => void }) {
  return (
    <View style={{ gap: spacing.m }}>
      <Text style={s.hero}>{tr('How to play')}</Text>
      {guide?.goal ? <Text style={s.body}>{guide.goal}</Text> : null}
      {guide?.steps?.map((t, i) => {
        const [head, ...rest] = t.split(': ');
        return (
          <Panel key={i}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={s.stepNo}><Text style={s.stepNoText}>{i + 1}</Text></View>
              <View style={{ flex: 1 }}>{rest.length ? <><Text style={s.msgWho}>{head}</Text><Text style={s.body}>{rest.join(': ')}</Text></> : <Text style={s.body}>{t}</Text>}</View>
            </View>
          </Panel>
        );
      })}
      {guide?.scoring ? <Panel title={tr('SCORING')}><Text style={s.body}>{guide.scoring}</Text></Panel> : null}
      {guide?.tips?.length ? <Panel title={tr('TIPS')} tone={colors.warning}>{guide.tips.map((t, i) => <Text key={i} style={s.body}>• {t}</Text>)}</Panel> : null}
      <Button label={tr('GOT IT, CLOSE')} onPress={onClose} />
    </View>
  );
}

function Tally({ votes, name, color, me }: { votes: Record<string, number>; name: (id: string) => string; color: (id: string) => string; me?: string }) {
  const rows = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...rows.map(r => r[1]));
  return (
    <View style={{ gap: 8 }}>
      {rows.map(([id, n]) => (
        <View key={id} style={s.tallyRow}>
          <Text style={s.tallyName} numberOfLines={1}>{id === me ? tr('You') : name(id)}</Text>
          <View style={s.tallyTrack}><View style={[s.tallyFill, { width: `${(n / top) * 100}%`, backgroundColor: color(id) }]} /></View>
          <Text style={s.tallyN}>{n}</Text>
        </View>
      ))}
    </View>
  );
}

type Msg = Room['chat'][number];

/** The room chat: always drawn, greyed with the server's reason when it is closed (night is silent). */
function ChatPanel({ room, me, color, chat, canSend, readOnly, draft, setDraft, header, thinking }: {
  room: Room; me: string; color: (id: string) => string; chat: (text: string, sent?: () => void) => void; canSend: boolean; readOnly?: boolean;
  draft: string; setDraft: (v: string) => void; header?: ReactNode; thinking?: { name: string; secs: number; late: boolean };
}) {
  const open = room.talk?.chat?.open ?? (room.public?.chat !== false);
  const reason = room.talk?.chat?.reason ?? (open ? '' : 'Night is silent: talk again at dawn.');
  const on = open && canSend && !readOnly;
  const said: Msg[] = room.chat.slice(-40);
  const at = (m: Msg) => { const d = new Date(m.at); return Number.isNaN(d.getTime()) ? '' : `${d.getMinutes()}:${String(d.getSeconds()).padStart(2, '0')}`; };
  return (
    <Panel title={tr('ROOM CHAT')} right={readOnly ? <Pill text={tr('Read only')} tone={colors.textMuted} /> : undefined}>
      {header}
      <View style={[{ gap: 8 }, !on && { opacity: 0.7 }]}>
        {said.length ? said.map((m, i) => (
          <View key={`${m.at}-${i}`} style={s.msg}>
            <Avatar name={m.name} color={color(m.userId)} size={30} />
            <View style={s.msgBubble}>
              <Text style={s.msgWho}>{m.userId === me ? tr('You') : plainName(m.name)} <Text style={s.msgTime}>{at(m)}</Text></Text>
              <Text style={s.msgText}>{m.text}</Text>
            </View>
          </View>
        )) : <Text style={s.hint}>{tr('Nobody has said anything yet.')}</Text>}
        {thinking ? <Text style={[s.hint, { color: thinking.late ? colors.warning : colors.ar }]}>{thinking.late ? `${thinking.name} ${tr('did not answer in time.')}` : `${thinking.name} ${tr('is thinking')}… ${thinking.secs}s`}</Text> : null}
        {!open ? <Text style={[s.hint, { color: colors.immersive }]}>{tr(reason)}</Text> : readOnly ? <Text style={s.hint}>{tr("Spectators can't chat.")}</Text> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {QUICK.map(q => <Pressable key={q} accessibilityRole="button" disabled={!on} style={s.quick} onPress={() => setDraft(q)}><Text style={s.quickText}>{tr(q.trim())}…</Text></Pressable>)}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}><Field value={draft} onChangeText={setDraft} maxLength={room.talk?.chat?.max ?? 300} placeholder={readOnly ? tr("Spectators can't chat") : tr('Say something to the room')} editable={on} /></View>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('SEND MESSAGE')} disabled={!on || !draft.trim()} onPress={() => chat(draft.trim(), () => setDraft(''))}
            style={[s.send, (!on || !draft.trim()) && { opacity: 0.4 }]}><Text style={s.sendText}>➤</Text></Pressable>
        </View>
      </View>
    </Panel>
  );
}

/** Private night channel of the infiltrators. */
function TeamChat({ room, me, color, send }: { room: Room; me: string; color: (id: string) => string; send: (text: string, sent?: () => void) => void }) {
  const [say, setSay] = useState('');
  const lines: { userId: string; text: string; at: string }[] = room.you?.private?.teamChat ?? [];
  return (
    <Panel title={tr('TEAM CHAT')} tone={colors.live} right={<Pill text={tr('Private to infiltrators')} tone={colors.ar} />}>
      {lines.length ? lines.map((m, i) => (
        <View key={`${m.at}-${i}`} style={s.msg}>
          <Avatar name={room.players.find(p => p.userId === m.userId)?.name ?? '?'} color={color(m.userId)} size={28} />
          <View style={s.msgBubble}><Text style={s.msgWho}>{m.userId === me ? tr('You') : plainName(room.players.find(p => p.userId === m.userId)?.name ?? '')}</Text><Text style={s.msgText}>{m.text}</Text></View>
        </View>
      )) : <Text style={s.hint}>{tr('Only you and your teammate can read this.')}</Text>}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}><Field value={say} onChangeText={setSay} maxLength={300} placeholder={tr('Message your teammate')} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('SEND TEAM MESSAGE')} disabled={!say.trim()} onPress={() => send(say.trim(), () => setSay(''))} style={[s.send, !say.trim() && { opacity: 0.4 }]}><Text style={s.sendText}>➤</Text></Pressable>
      </View>
    </Panel>
  );
}

interface Props {
  room: Room; me: string; busy: boolean; left?: number; host: boolean;
  send: (move: Record<string, unknown>) => void;
  start: () => void; startBusy: boolean;
  chat: (text: string, sent?: () => void) => void;
  /** Infiltrators talk privately at night. */
  teamChat?: (text: string, sent?: () => void) => void;
  invite?: ReactNode;
  /** The voice button: live when voice is open, greyed with the reason when not. */
  voice?: ReactNode;
  guide?: Guide;
}

export function SecretCircle({ room, me, busy, left, host, send, start, startBusy, chat, teamChat, invite, voice, guide }: Props) {
  const name = namer(room.players);
  const [picked, setPicked] = useState<string>();
  const [notes, setNotes] = useState<Record<string, Mark | undefined>>({});
  const [help, setHelp] = useState(false);
  const [draft, setDraft] = useState('');
  const [sheet, setSheet] = useState<string>();
  const [roleDone, setRoleDone] = useState(false);
  const [dawnDone, setDawnDone] = useState(-2);
  const [awaiting, setAwaiting] = useState<{ id: string; name: string; count: number }>();
  const waitSecs = useSeconds(busy);
  const thinkSecs = useSeconds(!!awaiting);
  const phase = room.phase ?? 'night';
  const step = room.lastReveal?.step ?? -1;
  useEffect(() => { setPicked(undefined); }, [step, phase]);

  // Every vote seen so far, to show a player's vote history.
  const history = useRef<Record<number, Record<string, string>>>({});
  const ballotsNow: Record<string, string> | undefined = room.lastReveal?.reveal?.ballots;
  if (ballotsNow) history.current[step] = ballotsNow;

  // An AI player named in a message answers in a few seconds: count while we wait, and give up after 12.
  useEffect(() => {
    if (!awaiting) return;
    if (room.chat.slice(awaiting.count).some(m => m.userId === awaiting.id)) setAwaiting(undefined);
    else if (thinkSecs >= 16) setAwaiting(undefined);
  }, [room.chat.length, thinkSecs, awaiting]);
  const sendChat = (text: string, sent?: () => void) => {
    const bot = room.players.find(p => (p.ai || p.bot) && alive.includes(p.userId) && text.toLowerCase().includes(plainName(p.name).toLowerCase()));
    if (bot) setAwaiting({ id: bot.userId, name: plainName(bot.name), count: room.chat.length });
    chat(text, sent);
  };

  const colorOf = (id: string) => PALETTE[Math.max(0, room.players.findIndex(p => p.userId === id)) % PALETTE.length];
  const alive = room.alive ?? room.players.map(p => p.userId);
  const isAlive = alive.includes(me);
  const mine = room.you?.private ?? {};
  const role = (mine.role ?? 'citizen') as Role;
  const partners: string[] = mine.partners ?? [];
  const seen: Record<string, string> = mine.seen ?? {};
  const last = room.lastReveal;
  const rv = last?.reveal;
  const winner: string | undefined = rv?.winner;
  const roles: Record<string, string> | undefined = rv?.roles;
  const runoff: string[] | undefined = phase === 'vote' && room.public?.runoff ? room.public.candidates : undefined;
  const lastNight: string = room.public?.lastNight ?? '';
  const day: number = room.public?.day ?? 1;
  const moved = !!room.you?.moved;
  const canAct = !!room.you?.yourTurn && isAlive && !moved;
  const waiting = new Set(room.actors ?? []);
  const readySet = new Set<string>(room.public?.ready ?? []);
  const minSeconds: number = room.public?.minSeconds ?? 0;
  const setMark = (id: string, m?: Mark) => setNotes(n => ({ ...n, [id]: m }));
  const count = `${room.players.length} ${tr('players')}`;
  const events: { day: number; text: string }[] = room.public?.events ?? [];

  const frame = (body: ReactNode, pills?: ReactNode) => (
    <LinearGradient colors={['#1A1240', colors.ink, colors.void]} style={s.root}>
      <View style={s.top}>
        <Text style={s.title}>{tr('Secret Circle')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('How to play')} onPress={() => setHelp(h => !h)} style={s.helpBtn}><Text style={s.helpText}>{help ? '×' : '?'}</Text></Pressable>
      </View>
      {pills}
      {busy ? <Waiting secs={waitSecs} limit={12} /> : null}
      {help ? <HowTo guide={guide} onClose={() => setHelp(false)} /> : body}
    </LinearGradient>
  );
  const chatPanel = (extra?: { readOnly?: boolean; header?: ReactNode }) => (
    <ChatPanel room={room} me={me} color={colorOf} chat={sendChat} draft={draft} setDraft={setDraft}
      canSend={isAlive && !!room.you} readOnly={extra?.readOnly} header={extra?.header}
      thinking={awaiting ? { name: awaiting.name, secs: thinkSecs, late: thinkSecs >= 12 } : undefined} />
  );

  // ---- Waiting room
  if (room.status === 'lobby') {
    const bots = room.players.filter(p => p.ai || p.bot).length;
    const enough = room.players.length >= 6;
    const bad = Math.max(1, Math.floor(room.players.length / 4));
    const seer = room.players.length >= 6 ? 1 : 0;
    return frame(
      <>
        <Panel title={tr('ROOM CODE')} right={<Pill text={tr('Live room')} tone={colors.ar} />}>
          <Text style={s.code} selectable>{room.code}</Text>
          {invite}
        </Panel>
        <Panel title={tr('PLAYERS')} right={<Pill text={`${room.players.length} ${tr('of')} 6–12`} tone={colors.brandHi} />}>
          {room.players.map(p => (
            <View key={p.userId} style={s.roleRow}>
              <Avatar name={p.name} color={colorOf(p.userId)} size={34} />
              <View style={{ flex: 1 }}><Text style={s.msgWho}>{plainName(p.name)}</Text><Text style={s.hint}>{p.userId === me ? tr('You') : p.userId === room.hostId ? tr('Host') : p.ai || p.bot ? tr('Bot') : ''}</Text></View>
              <Pill text={tr('Ready')} tone={colors.win} />
            </View>
          ))}
        </Panel>
        <Panel title={tr('ROLE SETUP')}>
          <View style={s.setup}>
            <View style={s.setupCell}><Text style={[s.setupN, { color: colors.live }]}>{bad}</Text><Text style={s.setupL}>{tr('Infiltrators')}</Text></View>
            <View style={s.setupCell}><Text style={[s.setupN, { color: colors.ar }]}>{seer}</Text><Text style={s.setupL}>{tr('Seer')}</Text></View>
            <View style={s.setupCell}><Text style={[s.setupN, { color: colors.brand }]}>{Math.max(0, room.players.length - bad - seer)}</Text><Text style={s.setupL}>{tr('Citizens')}</Text></View>
          </View>
          <Text style={s.hint}>{bots ? `${bots} ${tr('bots')}${room.difficulty ? ` · ${room.difficulty}` : ''}` : tr('No bots at this table.')}</Text>
        </Panel>
        {voice}
        {chatPanel()}
        {host ? <Button label={enough ? tr('START ROUND') : tr('NEED AT LEAST 6 PLAYERS')} disabled={!enough} busy={startBusy} onPress={start} />
          : <Text style={s.hint}>{tr('Waiting for the host to start.')}</Text>}
      </>,
    );
  }

  // ---- Game over
  if (room.status === 'finished') {
    const side = winner ?? 'citizens';
    const myRole = (roles?.[me] ?? role) as Role;
    const won = (myRole === 'infiltrator') === (side === 'infiltrators');
    const tone = side === 'infiltrators' ? colors.live : colors.ar;
    const bad = Object.values(roles ?? {}).filter(r => r === 'infiltrator').length;
    const rest = Math.max(0, alive.length - Object.entries(roles ?? {}).filter(([id, r]) => r === 'infiltrator' && alive.includes(id)).length);
    return frame(
      <>
        <Rings tone={tone} height={300}>
          <View style={[s.roleIcon, { borderColor: tone }]}><Text style={{ fontSize: 28 }}>{side === 'infiltrators' ? '🕶' : '🛡'}</Text></View>
          <Pill center text={side === 'infiltrators' ? tr('Infiltrators win') : tr('Citizens and Seer win')} tone={tone} />
          <Text style={s.hero}>{side === 'infiltrators' ? tr('The circle never saw them') : tr('The circle held.')}</Text>
          <Text style={[s.body, { textAlign: 'center' }]}>{side === 'infiltrators' ? tr('Infiltrators stayed hidden until their number equalled the other living players.') : tr('All infiltrators are out. They were found before they could remove everyone else.')}</Text>
          {side === 'infiltrators' && bad ? <View style={s.setup}><View style={s.setupCell}><Text style={s.setupN}>{bad}</Text><Text style={s.setupL}>{tr('Infiltrators')}</Text></View><Text style={s.setupN}>=</Text><View style={s.setupCell}><Text style={s.setupN}>{rest}</Text><Text style={s.setupL}>{tr('Others alive')}</Text></View></View> : null}
        </Rings>
        <Panel title={tr('YOUR REWARD')} tone={won ? colors.warning : undefined} right={<Pill text={won ? tr('Winning side') : tr('Losing side')} tone={won ? colors.warning : colors.textDim} />}>
          <Text style={[s.setupN, { color: won ? colors.warning : colors.textMuted, textAlign: 'left' }]}>{won ? '+30' : '0'}</Text>
          <Text style={s.hint}>{tr('Every player on the winning side gets exactly 30. The losing side gets 0. Play Points have no cash value.')}</Text>
        </Panel>
        <Panel title={tr('ROLES REVEALED')}>
          {room.players.map(p => {
            const r = roles?.[p.userId] as Role | undefined;
            const good = r ? (r === 'infiltrator') === (side === 'infiltrators') : false;
            const out = !alive.includes(p.userId);
            return (
              <View key={p.userId} style={s.roleRow}>
                <Avatar name={p.name} color={colorOf(p.userId)} size={34} />
                <View style={{ flex: 1 }}><Text style={s.msgWho}>{p.userId === me ? `${plainName(p.name)} (${tr('You')})` : plainName(p.name)}</Text><Text style={s.hint}>{out ? tr('Out') : tr('Alive')}</Text></View>
                {r ? <Pill text={tr(ROLE[r].title.charAt(0) + ROLE[r].title.slice(1).toLowerCase())} tone={ROLE[r].tone} /> : null}
                <Text style={[s.msgWho, { width: 34, textAlign: 'right', color: good ? colors.warning : colors.textDim }]}>{good ? '+30' : '0'}</Text>
              </View>
            );
          })}
        </Panel>
        {rv?.votes ? <Panel title={tr('LAST VOTE')}><Tally votes={rv.votes} name={name} color={colorOf} me={me} /></Panel> : null}
      </>,
    );
  }

  // ---- Playing
  const label = phase === 'night' ? tr('Night') : phase === 'vote' ? (runoff ? tr('Runoff') : tr('Vote')) : tr('Talk');
  const pills = (
    <View style={s.pillRow}>
      <Pill text={`${label} · ${tr('Day')} ${day}`} tone={phase === 'night' ? colors.immersive : phase === 'vote' ? colors.warning : colors.brandHi} />
      {left !== undefined ? <Pill text={clock(left)} tone={left <= 5 ? colors.live : colors.warning} /> : null}
      <Pill text={`${tr('Alive')} ${alive.length}`} tone={colors.win} />
    </View>
  );

  const seatsFor = (mode: 'pick' | 'note' | 'none', center?: boolean): SeatInfo[] => room.players.map(p => {
    const out = !alive.includes(p.userId);
    const you = p.userId === me;
    let caption: string | undefined; let tone: string | undefined;
    if (out) { caption = tr('Removed'); tone = colors.loss; }
    else if (partners.includes(p.userId)) { caption = tr('Teammate'); tone = colors.live; }
    else if (seen[p.userId] === 'infiltrator') { caption = tr('Infiltrator'); tone = colors.live; }
    else if (seen[p.userId] === 'not') { caption = tr('Not infiltrator'); tone = colors.win; }
    else if (room.public?.speaking === p.userId) { caption = tr('Speaking'); tone = colors.ar; }
    else if (picked === p.userId && mode === 'pick') { caption = phase === 'night' && role === 'infiltrator' ? tr('Target') : tr('Selected'); tone = colors.ar; }
    else if (phase === 'vote') { caption = waiting.has(p.userId) ? tr('Deciding') : tr('Voted'); tone = waiting.has(p.userId) ? colors.textDim : colors.win; }
    else if (phase === 'night') { caption = tr('Asleep'); }
    else if (phase === 'talk') { caption = readySet.has(p.userId) ? tr('Ready') : tr('Talking'); tone = readySet.has(p.userId) ? colors.win : colors.textDim; }
    else if (notes[p.userId]) { caption = tr(MARK_TEXT[notes[p.userId]!]); tone = notes[p.userId] === 'doubt' ? colors.warning : colors.win; }
    const selectable = !out && !you && mode === 'pick' && canAct && !(runoff && !runoff.includes(p.userId));
    void center;
    return {
      id: p.userId, name: p.name, color: colorOf(p.userId), out, you, caption, captionTone: tone, picked: picked === p.userId && mode === 'pick', mark: notes[p.userId],
      onPress: selectable ? () => setPicked(p.userId) : !out && !you && mode === 'note' ? () => setSheet(p.userId) : undefined,
    };
  });

  const lock = (text: string) => <Button label={text} disabled={!picked} busy={busy} onPress={() => picked && send({ target: picked })} />;
  const lockedCount = alive.filter(id => !waiting.has(id)).length;
  const readyCount = phase === 'talk' ? alive.filter(id => readySet.has(id)).length : lockedCount;

  // What the last vote came to, shown through the night and during a runoff.
  const tied: string[] = rv?.tied ?? [];
  const ballots: Record<string, string> = rv?.ballots ?? {};
  const showVote = !!rv?.votes && (phase === 'night' || (phase === 'vote' && tied.length > 0));
  const totalVotes = rv?.votes ? Object.values<number>(rv.votes).reduce((x, y) => x + y, 0) : 0;
  const voteResult = showVote ? (
    <>
      <Panel tone={rv.removed ? colors.live : colors.warning}>
        <Text style={s.hintC}>{tr('The circle has spoken')}</Text>
        {rv.removed ? <View style={{ alignItems: 'center', gap: 8 }}><Avatar name={name(rv.removed)} color={colorOf(rv.removed)} size={64} dim /><Pill center text={tr('SENT OUT')} tone={colors.loss} /></View> : null}
        <Text style={s.hero}>{rv.removed ? `${name(rv.removed)} ${tr('is sent out')}` : tied.length && rv.runoff !== false && phase === 'vote' ? `${tr('A tie: vote again between')} ${tied.map(name).join(` ${tr('and')} `)}` : tr('Still a tie: nobody goes')}</Text>
        {rv.removed ? <Text style={[s.body, { textAlign: 'center' }]}>{name(rv.removed)} {tr('received')} {rv.votes?.[rv.removed] ?? 0} {tr('of')} {totalVotes} {tr('votes, the most this round.')}{rv.role ? ` ${tr('They were')} ${tr(ROLE[rv.role as Role]?.title ?? rv.role).toLowerCase()}.` : ''}</Text> : null}
        {rv.removed ? <View style={s.setup}><View style={s.setupCell}><Text style={s.setupN}>{alive.length + 1} → {alive.length}</Text><Text style={s.setupL}>{tr('Players alive')}</Text></View></View> : null}
      </Panel>
      <Panel title={tr('VOTE COUNT')} right={<Pill text={`${totalVotes} ${tr('voted')}`} tone={colors.ar} />}>
        <Tally votes={rv.votes} name={name} color={colorOf} me={me} />
        {ballots[me] ? <Text style={s.hint}>{tr('You voted for')} {name(ballots[me])}.</Text> : null}
      </Panel>
      {Object.keys(ballots).length ? (
        <Panel title={tr('VOTE-CHANGE TRAIL')} tone={colors.warning}>
          {Object.entries(ballots).map(([from, to]) => <Text key={from} style={s.body}>{from === me ? tr('You') : name(from)} → {name(to)}</Text>)}
          <Text style={s.hint}>{tr('Late changes are evidence. Add them to your notebook.')}</Text>
        </Panel>
      ) : null}
    </>
  ) : null;

  // ---- A player's evidence sheet (tap a player while talking)
  if (sheet) {
    const p = room.players.find(x => x.userId === sheet);
    if (p) {
      const said = room.chat.filter(m => m.userId === sheet).slice(-5);
      const others = room.players.filter(x => x.userId !== sheet).map(x => plainName(x.name));
      const accusations = said.filter(m => others.some(n => m.text.toLowerCase().includes(n.toLowerCase())));
      const votes = Object.entries(history.current).filter(([, b]) => b[sheet]).map(([st, b]) => ({ st, to: b[sheet] }));
      const tags: [Mark | undefined, string][] = [['trust', 'Trust'], ['unsure', 'Unsure'], ['doubt', 'Suspicious'], [undefined, 'Clear']];
      return frame(
        <>
          <View style={s.roleRow}>
            <Avatar name={p.name} color={colorOf(sheet)} size={54} />
            <View style={{ flex: 1 }}><Text style={s.hero}>{plainName(p.name)}</Text><Text style={s.hint}>{alive.includes(sheet) ? tr('Alive') : tr('Removed')} · {tr('Day')} {day}</Text></View>
          </View>
          <Panel title={tr('STATEMENTS')} tone={colors.warning}>
            {said.length ? said.map((m, i) => <Text key={i} style={s.body}>“{m.text}”</Text>) : <Text style={s.hint}>{tr('Nothing said yet.')}</Text>}
          </Panel>
          <Panel title={tr('ACCUSATIONS')} tone={colors.warning}>
            {accusations.length ? accusations.map((m, i) => <Text key={i} style={s.body}>⚠ {m.text}</Text>) : <Text style={s.hint}>{tr('No accusations yet.')}</Text>}
          </Panel>
          <Panel title={tr('VOTE HISTORY')} tone={colors.warning}>
            {votes.length ? votes.map(v => <Text key={v.st} style={s.body}>{plainName(p.name)} → {name(v.to)}</Text>) : <Text style={s.hint}>{tr('No votes seen yet.')}</Text>}
          </Panel>
          <Panel title={tr('YOUR SUSPICION TAG')}>
            <View style={s.tagRow}>
              {tags.map(([m, t]) => (
                <Pressable key={t} accessibilityRole="button" onPress={() => setMark(sheet, m)} style={[s.tag, notes[sheet] === m && { borderColor: colors.warning, backgroundColor: `${colors.warning}22` }]}>
                  <Text style={s.quickText}>{tr(t)}</Text>
                </Pressable>
              ))}
            </View>
          </Panel>
          <Button label={tr('BACK TO TALK')} onPress={() => setSheet(undefined)} />
        </>,
      );
    }
  }

  let body: ReactNode;
  if (!isAlive) {
    body = (
      <>
        <Panel title={tr('REMOVED')} tone={colors.live}><Text style={s.body}>{tr('You were removed. You can watch, but you cannot chat or vote.')}</Text></Panel>
        <Table seats={seatsFor('none')} center={<Middle big={tr('Watching')} small={label} />} />
        {voice}
        {chatPanel({ readOnly: true })}
      </>
    );
  } else if (phase === 'night' && day === 1 && !roleDone) {
    body = (
      <RoleReveal role={role} partners={partners} name={name} count={`${count}`} onDone={() => setRoleDone(true)} />
    );
  } else if (phase === 'night') {
    const act = role === 'infiltrator' ? tr('Choose who to remove') : role === 'seer' ? tr('Who do you want to investigate?') : tr('You are asleep.');
    const sub = role === 'infiltrator' ? tr('Only you and your teammate see this.') : role === 'seer' ? tr('Only you will see the result.') : tr('Stay quiet while others act. Everyone picks someone, so nobody gives themselves away.');
    const target = picked ? name(picked) : undefined;
    body = (
      <>
        {voteResult}
        {role === 'infiltrator' && partners.length ? (
          <Panel title={tr('YOUR TEAMMATE')} tone={colors.live} right={<Pill text={tr('Private to infiltrators')} tone={colors.ar} />}>
            <View style={s.roleRow}>{partners.map(id => <Avatar key={id} name={name(id)} color={colorOf(id)} size={36} />)}<Text style={[s.body, { flex: 1 }]}>{partners.map(name).join(', ')} {tr('is awake and choosing with you.')}</Text></View>
          </Panel>
        ) : null}
        <Text style={s.hero}>{act}</Text>
        <Text style={s.hintC}>{sub}</Text>
        <Table seats={seatsFor(role === 'citizen' ? 'none' : 'pick')} center={role === 'infiltrator' ? <Middle big={tr('Remove one')} small={tr('Only you two see this')} /> : role === 'seer' ? <Middle big={target ? tr('Checking') : tr('Investigate')} small={target} /> : <Middle big={clock(left)} small={tr('until dawn')} />} />
        {role === 'infiltrator' && target ? <Panel title={`${tr('TARGET')}: ${target.toUpperCase()}`} right={<Pill text={tr('Private')} tone={colors.ar} />}><Text style={s.hint}>{tr('You can change your pick until you lock it. Teammates cannot be chosen.')}</Text></Panel> : null}
        {role === 'citizen' ? <Panel tone={colors.ar}><Text style={s.body}>{tr('Night actions stay private. Nobody can see who is choosing what.')}</Text></Panel> : null}
        {role === 'seer' && Object.keys(seen).length ? <Panel title={tr('PRIVATE TO YOU, NOT PUBLIC')} tone={colors.ar}>{Object.entries(seen).map(([id, r]) => <Text key={id} style={s.body}>{name(id)} {r === 'infiltrator' ? tr('is an infiltrator') : tr('is NOT an infiltrator')}</Text>)}</Panel> : null}
        {role === 'infiltrator' && partners.length && teamChat ? <TeamChat room={room} me={me} color={colorOf} send={teamChat} /> : null}
        {moved ? <Panel title={tr('LOCKED IN')} tone={colors.win}><Text style={s.body}>{tr('Waiting for the others to wake.')}</Text></Panel>
          : role === 'citizen' ? lock(target ? `${tr('LOCK MY PICK')}: ${target}` : tr('PICK A PLAYER')) : lock(target ? `${tr('LOCK CHOICE')}: ${target}` : tr('PICK A PLAYER'))}
        {voice}
        {chatPanel()}
      </>
    );
  } else if (phase === 'talk' && dawnDone !== step) {
    body = (
      <>
        <Rings tone={colors.live} height={300}>
          <Avatar name={lastNight ? name(lastNight) : '?'} color={lastNight ? colorOf(lastNight) : colors.textDim} size={72} dim />
          {lastNight ? <Pill center text={tr('Removed')} tone={colors.loss} /> : null}
        </Rings>
        <Text style={s.hintC}>{tr('Night is over')}</Text>
        <Text style={s.hero}>{lastNight ? `${name(lastNight)} ${tr('was removed in the night')}` : tr('Nobody was removed in the night')}</Text>
        <Text style={[s.body, { textAlign: 'center' }]}>{tr('The circle is smaller now. Someone at this table knows why.')}</Text>
        {lastNight ? <Panel tone={colors.ar}><Text style={s.body}>{tr('Role not shown. Night removals keep their role secret.')}</Text></Panel> : null}
        {role === 'seer' && Object.keys(seen).length ? <Panel title={tr('PRIVATE TO YOU, NOT PUBLIC')} tone={colors.ar}>
          {Object.entries(seen).map(([id, r]) => (
            <View key={id} style={{ gap: 6 }}>
              <Text style={s.msgWho}>{name(id)} {r === 'infiltrator' ? tr('is an infiltrator') : tr('is NOT an infiltrator')}</Text>
              <Button secondary label={tr('ADD TO NOTEBOOK')} onPress={() => setMark(id, r === 'infiltrator' ? 'doubt' : 'trust')} />
            </View>
          ))}
        </Panel> : null}
        <Panel title={tr('STILL IN THE CIRCLE')} right={<Pill text={`${alive.length} ${tr('alive')}`} tone={colors.win} />}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{alive.map(id => <Avatar key={id} name={name(id)} color={colorOf(id)} size={34} />)}</View>
        </Panel>
        <Button label={tr('CONTINUE TO TALK')} onPress={() => setDawnDone(step)} />
      </>
    );
  } else if (phase === 'talk') {
    body = (
      <>
        <Table seats={seatsFor('note')} center={room.public?.speaking ? <Middle big={tr('Speaking')} small={name(room.public.speaking)} /> : <Middle big={clock(left)} small={`${readyCount}/${alive.length} ${tr('ready')}`} />} />
        <Panel>
          {events.length ? events.slice(-3).map((e, i) => <Text key={i} style={s.hint}>✦ {e.text}</Text>) : <Text style={s.hint}>✦ {tr('Day')} {day} {tr('begins.')} {lastNight ? `${name(lastNight)} ${tr('was removed in the night.')}` : tr('Nobody was removed in the night.')}</Text>}
        </Panel>
        {Object.values(notes).some(Boolean) ? (
          <Panel title={tr('EVIDENCE NOTEBOOK')} tone={colors.warning}>
            {Object.entries(notes).filter(([, m]) => m).map(([id, m]) => <Text key={id} style={s.body}>{MARK_GLYPH[m!]} {name(id)} · {tr(MARK_TEXT[m!])}</Text>)}
          </Panel>
        ) : <Text style={s.hintC}>{tr('Tap a player to open their evidence sheet.')}</Text>}
        {voice}
        {chatPanel()}
        {minSeconds > 0 && !moved ? <Text style={s.hintC}>{tr('Talk stays open for at least')} {minSeconds}s. {tr('It ends when more than half the circle is ready.')}</Text> : null}
        {moved ? <Text style={s.hintC}>{tr('You are ready. Waiting for the others.')} {readyCount}/{alive.length} {tr('ready')}</Text> : <Button label={`${tr('I AM READY TO VOTE')} (${readyCount}/${alive.length})`} busy={busy} onPress={() => send({ ready: true })} />}
      </>
    );
  } else {
    const cand = runoff ? room.players.filter(p => runoff.includes(p.userId)) : [];
    const votersLeft = waiting.size;
    body = moved ? (
      <>
        <Panel title={tr('YOUR VOTE IS LOCKED')} tone={colors.ar}><Text style={s.body}>{tr("You can't change it now. Choices stay hidden until voting closes.")}</Text></Panel>
        <Table seats={seatsFor('none')} center={<Middle big={clock(left)} small={`${lockedCount} ${tr('of')} ${alive.length} ${tr('locked')}`} />} />
        <Panel title={`${tr('WAITING FOR')} ${votersLeft} ${tr('PLAYERS')}`} right={<Pill text={tr('Hidden')} tone={colors.warning} />}>
          {[...waiting].filter(id => id !== me).map(id => <View key={id} style={s.roleRow}><Avatar name={name(id)} color={colorOf(id)} size={30} /><Text style={[s.msgWho, { flex: 1 }]}>{name(id)} {tr('is deciding')} …</Text></View>)}
        </Panel>
        {voice}
        {chatPanel()}
      </>
    ) : (
      <>
        {runoff ? (
          <Panel tone={colors.warning} title={tr('IT IS A TIE')}>
            <Text style={s.body}>{tr('Only these players are on the runoff ballot. Everyone else’s first-round votes are cleared.')}</Text>
          </Panel>
        ) : <Panel tone={colors.ar}><Text style={s.body}>{tr('Pick one player. You can change until you lock. Choices stay hidden until voting closes.')}</Text></Panel>}
        {voteResult}
        {runoff ? <Text style={[s.hero, { color: colors.warning }]}>{clock(left)}</Text> : null}
        <Text style={s.hero}>{runoff ? tr('Who should be sent out?') : tr('Who do you send out?')}</Text>
        {runoff ? (
          <View style={s.runoff}>
            {cand.map(p => (
              <Pressable key={p.userId} accessibilityRole="button" accessibilityLabel={plainName(p.name)} disabled={!canAct} onPress={() => setPicked(p.userId)}
                style={[s.runCard, picked === p.userId && { borderColor: colors.ar, backgroundColor: `${colors.ar}18` }]}>
                <Avatar name={p.name} color={colorOf(p.userId)} size={52} />
                <Text style={s.msgWho}>{plainName(p.name)}</Text>
                <Text style={s.setupN}>{rv?.votes?.[p.userId] ?? 0}</Text>
                <Pill text={picked === p.userId ? tr('Selected') : tr('Tap to select')} tone={picked === p.userId ? colors.ar : colors.textMuted} />
              </Pressable>
            ))}
          </View>
        ) : (
          <>
            <Table seats={seatsFor('pick')} center={<Middle big={`${lockedCount}/${alive.length}`} small={tr('votes locked')} />} />
            {room.players.filter(p => alive.includes(p.userId) && p.userId !== me).map(p => (
              <Pressable key={p.userId} accessibilityRole="button" accessibilityLabel={`${plainName(p.name)} ${tr('vote')}`} disabled={!canAct} onPress={() => setPicked(p.userId)}
                style={[s.voteRow, picked === p.userId && { borderColor: colors.ar, backgroundColor: `${colors.ar}14` }]}>
                <Avatar name={p.name} color={colorOf(p.userId)} size={34} />
                <View style={{ flex: 1 }}><Text style={s.msgWho}>{plainName(p.name)}{p.userId === room.hostId ? ` · ${tr('Host')}` : ''}</Text>{notes[p.userId] ? <Text style={s.hint}>{tr(MARK_TEXT[notes[p.userId]!])} {tr('by you')}</Text> : null}</View>
                {picked === p.userId ? <Pill text={tr('Your pick')} tone={colors.ar} /> : <Pill text={waiting.has(p.userId) ? tr('Deciding') : tr('Voted')} tone={waiting.has(p.userId) ? colors.textDim : colors.win} />}
                <View style={[s.radio, picked === p.userId && { backgroundColor: colors.ar, borderColor: colors.ar }]} />
              </Pressable>
            ))}
          </>
        )}
        {runoff ? <Panel title={tr('RUNOFF STATUS')} right={<Pill text={`${lockedCount} ${tr('of')} ${alive.length} ${tr('locked')}`} tone={colors.brandHi} />}><Text style={s.hint}>{tr('Who has locked is shown. Choices stay hidden until the runoff closes.')}</Text></Panel> : null}
        {lock(picked ? `${runoff ? tr('LOCK RUNOFF VOTE') : tr('LOCK VOTE FOR')}: ${name(picked)}` : tr('PICK A PLAYER'))}
        <Text style={s.hintC}>{tr('You can change your pick until you lock it.')}</Text>
        {voice}
        {chatPanel()}
      </>
    );
  }

  return frame(body, pills);
}

const s = StyleSheet.create({
  root: { width: '100%', maxWidth: 430, alignSelf: 'center', borderRadius: radius.xl, padding: spacing.l, gap: spacing.m, borderWidth: 1, borderColor: colors.border },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '900' },
  helpBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  helpText: { color: colors.textMuted, fontWeight: '800', fontSize: sizes.l },
  pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: { borderWidth: 1, borderRadius: radius.pill, paddingVertical: 5, paddingHorizontal: 12, alignSelf: 'flex-start' },
  pillText: { fontSize: sizes.s, fontWeight: '800' },
  waiting: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, padding: 8, alignItems: 'center', backgroundColor: colors.ink },
  tableDisc: { position: 'absolute', left: 110, top: 110, width: 130, height: 130, borderRadius: 65, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: `${colors.immersive}14`, alignItems: 'center', justifyContent: 'center', padding: 6 },
  midBig: { color: colors.text, fontSize: 24, fontWeight: '900', textAlign: 'center' },
  midSmall: { color: colors.textMuted, fontSize: sizes.xs, textAlign: 'center' },
  seat: { position: 'absolute', width: 72, alignItems: 'center', gap: 2 },
  seatName: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700', maxWidth: 72 },
  seatCaption: { color: colors.textDim, fontSize: 9, fontWeight: '700' },
  mark: { position: 'absolute', top: -4, right: -4, color: colors.warning, fontWeight: '900', backgroundColor: colors.void, borderRadius: 9, width: 18, height: 18, textAlign: 'center', overflow: 'hidden' },
  ringsCard: { borderWidth: 1, borderRadius: radius.xl, padding: spacing.l, alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 1 },
  roleIcon: { width: 60, height: 60, borderRadius: 30, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  roleBig: { fontSize: sizes.xxxl, fontWeight: '900' },
  roleSmall: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: `${colors.surface}CC`, padding: spacing.m, gap: 8 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  panelTitle: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.5, flexShrink: 1 },
  hero: { color: colors.text, fontSize: sizes.xxl, fontWeight: '900', textAlign: 'center' },
  body: { color: colors.textMuted, fontSize: sizes.m },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  hintC: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  code: { color: colors.text, fontSize: 32, fontWeight: '900', letterSpacing: 4 },
  setup: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  setupCell: { flex: 1, alignItems: 'center', gap: 2 },
  setupN: { fontSize: sizes.xxxl, fontWeight: '900', color: colors.text, textAlign: 'center' },
  setupL: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '700' },
  stepNo: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  stepNoText: { color: colors.brandHi, fontWeight: '900' },
  tallyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tallyName: { color: colors.text, width: 80, fontSize: sizes.s },
  tallyTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.void, overflow: 'hidden' },
  tallyFill: { height: 8 },
  tallyN: { color: colors.text, fontWeight: '800', width: 20, textAlign: 'right' },
  msg: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  msgBubble: { flex: 1, backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 8 },
  msgWho: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
  msgTime: { color: colors.textDim, fontWeight: '600', fontSize: sizes.xs },
  msgText: { color: colors.text, fontSize: sizes.m },
  quick: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: colors.surface },
  quickText: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: colors.textInverse, fontWeight: '900', fontSize: sizes.l },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: colors.surface },
  voteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: spacing.m, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: `${colors.surface}CC` },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderHi },
  runoff: { flexDirection: 'row', gap: 12 },
  runCard: { flex: 1, alignItems: 'center', gap: 6, padding: spacing.m, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface },
});
