/** Choose the app's language: 84 to pick from, shown in their own names. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { api } from '@/api/http';
import { Card, Empty, Field, Loading, Muted, Problem, Screen } from '@/components/ui';
import { chosenLanguage, isRtl, saveLanguage } from '@/i18n/language';
import { getSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Locale { code: string; name: string; nativeName?: string; direction?: 'ltr' | 'rtl' }

export default function Language() {
  const qc = useQueryClient();
  const [find, setFind] = useState('');
  const [now, setNow] = useState(chosenLanguage());
  const list = useQuery({ queryKey: ['locales'], queryFn: () => api<{ items?: Locale[]; locales?: Locale[] } | Locale[]>('/content/locales'), staleTime: 3_600_000 });
  const mine = useQuery({ queryKey: ['me-language'], enabled: !!getSession().token, queryFn: () => api<{ suggested?: (string | Locale)[] }>('/me/language'), staleTime: 3_600_000, retry: false });
  const items: Locale[] = Array.isArray(list.data) ? list.data : list.data?.items ?? list.data?.locales ?? [];
  const pick = useMutation({
    mutationFn: async (code: string) => {
      // The app is the source of truth; the server keeps a copy for push and e-mail.
      if (getSession().token) await api('/me/language', { method: 'POST', body: { language: code } }).catch(() => undefined);
      await saveLanguage(code);
      return code;
    },
    onSuccess: code => {
      setNow(code);
      // The new language's words first (the app's own text reads them), then everything else the server worded.
      qc.refetchQueries({ queryKey: ['layout'] }).catch(() => undefined).then(() => qc.invalidateQueries()).catch(() => undefined);
    },
  });
  const suggested = (mine.data?.suggested ?? []).map(x => (typeof x === 'string' ? items.find(l => l.code === x) : x)).filter((x): x is Locale => !!x);
  const q = find.trim().toLowerCase();
  const shown = items.filter(l => !q || `${l.name} ${l.nativeName ?? ''} ${l.code}`.toLowerCase().includes(q));
  return (
    <Screen title={tr('Language')}>
      <Field label={tr('Find a language')} value={find} onChangeText={setFind} autoCapitalize="none" />
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error ?? pick.error} />
      {pick.isSuccess && Platform.OS !== 'web' && isRtl(now) ? <Muted>{tr('Restart the app to flip the layout for this language.')}</Muted> : null}
      {list.data && !shown.length ? <Empty>{tr('No language matches.')}</Empty> : null}
      {!q && !now && suggested.length ? (
        <View style={{ gap: spacing.s }}>
          <Muted>{tr('Suggested for where you are')}</Muted>
          {suggested.map(l => <Card key={`s-${l.code}`} title={l.nativeName ?? l.name} onPress={() => pick.mutate(l.code)} />)}
        </View>
      ) : null}
      <View style={{ gap: spacing.s }}>
        {shown.map(l => (
          <Card key={l.code} title={`${l.nativeName ?? l.name}${now === l.code ? '  ✓' : ''}`} detail={l.nativeName && l.nativeName !== l.name ? l.name : undefined} onPress={() => pick.mutate(l.code)} />
        ))}
      </View>
    </Screen>
  );
}
