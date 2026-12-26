/** Find people by name or @handle, so nobody has to know a user ID. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Chip, Field, Muted, Problem, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { enc } from './api';
import { tr } from '@/i18n/tr';

export interface Person { userId: string; displayName?: string | null; handle?: string | null }

export const personName = (p: Person) => p.displayName || (p.handle ? `@${p.handle}` : 'Fan');

export function useUserSearch(q: string) {
  const { signedIn } = useSession();
  const term = q.trim();
  return useQuery({
    queryKey: ['user-search', term],
    queryFn: () => api<{ items: Person[] }>(`/users/search?q=${enc(term)}`),
    enabled: signedIn && term.length >= 2 && term.length <= 50,
  });
}

export function PeoplePicker({ label, picked = [], onPick }: {
  label: string; picked?: string[]; onPick: (person: Person) => void;
}) {
  const [q, setQ] = useState('');
  const found = useUserSearch(q);
  return (
    <>
      <Field label={label} value={q} onChangeText={setQ} placeholder={tr('Name or @handle')} autoCapitalize="none" />
      <Problem error={found.error} />
      {found.data && !found.data.items.length ? <Muted>{/@.+\.|^\+?[\d\s-]{7,}$/.test(q.trim()) && !q.trim().startsWith('@') ? 'Search is by name or @handle. To reach someone by email or number, use Invite by email or phone.' : 'Nobody found.'}</Muted> : null}
      <Wrap>
        {found.data?.items.map(p => (
          <Chip key={p.userId} label={p.handle ? `${personName(p)} @${p.handle}` : personName(p)} on={picked.includes(p.userId)} onPress={() => onPick(p)} />
        ))}
      </Wrap>
    </>
  );
}
