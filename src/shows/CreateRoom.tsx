/**
 * Create a room, then set up its AI players (Majority Trap): seats, how many are AI, who can
 * join, and for each AI seat a model, personality and difficulty (or "Surprise me"). Models come
 * from the server (`/ai/models`); the app never lists a model of its own.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

export type AiSeat = { model?: string; personality: string; difficulty: 'easy' | 'normal' | 'sharp' };
export type Pace = 'relaxed' | 'standard' | 'quick';
export type RoomSetup = { pace: Pace; seats: number; ai: number; isPublic: boolean; ranked: boolean; surprise: boolean; aiSeats: AiSeat[] };
type Model = { key: string; name: string; maker?: string; tier?: string; about?: string; creditsPerMessage?: number; free?: boolean; default?: boolean };

export const AI_COUNTS = [0, 1, 3, 5, 11];
export const PERSONALITIES: { id: string; help: string }[] = [
  { id: 'Crowd Reader', help: 'Guesses what most people will pick and plays it straight.' },
  { id: 'Contrarian', help: 'Likes to go against the room, and sometimes finds the trap.' },
  { id: 'Bluffer', help: 'Talks a confident game in table talk, but its picks still count honestly.' },
  { id: 'Local', help: 'Thinks like someone from the chosen region.' },
  { id: 'Wildcard', help: 'Unpredictable. Hard to read.' },
];
const LEVELS: { id: AiSeat['difficulty']; label: string }[] = [{ id: 'easy', label: 'Easy' }, { id: 'normal', label: 'Normal' }, { id: 'sharp', label: 'Sharp' }];
const MIN_PLAYERS = 4;
const MAX_PLAYERS = 20;
const blank = (): AiSeat => ({ personality: 'Crowd Reader', difficulty: 'normal' });

export const validAi = (seats: number, ai: number) => seats >= MIN_PLAYERS && seats <= MAX_PLAYERS && ai >= 0 && ai < seats && 1 + ai <= seats;

function Chip({ label, on, onPress, wide }: { label: string; on: boolean; onPress: () => void; wide?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.chip, wide && { flex: 1 }, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: colors.textInverse }]}>{label}</Text>
    </Pressable>
  );
}

export function CreateRoom({ title, busy, error, onCreate, canPublic = true }: {
  title: string; busy: boolean; error?: string; onCreate: (setup: RoomSetup) => void; canPublic?: boolean;
}) {
  const [step, setStep] = useState<'room' | 'ai'>('room');
  const [pace, setPace] = useState<Pace>('standard');
  const [seats, setSeats] = useState(8);
  const [ai, setAi] = useState(3);
  const [isPublic, setPublic] = useState(false);
  const [surprise, setSurprise] = useState(false);
  const [aiSeats, setAiSeats] = useState<AiSeat[]>([]);
  const [which, setWhich] = useState(0);
  const models = useQuery({ queryKey: ['ai-models'], queryFn: () => api<{ items: Model[]; default?: string }>('/ai/models'), retry: false });

  const setSeatCount = (n: number) => { const v = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, n)); setSeats(v); if (ai >= v) setAi(AI_COUNTS.filter(c => c < v).pop() ?? 0); };
  const seatsFor = (n: number) => Array.from({ length: n }, (_, i) => aiSeats[i] ?? blank());
  const list = seatsFor(ai);
  const cur = list[Math.min(which, Math.max(0, ai - 1))] ?? blank();
  const patch = (p: Partial<AiSeat>) => setAiSeats(list.map((x, i) => (i === which ? { ...x, ...p } : x)));
  const ranked = isPublic && ai === 0;
  const valid = validAi(seats, ai);
  const finish = () => onCreate({ pace, seats, ai, isPublic, ranked, surprise, aiSeats: surprise ? [] : list.slice(0, ai) });
  const friends = Math.max(0, seats - 1 - ai);

  if (step === 'room') {
    return (
      <View style={s.page}>
        <Text style={s.kicker}>{title.toUpperCase()}</Text>
        <Text style={s.h1}>{tr('CREATE A ROOM')}</Text>
        <Text style={s.hint}>10 {tr('questions')} · {tr('about 10 minutes')} · {tr('free to play')}</Text>

        <View style={s.card}>
          <View style={s.between}><Text style={s.cardTitle}>{tr('SEATS')}</Text><Text style={s.hint}>{MIN_PLAYERS}-{MAX_PLAYERS} {tr('PLAYERS')}</Text></View>
          <View style={s.stepper}>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Fewer seats')} onPress={() => setSeatCount(seats - 1)} style={s.sq}><Text style={s.sqText}>−</Text></Pressable>
            <Text style={s.big}>{seats}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('More seats')} onPress={() => setSeatCount(seats + 1)} style={[s.sq, { backgroundColor: colors.win }]}><Text style={[s.sqText, { color: colors.textInverse }]}>+</Text></Pressable>
          </View>
          <Text style={s.hintC}>1 {tr('you')} · {ai} AI · {friends} {tr('open for friends')}</Text>
        </View>

        <View style={s.card}>
          <View style={s.between}><Text style={s.cardTitle}>{tr('AI SEATS')}</Text><Text style={s.aiTag}>AI</Text></View>
          <View style={s.row}>{AI_COUNTS.filter(n => n < seats).map(n => <Chip key={n} label={String(n)} on={ai === n} onPress={() => setAi(n)} />)}</View>
          <Text style={s.hint}>{tr('AI picks count toward the majority. Every AI wears an AI badge. Matches with AI never change Rank Points.')}</Text>
        </View>

        <View style={s.card}>
          <Text style={s.cardTitle}>{tr('PACE')}</Text>
          <View style={s.row}>{(['relaxed', 'standard', 'quick'] as const).map(x => <Chip key={x} label={tr(x[0]!.toUpperCase() + x.slice(1))} on={pace === x} onPress={() => setPace(x)} />)}</View>
          <Text style={s.hint}>{tr('Relaxed gives everyone more time to think. Quick is for people who know the game.')}</Text>
        </View>

        <View style={s.card}>
          <Text style={s.cardTitle}>{tr('WHO CAN JOIN')}</Text>
          {([[false, 'PRIVATE', 'Join by room code or invite link. Your group, your rules.'], [true, 'PUBLIC', 'Anyone can join. Table talk uses preset messages only.']] as const).map(([v, t, d]) => (
            <Pressable key={t} accessibilityRole="radio" accessibilityLabel={t} disabled={v && !canPublic} onPress={() => setPublic(v)} style={[s.opt, isPublic === v && s.optOn, v && !canPublic && { opacity: 0.4 }]}>
              <View style={[s.radio, isPublic === v && { borderColor: colors.win, backgroundColor: colors.win }]} />
              <View style={{ flex: 1 }}><Text style={s.bold}>{tr(t)}</Text><Text style={s.hint}>{tr(d)}</Text></View>
            </Pressable>
          ))}
          {isPublic ? <Text style={s.hint}>{ranked ? tr('Ranked: strangers matched at random. Rank Points change at the end.') : tr('With AI seats this room is unranked: no Rank Points change.')}</Text> : null}
        </View>

        {!valid ? <Text style={s.err}>{tr('A room needs 4 to 20 players in total, with at least one seat for you.')}</Text> : null}
        {error ? <Text style={s.err}>{error}</Text> : null}
        {ai > 0 ? <Button label={tr('SET UP AI PLAYERS')} disabled={!valid} onPress={() => { setWhich(0); setStep('ai'); }} /> : null}
        <Button secondary={ai > 0} label={ai > 0 ? tr('SKIP TO LOBBY') : tr('OPEN LOBBY')} busy={busy} disabled={!valid} onPress={() => onCreate({ pace, seats, ai, isPublic, ranked, surprise: ai > 0, aiSeats: [] })} />
      </View>
    );
  }

  return (
    <View style={s.page}>
      <View style={s.between}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Back')} onPress={() => setStep('room')} style={s.sq}><Text style={s.sqText}>‹</Text></Pressable>
        <Text style={s.kicker}>{tr('AI SETUP')} · {Math.min(which + 1, ai)} {tr('OF')} {ai} {tr('SEATS')}</Text>
        <View style={{ width: 34 }} />
      </View>
      <Text style={s.h1}>{tr('SET UP YOUR')} <Text style={{ color: colors.win }}>{tr('AI PLAYERS')}</Text></Text>
      <Text style={s.hint}>{tr('AI picks count toward the majority. Matches with AI never change Rank Points.')}</Text>

      <Pressable accessibilityRole="switch" accessibilityLabel={tr('Surprise me')} onPress={() => setSurprise(v => !v)} style={[s.surprise, surprise && { backgroundColor: `${colors.loss}18` }]}>
        <Text style={s.bold}>{tr('SURPRISE ME')}</Text>
        <Text style={s.hint}>{tr('Random model, personality and difficulty for every AI seat.')}</Text>
        <Text style={[s.chipText, { color: surprise ? colors.win : colors.textMuted }]}>{surprise ? tr('On') : tr('Off')}</Text>
      </Pressable>

      {surprise ? null : (
        <>
          <View style={s.row}>{list.map((_, i) => <Chip key={i} label={`${tr('Seat')} ${i + 2}`} on={which === i} onPress={() => setWhich(i)} />)}</View>
          <View style={s.card}>
            <Text style={s.bold}>{cur.personality} <Text style={s.aiTag}>AI</Text></Text>
            <Text style={s.cardTitle}>{tr('MODEL')}</Text>
            {models.isLoading ? <Text style={s.hint}>{tr('Loading models…')}</Text> : null}
            {models.error ? <Text style={s.hint}>{tr('Models are unavailable right now. The server will choose one for this seat.')}</Text> : null}
            <View style={s.row}>
              <Chip label={tr('Server choice')} on={!cur.model} onPress={() => patch({ model: undefined })} />
              {(models.data?.items ?? []).map(m => <Chip key={m.key} label={`${m.name}${m.free ? ` · ${tr('free')}` : ''}`} on={cur.model === m.key} onPress={() => patch({ model: m.key })} />)}
            </View>
            {models.data?.items.find(m => m.key === cur.model)?.about ? <Text style={s.hint}>{models.data.items.find(m => m.key === cur.model)!.about}</Text> : null}
            <Text style={s.cardTitle}>{tr('PERSONALITY')}</Text>
            <View style={s.row}>{PERSONALITIES.map(p => <Chip key={p.id} label={p.id} on={cur.personality === p.id} onPress={() => patch({ personality: p.id })} />)}</View>
            <Text style={s.cardTitle}>{tr('DIFFICULTY')}</Text>
            <View style={s.row}>{LEVELS.map(l => <Chip key={l.id} wide label={tr(l.label)} on={cur.difficulty === l.id} onPress={() => patch({ difficulty: l.id })} />)}</View>
            <Text style={s.hint}>{PERSONALITIES.find(p => p.id === cur.personality)?.help}</Text>
          </View>
        </>
      )}
      <Text style={s.hint}>{tr('AI players chat in table talk, are always labelled AI and never claim to be human.')}</Text>
      {error ? <Text style={s.err}>{error}</Text> : null}
      <Button label={tr('OPEN LOBBY')} busy={busy} disabled={!valid} onPress={finish} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 430, alignSelf: 'center', gap: spacing.m, padding: spacing.l, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  kicker: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1.4 },
  h1: { color: colors.text, fontSize: 30, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  hintC: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  err: { color: colors.loss, fontSize: sizes.s, fontWeight: '700' },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.m, gap: 10 },
  cardTitle: { color: colors.text, fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.5 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  sq: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi },
  sqText: { color: colors.text, fontSize: sizes.xl, fontWeight: '900' },
  big: { color: colors.text, fontSize: 44, fontWeight: '900' },
  chip: { minWidth: 44, alignItems: 'center', borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.win, borderColor: colors.win },
  chipText: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
  aiTag: { color: colors.ar, fontSize: 10, fontWeight: '900', borderWidth: 1, borderColor: colors.ar, borderRadius: 4, paddingHorizontal: 4 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, padding: 12 },
  optOn: { borderColor: colors.win, backgroundColor: `${colors.win}12` },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.borderHi },
  bold: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  surprise: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.loss, borderRadius: radius.lg, padding: spacing.m, gap: 4 },
});
