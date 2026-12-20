/** How long this session has run and what it has cost, with a reminder. Shown on casino and betting screens. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { api } from '@/api/http';
import { Card, Chip, go, money, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';

export interface PlaySession {
  active: boolean; seconds: number; rounds: number; stakedMinorUnits: number; returnedMinorUnits: number;
  netMinorUnits: number; reminderMinutes: number; reminderDue: boolean;
}

export const duration = (seconds: number) =>
  seconds < 3600 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;

export function PlaySafe() {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const key = ['play-session'];
  const session = useQuery({ queryKey: key, queryFn: () => api<PlaySession>('/me/play-session'), enabled: signedIn, refetchInterval: 60_000 });
  const reminded = useRef(0);
  // Starts the clock as soon as the screen is open, before any bet.
  useEffect(() => {
    if (signedIn) api<PlaySession>('/me/play-session', { method: 'POST' }).then(s => client.setQueryData(key, s)).catch(() => undefined);
  }, [signedIn]);

  const s = session.data;
  useEffect(() => {
    if (!s?.reminderDue || !s.reminderMinutes) return;
    const period = Math.floor(s.seconds / (s.reminderMinutes * 60));
    if (period <= reminded.current) return;
    reminded.current = period;
    Alert.alert('Time for a check', `You have been playing for ${duration(s.seconds)}.`, [
      { text: 'Keep playing', style: 'cancel' },
      { text: 'Take a break', onPress: () => go('/wellbeing') },
    ]);
  }, [s?.seconds, s?.reminderDue]);

  if (!signedIn || !s?.active) return null;
  const remind = (reminderMinutes: number) =>
    api<PlaySession>('/me/play-session', { body: { reminderMinutes } }).then(next => client.setQueryData(key, next)).catch(() => undefined);
  return (
    <Card icon="timer" title={`Playing for ${duration(s.seconds)}`}
      detail={`${s.rounds} rounds · staked ${money(s.stakedMinorUnits, '')} · ${s.netMinorUnits >= 0 ? 'up' : 'down'} ${money(Math.abs(s.netMinorUnits), '')}`}>
      <Wrap>{[0, 15, 30, 60].map(m => <Chip key={m} label={m ? `Remind every ${m}m` : 'No reminder'} on={s.reminderMinutes === m} onPress={() => { remind(m); }} />)}</Wrap>
    </Card>
  );
}
