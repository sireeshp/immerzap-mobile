/** Live captions, and optionally a live dub, in the viewer's language. */
import { useQuery } from '@tanstack/react-query';
import { useVideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api/http';
import { useChannel } from '@/api/realtime';
import { Body, Chip, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { spacing } from '@/theme/tokens';
import { nameOf } from './CaptionPicker';
import { useLanguages } from './Dubbing';
import { tr } from '@/i18n/tr';

export function LiveCaptions({ streamId, onDubbing }: {
  streamId: string;
  /** True while a dub is speaking over the stream, so the video can be muted. */
  onDubbing: (on: boolean) => void;
}) {
  const { signedIn } = useSession();
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState('');
  const [dub, setDub] = useState(false);
  const [line, setLine] = useState('');
  const languages = useLanguages(open && signedIn);

  // Saying "still watching" every 30 s keeps the translation running.
  const listen = useQuery({
    queryKey: ['listen', streamId, language, dub],
    enabled: !!language && signedIn,
    gcTime: 0,
    retry: false,
    refetchInterval: q => (q.state.error ? false : 30_000),
    queryFn: () => api<{ channel: string }>(`/live/${encodeURIComponent(streamId)}/listen?language=${language}&dub=${dub}`, { method: 'POST' }),
  });

  const speaker = useVideoPlayer(null);
  const queue = useRef<string[]>([]);
  const speaking = useRef(false);
  const next = () => {
    const url = queue.current.shift();
    speaking.current = !!url;
    if (url) speaker.replaceAsync(url).then(() => speaker.play()).catch(() => { speaking.current = false; });
  };
  useEffect(() => {
    const sub = speaker.addListener('playToEnd', next);
    return () => sub.remove();
  }, [speaker]);

  useChannel(listen.data?.channel, frame => {
    const said = frame.payload as { text?: string; audioUrl?: string } | undefined;
    if (!said?.text) return;
    setLine(said.text);
    if (dub && said.audioUrl?.startsWith('https://')) {
      // Keep close to the live picture: a long backlog is dropped.
      queue.current = [...queue.current, said.audioUrl].slice(-2);
      if (!speaking.current) next();
    }
  });

  const dubbing = dub && !!listen.data && !listen.error;
  useEffect(() => {
    onDubbing(dubbing);
    if (!dubbing) {
      queue.current = [];
      speaking.current = false;
      speaker.pause();
    }
  }, [dubbing]);
  useEffect(() => () => onDubbing(false), []);

  return (
    <View style={styles.box}>
      <Wrap>
        <Chip label={language ? `Live captions: ${nameOf(language)}` : 'Live captions'} on={!!language} onPress={() => requireSignIn(signedIn) && setOpen(!open)} />
        {language ? <Chip label={tr('Dubbed voice')} on={dub} onPress={() => setDub(!dub)} /> : null}
      </Wrap>
      {open && signedIn ? (
        <Wrap>
          <Chip label={tr('Off')} on={!language} onPress={() => { setLanguage(''); setLine(''); setDub(false); setOpen(false); }} />
          {languages.data?.items.map(l => <Chip key={l} label={nameOf(l)} on={language === l} onPress={() => { setLanguage(l); setLine(''); setOpen(false); }} />)}
        </Wrap>
      ) : null}
      <Problem error={languages.error ?? listen.error} />
      {language && !listen.error ? (line ? <Body>{line}</Body> : <Muted>{tr('Waiting for the next words…')}</Muted>) : null}
    </View>
  );
}

const styles = StyleSheet.create({ box: { paddingHorizontal: spacing.l, marginTop: spacing.m, gap: spacing.s } });
