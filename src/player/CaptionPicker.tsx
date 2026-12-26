/** CC row under the player: uploaded tracks for everyone, translated ones once signed in. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/http';
import { Chip, Heading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import type { CaptionTrack } from '@/types/content';
import { tr } from '@/i18n/tr';

export interface Caption { lang: string; url: string }

const NAMES: Record<string, string> = {
  ar: 'Arabic', bn: 'Bengali', de: 'German', en: 'English', es: 'Spanish', fr: 'French', hi: 'Hindi',
  it: 'Italian', ja: 'Japanese', ko: 'Korean', mr: 'Marathi', pt: 'Portuguese', ta: 'Tamil',
  te: 'Telugu', zh: 'Chinese',
};
export const nameOf = (lang: string) => NAMES[lang] ?? lang.toUpperCase();

export function CaptionPicker({ contentId, listed, active, onChange, error }: {
  contentId: string;
  /** Tracks named in the catalogue item itself. */
  listed?: CaptionTrack[];
  active: Caption | null;
  onChange: (c: Caption | null) => void;
  error?: unknown;
}) {
  const { signedIn } = useSession();
  const id = encodeURIComponent(contentId);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState<unknown>();
  const [fetched, setFetched] = useState<Caption[]>([]);

  const uploaded = useQuery({
    queryKey: ['captions', contentId],
    queryFn: () => api<{ tracks: Caption[] }>(`/content/${id}/captions`),
  });
  const languages = useQuery({
    queryKey: ['languages'],
    enabled: more && signedIn,
    queryFn: () => api<{ items: string[] }>('/languages'),
  });

  const fromItem = (listed ?? []).flatMap(t => (t.lang && t.url ? [{ lang: t.lang, url: t.url }] : []));
  const tracks = [...(uploaded.data?.tracks ?? []), ...fromItem, ...fetched]
    .filter((t, i, all) => all.findIndex(o => o.lang === t.lang) === i);
  const others = (languages.data?.items ?? []).filter(l => !tracks.some(t => t.lang === l));

  async function translate(lang: string) {
    setBusy(lang);
    setFailed(undefined);
    try {
      const { url } = await api<{ url: string }>(`/content/${id}/captions/${lang}`);
      setFetched(f => [...f, { lang, url }]);
      onChange({ lang, url });
      setMore(false);
    } catch (e) {
      setFailed(e);
    } finally {
      setBusy('');
    }
  }

  return (
    <View style={styles.box}>
      <Wrap>
        <Chip label={tr('CC OFF')} on={!active} onPress={() => onChange(null)} />
        {tracks.map(t => (
          <Chip key={t.lang} label={nameOf(t.lang)} on={active?.lang === t.lang} onPress={() => onChange(t)} />
        ))}
        <Chip label={tr('More languages')} on={more} onPress={() => requireSignIn(signedIn) && setMore(!more)} />
      </Wrap>
      {more && signedIn ? (
        <>
          <Heading>{tr('Translate captions to')}</Heading>
          <Wrap>
            {others.map(l => (
              <Chip key={l} label={busy === l ? 'Translating…' : nameOf(l)} disabled={!!busy} onPress={() => translate(l)} />
            ))}
          </Wrap>
          {languages.isLoading ? <Muted>{tr('Loading…')}</Muted> : null}
        </>
      ) : null}
      <Problem error={failed ?? languages.error ?? error} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: spacing.l, marginTop: spacing.m, gap: spacing.s },
});
