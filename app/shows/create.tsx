/** Make a game: pick a format, let the AI write it or write it yourself, name it, host it. `?gameId=` edits one. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/api/http';
import { Button, Card, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, leave, useFloating } from '@/components/ui';
import { confirm } from '@/shop/api';
import { enc } from '@/social/api';
import type { Room } from '@/shows/api';
import { blank, fromModel, tidy, untouched, useBuilder, type Builder, type Template, type UserGame, type Values } from '@/shows/builder';
import { BuilderChat, HelperButton } from '@/shows/BuilderChat';
import { GuideCard } from '@/shows/Guide';
import { FieldInput } from '@/shows/Fields';
import { colors, spacing } from '@/theme/tokens';
import { VoiceChat, type ToolAnswer } from '@/voice/VoiceChat';
import { tr } from '@/i18n/tr';

interface Draft { title: string; description: string; language: string; items: Values[]; draftsLeftToday: number; note?: string }

function Editor({ form, saved }: { form: Builder; saved?: UserGame }) {
  const client = useQueryClient();
  const [template, setTemplate] = useState<Template | undefined>(() => form.templates.find(t => t.templateId === saved?.templateId));
  const [about, setAbout] = useState<Values>(() => ({
    ...blank(form.fields),
    ...(saved ? { title: saved.title, description: saved.description, language: saved.language, visibility: saved.visibility } : {}),
  }));
  const [items, setItems] = useState<Values[]>(() => saved?.items ?? []);
  const [room, setRoom] = useState<Values>(() => blank(form.room.fields));
  const [asked, setAsked] = useState('');
  const [left, setLeft] = useState(form.ai.draftsLeftToday);
  const [note, setNote] = useState('');
  const [talking, setTalking] = useState(false);
  const [helping, setHelping] = useState(false);
  const [idea, setIdea] = useState('');
  const points = useQuery({ queryKey: ['points'], queryFn: () => api<{ createGamePoints?: number; points: number }>('/points'), retry: false });
  const plan = useQuery({ queryKey: ['plan'], queryFn: () => api<{ planId: string; status: string }>('/me/subscription'), retry: false });
  // Members make games free.
  const member = !!plan.data && plan.data.planId !== 'free' && plan.data.status === 'active';
  const fee = member ? undefined : points.data?.createGamePoints;
  const instant = useMutation({
    mutationFn: () => api<UserGame & { note?: string }>('/game-shows/builder/instant', { body: { prompt: idea.trim(), templateId: 'auto', count: 10, language: about.language ?? 'en', visibility: 'private' } }),
    onSuccess: g => { refresh(); client.invalidateQueries({ queryKey: ['points'] }); router.replace(`/shows/create?gameId=${enc(g.gameId)}` as Href); },
  });
  const [game, setGame] = useState(saved);
  // Changed since it was saved: hosting would play the old one.
  const [dirty, setDirty] = useState(!saved);
  const refresh = () => client.invalidateQueries({ queryKey: ['my-games'] });

  const choose = (t: Template) => {
    setTemplate(t);
    // The server's example fills the first one, so the shape is clear.
    setItems(Array.from({ length: t.items.min }, (_, i) => (i === 0 && t.example ? { ...blank(t.items.fields), ...t.example } : blank(t.items.fields))));
    setDirty(true);
  };
  const draft = useMutation({
    mutationFn: (v: { templateId: string; instruction: string; count: number }) => api<Draft>('/game-shows/builder/draft', { body: { ...v, language: about.language ?? 'en' } }),
    onSuccess: d => {
      setItems(d.items);
      setAbout(now => ({ ...now, title: d.title, description: d.description }));
      setLeft(d.draftsLeftToday);
      setNote(d.note ?? '');
      setDirty(true);
    },
  });
  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...about, templateId: template!.templateId,
        items: items.filter(i => !untouched(i)).map(i => tidy(i, template!.items.fields)),
      };
      return game
        ? api<UserGame>(`/game-shows/my-games/${enc(game.gameId)}`, { method: 'PUT', body })
        : api<UserGame>('/game-shows/my-games', { body });
    },
    onSuccess: g => { setGame(g); setDirty(false); client.invalidateQueries({ queryKey: ['points'] }); return refresh(); },
  });
  const host = useMutation({
    mutationFn: () => api<Room>('/game-shows/rooms', { body: { gameId: game!.gameId, public: !!room.public, bots: Number(room.bots ?? 0) } }),
    onSuccess: r => router.push(`/shows/room/${enc(r.roomId)}` as Href),
  });
  const remove = useMutation({
    mutationFn: () => api(`/game-shows/my-games/${enc(game!.gameId)}`, { method: 'DELETE' }),
    onSuccess: () => { refresh(); leave(); },
  });
  const edit = (i: number, key: string, value: unknown) => {
    setItems(now => now.map((item, j) => (j === i ? { ...item, [key]: value } : item)));
    setDirty(true);
  };

  // The model fills the form; the person still reads it over and taps Save.
  const fill = (name: string, args: Record<string, unknown>): ToolAnswer => {
    if (name !== 'fill_game' || !template) return { ok: false, message: 'This screen can only fill in the game.' };
    const got = Array.isArray(args.items) ? args.items.slice(0, template.items.max) : [];
    const filled = got.map(i => fromModel(i, template.items.fields)).filter(i => !untouched(i));
    const named = Object.fromEntries((['title', 'description'] as const).flatMap(k => (typeof args[k] === 'string' && args[k] ? [[k, args[k]]] : [])));
    if (!filled.length && !Object.keys(named).length) return { ok: false, message: 'Nothing usable arrived.' };
    if (filled.length) setItems([...filled, ...Array.from({ length: Math.max(0, template.items.min - filled.length) }, () => blank(template.items.fields))]);
    setAbout(now => ({ ...now, ...named }));
    setDirty(true);
    return { ok: true, message: `On screen: ${filled.length} ${template.items.label}s. The person checks them and taps Save.` };
  };

  const canSave = !!template && !!String(about.title ?? '').trim() && items.some(i => !untouched(i));
  // The helper floats over the corner of the screen, whatever the form below is showing.
  useFloating(
    <>
      <HelperButton onPress={() => setHelping(true)} />
      <BuilderChat
        open={helping} templates={form.templates} template={template} available={form.ai.available} left={left}
        maxLength={form.ai.maxLength} saved={!!game && !dirty} canSave={canSave}
        onPick={choose} onDraft={v => draft.mutateAsync(v)} onSave={() => save.mutateAsync()}
        onHost={() => host.mutateAsync()} onClose={() => setHelping(false)}
      />
    </>,
  );

  if (!template) {
    return (
      <>
        {form.ai.available ? (
          <>
            <Heading>{tr('Describe your game')}</Heading>
            <Field label={tr('One sentence is enough. For example: a cricket quiz for six friends')} value={idea} onChangeText={setIdea} maxLength={500} multiline />
            <Button label={tr('MAKE IT FOR ME')} busy={instant.isPending} disabled={idea.trim().length < 5} onPress={() => instant.mutate()} />
            <Problem error={instant.error} />
            <Muted>{tr('The AI picks the format and writes it. You can change anything, then open a room.')}</Muted>
          </>
        ) : null}
        {fee ? <Muted>{`Saving a new game costs ${fee} play points. It is free with a membership.`}</Muted> : null}
        <Heading>{form.ai.available ? 'Or choose the kind of game' : 'What kind of game?'}</Heading>
        {form.creatorGuide ? (
          <Card title={tr('How making a game works')}>
            {form.creatorGuide.steps?.map((x, i) => <Muted key={i}>{`${i + 1}. ${x}`}</Muted>)}
            {form.creatorGuide.earnings ? <Muted>{form.creatorGuide.earnings}</Muted> : null}
          </Card>
        ) : null}
        {form.templates.map(t => (
          <Card key={t.templateId} title={t.title} detail={`${t.description} ${t.minPlayers}-${t.maxPlayers} players.`} onPress={() => choose(t)} />
        ))}
      </>
    );
  }
  return (
    <>
      <Card title={template.title} detail={[template.description, typeof template.howItPlays === 'string' ? template.howItPlays : ''].filter(Boolean).join('\n')}>
        {typeof template.howItPlays === 'object' ? <GuideCard guide={template.howItPlays} title={tr('How it plays')} /> : null}
        {template.tips?.map((t, i) => <Muted key={i}>{`• ${t}`}</Muted>)}
      </Card>
      {!game ? <Button secondary label={tr('CHANGE FORMAT')} onPress={() => setTemplate(undefined)} /> : null}

      {form.ai.available && left > 0 ? (
        <>
          <Heading>{tr('Let the AI write it')}</Heading>
          <Field label={form.ai.instructionLabel} value={asked} onChangeText={setAsked} maxLength={form.ai.maxLength} multiline />
          <Button label={tr('WRITE IT FOR ME')} busy={draft.isPending} disabled={asked.trim().length < 3} onPress={() => draft.mutate({ templateId: template.templateId, instruction: asked.trim(), count: 10 })} />
          <Muted>{`${left} AI drafts left today. You can change anything it writes.`}</Muted>
          <Problem error={draft.error} />
        </>
      ) : null}
      {note ? <Muted>{note}</Muted> : null}
      {form.ai.voice?.available ? <Button secondary label={tr('TALK IT THROUGH WITH AI')} onPress={() => setTalking(true)} /> : null}
      {talking ? (
        <Modal visible animationType="slide" onRequestClose={() => setTalking(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.void, padding: spacing.m }}>
            <VoiceChat
              purpose="game_builder"
              context={{ templateId: template.templateId, current: { title: about.title, description: about.description, items: items.filter(i => !untouched(i)) } }}
              language={about.language}
              onTool={fill}
              onClose={() => setTalking(false)}
            />
          </SafeAreaView>
        </Modal>
      ) : null}

      <Heading>{`Your ${template.items.label}s (${template.items.min}-${template.items.max})`}</Heading>
      {items.map((item, i) => (
        <Card key={i} title={`${template.items.label} ${i + 1}`}>
          {template.items.fields.map(f => (
            <FieldInput key={f.key} field={f} fields={template.items.fields} values={item} name={String(i + 1)} onChange={v => edit(i, f.key, v)} />
          ))}
          {items.length > template.items.min ? (
            <Button secondary label={`REMOVE ${i + 1}`} onPress={() => { setItems(now => now.filter((_, j) => j !== i)); setDirty(true); }} />
          ) : null}
        </Card>
      ))}
      {items.length < template.items.max ? (
        <Button secondary label={`ADD A ${template.items.label.toUpperCase()}`} onPress={() => { setItems(now => [...now, blank(template.items.fields)]); setDirty(true); }} />
      ) : null}

      <Heading>{tr('Name it')}</Heading>
      {form.fields.map(f => (
        <FieldInput key={f.key} field={f} fields={form.fields} values={about} onChange={v => { setAbout(now => ({ ...now, [f.key]: v })); setDirty(true); }} />
      ))}
      {!game && fee ? <Muted>{`Saving costs ${fee} play points. Free with a membership.`}</Muted> : null}
      <Problem error={save.error} />
      <Button label={game ? 'SAVE CHANGES' : 'SAVE'} busy={save.isPending} disabled={!String(about.title ?? '').trim() || !dirty} onPress={() => save.mutate()} />
      {game?.listed === false ? <Muted>{tr('It waits for a check before others can find it. You can host it privately now.')}</Muted> : null}

      {game && !dirty ? (
        <>
          <Heading>{tr('Host it')}</Heading>
          {form.room.fields.map(f => (
            <FieldInput key={f.key} field={f} fields={form.room.fields} values={room} onChange={v => setRoom(now => ({ ...now, [f.key]: v }))} />
          ))}
          <Problem error={host.error} />
          <Button label={tr('OPEN A ROOM')} busy={host.isPending} onPress={() => host.mutate()} />
        </>
      ) : null}
      {game ? (
        <>
          <Button secondary label={tr('DELETE THIS GAME')} busy={remove.isPending} onPress={() => confirm('Delete this game?', 'It cannot be brought back.', () => remove.mutate())} />
          <Problem error={remove.error} />
        </>
      ) : null}
    </>
  );
}

function Create({ gameId }: { gameId?: string }) {
  const form = useBuilder();
  const saved = useQuery({ queryKey: ['my-game', gameId], queryFn: () => api<UserGame>(`/game-shows/my-games/${enc(gameId!)}`), enabled: !!gameId, gcTime: 0 });
  // Keep what was typed: a later refetch must not restart the editor.
  const [first, setFirst] = useState<UserGame>();
  useEffect(() => { if (saved.data) setFirst(now => now ?? saved.data); }, [saved.data]);
  if (form.error || saved.error) return <Problem error={form.error ?? saved.error} />;
  if (!form.data || (gameId && !first)) return <Loading />;
  return <Editor form={form.data} saved={first} />;
}

export default function CreateGameScreen() {
  const { gameId } = useLocalSearchParams<{ gameId?: string }>();
  return (
    <Screen title={gameId ? 'Your game' : 'Make a game'}>
      <SignedIn why={tr('Sign in to make and host your own games.')}><Create key={gameId} gameId={gameId} /></SignedIn>
    </Screen>
  );
}
