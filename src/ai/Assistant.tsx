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

type Model = { key: string; name: string; about?: string; free?: boolean; default?: boolean; creditsPerMessage?: number };
type Models = { items: Model[]; default?: string; aiCredits?: number; freeToday?: number; freeDaily?: number };
type Turn = { id: number; role: 'user' | 'assistant'; text: string; error?: string; source?: string };

const SIZE = 56;
const PILL = 120;
// Not on sign-in, the welcome tour, joining by link, checkout, or account settings and security; there is nothing to ask there.
const HIDDEN = [/^\/sign-in/, /^\/welcome/, /^\/join/, /^\/shows\/room\//, /^\/live\/go/,
  /^\/account\/(checkout|security|verify|link|handoff|devices|privacy|blocked|address|location|language|appearance|alerts|avatar|details|codes|connected)/];
const TOPICS: Record<string, string[]> = {
  'This match': ['Who has the edge in this match?', "Summarise today's play so far", 'Which players should I watch?'],
  'Picks & points': ['Explain how predictions work', 'How do I earn Play Points?', 'What makes a good pick?'],
  'Games': ['Which game should I try first?', 'How does The Invisible Hand work?', 'How do I invite friends to a game?'],
  'Using Immerzap': ['What can I do on Immerzap?', 'How do I start a room?', 'How do I get AI credits?'],
};

// The conversation outlives the panel and the screen, until the app is closed.
let turns: Turn[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const publish = (t: Turn[]) => { if (!panelOpen && t.length > turns.length && t[t.length - 1]!.role === 'assistant') unread = true; turns = t; listeners.forEach(l => l()); };
/** Other parts of the app can open the assistant with a question ready. */
export const openAssistant = (question?: string) => { pending = question ?? ''; listeners.forEach(l => l()); };
let pending: string | null = null;
let panelOpen = false;
let unread = false;

export function AiAssistant() {
  const path = usePathname();
  const { signedIn } = useSession();
  const { width, height } = useWindowDimensions();
  const large = width >= 700;
  const [open, setOpen] = useState(false);
  const [, bump] = useState(0);
  const [small, setSmall] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pos, setPos] = useState({ x: width - PILL - 16, y: height - SIZE - 120 });
  const drag = useRef({ x: 0, y: 0, moved: false });
  const where = useRef(pos);
  where.current = pos;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => { setSmall(true); clearTimeout(t); t = setTimeout(() => setSmall(false), 400); };
    window.addEventListener('scroll', onScroll, true);
    return () => { window.removeEventListener('scroll', onScroll, true); clearTimeout(t); };
  }, []);

  useEffect(() => {
    const l = () => { bump(n => n + 1); if (pending !== null) setOpen(true); };
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { setDragging(false); drag.current = { x: where.current.x, y: where.current.y, moved: false }; },
    onPanResponderMove: (_, g) => {
      if (Math.abs(g.dx) + Math.abs(g.dy) > 6) drag.current.moved = true;
      if (drag.current.moved) { setDragging(true); setPos({ x: drag.current.x + g.dx, y: drag.current.y + g.dy }); }
    },
    onPanResponderRelease: () => {
      setDragging(false);
      if (!drag.current.moved) { setOpen(true); return; }
      // Rest against the nearer side, inside the screen.
      const { width: w, height: h } = { width, height };
      setPos(p => ({ x: p.x + PILL / 2 < w / 2 ? 12 : w - PILL - 12, y: Math.min(Math.max(p.y, 60), h - SIZE - 60) }));
    },
  }), [width, height]);

  if (HIDDEN.some(r => r.test(path))) return null;
  const match = /^\/match\/([^/?#]+)/.exec(path)?.[1];

  return (
    <>
      {!open ? (
        // Dragging moves it; a tap, a click or a screen reader's activate opens it. It shrinks to the icon while the page scrolls.
        <View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel={tr('Ask AI')} onAccessibilityTap={() => setOpen(true)}
          {...(Platform.OS === 'web' ? ({ tabIndex: 0, onKeyDown: (e: { key: string }) => { if (e.key === 'Enter' || e.key === ' ') setOpen(true); } } as object) : null)}
          style={[styles.fab, small && styles.fabSmall, dragging && styles.fabDrag, { left: pos.x, top: pos.y }]}>
          <MaterialIcons name="auto-awesome" size={22} color={colors.textInverse} />
          {small ? null : <Text style={styles.fabText}>{tr('Ask AI')}</Text>}
          {unread ? <View style={styles.dot} /> : null}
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
  const topicNames = Object.keys(TOPICS).filter(t => matchId || t !== 'This match');
  const [topic, setTopic] = useState<string>(matchId ? 'This match' : 'Picks & points');
  const [menu, setMenu] = useState(false);
  const chosen = m?.items?.find(x => x.key === pick);
  const noCredits = (m?.aiCredits ?? 1) <= 0;
  const outOfFree = !matchId && !!m && (m.freeToday ?? 1) <= 0 && noCredits;
  useEffect(() => { panelOpen = true; unread = false; listeners.forEach(l => l()); return () => { panelOpen = false; }; }, []);
  const fresh = () => { publish([]); setMenu(false); };
  const name = chosen ? `${chosen.name}${chosen.free ? ` · ${tr('free')}` : ''}` : tr('Luna · free');
  return (
    <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: large ? 'flex-end' : 'stretch' }, large && Platform.OS === 'web' && { paddingTop: 0 }]}>
      <View style={[styles.panel, large ? styles.side : styles.sheet]} accessibilityViewIsModal>
        <View style={styles.head}>
          <MaterialIcons name="auto-awesome" size={22} color={colors.brand} />
          <Text style={styles.title}>{tr('Ask AI')}</Text>
          {signedIn && !matchId && m?.items?.length ? (
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Choose a model')} onPress={() => setMenu(v => !v)} style={styles.model}>
              <Text style={styles.modelText} numberOfLines={1}>{name}</Text>
              <MaterialIcons name={menu ? 'arrow-drop-up' : 'arrow-drop-down'} size={20} color={colors.text} />
            </Pressable>
          ) : <View style={{ flex: 1 }} />}
          <Pressable accessibilityRole="button" accessibilityLabel={tr('New chat')} onPress={fresh} hitSlop={10}><MaterialIcons name="add" size={26} color={colors.textMuted} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Close')} onPress={onClose} hitSlop={10}><MaterialIcons name="close" size={24} color={colors.textMuted} /></Pressable>
        </View>
        {!signedIn ? (
          <View style={styles.gate}>
            <Text style={styles.body}>{tr('Sign in to chat with the AI.')}</Text>
            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => { onClose(); router.push('/sign-in' as never); }}><Text style={styles.primaryText}>{tr('SIGN IN')}</Text></Pressable>
          </View>
        ) : (
          <>
            {menu && m?.items ? (
              <View style={styles.menu}>
                {m.items.map(x => {
                  const locked = !x.free && noCredits;
                  return (
                    <Pressable key={x.key} accessibilityRole="button" accessibilityLabel={x.name} onPress={() => { setModel(x.key); setMenu(false); }} style={[styles.option, pick === x.key && styles.optionOn]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.optionName}>{x.name}{x.free ? ` · ${tr('free')}` : ''}</Text>
                        <Text style={styles.small} numberOfLines={1}>{x.about ?? (x.free && m.freeDaily ? `${m.freeDaily} ${tr('questions a day')}` : x.creditsPerMessage ? `${x.creditsPerMessage} ${tr('credits a message')}` : '')}</Text>
                      </View>
                      <Text style={[styles.optionTag, { color: x.free ? colors.win : locked ? colors.warning : colors.textMuted }]}>{x.free ? tr('Free') : locked ? tr('Needs credits') : tr('Credits')}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <ScrollView ref={scroller as never} style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.m, paddingVertical: spacing.s, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
              {!turns.length ? (
                <View style={{ gap: spacing.m }}>
                  <Text style={styles.hello}>{tr('What do you want to know?')}</Text>
                  <Text style={styles.sub}>{matchId ? tr('Ask about this match. Answers come from its live data.') : tr('Ask about matches, picks, games or the app. Your chat stays as you move around.')}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s }}>
                    {topicNames.map(t => (
                      <Pressable key={t} accessibilityRole="button" onPress={() => setTopic(t)} style={[styles.chip, topic === t && styles.chipOn]}><Text style={styles.chipText}>{tr(t)}</Text></Pressable>
                    ))}
                  </View>
                  {(TOPICS[topic] ?? []).map(c => (
                    <Pressable key={c} accessibilityRole="button" style={styles.suggest} onPress={() => void send(tr(c))}>
                      <Text style={styles.suggestText}>{tr(c)}</Text>
                      <MaterialIcons name="arrow-forward" size={18} color={colors.brand} />
                    </Pressable>
                  ))}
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
                  {!matchId ? <Text style={styles.small}>{name}</Text> : null}
                  <Text style={styles.body} selectable>{t.text}</Text>
                  {t.source ? <Text style={styles.small}>{tr('Source')}: {t.source}</Text> : null}
                </View>
              ))}
              {busy ? <View style={styles.bubble}><Text style={styles.small}>● ● ●  {tr('Thinking')}</Text></View> : null}
            </ScrollView>
            {outOfFree ? (
              <View style={styles.banner}>
                <Text style={[styles.optionName, { flex: 1 }]}>{tr('No free questions left today')}</Text>
                <Pressable accessibilityRole="button" style={styles.primary} onPress={() => { onClose(); router.push('/billing' as never); }}><Text style={styles.primaryText}>{tr('Get credits')}</Text></Pressable>
              </View>
            ) : null}
            {!matchId && m ? (
              <View style={styles.foot}>
                <Text style={styles.small}>{m.freeToday !== undefined ? `${m.freeToday} ${tr('free today')}` : ''}{m.aiCredits !== undefined ? ` · ${m.aiCredits} ${tr('AI credits')}` : ''}</Text>
                <Pressable accessibilityRole="link" onPress={() => { onClose(); router.push('/billing' as never); }}><Text style={styles.link}>{tr('Get credits')}</Text></Pressable>
              </View>
            ) : null}
            <View style={styles.inputRow}>
              <TextInput value={q} onChangeText={setQ} placeholder={tr('Ask anything…')} placeholderTextColor={colors.textMuted} style={styles.input} onSubmitEditing={() => void send(q)} returnKeyType="send" maxLength={500} accessibilityLabel={tr('Ask anything…')} />
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Send')} disabled={!q.trim() || busy} onPress={() => void send(q)} style={[styles.send, (!q.trim() || busy) && { opacity: 0.5 }]}>
                <MaterialIcons name="arrow-upward" size={22} color={q.trim() && !busy ? colors.textInverse : colors.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.disclaimer}>{tr('AI can be wrong. Check live scores on the match page.')}</Text>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', height: SIZE - 8, minWidth: SIZE - 8, paddingHorizontal: spacing.l, borderRadius: radius.pill, flexDirection: 'row', gap: spacing.s, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', zIndex: 50, borderWidth: 1, borderColor: colors.brandHi, ...(Platform.OS === 'web' ? ({ cursor: 'grab', touchAction: 'none', userSelect: 'none', transition: 'padding 150ms' } as object) : null) },
  fabSmall: { width: SIZE - 8, paddingHorizontal: 0 },
  fabDrag: { borderStyle: 'dashed', borderColor: colors.text, opacity: 0.9 },
  fabText: { color: colors.textInverse, fontSize: sizes.l, fontWeight: '800' },
  dot: { position: 'absolute', top: -2, right: -2, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.win, borderWidth: 2, borderColor: colors.void },
  panel: { backgroundColor: colors.void, padding: spacing.l, gap: spacing.m, borderColor: colors.border, borderWidth: 1, zIndex: 60 },
  side: { width: 440, height: '100%' },
  sheet: { height: '88%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingBottom: spacing.s, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  model: { marginLeft: 'auto', flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.ink, borderRadius: radius.pill, paddingLeft: spacing.m, paddingRight: spacing.s, minHeight: 36 },
  modelText: { color: colors.text, fontSize: sizes.s, fontWeight: '700', flexShrink: 1 },
  menu: { position: 'absolute', top: 64, left: spacing.l, right: spacing.l, zIndex: 80, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.lg, padding: spacing.s, gap: 2 },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent' },
  optionOn: { backgroundColor: colors.surfaceHi, borderColor: colors.brand },
  optionName: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  optionTag: { fontSize: sizes.s, fontWeight: '800' },
  hello: { color: colors.text, fontSize: sizes.xxl, ...typography.display },
  sub: { color: colors.textMuted, fontSize: sizes.m, lineHeight: 20 },
  body: { color: colors.text, fontSize: sizes.m, lineHeight: 21 },
  small: { color: colors.textMuted, fontSize: sizes.s },
  gate: { gap: spacing.m, paddingVertical: spacing.l },
  primary: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingVertical: spacing.s, alignItems: 'center', paddingHorizontal: spacing.l },
  primaryText: { color: colors.textInverse, fontSize: sizes.m, fontWeight: '800' },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2 },
  chipOn: { backgroundColor: colors.surfaceHi, borderColor: colors.brand },
  chipText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  suggest: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.m, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.l },
  suggestText: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  you: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.brand, borderRadius: radius.lg, padding: spacing.m },
  youText: { color: colors.textInverse, fontSize: sizes.m, fontWeight: '700' },
  bubble: { alignSelf: 'flex-start', maxWidth: '95%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: spacing.m, gap: spacing.s },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, backgroundColor: `${colors.warning}1A`, borderWidth: 1, borderColor: colors.warning, borderRadius: radius.lg, padding: spacing.m },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.m },
  link: { color: colors.brandHi, fontSize: sizes.s, fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  input: { flex: 1, color: colors.text, backgroundColor: colors.ink, borderColor: colors.borderHi, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: spacing.m, fontSize: sizes.m },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  disclaimer: { color: colors.textDim, fontSize: sizes.xs, textAlign: 'center' },
});
