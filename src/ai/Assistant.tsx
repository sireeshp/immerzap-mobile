/**
 * The assistant that is always there: a round button you can drag anywhere, that opens a chat over whatever screen you are on.
 * On a match it answers from that match's live data; elsewhere it is the general assistant. Models and prices come from the server.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { api, ApiError } from '@/api/http';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

type Model = { key: string; name: string; free?: boolean; default?: boolean; creditsPerMessage?: number };
type Models = { items: Model[]; default?: string; aiCredits?: number; freeToday?: number; freeDaily?: number };
type Turn = { id: number; role: 'user' | 'assistant'; text: string; error?: string; source?: string };

const SIZE = 56;
const HIDDEN = [/^\/sign-in/, /^\/shows\/room\//, /^\/live\/go/];
const SUGGEST_MATCH = ['Who are the key players?', 'How do the teams compare?', 'What is the recent form?'];
const SUGGEST_GENERAL = ['What can I do on Immerzap?', 'Explain how predictions work', 'Which game should I try first?'];

// The conversation outlives the panel and the screen, until the app is closed.
let turns: Turn[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const publish = (t: Turn[]) => { turns = t; listeners.forEach(l => l()); };
/** Other parts of the app can open the assistant with a question ready. */
export const openAssistant = (question?: string) => { pending = question ?? ''; listeners.forEach(l => l()); };
let pending: string | null = null;

export function AiAssistant() {
  const path = usePathname();
  const { signedIn } = useSession();
  const { width, height } = useWindowDimensions();
  const large = width >= 700;
  const [open, setOpen] = useState(false);
  const [, bump] = useState(0);
  const [pos, setPos] = useState({ x: width - SIZE - 16, y: height - SIZE - 120 });
  const drag = useRef({ x: 0, y: 0, moved: false });
  const where = useRef(pos);
  where.current = pos;

  useEffect(() => {
    const l = () => { bump(n => n + 1); if (pending !== null) setOpen(true); };
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { drag.current = { x: where.current.x, y: where.current.y, moved: false }; },
    onPanResponderMove: (_, g) => {
      if (Math.abs(g.dx) + Math.abs(g.dy) > 6) drag.current.moved = true;
      if (drag.current.moved) setPos({ x: drag.current.x + g.dx, y: drag.current.y + g.dy });
    },
    onPanResponderRelease: () => {
      if (!drag.current.moved) { setOpen(true); return; }
      // Rest against the nearer side, inside the screen.
      const { width: w, height: h } = { width, height };
      setPos(p => ({ x: p.x + SIZE / 2 < w / 2 ? 12 : w - SIZE - 12, y: Math.min(Math.max(p.y, 60), h - SIZE - 60) }));
    },
  }), [width, height]);

  if (HIDDEN.some(r => r.test(path))) return null;
  const match = /^\/match\/([^/?#]+)/.exec(path)?.[1];

  return (
    <>
      {!open ? (
        // Dragging moves it; a tap, a click or a screen reader's activate opens it.
        <View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel={tr('Ask AI')} onAccessibilityTap={() => setOpen(true)}
          {...(Platform.OS === 'web' ? ({ tabIndex: 0, onKeyDown: (e: { key: string }) => { if (e.key === 'Enter' || e.key === ' ') setOpen(true); } } as object) : null)}
          style={[styles.fab, { left: pos.x, top: pos.y }]}>
          <MaterialIcons name="auto-awesome" size={26} color={colors.textInverse} />
        </View>
      ) : null}
      {open ? <Panel large={large} matchId={match ? decodeURIComponent(match) : undefined} signedIn={signedIn} onClose={() => { pending = null; setOpen(false); }} /> : null}
    </>
  );
}

function Panel({ large, matchId, signedIn, onClose }: { large: boolean; matchId?: string; signedIn: boolean; onClose: () => void }) {
  const models = useQuery({ queryKey: ['ai-models'], queryFn: () => api<Models>('/ai/models'), enabled: signedIn && !matchId, retry: false });
  const [model, setModel] = useState<string>();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [, bump] = useState(0);
  const scroller = useRef<{ scrollToEnd: (o?: object) => void } | null>(null);
  useEffect(() => { scroller.current?.scrollToEnd({ animated: true }); }, [turns.length, busy]);

  const pick = model ?? models.data?.default ?? models.data?.items?.find(m => m.default)?.key;

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const history = turns.filter(t => !t.error).slice(-10).map(t => ({ role: t.role, text: t.text }));
    publish([...turns, { id: nextId++, role: 'user', text: question }]);
    setQ('');
    setBusy(true);
    try {
      if (matchId) {
        const a = await api<{ answer: string; sources?: { label: string }[] }>(`/sports/matches/${encodeURIComponent(matchId)}/ai/chat`, { body: { question, context: {} } });
        publish([...turns, { id: nextId++, role: 'assistant', text: a.answer, source: a.sources?.map(s => s.label).join(', ') }]);
      } else {
        const a = await api<{ text: string; credits?: number }>('/ai/chat', { body: { text: question, ...(pick ? { model: pick } : {}), history, requestId: `${Date.now()}-${nextId}` } });
        publish([...turns, { id: nextId++, role: 'assistant', text: a.text }]);
        void models.refetch();
      }
    } catch (e) {
      const out = e instanceof ApiError && (e.status === 402 || /need_credits/.test(String(e.detail ?? e.message)));
      publish([...turns, { id: nextId++, role: 'assistant', text: '', error: out ? 'credits' : (e instanceof Error ? e.message : 'No answer') }]);
    } finally { setBusy(false); }
  };

  // A question handed over by another screen is sent once, whether the panel was shut or already open.
  useEffect(() => {
    const take = () => { bump(n => n + 1); const t = pending; pending = null; if (t) void send(t); };
    take();
    listeners.add(take);
    return () => { listeners.delete(take); };
  }, []);

  const m = models.data;
  const chips = matchId ? SUGGEST_MATCH : SUGGEST_GENERAL;
  return (
    <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: large ? 'flex-end' : 'stretch' }, large && Platform.OS === 'web' && { paddingTop: 64 }]}>
      <View style={[styles.panel, large ? styles.side : styles.sheet]} accessibilityViewIsModal>
        <View style={styles.head}>
          <MaterialIcons name="auto-awesome" size={20} color={colors.brandHi} />
          <Text style={styles.title}>{tr('Ask AI')}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}><Text style={styles.close}>{tr('Close')}</Text></Pressable>
        </View>
        <Text style={styles.scope}>{matchId ? tr('Answers from this match’s live data') : tr('Ask about Immerzap, games and sport')}</Text>
        {!signedIn ? (
          <View style={styles.gate}>
            <Text style={styles.body}>{tr('Sign in to chat with the AI.')}</Text>
            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => { onClose(); router.push('/sign-in' as never); }}><Text style={styles.primaryText}>{tr('SIGN IN')}</Text></Pressable>
          </View>
        ) : (
          <>
            {!matchId && m?.items?.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.s }} style={{ flexGrow: 0 }}>
                {m.items.map(x => (
                  <Pressable key={x.key} accessibilityRole="button" accessibilityLabel={x.name} onPress={() => setModel(x.key)} style={[styles.chip, pick === x.key && styles.chipOn]}>
                    <Text style={[styles.chipText, pick === x.key && { color: colors.textInverse }]}>{x.name}{x.free ? ` · ${tr('free')}` : ''}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <ScrollView ref={scroller as never} style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.m, paddingVertical: spacing.s }} keyboardShouldPersistTaps="handled">
              {!turns.length ? (
                <View style={{ gap: spacing.s }}>
                  <Text style={styles.body}>{tr('Ask anything. Answers appear here and the chat stays while you move around the app.')}</Text>
                  {chips.map(c => <Pressable key={c} accessibilityRole="button" style={styles.suggest} onPress={() => void send(tr(c))}><Text style={styles.suggestText}>{tr(c)}</Text></Pressable>)}
                </View>
              ) : null}
              {turns.map(t => t.role === 'user' ? (
                <View key={t.id} style={styles.you}><Text style={styles.youText}>{t.text}</Text></View>
              ) : t.error ? (
                <View key={t.id} style={[styles.bubble, { borderColor: colors.loss }]}>
                  <Text style={styles.body}>{t.error === 'credits' ? tr('You have no AI credits left today.') : tr('We could not get an answer. Try again.')}</Text>
                  {t.error === 'credits' ? <Pressable accessibilityRole="button" style={styles.primary} onPress={() => { onClose(); router.push('/billing' as never); }}><Text style={styles.primaryText}>{tr('GET CREDITS')}</Text></Pressable> : null}
                </View>
              ) : (
                <View key={t.id} style={styles.bubble}>
                  <Text style={styles.body} selectable>{t.text}</Text>
                  {t.source ? <Text style={styles.small}>{tr('Source')}: {t.source}</Text> : null}
                </View>
              ))}
              {busy ? <View style={styles.bubble}><Text style={styles.small}>● ● ●  {tr('Thinking')}</Text></View> : null}
            </ScrollView>
            {!matchId && m ? <Text style={styles.small}>{m.freeToday !== undefined ? `${tr('Free today')}: ${m.freeToday}` : ''}{m.aiCredits !== undefined ? ` · ${tr('AI credits')}: ${m.aiCredits}` : ''}</Text> : null}
            <View style={styles.inputRow}>
              <TextInput value={q} onChangeText={setQ} placeholder={tr('Ask anything…')} placeholderTextColor={colors.textMuted} style={styles.input} onSubmitEditing={() => void send(q)} returnKeyType="send" maxLength={500} accessibilityLabel={tr('Ask anything…')} />
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Send')} disabled={!q.trim() || busy} onPress={() => void send(q)} style={[styles.send, (!q.trim() || busy) && { opacity: 0.5 }]}>
                <MaterialIcons name="arrow-upward" size={22} color={colors.textInverse} />
              </Pressable>
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', zIndex: 50, borderWidth: 2, borderColor: colors.brandHi, ...(Platform.OS === 'web' ? ({ cursor: 'grab', touchAction: 'none', userSelect: 'none' } as object) : null) },
  panel: { backgroundColor: colors.ink, padding: spacing.l, gap: spacing.m, borderColor: colors.border, borderWidth: 1, zIndex: 60 },
  side: { width: 420, height: '100%', borderTopLeftRadius: radius.xl, borderBottomLeftRadius: radius.xl },
  sheet: { height: '82%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  title: { flex: 1, color: colors.text, fontSize: sizes.l, ...typography.title },
  close: { color: colors.textMuted, fontSize: sizes.m, ...typography.bodyStrong },
  scope: { color: colors.textMuted, fontSize: sizes.s },
  body: { color: colors.text, fontSize: sizes.m, lineHeight: 21 },
  small: { color: colors.textMuted, fontSize: sizes.s },
  gate: { gap: spacing.m, paddingVertical: spacing.l },
  primary: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingVertical: spacing.m, alignItems: 'center', paddingHorizontal: spacing.l },
  primaryText: { color: colors.textInverse, ...typography.eyebrow, fontSize: sizes.s },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: spacing.s },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.text, fontSize: sizes.s, ...typography.bodyStrong },
  suggest: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: spacing.s },
  suggestText: { color: colors.text, fontSize: sizes.m },
  you: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.brand, borderRadius: radius.lg, padding: spacing.m },
  youText: { color: colors.textInverse, fontSize: sizes.m },
  bubble: { alignSelf: 'flex-start', maxWidth: '95%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: spacing.m, gap: spacing.s },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  input: { flex: 1, color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: spacing.m, fontSize: sizes.m },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
});
