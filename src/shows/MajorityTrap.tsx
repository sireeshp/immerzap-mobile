/**
 * Majority Trap: pick what you like, guess what most of the room picked, score when you read it
 * (more when fewer than half did). The server runs every rule; this shows the question, takes the
 * pick, guess, power and table-talk message, and draws the reveal and final table.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { namer, plainName, type Guide, type Room } from './api';

type Answer = { id: string; text: string };
const POWERS: { id: string; name: string; help: string }[] = [
  { id: 'double', name: 'Double', help: 'Double your points if you are right. Lose 5 if wrong.' },
  { id: 'peek', name: 'Peek', help: 'See one player’s guess before the timer ends.' },
  { id: 'shield', name: 'Shield', help: 'Blocks a Peek and the Double penalty.' },
];
const TALK = ['I picked the popular one', 'Trust me', 'I am bluffing', 'No idea'];
const STEPS = ['question', 'pick', 'guess', 'talk', 'reveal'];
const LAST_TWO = 2;
const clock = (s?: number) => (s === undefined ? '·' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

const hue = (id: string) => [colors.brand, colors.immersive, colors.ar, colors.warning, colors.fantasy, colors.win, colors.live, colors.brandHi][[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 8];

function Avatar({ name, size = 36, ai, ring }: { name: string; size?: number; ai?: boolean; ring?: string }) {
  const tone = ring ?? hue(name);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: tone, borderStyle: ai ? 'dashed' : 'solid', backgroundColor: `${tone}22`, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontWeight: '900', fontSize: size * 0.4 }}>{plainName(name).slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}
const AiTag = () => <Text style={s.aiTag}>AI</Text>;

function Ring({ value, tone = colors.win, size = 64 }: { value?: number; tone?: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 5, borderColor: tone, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontWeight: '900', fontSize: size * 0.36 }}>{value ?? '·'}</Text>
    </View>
  );
}

export function MajorityTrap({ room, me, busy, left, host, send, start, startBusy, invite, voice, guide, onAgain }: {
  room: Room; me?: string; busy: boolean; left?: number; host: boolean;
  send: (data: unknown) => void; start: () => void; startBusy: boolean;
  invite?: ReactNode; voice?: ReactNode; guide?: Guide; onAgain?: () => void;
}) {
  const name = namer(room.players);
  const pub = room.public ?? {};
  const mine = room.you?.private ?? {};
  const phase = room.phase ?? '';
  const answers: Answer[] = pub.question?.answers ?? [];
  const qNo = room.round ?? pub.round ?? 1;
  const total = room.rounds ?? pub.rounds ?? 10;
  const mult: number = pub.multiplier ?? 1;
  const powers: Record<string, number> = mine.powers ?? {};
  const [power, setPower] = useState<string | undefined>();
  const [target, setTarget] = useState<string | undefined>();
  const [chosen, setChosen] = useState<string | undefined>();
  const [peekOpen, setPeekOpen] = useState(false);
  const [showNames, setShowNames] = useState(false);
  useEffect(() => { setChosen(undefined); setPower(undefined); setTarget(undefined); setPeekOpen(false); }, [room.roundId, phase]);
  const moved = !!room.you?.moved;
  const sorted = [...room.players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const ai = (p: { ai?: boolean; bot: boolean }) => !!(p.ai || p.bot);
  const sec = left ?? room.secondsLeft;
  const aiCount = room.players.filter(ai).length;

  const frame = (body: ReactNode, label?: string) => (
    <View style={s.root}>
      <View style={s.top}>
        <Text style={s.kicker}>{label ?? (room.status === 'playing' ? `Q${qNo} · ${room.players.length} ${tr('PLAYERS')} · ${answers.length || 3} ${tr('ANSWERS')}` : tr('MAJORITY TRAP'))}</Text>
        {room.status === 'playing' ? <Text style={s.pill}>{qNo}/{total}{mult > 1 ? ` · ${mult}×` : ''}</Text> : null}
      </View>
      {body}
    </View>
  );
  const question = (big?: boolean) => <Text style={big ? s.bigQ : s.q}>{pub.question?.text ?? '…'}</Text>;
  const bottom = (node: ReactNode) => <View style={s.bottom}>{node}</View>;

  // ---------------------------------------------------------------- lobby
  if (room.status === 'lobby') {
    return frame(
      <>
        <Text style={s.h1}>{tr('WAITING FOR')} <Text style={{ color: colors.win }}>{tr('PLAYERS')}</Text></Text>
        <Text style={s.hint}>{room.players.length} {tr('seats filled')} · {total || 10} {tr('questions')} · {tr('about 10 minutes')}</Text>
        <View style={s.codeBox}><View><Text style={s.tiny}>{tr('Room code')}</Text><Text style={s.code}>{room.code}</Text></View>{invite}</View>
        <View style={s.tiles}>
          <View style={s.tile}><Text style={s.tiny}>{tr('PACK')}</Text><Text style={s.bold}>{pub.pack ?? tr('Core Prompts')}</Text></View>
          <View style={s.tile}><Text style={s.tiny}>{tr('REGION · LANGUAGE')}</Text><Text style={s.bold}>{room.public?.region ?? tr('World')} · {room.public?.language ?? 'English'}</Text></View>
          <View style={s.tile}><Text style={s.tiny}>{tr('ROOM')}</Text><Text style={s.bold}>{pub.isPublic ? tr('Public') : tr('Private · code')}</Text></View>
          <View style={s.tile}><Text style={s.tiny}>{tr('ANSWERS SHOWN')}</Text><Text style={s.bold}>{room.players.length >= 7 ? tr('4 (7+ players)') : tr('3 (4 to 6 players)')}</Text></View>
        </View>
        <View style={s.card}>
          <View style={s.between}><Text style={s.cardTitle}>{tr('TABLE')}</Text><Text style={s.hint}>{aiCount} {tr('AI')} · {room.players.length - aiCount} {tr('humans')}</Text></View>
          {room.players.map(p => (
            <View key={p.userId} style={s.person}>
              <Avatar name={p.name} ai={ai(p)} />
              <View style={{ flex: 1 }}>
                <Text style={s.bold}>{plainName(p.name)}{p.userId === me ? ` (${tr('you')})` : ''} {ai(p) ? <AiTag /> : null} {p.userId === room.hostId ? <Text style={s.host}>{tr('HOST')}</Text> : null}</Text>
                {p.ai_profile?.personality ? <Text style={s.hint}>{p.ai_profile.personality} · {p.ai_profile.difficulty ?? ''}</Text> : null}
              </View>
              <Text style={[s.hint, { color: p.left ? colors.textDim : colors.win }]}>{p.left ? tr('Joining…') : `● ${tr('Ready')}`}</Text>
            </View>
          ))}
        </View>
        <Text style={s.hint}>{tr('AI picks count toward the majority. Matches with AI do not change Rank Points.')}</Text>
        {voice}
        {bottom(host ? <Button label={`${tr('START MATCH')} · ${room.players.length} ${tr('PLAYERS')}`} busy={startBusy} disabled={room.players.length < 4} onPress={start} /> : <Text style={s.hintC}>{tr('Waiting for the host to start.')}</Text>)}
        {host && room.players.length < 4 ? <Text style={s.hintC}>{tr('You need 4 players to start. Share the code or add AI seats.')}</Text> : null}
      </>,
      tr('LOBBY · MAJORITY TRAP'),
    );
  }

  // ---------------------------------------------------------------- finished
  if (room.status === 'finished') {
    const rv = room.summary ?? room.lastReveal?.reveal ?? {};
    const trap: Record<string, number> = rv.trapBonuses ?? {};
    const rank: Record<string, number> = Object.fromEntries(Object.entries((rv.rankPoints ?? {}) as Record<string, { delta: number }>).map(([k, v]) => [k, v.delta]));
    const placing = sorted.findIndex(p => p.userId === me) + 1;
    const mineP = sorted.find(p => p.userId === me);
    const podium = [sorted[1], sorted[0], sorted[2]].filter(Boolean);
    const readers = Object.values(rv.readTheRoom ?? {}) as number[];
    return frame(
      <>
        {(rv.titles as { userId: string; title: string }[] | undefined)?.find(t => t.userId === me) ? <Text style={s.titleTag}>{tr('Title earned')}</Text> : null}
        <Text style={s.h1}>{(rv.titles as { userId: string; title: string }[] | undefined)?.find(t => t.userId === me)?.title?.toUpperCase() ?? (placing === 1 ? tr('YOU WON') : `${tr('YOU PLACED')} #${placing || '·'}`)}</Text>
        <View style={s.podium}>
          {podium.map(p => {
            const rank1 = sorted.indexOf(p) + 1;
            return (
              <View key={p.userId} style={s.podCol}>
                <Avatar name={p.name} ai={ai(p)} size={rank1 === 1 ? 46 : 38} />
                <Text style={s.hint}>{plainName(p.name)}</Text><Text style={s.bold}>{p.score}</Text>
                <View style={[s.podBar, { height: rank1 === 1 ? 70 : rank1 === 2 ? 50 : 36, backgroundColor: rank1 === 1 ? colors.win : rank1 === 2 ? colors.warning : colors.fantasy }]}><Text style={s.podNo}>{rank1}</Text></View>
              </View>
            );
          })}
        </View>
        <Text style={s.hintC}>{tr('Play Points have no cash value.')}</Text>
        <View style={s.card}>
          <Text style={s.cardTitle}>{tr('FULL TABLE')}</Text>
          {sorted.map((p, i) => (
            <View key={p.userId} style={s.person}>
              <Text style={s.rank}>{i + 1}</Text><Avatar name={p.name} ai={ai(p)} size={28} />
              <Text style={[s.bold, { flex: 1 }]}>{plainName(p.name)}{p.userId === me ? ` (${tr('you')})` : ''} {ai(p) ? <AiTag /> : null}</Text>
              {trap[p.userId] ? <Text style={s.hint}>{trap[p.userId]} {tr('Trap')}</Text> : null}
              {rank[p.userId] !== undefined ? <Text style={s.hint}>{rank[p.userId] >= 0 ? '+' : ''}{rank[p.userId]} {tr('RP')}</Text> : null}
              <Text style={s.score}>{p.score}</Text>
            </View>
          ))}
        </View>
        <View style={s.card}>
          <Text style={s.cardTitle}>{tr('RESULT CARD')}</Text>
          <Text style={s.h2}>{trap[me ?? ''] ? tr('I read the room.') : `${tr('I placed')} #${placing || '·'}`}</Text>
          <Text style={s.hint}>#{placing || '·'} · {mineP?.score ?? 0} {tr('points')} · {trap[me ?? ''] ?? 0} {tr('Trap Bonuses')}{readers.length ? '' : ''}</Text>
          <Pressable accessibilityRole="switch" accessibilityLabel={tr('Show player names')} onPress={() => setShowNames(v => !v)} style={s.between}>
            <Text style={s.bold}>{tr('SHOW PLAYER NAMES')}</Text><Text style={[s.pill, showNames && { color: colors.win }]}>{showNames ? tr('On') : tr('Off')}</Text>
          </Pressable>
          <Text style={s.hint}>{tr('Your card lists only your own stats. Turn on to share names; everyone in the match must agree.')}</Text>
        </View>
        {bottom(<>{onAgain ? <Button label={tr('REMATCH')} onPress={onAgain} /> : null}<Text style={s.hintC}>{aiCount ? tr('Matches with AI do not change Rank Points.') : ''}</Text></>)}
      </>,
      `${tr('MATCH COMPLETE')} · ${total} ${tr('OF')} ${total}`,
    );
  }

  const guessOf = (kind: 'pick' | 'guess') => mine[kind] as string | undefined;

  // ---------------------------------------------------------------- phases
  let body: ReactNode;
  if (phase === 'question') {
    body = (
      <>
        <View style={s.hero}>
          <Text style={s.tag}>{tr('Question')} {qNo} {tr('of')} {total}</Text>
          <Ring value={sec} size={100} />
          <Text style={s.tiny}>{tr('READ THE QUESTION')}</Text>
          {question(true)}
        </View>
        <View style={s.card}>
          <View style={s.between}><Text style={s.cardTitle}>{tr('ANSWERS')}</Text><Text style={s.hint}>🔒 {tr('Locked')}</Text></View>
          {answers.map((a, i) => <View key={a.id} style={[s.opt, { opacity: 0.55 }]}><Text style={s.letter}>{String.fromCharCode(65 + i)}</Text><Text style={s.dim}>{'▒▒▒▒▒'}</Text></View>)}
          <Text style={s.hint}>{tr('No right answers here. Next you pick what you like, then guess what most players picked.')}</Text>
        </View>
      </>
    );
  } else if (phase === 'pick' || (phase === 'guess' && !peekOpen)) {
    const kind = phase as 'pick' | 'guess';
    const locked = guessOf(kind);
    const sel = locked ?? chosen;
    const crown = kind === 'guess';
    const accent = crown ? colors.loss : colors.win;
    const doubleOn = power === 'double';
    body = (
      <>
        <View style={s.between}>
          <Ring value={sec} tone={accent} size={52} />
          <View style={{ flex: 1, marginLeft: 12 }}><Text style={s.bold}>{crown ? tr('Secret guess') : tr('Secret pick')} · {crown ? 2 : 1} {tr('of')} 2</Text><Text style={s.hint}>{crown ? tr('Next: table talk') : tr('Next up: guess what most will pick')}</Text></View>
        </View>
        {crown ? (
          <View style={[s.crown, { borderColor: accent }]}>
            <Text style={[s.tiny, { color: accent }]}>{tr('SECRET GUESS · CROWN MODE')}</Text>
            <Text style={s.h2}>{tr('WHAT WILL MOST PLAYERS PICK?')}</Text>
            <Text style={s.hint}>{tr('Not what you like. Your pick is locked and hidden.')}</Text>
          </View>
        ) : (<><Text style={s.tiny}>{pub.question?.text}</Text><Text style={s.h1}>{tr('WHICH ONE DO')} <Text style={{ color: colors.win }}>{tr('YOU')}</Text> {tr('LIKE?')}</Text></>)}
        {crown ? <View style={s.pillRow}><Text style={s.pillB}>★ {tr('Trap Bonus: +5 when fewer than half read it right')}</Text>{mult > 1 ? <Text style={s.pillB}>{mult}× {tr('Last two questions score double')}</Text> : null}</View> : null}
        {answers.map((a, i) => {
          const on = sel === a.id;
          return (
            <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={a.text} disabled={moved || !!locked} onPress={() => setChosen(a.id)} style={[s.opt, crown && { borderStyle: 'dashed' }, on && { borderColor: accent, backgroundColor: `${accent}18` }]}>
              <Text style={[s.letter, on && { backgroundColor: accent, color: colors.textInverse }]}>{String.fromCharCode(65 + i)}</Text>
              <Text style={[s.optText, { flex: 1 }]}>{a.text.toUpperCase()}</Text>
              {on ? <Text style={{ color: accent, fontWeight: '900' }}>{crown ? '♛' : '✓'}</Text> : null}
              {crown && mine.pick === a.id ? <Text style={s.hint}>{tr('your pick')}</Text> : null}
            </Pressable>
          );
        })}
        {!crown ? <View style={s.note}><Text style={s.hint}>🔒 {tr('Nobody sees your pick. Not even the AI players.')}</Text></View> : null}
        <View style={s.card}>
          <View style={s.between}><Text style={s.cardTitle}>{tr('YOUR POWERS')}</Text><Text style={s.hint}>{tr('One use each · none buyable')}</Text></View>
          <View style={s.pillRow}>
            {POWERS.map(p => {
              const n = powers[p.id] ?? 0;
              const usable = crown && !!n && !moved && !locked && p.id !== 'shield';
              const on = power === p.id;
              return (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.name} disabled={!usable && p.id !== 'shield'} onPress={() => { if (p.id === 'peek') { setPower('peek'); setPeekOpen(true); } else setPower(on ? undefined : p.id); }} style={[s.power, on && { borderColor: colors.win }, !n && { opacity: 0.4 }]}>
                  <Text style={s.bold}>{tr(p.name)}</Text><Text style={s.tinyC}>{n ? (p.id === 'shield' ? tr('Armed') : crown ? tr('Tap to use') : tr('Use in Guess')) : tr('Used')} ×{n}</Text>
                </Pressable>
              );
            })}
          </View>
          {doubleOn ? (
            <View style={s.dbl}><Text style={s.bold}>{tr('PLAY DOUBLE ON THIS GUESS?')}</Text><View style={s.pillRow}><View style={s.risk}><Text style={[s.score, { color: colors.win }]}>+{(mult > 1 ? 40 : 20)}</Text><Text style={s.tiny}>{tr('if you read the room')}</Text></View><View style={s.risk}><Text style={[s.score, { color: colors.loss }]}>−5</Text><Text style={s.tiny}>{tr('if you miss (Shield blocks this)')}</Text></View></View><Text style={s.hint}>{tr('One use per match. Points have no cash value.')}</Text></View>
          ) : null}
        </View>
        {bottom(locked || moved
          ? <Text style={s.hintC}>{tr('Locked. Waiting for the others.')}</Text>
          : <Button label={kind === 'pick' ? `${tr('LOCK MY PICK')}${sel ? '' : ''}` : `${tr('LOCK MY GUESS')}${sel ? ': ' + (answers.find(a => a.id === sel)?.text ?? '').toUpperCase() : ''}`} disabled={!sel || (power === 'peek' && !target && false)} busy={busy}
              onPress={() => sel && send(kind === 'pick' ? { pick: sel } : { guess: sel, ...(power ? { power: { id: power, ...(target ? { target } : {}) } } : {}) })} />)}
      </>
    );
  } else if (phase === 'guess' && peekOpen) {
    body = (
      <>
        <View style={s.between}><Text style={s.h1}>{tr('PEEK')}</Text><Ring value={sec} size={48} /></View>
        <Text style={s.hint}>{tr('Choose one player. One use per match.')}</Text>
        <View style={s.grid}>
          {room.players.filter(p => p.userId !== me).map(p => (
            <Pressable key={p.userId} accessibilityRole="button" accessibilityLabel={plainName(p.name)} onPress={() => setTarget(p.userId)} style={[s.seat, target === p.userId && { borderColor: colors.warning, borderStyle: 'dashed' }]}>
              <Avatar name={p.name} ai={ai(p)} /><Text style={s.bold}>{plainName(p.name)}</Text><Text style={s.tinyC}>{mine.peeked?.userId === p.userId ? tr('Peeked') : tr('Open')}</Text>
            </Pressable>
          ))}
        </View>
        {mine.peeked ? <View style={s.crown}><Text style={s.hint}>{plainName(name(mine.peeked.userId))}{tr('’s guess')} · {tr('Seen only by you')}</Text><Text style={s.h2}>{(answers.find(a => a.id === mine.peeked.answer)?.text ?? '·').toUpperCase()}</Text></View> : null}
        <Text style={s.hint}>{tr('A Shield blocks Peek. Powers are never buyable.')}</Text>
        {bottom(<>
          <Button label={tr('PEEK AT THEIR GUESS')} disabled={!target} busy={busy} onPress={() => { if (target) { send({ power: { id: 'peek', target } }); } }} />
          <Button secondary label={tr('BACK TO MY GUESS')} onPress={() => setPeekOpen(false)} />
        </>)}
      </>
    );
  } else if (phase === 'talk') {
    const chat = room.chat.slice(-8);
    const open = room.talk?.chat?.open ?? true;
    const g = chosen ?? mine.guess;
    body = (
      <>
        <View style={s.between}><Ring value={sec} tone={colors.warning} size={52} /><View style={{ flex: 1, marginLeft: 12 }}><Text style={s.h1}>{tr('TALK IT OUT')}</Text><Text style={s.hint}>{tr('Guesses can still change. Public rooms use preset claims only.')}</Text></View></View>
        <View style={[s.crown, { borderColor: colors.loss }]}>
          <View style={s.between}><View style={{ flex: 1 }}><Text style={s.tiny}>{tr('Your guess for the majority')}</Text><Text style={s.h2}>{(answers.find(a => a.id === g)?.text ?? '·').toUpperCase()}</Text></View></View>
          <View style={s.pillRow}>{answers.map((a, i) => <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={a.text} onPress={() => setChosen(a.id)} style={[s.chip, g === a.id && { borderColor: colors.loss }]}><Text style={s.bold}>{String.fromCharCode(65 + i)} {a.text}</Text></Pressable>)}</View>
          {chosen && chosen !== mine.guess ? <Button label={tr('CHANGE GUESS')} busy={busy} onPress={() => send({ guess: chosen })} /> : null}
        </View>
        <View style={s.card}>
          <View style={s.between}><Text style={s.cardTitle}>{tr('TABLE CHAT')}</Text><Text style={s.pillB}>{tr('Short messages only')}</Text></View>
          {chat.map((c, i) => <View key={i} style={s.person}><Avatar name={c.name} size={28} /><View style={s.bubble}><Text style={s.hint}>{plainName(c.name)}</Text><Text style={s.body}>{c.text}</Text></View></View>)}
          {!chat.length ? <Text style={s.hint}>{tr('Say something or stay quiet.')}</Text> : null}
        </View>
        <Text style={s.cardTitle}>{tr('SAY SOMETHING')}</Text>
        <View style={s.pillRow}>{(pub.presets?.length ? (pub.presets as string[]) : TALK).map(t => <Pressable key={t} accessibilityRole="button" accessibilityLabel={t} disabled={!open} onPress={() => send({ chat: t })} style={[s.chip, !open && { opacity: 0.4 }]}><Text style={s.bold}>{tr(t)}</Text></Pressable>)}</View>
        {!open && room.talk?.chat?.reason ? <Text style={s.hintC}>{room.talk.chat.reason}</Text> : null}
        {voice}
      </>
    );
  } else {
    const rv = pub.reveal ?? room.lastReveal?.reveal ?? {};
    const counts: Record<string, number> = rv.counts ?? {};
    const majority: string[] = rv.majority ?? [];
    const picks: Record<string, string> = rv.picks ?? {};
    const guesses: Record<string, string> = rv.guesses ?? {};
    const points: Record<string, number> = rv.points ?? {};
    const n = room.players.length;
    const right = room.players.filter(p => majority.includes(guesses[p.userId])).length;
    const trapRound = right * 2 < n;
    body = (
      <>
        <View style={s.between}><Text style={s.h1}>{tr('THE REVEAL')}</Text><Ring value={sec} size={48} /></View>
        <Text style={s.hint}>{pub.question?.text}</Text>
        <View style={s.cols}>
          {answers.map((a, i) => (
            <View key={a.id} style={[s.col, majority.includes(a.id) && { borderColor: colors.win, backgroundColor: `${colors.win}14` }]}>
              {majority.includes(a.id) ? <Text style={s.majTag}>{tr('MAJORITY')}</Text> : null}
              <Text style={s.bold}>{String.fromCharCode(65 + i)} {a.text}</Text>
              <Text style={[s.big, majority.includes(a.id) && { color: colors.win }]}>{counts[a.id] ?? 0}</Text><Text style={s.tinyC}>{tr('of')} {n} {tr('picked')}</Text>
            </View>
          ))}
        </View>
        <View style={[s.banner, { backgroundColor: trapRound ? colors.fantasy : colors.surfaceHi }]}>
          <Text style={[s.bannerT, { color: trapRound ? colors.textInverse : colors.text }]}>{trapRound ? `${tr('ONLY')} ${right} ${tr('OF')} ${n} ${tr('READ IT RIGHT')}` : `${right} ${tr('OF')} ${n} ${tr('READ THE ROOM')}`}</Text>
          {trapRound ? <Text style={[s.hint, { color: colors.textInverse }]}>{tr('Trap Bonus +5 for each of them')}</Text> : null}
        </View>
        <View style={s.card}>
          <View style={s.between}><Text style={s.cardTitle}>{tr('PICK VS GUESS')}</Text><Text style={s.hint}>{tr('Ring = read the room')}</Text></View>
          <View style={s.grid}>
            {sorted.map(p => {
              const ok = majority.includes(guesses[p.userId]);
              const letter = (id?: string) => { const i = answers.findIndex(a => a.id === id); return i < 0 ? '·' : String.fromCharCode(65 + i); };
              return (
                <View key={p.userId} style={s.seat}>
                  <Avatar name={p.name} ai={ai(p)} ring={ok ? colors.win : undefined} />
                  <Text style={s.bold}>{plainName(p.name)}{p.userId === me ? ` (${tr('you')})` : ''}</Text>
                  <Text style={s.tinyC}>{tr('Pick')} {letter(picks[p.userId])} · {tr('Guess')} {letter(guesses[p.userId])}</Text>
                  <Text style={[s.tinyC, { color: (points[p.userId] ?? 0) > 0 ? colors.win : colors.textDim }]}>{(points[p.userId] ?? 0) > 0 ? `+${points[p.userId]}` : 0}</Text>
                </View>
              );
            })}
          </View>
        </View>
        <View style={s.card}>
          <Text style={s.cardTitle}>{tr('STANDINGS')}</Text>
          {sorted.map((p, i) => <View key={p.userId} style={s.person}><Text style={s.rank}>{i + 1}</Text><Avatar name={p.name} ai={ai(p)} size={26} /><Text style={[s.bold, { flex: 1 }]}>{plainName(p.name)}{p.userId === me ? ` (${tr('you')})` : ''} {ai(p) ? <AiTag /> : null}</Text><Text style={s.score}>{p.score}</Text></View>)}
        </View>
        {qNo >= total - LAST_TWO ? <View style={[s.banner, { backgroundColor: colors.fantasy }]}><Text style={[s.bannerT, { color: colors.textInverse }]}>{tr('NEXT: DOUBLE POINTS')}</Text><Text style={[s.hint, { color: colors.textInverse }]}>{tr('The last two questions score double. Plan your powers.')}</Text></View> : null}
      </>
    );
  }
  return frame(body);
}

const s = StyleSheet.create({
  root: { width: '100%', maxWidth: 430, alignSelf: 'center', borderRadius: radius.xl, padding: spacing.l, gap: spacing.m, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  kicker: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1.2, flexShrink: 1 },
  pill: { color: colors.text, fontWeight: '800', fontSize: sizes.s, borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10 },
  pillB: { color: colors.loss, fontSize: sizes.xs, fontWeight: '800', borderWidth: 1, borderColor: `${colors.loss}88`, borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  h1: { color: colors.text, fontSize: 30, fontWeight: '900', letterSpacing: 0.5 },
  h2: { color: colors.text, fontSize: sizes.xl, fontWeight: '900' },
  bigQ: { color: colors.text, fontSize: sizes.xxl, fontWeight: '900', textAlign: 'center' },
  q: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  hero: { alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.l, borderWidth: 1, borderColor: colors.border },
  tag: { color: colors.text, fontSize: sizes.xs, fontWeight: '800', borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: 10 },
  titleTag: { color: colors.warning, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.m, gap: 8 },
  cardTitle: { color: colors.text, fontSize: sizes.s, fontWeight: '900', letterSpacing: 1.5 },
  crown: { borderWidth: 2, borderStyle: 'dashed', borderRadius: radius.lg, padding: spacing.m, gap: 6, backgroundColor: `${colors.loss}10` },
  codeBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 2, borderStyle: 'dashed', borderColor: colors.win, borderRadius: radius.lg, padding: spacing.m },
  code: { color: colors.win, fontSize: 28, fontWeight: '900', letterSpacing: 3 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, gap: 2, borderWidth: 1, borderColor: colors.border },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  host: { color: colors.warning, fontSize: 10, fontWeight: '900' },
  aiTag: { color: colors.ar, fontSize: 10, fontWeight: '900' },
  rank: { color: colors.textDim, width: 16, fontWeight: '800' },
  bold: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  body: { color: colors.text, fontSize: sizes.m },
  dim: { color: colors.textDim, fontWeight: '900', letterSpacing: 3 },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  hintC: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  tiny: { color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  tinyC: { color: colors.textMuted, fontSize: 10, textAlign: 'center' },
  score: { color: colors.text, fontSize: sizes.l, fontWeight: '900' },
  big: { color: colors.text, fontSize: sizes.xxxl, fontWeight: '900' },
  letter: { color: colors.text, width: 26, height: 26, borderRadius: 13, textAlign: 'center', lineHeight: 26, fontWeight: '900', backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: colors.borderHi, borderRadius: radius.lg, padding: 14, backgroundColor: colors.surface },
  optText: { color: colors.text, fontWeight: '900', fontSize: sizes.l, letterSpacing: 0.5 },
  note: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 10, backgroundColor: colors.surface },
  power: { flex: 1, minWidth: 90, alignItems: 'center', gap: 2, borderWidth: 1, borderColor: colors.warning, borderStyle: 'dashed', borderRadius: radius.md, padding: 8 },
  dbl: { borderWidth: 1, borderColor: colors.warning, borderRadius: radius.md, padding: 10, gap: 8, backgroundColor: `${colors.warning}10` },
  risk: { flex: 1, minWidth: 120, backgroundColor: colors.ink, borderRadius: radius.md, padding: 8, gap: 2 },
  chip: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: colors.surface },
  bubble: { flex: 1, backgroundColor: colors.ink, borderRadius: radius.md, padding: 8, borderWidth: 1, borderColor: colors.border },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seat: { flexBasis: '30%', flexGrow: 1, alignItems: 'center', gap: 3, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 8, backgroundColor: colors.ink },
  cols: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, padding: 10, backgroundColor: colors.surface },
  majTag: { color: colors.win, fontSize: 10, fontWeight: '900' },
  banner: { borderRadius: radius.lg, padding: spacing.m, gap: 2 },
  bannerT: { fontSize: sizes.l, fontWeight: '900' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 14, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.m },
  podCol: { alignItems: 'center', gap: 2, flex: 1 },
  podBar: { width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8, alignItems: 'center', justifyContent: 'center' },
  podNo: { color: colors.textInverse, fontWeight: '900', fontSize: sizes.xl },
  bottom: { gap: 8, paddingTop: 4 },
});
