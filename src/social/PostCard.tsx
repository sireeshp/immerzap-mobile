/** One post with like, save and report. The server returns no "liked" or "saved" state, so it is kept on screen only. */
import { Image } from 'expo-image';
import { useState } from 'react';
import { api } from '@/api/http';
import { PlayerName } from '@/components/PlayerName';
import { Body, Card, Chip, go, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc, useAct, when } from './api';

export interface Post {
  id: string; user_id: string; display_name?: string; text?: string | null;
  media_url?: string | null; media_type?: string | null; created_at: string;
}

const REASONS = ['spam', 'harassment', 'hate', 'nudity', 'violence', 'other'];

export function PostCard({ post, open }: { post: Post; open?: boolean }) {
  const { signedIn } = useSession();
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const act = useAct();

  const send = (path: string, body: object | undefined, then: () => void) => {
    if (!requireSignIn(signedIn)) return;
    act.mutate(() => api(`/posts/${enc(post.id)}/${path}`, { method: 'POST', body }).then(then));
  };

  return (
    <Card title={when(post.created_at)}>
      <PlayerName userId={post.user_id} name={post.display_name || 'Fan'} />
      {post.text ? <Body>{post.text}</Body> : null}
      {post.media_url && post.media_type === 'image' ? (
        <Image source={post.media_url} style={{ width: '100%', aspectRatio: 16 / 9 }} contentFit="cover" />
      ) : null}
      <Wrap>
        <Chip label={liked ? 'Liked' : 'Like'} on={liked} disabled={liked} onPress={() => send('react', { reaction: 'like' }, () => setLiked(true))} />
        {!open ? <Chip label="Comments" onPress={() => go(`/social/post/${enc(post.id)}`)} /> : null}
        <Chip label={saved ? 'Saved' : 'Save'} on={saved} onPress={() => send(saved ? 'unsave' : 'save', undefined, () => setSaved(!saved))} />
        <Chip label={reported ? 'Reported' : 'Report post'} on={reporting} disabled={reported} onPress={() => setReporting(!reporting)} />
      </Wrap>
      {reporting && !reported ? (
        <>
          <Muted>Why are you reporting this post?</Muted>
          <Wrap>{REASONS.map(r => <Chip key={r} label={r} onPress={() => send('report', { reason: r }, () => setReported(true))} />)}</Wrap>
        </>
      ) : null}
      <Problem error={act.error} />
    </Card>
  );
}
