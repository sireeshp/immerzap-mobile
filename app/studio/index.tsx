/** AI Studio on one screen: say what you want, see the price, make it, use it again. */
import { OfferSlot } from '@/offers/OfferSlot';
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError } from '@/api/http';
import { useScreenText } from '@/api/screenText';
import { go, leave, Loading, Windowed, Problem, Screen, SignedIn, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { FieldInput, Pill } from '@/studio/Fields';
import { JobView } from '@/studio/JobView';
import { Sheet } from '@/studio/Sheet';
import { ToolPicker } from '@/studio/ToolPicker';
import { UploadButton } from '@/studio/UploadButtons';
import {
  autoTool, body, IDEAS, kindOfLink, layoutOf, missing, newestFirst, running, summaryOf, valuesFor,
  type Attached, type Input, type Job, type Kind, type Tool,
} from '@/studio/tools';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { Seo } from '@/web/Seo';
import pages from '@/web/pages.json';
import { tr } from '@/i18n/tr';

/** Wide enough to keep the Library beside the work: desktop, and a tablet on its side. */
const SIDE = 900;

export default function StudioScreen() {
  const { signedIn } = useSession();
  // Signed-in people only: nothing of the Studio is drawn or asked for otherwise.
  if (signedIn) return <Studio />;
  return (
    <Screen title={tr('AI Studio')} center>
      <OfferSlot surface="ai_studio" />
      <SignedIn why={tr('Sign in to make pictures, videos and stories with AI.')}>{null}</SignedIn>
    </Screen>
  );
}

function Studio() {
  const client = useQueryClient();
  const { width } = useWindowDimensions();
  const wide = width >= SIDE;
  const server = useScreenText();
  const asked = useLocalSearchParams<{ tool?: string }>().tool;

  const [prompt, setPrompt] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [attached, setAttached] = useState<Attached>();
  const [picked, setPicked] = useState<string | undefined>(asked);
  const [panel, setPanel] = useState<'tools' | 'options' | 'file' | 'library'>();
  const [shown, setShown] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<unknown>();
  const [short, setShort] = useState<{ required: number; balance: number }>();
  // The same key for a retry of the same request, so credits are never taken twice.
  const attempt = useRef({ request: '', key: '' });
  const thread = useRef<ScrollViewInstance>(null);
  useEffect(() => { if (asked) setPicked(asked); }, [asked]);

  const features = useQuery({ queryKey: ['ai-features'], queryFn: () => api<{ items: Tool[] }>('/ai/features') });
  const jobs = useQuery({
    queryKey: ['ai-jobs'], queryFn: () => api<{ items: Job[] }>('/ai/jobs'),
    refetchInterval: q => (q.state.data?.items.some(running) ? 5_000 : false),
  });
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: () => api<{ ai_credits: number }>('/wallet'), refetchOnMount: 'always', retry: false });
  useLeaveIfDisabled(features.error, jobs.error, error);

  const tools = features.data?.items ?? [];
  const toolId = picked ?? autoTool(prompt, attached);
  const tool = tools.find(t => t.id === toolId);
  const schema = useQuery({
    queryKey: ['ai-feature', toolId], staleTime: 5 * 60_000,
    queryFn: () => api<{ input_fields: Input[] }>(`/ai/features/${encodeURIComponent(toolId)}`),
  });
  const inputs = schema.data?.input_fields ?? [];
  const at = layoutOf(inputs, attached);
  const filled = valuesFor(inputs, prompt, values, attached);
  const lacking = missing(inputs, filled);
  const ready = !!tool?.available && !!schema.data && !lacking.length;

  // The exact price, once there is enough to price. It waits for a pause in typing.
  const request = JSON.stringify({ feature_id: toolId, inputs: body(inputs, filled) });
  const [settled, setSettled] = useState(request);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(request), 600);
    return () => clearTimeout(timer);
  }, [request]);
  const quote = useQuery({
    queryKey: ['ai-quote', settled], enabled: ready && settled === request, retry: false, staleTime: 60_000,
    queryFn: () => api<{ credits: number }>('/ai/quote', { body: JSON.parse(settled) }),
  });
  const price = quote.data?.credits ?? tool?.credits_cost;
  const balance = wallet.data?.ai_credits;

  const change = (id: string, v: string) => { setValues(all => ({ ...all, [id]: v })); setShort(undefined); };
  const pick = (id?: string) => { setPicked(id); setPanel(undefined); setError(undefined); setShort(undefined); };
  const fresh = () => { setShown([]); setPrompt(''); setValues({}); setAttached(undefined); pick(undefined); };
  const open = (job: Job) => { setShown([job]); setPanel(undefined); };
  const next = (id: string, kind: Kind, url: string) => { setAttached({ kind, url }); setPrompt(''); setValues({}); pick(id); };
  const again = (job: Job) => {
    const past = Object.fromEntries(Object.entries(job.inputs_json ?? {}).map(([k, v]) => [k, String(v)]));
    setPrompt(summaryOf(job));
    setValues(past);
    setAttached(undefined);
    pick(job.feature_id);
  };
  const refreshMoney = () => {
    client.invalidateQueries({ queryKey: ['wallet'] }).catch(() => undefined);
    client.invalidateQueries({ queryKey: ['ai-jobs'] }).catch(() => undefined);
  };

  async function make() {
    if (!ready) return;
    setBusy(true);
    setError(undefined);
    setShort(undefined);
    if (attempt.current.request !== request) attempt.current = { request, key: Crypto.randomUUID() };
    try {
      const job = await api<Job>('/ai/jobs', { body: JSON.parse(request), headers: { 'Idempotency-Key': attempt.current.key } });
      // The next press is a new request, even with the same words.
      attempt.current = { request: '', key: '' };
      setShown(all => [...all.filter(j => j.id !== job.id), job]);
      setPrompt('');
      setValues({});
      setAttached(undefined);
      setPicked(undefined);
      refreshMoney();
    } catch (e) {
      const detail = e instanceof ApiError && e.status === 402 ? (e.detail as { credits_required?: number; credits_balance?: number }) : undefined;
      if (detail?.credits_required !== undefined) setShort({ required: detail.credits_required, balance: detail.credits_balance ?? 0 });
      else setError(e);
    } finally {
      setBusy(false);
    }
  }

  const recent = newestFirst(jobs.data?.items ?? []);
  const nameOf = (id: string) => tools.find(t => t.id === id)?.title ?? id;
  const list = (
    <>
      {jobs.data && !recent.length ? <Text style={styles.muted}>{tr('Nothing made yet.')}</Text> : null}
      <Windowed gap={0} items={recent} noun="more" render={j => (
        <Pressable key={j.id} accessibilityRole="button" onPress={() => open(j)} style={styles.recent}>
          <Text style={styles.recentTitle} numberOfLines={1}>{summaryOf(j) || nameOf(j.feature_id)}</Text>
          <Text style={styles.recentDetail} numberOfLines={1}>{nameOf(j.feature_id)}{j.status === 'completed' ? '' : ` · ${j.status}`}</Text>
        </Pressable>
      )} />
    </>
  );

  const credits = balance === undefined ? null : (
    <Pressable accessibilityRole="button" accessibilityLabel={`${balance} AI credits. Get more`} onPress={() => go('/account/plans')}>
      <Text style={styles.balance}>{balance.toLocaleString()} <Text style={styles.muted}>{tr('credits')}</Text></Text>
    </Pressable>
  );

  const empty = !shown.length;
  const title = server?.title || 'Studio';

  const composer = (
    <View style={styles.dock}>
      {short ? (
        <View style={styles.short} accessibilityLiveRegion="polite">
          <Text style={styles.strong}>{tr('You need')} {short.required - short.balance} {tr('more credits.')}</Text>
          <Text style={styles.muted}>{tr('Nothing was charged. You have')} {short.balance} {tr('of the')} {short.required} {tr('needed.')}</Text>
          <View style={styles.pills}><Pill label={tr('Get credits')} on onPress={() => go('/account/plans')} /></View>
        </View>
      ) : null}
      <Problem error={error ?? schema.error} />
      <View style={[styles.composer, typing && styles.focused]}>
        <TextInput
          accessibilityLabel={at.prompt?.label ?? 'Describe what you want'}
          style={[styles.prompt, Platform.OS === 'web' && { outlineWidth: 0 }]} multiline value={prompt}
          onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
          onChangeText={t => { setPrompt(t); setShort(undefined); }}
          editable={!schema.data || !!at.prompt || !picked}
          placeholder={schema.data && !at.prompt && picked ? 'This tool needs no description' : picked && at.prompt ? at.prompt.label : 'Describe it, or add a file'}
          placeholderTextColor={colors.textDim}
          onKeyPress={e => {
            const key = e.nativeEvent as { key: string; metaKey?: boolean; ctrlKey?: boolean };
            if (key.key === 'Enter' && (key.metaKey || key.ctrlKey)) make().catch(() => undefined);
          }}
        />
        {attached ? (
          <View style={styles.file}>
            <MaterialIcons name={attached.kind === 'video' ? 'movie' : attached.kind === 'audio' ? 'graphic-eq' : 'image'} size={18} color={colors.brandHi} />
            <Text style={styles.fileName} numberOfLines={1}>{attached.name ?? attached.url.split(/[?#]/)[0].split('/').pop()}</Text>
            {at.slot || !schema.data ? null : <Text style={styles.warn}>{tr('not used by this tool')}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Remove file')} hitSlop={10} onPress={() => setAttached(undefined)}>
              <MaterialIcons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}
        {/* What the chosen tool cannot do without. */}
        {(picked || attached || prompt ? at.needed : []).map(i => (
          <FieldInput key={i.id} input={i} value={values[i.id] ?? String(i.default ?? '')} onChange={v => change(i.id, v)} />
        ))}
        <View style={styles.bar}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Add a file')} onPress={() => setPanel('file')} style={styles.round}>
            <MaterialIcons name="add" size={22} color={colors.text} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Choose a tool')} onPress={() => setPanel('tools')} style={styles.chip}>
            {/* A phone has no room for the word, so a spark says the tool was picked for them. */}
            {!picked && width < 480 ? <MaterialIcons name="auto-awesome" size={14} color={colors.brandHi} style={{ marginRight: 4 }} /> : null}
            <Text style={styles.chipText} numberOfLines={1}>{picked || width < 480 ? '' : 'Auto: '}{tool?.title ?? '…'}</Text>
            <MaterialIcons name="arrow-drop-down" size={20} color={colors.textMuted} />
          </Pressable>
          {at.options.length ? (
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Options')} onPress={() => setPanel('options')} style={styles.round}>
              <MaterialIcons name="tune" size={20} color={colors.text} />
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button" accessibilityState={{ disabled: busy || !ready, busy }}
            disabled={busy || !ready} onPress={() => { make().catch(() => undefined); }}
            style={[styles.make, (busy || !ready) && styles.off]}
          >
            <Text style={styles.makeText}>{busy ? 'Starting…' : price === undefined ? 'Make' : `Make · ${price}`}</Text>
          </Pressable>
        </View>
      </View>
      {tool && !tool.available ? <Text style={styles.warn}>{tool.title} {tr('is not available yet.')}</Text>
        : quote.error ? <Text style={styles.warn}>{(quote.error as Error).message}</Text>
        : picked && lacking.length ? <Text style={styles.hint}>{tr('Still needed:')} {lacking.join(', ')}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <Seo title={pages['/studio' as keyof typeof pages]?.[0] ?? title} description={pages['/studio' as keyof typeof pages]?.[1]} index={'/studio' in pages} />
      <View style={styles.page}>
        {wide ? (
          <View style={styles.side}>
            <View style={styles.sideHead}>
              {Platform.OS === 'web' ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel={tr('Back')} onPress={leave} hitSlop={12}>
                  <MaterialIcons name="arrow-back" size={22} color={colors.text} />
                </Pressable>
              )}
              <Text style={styles.sideTitle}>{title}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={fresh} style={styles.newButton}><Text style={styles.strong}>{tr('+ New')}</Text></Pressable>
            <Text style={styles.eyebrow}>{tr('LIBRARY')}</Text>
            <ScrollView style={{ flex: 1 }}>{list}</ScrollView>
            <View style={styles.sideFoot}>{credits}</View>
          </View>
        ) : null}
        <KeyboardAvoidingView style={styles.main} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {wide ? null : (
            <View style={styles.top}>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Back')} onPress={leave} hitSlop={12}>
                <MaterialIcons name="arrow-back" size={24} color={colors.text} />
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setPanel('library')} hitSlop={12}><Text style={styles.strong}>{tr('Library')}</Text></Pressable>
              <Text style={styles.topTitle} numberOfLines={1}>{title}</Text>
              {credits}
              {shown.length ? (
                <Pressable accessibilityRole="button" accessibilityLabel={tr('New')} onPress={fresh} hitSlop={12}>
                  <MaterialIcons name="add-circle-outline" size={24} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
          )}
          <ScrollView
            ref={thread} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
            contentContainerStyle={[styles.thread, empty && styles.centred]}
            onContentSizeChange={() => { if (!empty) thread.current?.scrollToEnd({ animated: true }); }}
          >
            <View style={styles.column}>
              {features.isLoading ? <Loading /> : null}
              <Problem error={features.error ?? jobs.error} />
              {empty ? (
                <>
                  <Text style={styles.headline} accessibilityRole="header">{tr('What do you want to make?')}</Text>
                  <Text style={styles.sub}>{server?.description || 'Images, videos and stories. You see the price before you start.'}</Text>
                  {composer}
                  <View style={[styles.pills, { justifyContent: 'center' }]}>
                    {IDEAS.filter(i => tools.some(t => t.id === i.tool && t.available)).map(i => (
                      <Pill key={i.label} label={i.label} onPress={() => { setPrompt(i.prompt); pick(i.tool); }} />
                    ))}
                  </View>
                </>
              ) : shown.map(j => <JobView key={j.id} first={j} tools={tools} onNext={next} onAgain={again} onCancelled={refreshMoney} />)}
            </View>
          </ScrollView>
          {empty ? null : <View style={styles.column}>{composer}</View>}
        </KeyboardAvoidingView>
      </View>

      {panel === 'tools' ? <ToolPicker tools={tools} chosen={picked} onPick={pick} onClose={() => setPanel(undefined)} /> : null}
      {panel === 'options' ? (
        <Sheet title={`${tool?.title ?? ''} options`} onClose={() => setPanel(undefined)}>
          {at.options.map(i => <FieldInput key={i.id} input={i} value={values[i.id] ?? String(i.default ?? '')} onChange={v => change(i.id, v)} />)}
        </Sheet>
      ) : null}
      {panel === 'file' ? <FileSheet onClose={() => setPanel(undefined)} onAdd={file => { setAttached(file); setPanel(undefined); }} /> : null}
      {panel === 'library' ? <Sheet title={tr('Library')} onClose={() => setPanel(undefined)}>{list}</Sheet> : null}
    </SafeAreaView>
  );
}

function FileSheet({ onAdd, onClose }: { onAdd: (file: Attached) => void; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const ok = /^https:\/\/\S+\.\S+/.test(url.trim());
  const uploaded = (link: string, kind: Kind, name?: string) => onAdd({ kind, url: link, name });
  return (
    <Sheet title={tr('Add a file')} onClose={onClose}>
      <View style={styles.pills}>
        <UploadButton kinds={['image', 'video']} onDone={uploaded} />
        <UploadButton kinds={['audio']} onDone={uploaded} />
      </View>
      <Text style={styles.muted}>{tr('Pictures up to 10 MB, sound up to 25 MB, video up to 200 MB. Uploads are deleted after 7 days.')}</Text>
      <Text style={styles.muted}>{tr('Or paste a link:')}</Text>
      <TextInput
        accessibilityLabel={tr('Link to a picture, video or sound')} style={styles.link} value={url} onChangeText={setUrl}
        placeholder={tr('https://')} placeholderTextColor={colors.textDim} autoCapitalize="none" autoCorrect={false} keyboardType="url"
      />
      <View style={styles.pills}>{ok ? <Pill label={tr('Add')} on onPress={() => onAdd({ kind: kindOfLink(url.trim()), url: url.trim() })} /> : null}</View>
      <Text style={styles.muted}>{tr('Anything in your Library can also be used: open it and choose what to do next.')}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
  page: { flex: 1, flexDirection: 'row' },
  side: { width: 248, backgroundColor: colors.ink, borderRightWidth: 1, borderRightColor: colors.border, padding: spacing.m, gap: spacing.s },
  sideHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, padding: spacing.xs },
  sideTitle: { color: colors.text, fontSize: sizes.l, ...typography.title },
  newButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.m, borderRadius: radius.md, backgroundColor: colors.surface },
  eyebrow: { color: colors.textDim, fontSize: sizes.xs, marginTop: spacing.m, paddingHorizontal: spacing.xs, ...typography.eyebrow },
  sideFoot: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.s, minHeight: 28 },
  recent: { paddingVertical: spacing.s, paddingHorizontal: spacing.xs },
  recentTitle: { color: colors.text, fontSize: sizes.s, ...typography.bodyStrong },
  recentDetail: { color: colors.textDim, fontSize: sizes.xs },
  main: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingHorizontal: spacing.l, minHeight: 52 },
  topTitle: { flex: 1, textAlign: 'center', color: colors.text, fontSize: sizes.l, ...typography.title },
  thread: { padding: spacing.l, flexGrow: 1 },
  centred: { justifyContent: 'center' },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: spacing.l },
  headline: { color: colors.text, fontSize: sizes.xxl, textAlign: 'center', ...typography.display },
  sub: { color: colors.textMuted, fontSize: sizes.m, textAlign: 'center' },
  dock: { gap: spacing.s, paddingHorizontal: Platform.OS === 'web' ? 0 : spacing.xs, paddingBottom: spacing.s },
  composer: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderHi, padding: spacing.m, gap: spacing.m },
  focused: { borderColor: colors.brand },
  link: { minHeight: 44, paddingHorizontal: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.void, color: colors.text, fontSize: sizes.m },
  prompt: { color: colors.text, fontSize: sizes.l, minHeight: 56, maxHeight: 160, textAlignVertical: 'top', padding: 0 },
  file: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: colors.surfaceHi, borderRadius: radius.md, padding: spacing.s },
  fileName: { flexShrink: 1, color: colors.text, fontSize: sizes.s },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  round: { width: 40, height: 40, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  chip: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 40, paddingLeft: spacing.m, paddingRight: spacing.xs, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderHi },
  chipText: { flexShrink: 1, color: colors.text, fontSize: sizes.s, ...typography.bodyStrong },
  make: { height: 40, paddingHorizontal: spacing.l, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  makeText: { color: colors.textInverse, fontSize: sizes.m, ...typography.title },
  off: { opacity: 0.45 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  short: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.warning, padding: spacing.l, gap: spacing.s },
  strong: { color: colors.text, fontSize: sizes.m, ...typography.bodyStrong },
  muted: { color: colors.textMuted, fontSize: sizes.s },
  hint: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  warn: { color: colors.warning, fontSize: sizes.s, textAlign: 'center' },
  balance: { color: colors.text, fontSize: sizes.m, ...typography.mono },
});
