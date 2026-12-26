/** Consent, who can see and reach you, blocked people and a copy of your data. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, go, Heading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { type ConsentFlags, setAnalyticsChoice, useAnalyticsChoice } from '@/state/consent';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Privacy {
  profileVisibility: 'public' | 'followers' | 'private'; showActivity: boolean;
  allowDms: 'everyone' | 'followers' | 'none'; discoverable: boolean;
}

function Choice<T extends string | boolean>({ label, value, options, onPick }: {
  label: string; value: T | undefined; options: [T, string][]; onPick: (v: T) => void;
}) {
  return (
    <>
      <Muted>{label}</Muted>
      <Wrap>{options.map(([v, name]) => <Chip key={name} label={name} on={value === v} onPress={() => onPick(v)} />)}</Wrap>
    </>
  );
}

const YES_NO: [boolean, string][] = [[true, 'Yes'], [false, 'No']];

function Account() {
  const client = useQueryClient();
  const { user } = useSession();
  const consent = useQuery({ queryKey: ['consent'], queryFn: () => api<{ flags: ConsentFlags }>('/consent/me') });
  const privacy = useQuery({ queryKey: ['privacy'], queryFn: () => api<Privacy>('/me/privacy') });
  const saveConsent = useMutation({
    mutationFn: (change: Partial<ConsentFlags>) => api('/consent/me', { body: change }),
    onSettled: () => client.invalidateQueries({ queryKey: ['consent'] }),
  });
  const savePrivacy = useMutation({
    mutationFn: (change: Partial<Privacy>) => api('/me/privacy', { body: change }),
    onSettled: () => client.invalidateQueries({ queryKey: ['privacy'] }),
  });

  // The export is built later, so its reference is kept to come back to.
  const stored = `immerzap_export.${user?.userId}`;
  const [jobId, setJobId] = useState('');
  useEffect(() => { AsyncStorage.getItem(stored).then(id => setJobId(id ?? '')).catch(() => undefined); }, [stored]);
  const job = useQuery({
    queryKey: ['data-export', jobId],
    queryFn: () => api<{ status: string; downloadUrl?: string | null }>(`/me/data-export/${encodeURIComponent(jobId)}`),
    enabled: !!jobId,
    refetchInterval: q => (q.state.data && !q.state.data.downloadUrl ? 15_000 : false),
  });
  const request = useMutation({
    mutationFn: () => api<{ jobId: string }>('/me/data-export', { method: 'POST' }),
    onSuccess: r => { setJobId(r.jobId); AsyncStorage.setItem(stored, r.jobId).catch(() => undefined); },
  });

  const flags = consent.data?.flags;
  const p = privacy.data;
  const url = job.data?.downloadUrl;

  return (
    <>
      <Problem error={consent.error ?? privacy.error ?? saveConsent.error ?? savePrivacy.error} />
      <Choice label={tr('Adverts based on what I look at')} value={flags?.attentionAds} options={YES_NO} onPick={v => saveConsent.mutate({ attentionAds: v })} />
      <Choice label={tr('Personalised suggestions')} value={flags?.personalisation} options={YES_NO} onPick={v => saveConsent.mutate({ personalisation: v })} />
      <Choice label={tr('Marketing messages')} value={flags?.marketing} options={YES_NO} onPick={v => saveConsent.mutate({ marketing: v })} />
      <Choice label={tr('Share data with partners')} value={flags?.thirdPartySharing} options={YES_NO} onPick={v => saveConsent.mutate({ thirdPartySharing: v })} />

      <Heading>{tr('Who can see and reach you')}</Heading>
      <Choice label={tr('Profile')} value={p?.profileVisibility} options={[['public', 'Everyone'], ['followers', 'Followers'], ['private', 'Only me']]} onPick={v => savePrivacy.mutate({ profileVisibility: v })} />
      <Choice label={tr('Direct messages from')} value={p?.allowDms} options={[['everyone', 'Everyone'], ['followers', 'Followers'], ['none', 'Nobody']]} onPick={v => savePrivacy.mutate({ allowDms: v })} />
      <Choice label={tr('Show my activity')} value={p?.showActivity} options={YES_NO} onPick={v => savePrivacy.mutate({ showActivity: v })} />
      <Choice label={tr('Let people find me in search')} value={p?.discoverable} options={YES_NO} onPick={v => savePrivacy.mutate({ discoverable: v })} />
      <Card icon="block" title={tr('Blocked people')} onPress={() => go('/account/blocked')} />

      <Heading>{tr('Your data')}</Heading>
      <Problem error={request.error ?? job.error} />
      {url?.startsWith('https://') ? <Button label={tr('DOWNLOAD MY DATA')} onPress={() => { Linking.openURL(url).catch(() => undefined); }} />
        : jobId && !job.error ? <Muted>{tr('Your copy is being prepared (')}{job.data?.status ?? 'queued'}).</Muted> : null}
      <Button secondary label={tr('REQUEST A COPY OF MY DATA')} busy={request.isPending} onPress={() => request.mutate()} />
    </>
  );
}

export default function PrivacyScreen() {
  const analytics = useAnalyticsChoice();
  const [error, setError] = useState<unknown>();
  return (
    <Screen title={tr('Privacy')}>
      <Choice
        label={tr('Record how I use the app, including adverts and offers seen')} value={analytics ?? undefined} options={YES_NO}
        onPick={v => { setError(undefined); setAnalyticsChoice(v).catch(setError); }}
      />
      <Problem error={error} />
      <SignedIn why={tr('Sign in for your other privacy settings.')}><Account /></SignedIn>
    </Screen>
  );
}
