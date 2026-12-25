/** A shared link (WhatsApp, Telegram, iMessage, X): find out what it points at, remember who sent it, and go there. */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Loading, Muted, Problem, Screen } from '@/components/ui';
import { landOn, resolveLink } from '@/share/api';

export default function LinkScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    resolveLink(String(code)).then(async l => router.replace((await landOn(l)) as Href)).catch(setError);
  }, [code]);
  return <Screen title="Opening link">{error ? <><Problem error={error} /><Muted>This link may have expired.</Muted></> : <Loading />}</Screen>;
}
