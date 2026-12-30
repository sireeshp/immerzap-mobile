/** The viewer confirms which region they are using the app from, in the server's words. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Heading, Muted, Problem } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { useSession } from '@/state/session';

/** "GB" as "United Kingdom", in the viewer's language. Falls back to the code where the device cannot name it. */
export function countryName(code: string, language?: string | null): string {
  try {
    const name = new Intl.DisplayNames([language || 'en'], { type: 'region' }).of(code.toUpperCase());
    return name && name !== code.toUpperCase() ? name : code;
  } catch { return code; }
}

interface Ack { region: string; title: string; body: string; confirmLabel: string }

/** `quiet`: show nothing once confirmed, for use above a money screen. */
export function LocationAck({ quiet }: { quiet?: boolean }) {
  const userId = useSession().user?.userId;
  const language = useLanguage();
  const ack = useQuery({ queryKey: ['jurisdiction'], queryFn: () => api<Ack>('/compliance/jurisdiction-ack'), enabled: !!userId, retry: false });
  const key = userId && ack.data ? `immerzap_region_ack_${userId}_${ack.data.region}` : undefined;
  const [done, setDone] = useState<boolean>();
  useEffect(() => {
    setDone(undefined);
    if (key) AsyncStorage.getItem(key).then(v => setDone(!!v)).catch(() => setDone(false));
  }, [key]);
  const confirm = useMutation({
    mutationFn: () => api('/me/jurisdiction-ack', { body: { region: ack.data!.region, accepted: true } }),
    onSuccess: async () => { await AsyncStorage.setItem(key!, '1'); setDone(true); },
  });

  if (ack.error) return quiet ? null : <Problem error={ack.error} />;
  if (!ack.data || done === undefined) return null;
  if (done) return quiet ? null : <Body>{`You have confirmed you are in ${countryName(ack.data.region, language)}.`}</Body>;
  return (
    <>
      <Heading>{ack.data.title}</Heading>
      <Muted>{ack.data.body}</Muted>
      <Problem error={confirm.error} />
      <Button secondary label={ack.data.confirmLabel} busy={confirm.isPending} onPress={() => confirm.mutate()} />
    </>
  );
}
