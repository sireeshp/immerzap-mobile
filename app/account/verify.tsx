/** Identity check: photograph an ID and a selfie, upload them, and ask the server to check. */
import { useQuery } from '@tanstack/react-query';
import { fetch as upload } from 'expo/fetch';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { api } from '@/api/http';
import { refreshAccount } from '@/auth/signIn';
import { Body, Button, Card, Chip, Loading, Muted, Problem, Screen, SignedIn, useLeaveIfDisabled, Wrap } from '@/components/ui';

interface Session { status: string; uploads?: Record<string, string> | null }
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
  const status = useQuery({ queryKey: ['kyc', 'status'], queryFn: () => api<{ status: string; reason?: string | null }>('/me/kyc/status') });
  const [type, setType] = useState('');
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useLeaveIfDisabled(explainer.error, status.error);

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

  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      const session = await api<Session>('/me/kyc/session', { body: { document_type: type } });
      if (session.status === 'pending') {
        if (!session.uploads) throw new Error('Photo upload is not available right now. Try again later.');
        for (const { id } of needed) {
          const res = await upload(session.uploads[id], {
            method: 'PUT',
            headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': 'image/jpeg' },
            body: new File(photos[id]),
          });
          if (!res.ok) throw new Error(`A photo could not be uploaded (${res.status}). Try again.`);
        }
        await api('/me/kyc/session/complete', { method: 'POST' });
        Object.values(photos).forEach(discard);
        setPhotos({});
      }
      await status.refetch();
      await refreshAccount();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (status.isLoading) return <Loading />;
  const state = status.data?.status;
  if (state === 'approved') return <Body>Your identity is verified.</Body>;
  if (state === 'submitted') return <Body>Your documents are with a reviewer. We will let you know.</Body>;

  return (
    <>
      <Muted>{explainer.data?.body ?? ''}</Muted>
      {state === 'rejected' ? <Body>Last check was not accepted{status.data?.reason ? `: ${status.data.reason}` : '.'}</Body> : null}
      <Wrap>
        {types.data?.items.map(t => <Chip key={t.id} label={t.label} on={type === t.id} onPress={() => setType(t.id)} />)}
      </Wrap>
      {type ? needed.map(s => (
        <Card key={s.id} icon={photos[s.id] ? 'check-circle' : 'photo-camera'} title={s.label} detail={photos[s.id] ? 'Taken. Tap to retake.' : 'Tap to take a photo.'} onPress={() => take(s.id)} />
      )) : null}
      <Problem error={error ?? status.error} />
      <Button label="SEND FOR CHECKING" busy={busy} disabled={!type || needed.some(s => !photos[s.id])} onPress={submit} />
    </>
  );
}

export default function VerifyScreen() {
  return (
    <Screen title="Identity check">
      <SignedIn why="Sign in to verify your identity."><Verify /></SignedIn>
    </Screen>
  );
}
