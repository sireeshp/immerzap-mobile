/** Fan chat: the match wall. Fans post commentary and chat; the server moderates and says the rules. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError } from '@/api/http';
import { Chip, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Post = { postId: string; text: string; kind?: string; label?: string | null; displayName?: string; userId?: string; createdAt?: string; likes?: number; liked?: boolean; mine?: boolean; held?: boolean; replyTo?: string | null };
type Wall = { enabled?: boolean; items: Post[]; cursor?: string | null; pollSeconds?: number; rules?: string | string[] | { maxLength?: number; minSecondsBetween?: number; slowModeSeconds?: number; links?: boolean; note?: string } };

const rulesText = (r: Wall['rules']): string => {
  if (!r) return '';
  if (typeof r === 'string') return r;
  if (Array.isArray(r)) return r.join(' · ');
  const gap = r.minSecondsBetween ?? r.slowModeSeconds;
  return [r.note, [r.maxLength ? `Up to ${r.maxLength} characters` : null, gap ? `one post every ${gap}s` : null, r.links === false ? 'no links' : null].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
};
const why = (e: unknown) => {
  if (!(e instanceof ApiError)) return e;
  return e.message;
};

export function FanWall({ matchId, on = true }: { matchId: string; on?: boolean }) {
  const { signedIn, user } = useSession();
  const client = useQueryClient();
  const [kind, setKind] = useState<'chat' | 'commentary'>('chat');
  const [text, setText] = useState('');
  const key = ['wall', matchId, kind];
  const q = useQuery({ queryKey: key, enabled: on && !!matchId, retry: false, refetchInterval: 3_000, queryFn: () => api<Wall>(`/sports/matches/${enc(matchId)}/wall?kind=${kind}`) });
  const post = useMutation({
    mutationFn: () => api<Post>(`/sports/matches/${enc(matchId)}/wall`, { body: { text: text.trim(), kind } }),
    onSuccess: () => { setText(''); client.invalidateQueries({ queryKey: key }); },
  });
  const like = useMutation({ mutationFn: (id: string) => api(`/sports/wall/${enc(id)}/like`, { method: 'POST' }), onSuccess: () => client.invalidateQueries({ queryKey: key }) });
  const report = useMutation({ mutationFn: (id: string) => api(`/sports/wall/${enc(id)}/report`, { body: { reason: 'abuse' } }) });
  const remove = useMutation({ mutationFn: (id: string) => api(`/sports/wall/${enc(id)}`, { method: 'DELETE' }), onSuccess: () => client.invalidateQueries({ queryKey: key }) });
  // A match with no wall (older server, or switched off) draws nothing.
  if (q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 403)) return q.error.status === 403 ? <Muted>{tr('Fan chat is closed for this match.')}</Muted> : null;
  if (q.data?.enabled === false) return null;
  const items = q.data?.items ?? [];
  const rules = rulesText(q.data?.rules);
  return (
    <View style={styles.card}>
      <Text style={styles.h}>{tr('Fan chat')}</Text>
      <Wrap>
        <Chip label={tr('Chat')} on={kind === 'chat'} onPress={() => setKind('chat')} />
        <Chip label={tr('Fan commentary')} on={kind === 'commentary'} onPress={() => setKind('commentary')} />
      </Wrap>
      {kind === 'commentary' ? <Muted>{tr('Written by fans, not official commentary.')}</Muted> : null}
      {rules ? <Muted>{rules}</Muted> : null}
      {signedIn ? (
        <View style={styles.row}>
          <TextInput accessibilityLabel={tr('Say something')} placeholder={kind === 'chat' ? 'Say something…' : 'Add your commentary…'} placeholderTextColor={colors.textMuted} value={text} onChangeText={setText} maxLength={400} onSubmitEditing={() => { if (text.trim()) post.mutate(); }} style={styles.input} />
          <Pressable accessibilityRole="button" disabled={!text.trim() || post.isPending} onPress={() => post.mutate()} style={[styles.send, (!text.trim() || post.isPending) && { opacity: 0.5 }]}><Text style={styles.sendText}>{tr('Post')}</Text></Pressable>
        </View>
      ) : <Pressable accessibilityRole="button" onPress={() => requireSignIn(false)}><Text style={styles.link}>{tr('Sign in to join the chat')}</Text></Pressable>}
      <Problem error={why(post.error) ?? like.error} />
      {q.isLoading ? <Muted>{tr('Loading…')}</Muted> : null}
      {!q.isLoading && !items.length ? <Muted>{tr('Nothing yet. Be the first.')}</Muted> : null}
      {items.map(p => {
        const mine = p.mine || (!!p.userId && p.userId === user?.userId);
        return (
          <View key={p.postId} style={[styles.post, p.held && { opacity: 0.6 }]}>
            <Text style={styles.who}>{p.displayName ?? 'Fan'}{p.label ? `  · ${p.label}` : ''}{p.held ? '  · waiting for review' : ''}</Text>
            <Text style={styles.say}>{p.text}</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Like')} onPress={() => (requireSignIn(signedIn) ? like.mutate(p.postId) : undefined)}><Text style={[styles.act, p.liked && { color: colors.brand }]}>♥ {p.likes ?? 0}</Text></Pressable>
              {mine ? <Pressable accessibilityRole="button" onPress={() => remove.mutate(p.postId)}><Text style={styles.act}>{tr('Delete')}</Text></Pressable>
                : <Pressable accessibilityRole="button" onPress={() => (requireSignIn(signedIn) ? report.mutate(p.postId) : undefined)}><Text style={styles.act}>{report.isSuccess && report.variables === p.postId ? 'Reported' : 'Report'}</Text></Pressable>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  row: { flexDirection: 'row', gap: spacing.s, alignItems: 'center' },
  input: { flex: 1, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, color: colors.text, paddingHorizontal: spacing.l, fontSize: sizes.m },
  send: { minHeight: 44, paddingHorizontal: spacing.l, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: colors.void, fontWeight: '800', fontSize: sizes.m },
  link: { color: colors.brand, fontSize: sizes.m, fontWeight: '700' },
  post: { gap: 2, paddingVertical: spacing.s, borderTopWidth: 1, borderTopColor: colors.border },
  who: { color: colors.text, fontWeight: '700', fontSize: sizes.s },
  say: { color: colors.text, fontSize: sizes.m },
  actions: { flexDirection: 'row', gap: spacing.l },
  act: { color: colors.textMuted, fontSize: sizes.xs },
});
