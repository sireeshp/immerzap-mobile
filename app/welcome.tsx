/** First-launch screens, then (for someone signed in) what they like. `?step=preferences` opens the choices alone. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Chip, Heading, leave as back, Loading, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Slide { slideId: string; title: string; body?: string; imageUrl?: string | null }
interface Group { groupId: string; title: string; selectionType?: string; options: { value: string; label: string }[] }

export default function WelcomeScreen() {
  const { step, next } = useLocalSearchParams<{ step?: string; next?: string }>();
  // Someone sent here from a page that needed an account goes on to that page afterwards.
  const leave = () => (next && next.startsWith('/') && !next.startsWith('//') ? router.replace(next as Href) : back());
  const { signedIn } = useSession();
  const large = useWindowDimensions().width >= 600;
  const only = step === 'preferences';
  const welcome = useQuery({ queryKey: ['onboarding', 'welcome'], queryFn: () => api<{ slides: Slide[] }>('/onboarding/welcome'), enabled: !only });
  const walk = useQuery({ queryKey: ['onboarding', 'walkthrough'], queryFn: () => api<{ slides: Slide[] }>('/onboarding/walkthrough'), enabled: !only });
  const taxonomy = useQuery({ queryKey: ['onboarding', 'taxonomy'], queryFn: () => api<{ groups: Group[] }>('/onboarding/preferences/taxonomy'), enabled: signedIn });
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<Record<string, string[]>>({});

  // What was chosen before, here or in the headset. Saving replaces it all, so it starts selected.
  const chosen = useQuery({ queryKey: ['onboarding', 'mine'], queryFn: () => api<Record<string, string[]>>('/me/preferences'), enabled: signedIn, retry: false, gcTime: 0 });
  useEffect(() => {
    if (chosen.data) setPicked(now => ({ ...chosen.data, ...now }));
  }, [chosen.data]);

  const slides = only ? [] : [...(welcome.data?.slides ?? []), ...(walk.data?.slides ?? [])];
  const slide = slides[index];
  const choosing = !slide && signedIn;
  const save = useMutation({
    mutationFn: () => api('/me/preferences', { body: { sports: [], teams: [], creators: [], interests: [], ...picked } }),
    onSuccess: leave,
  });
  const toggle = (g: Group, value: string) => setPicked(p => {
    const now = p[g.groupId] ?? [];
    const next = now.includes(value) ? now.filter(v => v !== value) : g.selectionType === 'single' ? [value] : [...now, value];
    return { ...p, [g.groupId]: next };
  });
  const loading = welcome.isLoading || walk.isLoading;

  return (
    <Screen center title={only || choosing ? 'What do you like?' : 'Welcome'}>
      {loading ? <Loading /> : null}
      <Problem error={welcome.error ?? walk.error ?? taxonomy.error ?? save.error} />
      {slide ? (
        <>
          {slide.imageUrl ? <Image source={slide.imageUrl} style={{ height: large ? 480 : 320 }} contentFit="contain" /> : null}
          <Heading>{slide.title}</Heading>
          {slide.body ? <Body>{slide.body}</Body> : null}
          <Muted>{`${index + 1} of ${slides.length}`}</Muted>
          <Button label={index + 1 < slides.length || signedIn ? 'NEXT' : 'GET STARTED'} onPress={() => (index + 1 < slides.length || signedIn ? setIndex(index + 1) : leave())} />
          <Button secondary label={tr('SKIP')} onPress={leave} />
        </>
      ) : null}
      {choosing && !loading ? (
        <>
          {taxonomy.data?.groups.map(g => (
            <Wrap key={g.groupId}>
              <Heading>{g.title}</Heading>
              <Wrap>{g.options.map(o => <Chip key={o.value} label={o.label} on={picked[g.groupId]?.includes(o.value)} onPress={() => toggle(g, o.value)} />)}</Wrap>
            </Wrap>
          ))}
          <Button label={tr('SAVE')} busy={save.isPending} disabled={!Object.values(picked).some(v => v.length)} onPress={() => save.mutate()} />
          <Button secondary label={tr('SKIP')} onPress={leave} />
        </>
      ) : null}
      {!slide && !signedIn && !loading ? <Button label={tr('GET STARTED')} onPress={leave} /> : null}
    </Screen>
  );
}
