/** Safer play: self-exclusion, parental controls and support organisations. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { Alert, Linking } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, go, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { useExperience } from '@/play/betMode';

interface Option { id: string; label: string }
interface Org { name: string; url: string; phone: string | null; regions: string[] }

function Exclude() {
  // Betting is named only where real-money betting is on. Everywhere else it is predictions and games.
  const exp = useExperience();
  const betting = exp.money && exp.mode === 'bet' && !exp.legacy;
  const what = betting ? 'betting and casino games' : 'predictions and games';
  const options = useQuery({ queryKey: ['exclusion'], queryFn: () => api<{ options: Option[] }>('/compliance/self-exclusion/options') });
  const exclude = useMutation({ mutationFn: (id: string) => api('/me/self-exclusion', { body: { period_id: id } }) });

  const ask = (o: Option) => Alert.alert(
    `Block yourself (${o.label})?`,
    betting ? 'Betting, casino games and paid contests will be blocked for your account. You cannot undo this in the app.' : 'Predictions, games and paid contests will be blocked for your account. You cannot undo this in the app.',
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Block me', style: 'destructive', onPress: () => exclude.mutate(o.id) }],
  );

  return (
    <>
      <Muted>{`${tr(betting ? 'Take a break from betting and casino games.' : 'Take a break from predictions and games.')} ${tr('A new choice replaces your earlier one.')}`}</Muted>
      {options.isLoading ? <Loading /> : null}
      <Problem error={options.error ?? exclude.error} />
      {exclude.isSuccess ? <Muted>{`${tr('Done. You are now blocked from')} ${what}.`}</Muted> : null}
      {options.data?.options.map(o => <Button key={o.id} secondary label={o.label.toUpperCase()} busy={exclude.isPending} onPress={() => ask(o)} />)}
    </>
  );
}

export default function WellbeingScreen() {
  const exp = useExperience();
  // With no real-money betting there is nothing to exclude from and no gambling help to show: only the family controls remain.
  if (!(exp.money && exp.mode === 'bet' && !exp.legacy)) return <Redirect href={'/wellbeing/parental' as never} />;
  const orgs = useQuery({ queryKey: ['support-orgs'], queryFn: () => api<{ items: Org[] }>('/compliance/support-orgs') });
  return (
    <Screen title={tr('Safer play')}>
      <Heading>{tr('Self-exclusion')}</Heading>
      <SignedIn why={tr('Sign in to take a break from predictions and games.')}><Exclude /></SignedIn>
      <Heading>{tr('Family')}</Heading>
      <Card icon="family-restroom" title={tr('Parental controls')} detail={tr('Limits protected by a PIN')} onPress={() => go('/wellbeing/parental')} />
      <Heading>{tr('Get support')}</Heading>
      {orgs.isLoading ? <Loading /> : null}
      <Problem error={orgs.error} />
      {orgs.data?.items.map(o => (
        <Card key={o.name} title={o.name} detail={o.regions.join(', ')} onPress={() => Linking.openURL(o.url)}>
          {o.phone ? <Button secondary label={`CALL ${o.phone}`} onPress={() => Linking.openURL(`tel:${o.phone!.replace(/[^0-9+]/g, '')}`)} /> : null}
        </Card>
      ))}
    </Screen>
  );
}
