/** The account check before a cash bet: region, age, identity and self-exclusion, each as the server reports it. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MaterialIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Linking } from 'react-native';
import { api, ApiError } from '@/api/http';
import { Body, Button, Card, Heading, leave, Loading, Muted, Problem, Remedy, Screen, SignedIn } from '@/components/ui';
import { useExperience } from '@/play/betMode';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Check {
  mode: string; state: 'ok' | 'action_needed' | 'restricted' | 'off'; eligible: boolean; needs?: string | null; message?: string;
  steps: { id: string; label: string; state: 'pass' | 'fail' | 'not_needed' }[]; selectionCleared?: boolean;
}

const ICON = { pass: 'check-circle', fail: 'cancel', not_needed: 'remove-circle-outline' } as const;
const WORDS = { pass: 'Confirmed', fail: 'Needs action', not_needed: 'Not needed' } as const;

function Check() {
  const client = useQueryClient();
  const check = useMutation({
    mutationFn: () => api<Check>('/betting/eligibility', { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['betting', 'experience'] }),
  });
  const run = check.mutate;
  useEffect(() => { run(); }, [run]);

  const failed = check.error instanceof ApiError && check.error.status === 503;
  const d = check.data;
  return (
    <>
      <Heading>{check.isPending ? 'Checking your account' : 'Your account'}</Heading>
      {check.isPending ? <Loading /> : null}
      {d?.selectionCleared ? <Muted>{tr('Updated: your selection was cleared.')}</Muted> : null}
      {d?.steps.map(s => (
        <Card key={s.id} title={s.label} detail={WORDS[s.state]}>
          <MaterialIcons name={ICON[s.state]} size={22} color={s.state === 'fail' ? colors.loss : colors.brand} />
        </Card>
      ))}
      {d && d.state === 'ok' ? <Body>{tr('You can use this.')}</Body> : null}
      {d && d.state === 'action_needed' ? <><Muted>{d.message}</Muted><Remedy reason={d.needs} /></> : null}
      {d && d.state === 'restricted' ? <><Muted>{d.message ?? 'Not available for this account.'}</Muted><Button secondary label={tr('SUPPORT LINE, 24 HOURS')} onPress={() => Linking.openURL('https://www.begambleaware.org').catch(() => undefined)} /></> : null}
      {failed ? (
        <>
          <Heading>{tr('We couldn\'t check your account')}</Heading>
          <Muted>{((check.error as ApiError).detail as { message?: string } | undefined)?.message ?? "We haven't confirmed anything yet, so betting stays unavailable. Try again."}</Muted>
          <Button label={tr('RETRY')} busy={check.isPending} onPress={() => run()} />
        </>
      ) : <Problem error={check.error} />}
      <Button secondary label={tr('BACK')} onPress={leave} />
    </>
  );
}

export default function EligibilityScreen() {
  const exp = useExperience();
  return <Screen title={tr('Account check')}><SignedIn why={`Sign in to check your account for ${exp.labels.title.toLowerCase()}.`}><Check /></SignedIn></Screen>;
}
