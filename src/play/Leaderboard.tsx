/** A board of other players. The server sends ids, so names are short tags. */
import { PlayerName } from '@/components/PlayerName';
import { Muted } from '@/components/ui';
import { tr } from '@/i18n/tr';

export const playerTag = (userId: string) => `Player ${userId.slice(-4)}`;

export function Leaderboard({ rows }: { rows: { userId: string; score: string }[] }) {
  if (!rows.length) return <Muted>{tr('No scores yet.')}</Muted>;
  return (
    <>
      {rows.map((r, i) => (
        <PlayerName key={r.userId} userId={r.userId} name={playerTag(r.userId)} before={`${i + 1}. `} after={`  ${r.score}`} />
      ))}
    </>
  );
}
