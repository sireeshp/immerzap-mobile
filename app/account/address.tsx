/** Proof of address: a photo of a recent bill or statement, sent for review. */
import { fetch as upload } from 'expo/fetch';
import { photoBody } from '@/web/photoBody';
import * as ImagePicker from 'expo-image-picker';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Chip, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { tr } from '@/i18n/tr';

const TYPES: [string, string][] = [['utility_bill', 'Utility bill'], ['bank_statement', 'Bank statement'], ['government_letter', 'Government letter']];

interface Target { uploadUrl: string; uploadHeaders?: Record<string, string>; documentRef: string }

function Address() {
  const [type, setType] = useState('utility_bill');
  const [photo, setPhoto] = useState('');
  const [problem, setProblem] = useState<unknown>();

  async function pick(camera: boolean) {
    setProblem(undefined);
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      return setProblem(new Error('Allow camera access in Settings to continue.'));
    }
    const options: ImagePicker.ImagePickerOptions = { quality: 0.8, mediaTypes: ['images'] };
    const shot = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!shot.canceled) setPhoto(shot.assets[0].uri);
  }

  const send = useMutation({
    mutationFn: async () => {
      const target = await api<Target>('/me/kyc/address/upload', { method: 'POST' });
      const res = await upload(target.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg', ...target.uploadHeaders },
        body: await photoBody(photo),
      });
      if (!res.ok) throw new Error(`The photo could not be uploaded (${res.status}). Try again.`);
      await api('/me/kyc/address', { body: { documentRef: target.documentRef, document_type: type } });
    },
  });

  if (send.isSuccess) return <Body>{tr('Sent. A reviewer will check it and we will let you know.')}</Body>;
  return (
    <>
      <Muted>{tr('Send a photo of a document from the last three months that shows your name and address.')}</Muted>
      <Wrap>{TYPES.map(([id, label]) => <Chip key={id} label={label} on={type === id} onPress={() => setType(id)} />)}</Wrap>
      <Button secondary label={tr('TAKE A PHOTO')} onPress={() => pick(true)} />
      <Button secondary label={tr('CHOOSE A PHOTO')} onPress={() => pick(false)} />
      {photo ? <Muted>{tr('Photo ready.')}</Muted> : null}
      <Problem error={problem ?? send.error} />
      <Button label={tr('SEND FOR CHECKING')} busy={send.isPending} disabled={!photo} onPress={() => send.mutate()} />
    </>
  );
}

export default function AddressScreen() {
  return (
    <Screen title={tr('Proof of address')}>
      <SignedIn why={tr('Sign in to send your proof of address.')}><Address /></SignedIn>
    </Screen>
  );
}
