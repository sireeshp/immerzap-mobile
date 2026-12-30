/** Write a post: type @ to tag someone, # for a topic, or tap a sport to tag it. Sports and topics are hashtags, so they show up under the tag's page and in the feed. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Chip, Field, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { useAct } from './api';
import { useUserSearch } from './PeoplePicker';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const FALLBACK = ['cricket', 'football', 'basketball', 'tennis', 'rugby', 'baseball', 'f1', 'esports', 'hockey', 'golf', 'kabaddi', 'badminton'];
/** The sports to tag with, from the server (GET /sports/tags). */
export function useSportTags(): { sport: string; label: string }[] {
  const q = useQuery({ queryKey: ['sports', 'tags'], staleTime: 3_600_000, retry: false, queryFn: () => api<{ items: { sport: string; label: string }[] }>('/sports/tags') });
  return q.data?.items?.length ? q.data.items : FALLBACK.map(s => ({ sport: s, label: s }));
}
const MAX = 500;

/** The @ or # word being typed at the end of the text, if any. */
const lastToken = (t: string) => /(?:^|\s)([@#])([\p{L}\p{N}_]{0,30})$/u.exec(t);

export function Composer({ matchId, placeholder, onPosted }: { matchId?: string; placeholder?: string; onPosted?: () => void }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [text, setText] = useState('');
  const act = useAct();
  const sports = useSportTags();
  const tok = lastToken(text);
  const word = tok?.[2] ?? '';
  const people = useUserSearch(tok?.[1] === '@' ? word : '');
  const tags = useQuery({ queryKey: ['tag-suggest', word], enabled: tok?.[1] === '#' && word.length >= 1, staleTime: 30_000, queryFn: () => api<{ items: { tag: string; posts: number }[] }>(`/hashtags/search?q=${encodeURIComponent(word)}&limit=6`) });
  const replaceToken = (insert: string) => setText(t => t.replace(/([@#])([\p{L}\p{N}_]{0,30})$/u, `${insert} `));
  const add = (s: string) => setText(t => (new RegExp(`#${s}\\b`, 'i').test(t) ? t : `${t}${t && !/\s$/.test(t) ? ' ' : ''}#${s} `));
  const post = () => {
    if (!requireSignIn(signedIn)) return;
    act.mutate(() => api('/posts', { body: { text: text.trim(), sports: sports.map(s => s.sport).filter(s => new RegExp(`#${s}\\b`, 'i').test(text)), ...(matchId ? { matchId } : {}) } }).then(() => {
      setText('');
      client.invalidateQueries({ queryKey: ['feed-home'] });
      client.invalidateQueries({ queryKey: ['tag-posts'] });
      onPosted?.();
    }));
  };
  return (
    <View style={{ gap: spacing.s }}>
      <Field value={text} onChangeText={t => setText(t.slice(0, MAX))} placeholder={placeholder ?? tr('What is happening? Use @ to tag a fan and # for a topic.')} multiline maxLength={MAX} />
      {tok?.[1] === '@' && people.data?.items.length ? <Wrap>{people.data.items.slice(0, 6).map(p => <Chip key={p.userId} label={p.handle ? `@${p.handle}` : p.displayName ?? 'Fan'} onPress={() => replaceToken(`@${p.handle ?? ''}`)} disabled={!p.handle} />)}</Wrap> : null}
      {tok?.[1] === '#' && tags.data?.items.length ? <Wrap>{tags.data.items.map(t => <Chip key={t.tag} label={`#${t.tag}`} onPress={() => replaceToken(`#${t.tag}`)} />)}</Wrap> : null}
      <Wrap>{sports.map(s => <Chip key={s.sport} label={`#${s.sport}`} on={new RegExp(`#${s.sport}\\b`, 'i').test(text)} onPress={() => add(s.sport)} />)}</Wrap>
      <Muted>{`${text.length}/${MAX}`}</Muted>
      <Button label={tr('POST')} busy={act.isPending} disabled={!text.trim()} onPress={post} />
      <Problem error={act.error} />
    </View>
  );
}
