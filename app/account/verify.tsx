/** Identity check: on the provider's page if the server gives one, otherwise by photos sent from here. */
import { useQuery } from '@tanstack/react-query';
import { fetch as upload } from 'expo/fetch';
import { File } from 'expo-file-system';
import { photoBody } from '@/web/photoBody';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { openPayment } from '@/shop/api';
import { Body, Button, Card, Chip, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { tr } from '@/i18n/tr';

interface Session { status: string; uploads?: Record<string, string> | null; verificationUrl?: string | null }
const SLOTS = [
  { id: 'id_front', label: 'Front of your ID' },
  { id: 'id_back', label: 'Back of your ID' },
  { id: 'selfie', label: 'Selfie' },
] as const;

const discard = (uri: string) => {
  try { new File(uri).delete(); } catch { /* the system clears its cache anyway */ }
};

function Verify() {
  const explainer = useQuery({ queryKey: ['kyc', 'explainer'], queryFn: () => api<{ body: string }>('/me/kyc/explainer') });
  const types = useQuery({ queryKey: ['kyc', 'types'], queryFn: () => api<{ items: { id: string; label: string }[] }>('/me/kyc/document-types') });
  const status = useQuery({ queryKey: ['kyc', 'status'], queryFn: () => api<{ status: string; reason?: string | null; created_at?: string | null; completed_at?: string | null }>('/me/kyc/status'), refetchInterval: q => (['pending', 'submitted'].includes(q.state.data?.status ?? '') ? 20000 : false) });
  const [type, setType] = useState('');
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useLeaveIfDisabled(explainer.error, status.error);
  // Set once the server has said which way this check is done.
  const [session, setSession] = useState<Session>();
  const hosted = session?.verificationUrl;
  // A check done on the provider's page finishes outside the app.
  useEffect(() => {
    const back = AppState.addEventListener('change', s => { if (s === 'active') status.refetch().then(() => refreshAccount()).catch(() => undefined); });
    return () => back.remove();
  }, []);

  const needed = SLOTS.filter(s => !(s.id === 'id_back' && type === 'passport'));

  async function take(slot: string) {
    setError(undefined);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return setError(new Error('Allow camera access in Settings to continue.'));
    const shot = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      cameraType: slot === 'selfie' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
    });
    if (!shot.canceled) setPhotos(p => ({ ...p, [slot]: shot.assets[0].uri }));
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const start = () => run(async () => {
    const made = await api<Session>('/me/kyc/session', { body: { document_type: type } });
    setSession(made);
    if (made.verificationUrl) await openPayment(made.verificationUrl);
    else if (made.status !== 'pending') await status.refetch();
  });

  const submit = () => run(async () => {
    if (!session?.uploads) throw new Error('Photo upload is not available right now. Try again later.');
    for (const { id } of needed) {
      const res = await upload(session.uploads[id], {
        method: 'PUT',
        headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': 'image/jpeg' },
        body: await photoBody(photos[id]!),
      });
      if (!res.ok) throw new Error(`A photo could not be uploaded (${res.status}). Try again.`);
    }
    await api('/me/kyc/session/complete', { method: 'POST' });
    Object.values(photos).forEach(discard);
    setPhotos({});
    setSession(undefined);
    await status.refetch();
    await refreshAccount();
  });

  if (status.isLoading) return <Loading />;
  const state = status.data?.status;
  const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : '');
  if (state === 'approved') return <><Chip label={tr('Approved')} on onPress={() => undefined} /><Body>{tr('Your identity is verified.')}{status.data?.completed_at ? ` Checked on ${when(status.data.completed_at)}.` : ''}</Body></>;
  if (state === 'submitted') return <><Chip label={tr('With our team')} on onPress={() => undefined} /><Body>{tr('With our team, we\'ll tell you.')}{status.data?.created_at ? ` Sent on ${when(status.data.created_at)}.` : ''}</Body></>;

  return (
    <>
      <Muted>{explainer.data?.body ?? ''}</Muted>
      {state === 'pending' ? <Body>{tr('Your check is started but not sent yet. Finish it below.')}</Body> : null}
      {state === 'rejected' ? <Body>{tr('Last check was not accepted')}{status.data?.reason ? `: ${status.data.reason}` : '.'} {tr('Try again below.')}</Body> : null}
      <Wrap>
        {types.data?.items.map(t => <Chip key={t.id} label={t.label} on={type === t.id} onPress={() => { setType(t.id); setSession(undefined); }} />)}
      </Wrap>
      {session && !hosted ? needed.map(s => (
        <Card key={s.id} icon={photos[s.id] ? 'check-circle' : 'photo-camera'} title={s.label} detail={photos[s.id] ? 'Taken. Tap to retake.' : 'Tap to take a photo.'} onPress={() => take(s.id)} />
      )) : null}
      <Problem error={error ?? status.error} />
      {hosted ? (
        <>
          <Muted>{tr('Finish the check on the page that opened, then come back here.')}</Muted>
          <Button label={tr('OPEN THE CHECK AGAIN')} onPress={() => run(() => openPayment(hosted))} />
        </>
      ) : session ? (
        <Button label={tr('SEND FOR CHECKING')} busy={busy} disabled={needed.some(s => !photos[s.id])} onPress={submit} />
      ) : (
        <Button label={state === 'rejected' ? 'TRY AGAIN' : 'CONTINUE'} busy={busy} disabled={!type} onPress={start} />
      )}
    </>
  );
}

export default function VerifyScreen() {
  return (
    <Screen title={tr('Identity check')}>
      <SignedIn why={tr('Sign in to verify your identity.')}><Verify /></SignedIn>
    </Screen>
  );
}
