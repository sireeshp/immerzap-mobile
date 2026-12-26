/** Sends people you pick an alert with this party's code. The server route may not be live yet, so a missing route is explained, not shown as an error. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError } from '@/api/http';
import { Muted, Problem } from '@/components/ui';
import { enc } from '@/social/api';
import { PeoplePicker } from '@/social/PeoplePicker';
import { Sheet } from '@/studio/Sheet';
import { tr } from '@/i18n/tr';

export const inviteMissing = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 405);

export function InvitePeople({ code, me, onClose }: { code: string; me: { memberId: string; key: string }; onClose: () => void }) {
  const [sent, setSent] = useState<string[]>([]);
  const send = useMutation({
    mutationFn: (userId: string) => api<{ invited?: string[] }>(`/watch/${enc(code)}/invite`, { body: { memberId: me.memberId, key: me.key, userIds: [userId] } }).then(r => r?.invited ?? [userId]),
    onSuccess: ids => setSent(now => [...now, ...ids]),
  });
  return (
    <Sheet title={tr('Invite friends')} onClose={onClose}>
      <PeoplePicker label={tr('Find someone')} picked={sent} onPick={p => send.mutate(p.userId)} />
      {sent.length ? <Muted>{tr('Invite sent. They get an alert with a Join button.')}</Muted> : null}
      {inviteMissing(send.error) ? <Muted>{tr('Inviting people from here is not available yet. Use Share to send the code.')}</Muted> : <Problem error={send.error} />}
    </Sheet>
  );
}
