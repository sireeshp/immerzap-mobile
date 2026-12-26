/** One post with like, save and report. The server returns no "liked" or "saved" state, so it is kept on screen only. */
import { Image } from 'expo-image';
import { useState } from 'react';
import { api } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Body, Card, Chip, go, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, when } from './api';
import { Report } from './Report';
import { tr } from '@/i18n/tr';

export interface Post {
  id: string; user_id: string; display_name?: string; text?: string | null;
  media_url?: string | null; media_type?: string | null; created_at: string; hidden?: boolean;
}

export function PostCard({ post, open }: { post: Post; open?: boolean }) {
  const { signedIn } = useSession();
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const act = useAct();

  const send = (path: string, body: object | undefined, then: () => void) => {
    if (!requireSignIn(signedIn)) return;
    act.mutate(() => api(`/posts/${enc(post.id)}/${path}`, { method: 'POST', body }).then(then));
  };

  return (
    <Card title={when(post.created_at)}>
      <PlayerName userId={post.user_id} name={post.display_name || 'Fan'} />
      {post.text ? <Body>{post.text}</Body> : null}
      {post.hidden ? <Muted>{tr('Waiting for review')}</Muted> : null}
      {post.media_url && post.media_type === 'image' ? (
        <Image source={post.media_url} style={{ width: '100%', aspectRatio: 16 / 9 }} contentFit="cover" />
      ) : null}
      <Wrap>
        <Chip label={liked ? 'Liked' : 'Like'} on={liked} disabled={liked} onPress={() => send('react', { reaction: 'like' }, () => setLiked(true))} />
        {!open ? <Chip label={tr('Comments')} onPress={() => go(`/social/post/${enc(post.id)}`)} /> : null}
        <Chip label={saved ? 'Saved' : 'Save'} on={saved} onPress={() => send(saved ? 'unsave' : 'save', undefined, () => setSaved(!saved))} />
      </Wrap>
      <Report what="post" path={`/posts/${enc(post.id)}/report`} />
      <Problem error={act.error} />
    </Card>
  );
}
