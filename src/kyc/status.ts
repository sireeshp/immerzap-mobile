/** Where this person's identity and age check stands (`GET /me/kyc/status`), shared by every screen that mentions it. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { useSession } from '@/state/session';

export interface KycStatus { status?: string; reason?: string | null; created_at?: string | null; completed_at?: string | null }

export function useKyc() {
  const { signedIn } = useSession();
  const q = useQuery({
    queryKey: ['kyc', 'status'],
    enabled: signedIn,
    retry: false,
    queryFn: () => api<KycStatus>('/me/kyc/status'),
    // Looked at again while a decision is awaited.
    refetchInterval: s => (['pending', 'submitted'].includes(s.state.data?.status ?? '') ? 20_000 : false),
  });
  const state = q.data?.status;
  const inProgress = state === 'pending' || state === 'submitted';
  const label = state === 'approved' ? 'Verified' : inProgress ? 'In review' : state === 'rejected' ? 'Not accepted' : 'Not started';
  return { ...q, state, inProgress, approved: state === 'approved', rejected: state === 'rejected', label };
}
