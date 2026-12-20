/** Keep a video in "Replays" on the account. */
import { useMutation } from '@tanstack/react-query';
import { Button, Muted, Problem } from '@/components/ui';
import { saveToAccount, type SavedItem } from './saved';

export function ReplayButton(item: SavedItem) {
  const save = useMutation({ mutationFn: () => saveToAccount('replays', item) });
  return (
    <>
      {save.isSuccess ? <Muted>Saved to your replays.</Muted> : <Button secondary label="SAVE TO REPLAYS" busy={save.isPending} onPress={() => save.mutate()} />}
      <Problem error={save.error} />
    </>
  );
}
