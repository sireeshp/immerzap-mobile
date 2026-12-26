/** One request and what came of it: being made, ready, or not. */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { Pill } from './Fields';
import { nextFor, running, summaryOf, type Job, type Kind, type Tool } from './tools';
import { tr } from '@/i18n/tr';

function Player({ uri, audio }: { uri: string; audio?: boolean }) {
  const player = useVideoPlayer(uri);
  return <VideoView player={player} style={audio ? styles.audio : styles.media} contentFit="contain" nativeControls />;
}

/** Stories and captions arrive as a file of words; show them when the file can be read. */
function Words({ uri }: { uri: string }) {
  const text = useQuery({
    queryKey: ['ai-text', uri], retry: false, staleTime: Infinity,
    queryFn: async () => {
      const res = await fetch(uri);
      if (!res.ok) throw new Error('unreadable');
      return (await res.text()).slice(0, 20_000);
    },
  });
  return text.data ? <Text style={styles.words} selectable>{text.data}</Text> : null;
}

export function JobView({ first, tools, onNext, onAgain, onCancelled }: {
  first: Job; tools: Tool[];
  onNext: (tool: string, kind: Kind, url: string) => void;
  onAgain: (job: Job) => void;
  onCancelled: () => void;
}) {
  const found = useQuery({
    queryKey: ['ai-job', first.id],
    queryFn: () => api<Job>(`/ai/jobs/${encodeURIComponent(first.id)}`),
    initialData: first,
    refetchInterval: q => (q.state.data && running(q.state.data) ? 4_000 : false),
  });
  const job = found.data;
  const tool = tools.find(t => t.id === job.feature_id);
  const kind: Kind = tool?.output_type ?? 'image';
  const url = job.result_url?.startsWith('https://') ? job.result_url : undefined;
  const asked = summaryOf(job);
  const cost = job.credits_settled || job.credits_reserved;

  async function cancel() {
    await api(`/ai/jobs/${encodeURIComponent(job.id)}`, { method: 'DELETE' }).catch(() => undefined);
    await found.refetch();
    onCancelled();
  }

  return (
    <View style={styles.turn}>
      {asked ? <View style={styles.bubble}><Text style={styles.asked}>{asked}</Text></View> : null}
      <Text style={styles.meta}>{tool?.title ?? job.feature_id}{cost && job.status !== 'failed' && job.status !== 'cancelled' ? ` · ${cost} credits` : ''}</Text>

      {running(job) ? (
        <View style={styles.card} accessibilityLiveRegion="polite">
          <View style={styles.row}>
            <ActivityIndicator color={colors.brand} />
            <View style={{ flex: 1 }}>
              <Text style={styles.strong}>{job.status === 'queued' ? 'Waiting to start' : 'Making it now'}</Text>
              <Text style={styles.meta}>{tr('You can leave this page. It will be in your Library.')}</Text>
            </View>
            <Pill label={tr('Cancel')} onPress={() => { cancel().catch(() => undefined); }} />
          </View>
        </View>
      ) : null}

      {job.status === 'completed' && url ? (
        <View style={styles.result}>
          {kind === 'image' ? <Image source={url} style={styles.media} contentFit="contain" accessibilityLabel={asked || 'Result'} />
            : kind === 'video' ? <Player uri={url} />
            : kind === 'audio' ? <Player uri={url} audio />
            : <Words uri={url} />}
          <Pressable accessibilityRole="link" onPress={() => { Linking.openURL(url).catch(() => undefined); }}>
            <Text style={styles.link}>{tr('Open full size')}</Text>
          </Pressable>
        </View>
      ) : null}

      {job.status === 'failed' || job.status === 'cancelled' ? (
        <View style={styles.card}>
          <Text style={styles.strong}>{job.status === 'failed' ? 'It stopped before finishing.' : 'Cancelled.'}</Text>
          <Text style={styles.meta}>{job.error ? `${job.error} ` : ''}{tr('No credits were charged.')}</Text>
          <View style={styles.next}><Pill label={tr('Try again')} onPress={() => onAgain(job)} /></View>
        </View>
      ) : null}

      {job.status === 'completed' && url ? (
        <View style={styles.next}>
          {nextFor(tools, kind, job.feature_id).length ? <Text style={styles.meta}>{tr('Next')}</Text> : null}
          {nextFor(tools, kind, job.feature_id).map(t => <Pill key={t.id} label={t.title} price={t.credits_cost} onPress={() => onNext(t.id, kind, url)} />)}
          <Pill label={tr('Make another')} onPress={() => onAgain(job)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  turn: { gap: spacing.s },
  bubble: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.m },
  asked: { color: colors.text, fontSize: sizes.m },
  meta: { color: colors.textMuted, fontSize: sizes.s },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  strong: { color: colors.text, fontSize: sizes.m, ...typography.bodyStrong },
  result: { gap: spacing.s, maxWidth: 560, width: '100%' },
  media: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg, backgroundColor: colors.ink },
  audio: { width: '100%', height: 64, borderRadius: radius.md, backgroundColor: colors.ink },
  words: { color: colors.text, fontSize: sizes.m, lineHeight: 22 },
  link: { color: colors.brandHi, fontSize: sizes.s, ...typography.bodyStrong },
  next: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.s },
});
