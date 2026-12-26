/** "Continue in headset": a one-time code that carries a game seat or a video across. */
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Button, Card, Problem } from '@/components/ui';
import { tr } from '@/i18n/tr';

export interface HandoffState {
  roomId?: string;
  contentId?: string;
  positionSeconds?: number;
  screenState?: { moduleId?: string };
}

/** `what` is read when the button is pressed, so a video's position is current. */
export function Handoff({ what, note }: { what: () => HandoffState; note: string }) {
  const give = useMutation({ mutationFn: () => api<{ code: string; expiresAt: string }>('/me/handoff', { body: what() }) });
  if (give.data) {
    return (
      <Card icon="view-in-ar" title={`Headset code: ${give.data.code}`}
        detail={`Enter it in the headset before ${new Date(give.data.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. ${note}`} />
    );
  }
  return (
    <>
      <Button secondary label={tr('CONTINUE IN HEADSET')} busy={give.isPending} onPress={() => give.mutate()} />
      <Problem error={give.error} />
    </>
  );
}
