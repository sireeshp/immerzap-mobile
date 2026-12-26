/** "Report" on a post or comment: pick why, and it is sent. */
import { useState } from 'react';
import { api } from '@/api/http';
import { Chip, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { useAct } from './api';
import { tr } from '@/i18n/tr';

const named = (values: string[]) => values.map(value => ({ value, label: value }));
const REASONS = named(['spam', 'harassment', 'hate', 'nudity', 'violence', 'other']);
// Games have their own list; the builder form sends it, and this stands in when that cannot be read.
const GAME_REASONS = named(['offensive', 'sexual', 'violence', 'wrong', 'personal', 'other']);

export function Report({ path, what, reasons }: { path: string; what: 'post' | 'comment' | 'game'; reasons?: { value: string; label: string }[] }) {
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
          <Muted>{tr('Why are you reporting this')} {what}?</Muted>
          <Wrap>
            {(reasons ?? (what === 'game' ? GAME_REASONS : REASONS)).map(({ value: reason, label }) => (
              <Chip key={reason} label={label} disabled={act.isPending}
                onPress={() => act.mutate(() => api(path, { body: { reason } }).then(() => setDone(true)))} />
            ))}
          </Wrap>
        </>
      ) : null}
      <Problem error={act.error} />
    </>
  );
}
