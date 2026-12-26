/** A dubbed soundtrack for a recorded video: made on request, then played in step with the muted video. */
import { useQuery } from '@tanstack/react-query';
import { useVideoPlayer } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/http';
import { Chip, Heading, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { nameOf } from './CaptionPicker';
import { tr } from '@/i18n/tr';

export interface Dub { lang: string; url: string }
interface Answer { status: string; url?: string; jobId?: string }

export function useLanguages(enabled: boolean) {
  return useQuery({ queryKey: ['languages'], enabled, queryFn: () => api<{ items: string[] }>('/languages') });
}

export function DubPicker({ contentId, active, onChange }: {
  contentId: string; active: Dub | null; onChange: (dub: Dub | null) => void;
}) {
  const { signedIn } = useSession();
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState('');
  const languages = useLanguages(open && signedIn);
  const path = `/content/${encodeURIComponent(contentId)}/dub/${wanted}`;
  // Asks for the track, then waits on its job and asks again.
  const dub = useQuery({
    queryKey: ['dub', contentId, wanted],
    enabled: !!wanted && signedIn,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const first = await api<Answer>(path, { method: 'POST' });
      if (first.url || !first.jobId) return first;
      for (;;) {
        await new Promise(r => setTimeout(r, 5000));
        const job = await api<{ status: string }>(`/media/jobs/${encodeURIComponent(first.jobId)}`);
        if (job.status === 'failed') throw new Error('The dub could not be made. Try again later.');
        if (job.status === 'done') return api<Answer>(path, { method: 'POST' });
      }
    },
  });

  useEffect(() => {
    if (wanted && dub.data?.url?.startsWith('https://')) onChange({ lang: wanted, url: dub.data.url });
  }, [wanted, dub.data?.url]);

  const pick = (lang: string) => { setWanted(lang); if (!lang || active?.lang !== lang) onChange(null); };

  return (
    <View style={styles.box}>
      <Wrap>
        <Chip label={tr('Original audio')} on={!active && !wanted} onPress={() => pick('')} />
        <Chip label={active ? `Dubbed: ${nameOf(active.lang)}` : 'Dub'} on={!!active || open} onPress={() => requireSignIn(signedIn) && setOpen(!open)} />
      </Wrap>
      {open && signedIn ? (
        <>
          <Heading>{tr('Listen in')}</Heading>
          <Wrap>{languages.data?.items.map(l => <Chip key={l} label={nameOf(l)} on={wanted === l} onPress={() => pick(l)} />)}</Wrap>
        </>
      ) : null}
      {wanted && dub.isFetching ? <Muted>{tr('Making the')} {nameOf(wanted)} {tr('track. This can take a few minutes.')}</Muted> : null}
      <Problem error={languages.error ?? dub.error} />
    </View>
  );
}

/** Plays the dub at the video's position. It has no picture of its own. */
export function DubTrack({ url, time, playing }: { url: string; time: number; playing: boolean }) {
  const player = useVideoPlayer(url);
  useEffect(() => {
    if (Math.abs(player.currentTime - time) > 0.75) player.currentTime = time;
    if (playing) player.play();
    else player.pause();
  }, [player, time, playing]);
  return null;
}

const styles = StyleSheet.create({ box: { paddingHorizontal: spacing.l, marginTop: spacing.m, gap: spacing.s } });
