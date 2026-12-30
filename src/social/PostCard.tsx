/** One post: who wrote it, the text with tappable @tags and #topics, and like, comment, repost, save. */
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Chip, go, Muted, PlayerPhoto, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { enc, useAct, when } from './api';
import { Report } from './Report';
import { RichText } from './RichText';
import { tr } from '@/i18n/tr';

export interface Post {
  id: string; user_id: string; display_name?: string; text?: string | null;
  media_url?: string | null; media_type?: string | null; created_at: string; hidden?: boolean;
  authorHandle?: string | null; authorName?: string | null; authorAvatarUrl?: string | null; authorVerified?: boolean; authorBadge?: string | null;
  reactionCount?: number; commentCount?: number; repostCount?: number; viewerReacted?: boolean; viewerSaved?: boolean;
  tags?: string[]; sports?: string[]; isMine?: boolean; editedAt?: string | null; pinned?: boolean;
  isRepost?: boolean; quoted?: Partial<Post> | null;
}

function Quoted({ q }: { q: Partial<Post> }) {
  return (
    <View style={st.quote}>
      <Text style={st.qname}>{q.authorName ?? q.display_name ?? tr('A fan')}{q.authorHandle ? ` @${q.authorHandle}` : ''}</Text>
      {q.text ? <RichText text={q.text} size={sizes.s} /> : <Muted>{tr('This post is no longer available.')}</Muted>}
    </View>
  );
}

export function PostCard({ post, open }: { post: Post; open?: boolean }) {
  const { signedIn } = useSession();
  const [liked, setLiked] = useState<boolean | undefined>(post.viewerReacted);
  const [likes, setLikes] = useState(post.reactionCount ?? 0);
  const [saved, setSaved] = useState<boolean | undefined>(post.viewerSaved);
  const [reposted, setReposted] = useState(false);
  const [gone, setGone] = useState(false);
  const act = useAct();
  const name = post.authorName || post.display_name || tr('Fan');

  const send = (path: string, body: object | undefined, then: () => void, method: 'POST' | 'DELETE' = 'POST') => {
    if (!requireSignIn(signedIn)) return;
    act.mutate(() => api(`/posts/${enc(post.id)}/${path}`, { method, body }).then(then));
  };
  if (gone) return null;
  return (
    <View style={st.card}>
      <View style={st.head}>
        <Pressable accessibilityRole="button" onPress={() => go(`/people/${enc(post.user_id)}`)}><PlayerPhoto url={post.authorAvatarUrl} name={name} size={40} /></Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => go(`/people/${enc(post.user_id)}`)}>
          <Text style={st.name} numberOfLines={1}>{name}{post.authorVerified ? '  \u2713' : ''}</Text>
          <Text style={st.meta} numberOfLines={1}>{[post.authorHandle ? `@${post.authorHandle}` : '', post.authorBadge, when(post.created_at), post.editedAt ? tr('edited') : ''].filter(Boolean).join(' · ')}</Text>
        </Pressable>
        {post.pinned ? <Text style={st.meta}>{tr('Pinned')}</Text> : null}
      </View>
      {post.isRepost && !post.text ? <Muted>{tr('Reposted')}</Muted> : null}
      {post.text ? <RichText text={post.text} /> : null}
      {post.quoted ? <Quoted q={post.quoted} /> : null}
      {post.hidden ? <Muted>{tr('Waiting for review')}</Muted> : null}
      {post.media_url && post.media_type === 'image' ? <Image source={post.media_url} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md }} contentFit="cover" /> : null}
      {post.sports?.length ? <Wrap>{post.sports.map(s => <Chip key={s} label={`#${s}`} onPress={() => go(`/social/tag/${enc(s)}`)} />)}</Wrap> : null}
      <Wrap>
        <Chip label={`${liked ? '\u2665' : '\u2661'} ${likes || ''}`.trim()} on={!!liked}
          onPress={() => send('react', liked ? undefined : { reaction: 'like' }, () => { setLikes(n => Math.max(0, n + (liked ? -1 : 1))); setLiked(!liked); }, liked ? 'DELETE' : 'POST')} />
        {!open ? <Chip label={`${tr('Comments')}${post.commentCount ? ` ${post.commentCount}` : ''}`} onPress={() => go(`/social/post/${enc(post.id)}`)} /> : null}
        {!post.isMine ? <Chip label={`${tr(reposted ? 'Reposted' : 'Repost')}${post.repostCount ? ` ${post.repostCount}` : ''}`} on={reposted} disabled={reposted}
          onPress={() => send('repost', {}, () => setReposted(true))} /> : null}
        <Chip label={saved ? tr('Saved') : tr('Save')} on={!!saved} onPress={() => send(saved ? 'unsave' : 'save', undefined, () => setSaved(!saved))} />
        {post.isMine ? <Chip label={tr('Delete')} onPress={() => { if (requireSignIn(signedIn)) act.mutate(() => api(`/posts/${enc(post.id)}`, { method: 'DELETE' }).then(() => setGone(true))); }} /> : null}
      </Wrap>
      {!post.isMine ? <Report what="post" path={`/posts/${enc(post.id)}/report`} /> : null}
      <Problem error={act.error} />
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  name: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  meta: { color: colors.textMuted, fontSize: sizes.xs },
  quote: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.m, gap: 2 },
  qname: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' },
});
