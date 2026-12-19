/** "Report" on a post or comment: pick why, and it is sent. */
import { useState } from 'react';
import { api } from '@/api/http';
import { Chip, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { useAct } from './api';

const REASONS = ['spam', 'harassment', 'hate', 'nudity', 'violence', 'other'];

export function Report({ path, what }: { path: string; what: 'post' | 'comment' }) {
  const { signedIn } = useSession();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const act = useAct();
  return (
    <>
      <Wrap>
        <Chip label={done ? 'Reported' : `Report ${what}`} on={open} disabled={done} onPress={() => requireSignIn(signedIn) && setOpen(!open)} />
      </Wrap>
      {open && !done ? (
        <>
          <Muted>Why are you reporting this {what}?</Muted>
          <Wrap>
            {REASONS.map(reason => (
              <Chip key={reason} label={reason} disabled={act.isPending}
                onPress={() => act.mutate(() => api(path, { body: { reason } }).then(() => setDone(true)))} />
            ))}
          </Wrap>
        </>
      ) : null}
      <Problem error={act.error} />
    </>
  );
}
