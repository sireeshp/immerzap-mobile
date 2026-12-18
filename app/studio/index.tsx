/** AI Studio: what can be made, and what you have made. */
import { useQuery } from '@tanstack/react-query';
import { Linking } from 'react-native';
import { api } from '@/api/http';
import { Card, Empty, go, Heading, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';

interface Feature { id: string; title: string; description: string; credits_cost: number; available: boolean; unavailable_reason?: string | null }
interface Job { id: string; feature_id: string; status: string; result_url?: string; error?: string }

export default function StudioScreen() {
  const { signedIn } = useSession();
  const features = useQuery({ queryKey: ['ai-features'], queryFn: () => api<{ items: Feature[] }>('/ai/features') });
  const jobs = useQuery({
    queryKey: ['ai-jobs'],
    queryFn: () => api<{ items: Job[] }>('/ai/jobs'),
    enabled: signedIn,
    refetchInterval: q => (q.state.data?.items.some(j => !['completed', 'failed', 'cancelled'].includes(j.status)) ? 5_000 : false),
  });
  useLeaveIfDisabled(features.error, jobs.error);

  const name = (id: string) => features.data?.items.find(f => f.id === id)?.title ?? id;

  return (
    <Screen title="AI Studio">
      <Problem error={features.error ?? jobs.error} />
      {jobs.data?.items.length ? <Heading>My creations</Heading> : null}
      {jobs.data && !jobs.data.items.length ? <Empty>Nothing made yet.</Empty> : null}
      {jobs.data?.items.map(j => (
        <Card
          key={j.id} title={name(j.feature_id)}
          detail={j.error || (j.result_url ? 'Ready. Tap to open.' : j.status)}
          onPress={j.result_url?.startsWith('https://') ? () => Linking.openURL(j.result_url!) : undefined}
        />
      ))}
      <Heading>Make something</Heading>
      {features.isLoading ? <Loading /> : null}
      {features.data?.items.map(f => f.available ? (
        <Card key={f.id} title={f.title} detail={`${f.description}\n${f.credits_cost} credits`} onPress={() => go(`/studio/${encodeURIComponent(f.id)}`)} />
      ) : (
        <Card key={f.id} title={f.title} detail={f.unavailable_reason ?? 'Not available'} />
      ))}
      {!signedIn ? <Muted>Sign in to make things with AI.</Muted> : null}
    </Screen>
  );
}
