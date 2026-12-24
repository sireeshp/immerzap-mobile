/** Make a question about a match from the server's templates (or a free-text poll), choose who sees it, and send it. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, go, Loading, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { newKey } from '@/play/quote';
import { useMatchExperience, useResource, type Player } from '@/match/api';
import { createCommunity, useSocial, useTemplates, type Community } from '@/predict/api';
import { Box, SignedIn } from '@/predict/parts';
import { PeoplePicker, type Person } from '@/social/PeoplePicker';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

const WHO: Record<string, string> = { friends: 'My friends', circle: 'A circle', private_invite: 'Only people I pick', public: 'Everyone' };

export default function CreatePrediction() {
  const { matchId = '' } = useLocalSearchParams<{ matchId?: string }>();
  const { gutter, width } = useRoomy();
  const client = useQueryClient();
  const match = useMatchExperience(matchId);
  const m = match.data;
  const templates = useTemplates(m?.match.sport ?? '');
  const players = useResource<{ players: Player[] }>(m?.resources.players, 'players', m?.revision);
  const [free, setFree] = useState(false);
  const [text, setText] = useState('');
  const [templateId, setTemplateId] = useState<string>();
  const [playerId, setPlayerId] = useState<string>();
  const [teamId, setTeamId] = useState<string>();
  const [threshold, setThreshold] = useState<number>();
  const [visibility, setVisibility] = useState('friends');
  const [invited, setInvited] = useState<Person[]>([]);
  const [made, setMade] = useState<Community>();
  const [step, setStep] = useState<1 | 2>(1);
  const social = useSocial(matchId, true);
  const wide = width >= 1000;
  const key = useState(() => newKey('pred'))[0];
  const t = templates.data?.templates.find(x => x.templateId === templateId);
  const ready = free ? text.trim().length > 3
    : !!t && (!t.requiresPlayer || !!playerId) && (!t.requiresTeam || !!teamId) && (!t.requiresThreshold || threshold != null);
  const needsPeople = visibility === 'private_invite' || visibility === 'friends';
  const send = useMutation({
    mutationFn: () => createCommunity(free ? { matchId, freeText: text.trim(), visibility, inviteeIds: invited.map(p => p.userId), idempotencyKey: key } : {
      matchId, templateId, visibility, inviteeIds: invited.map(p => p.userId), idempotencyKey: key,
      parameters: { ...(playerId ? { playerId, player: players.data?.players.find(p => p.playerId === playerId)?.displayName } : {}), ...(teamId ? { teamId } : {}), ...(threshold != null ? { threshold } : {}) },
    }),
    onSuccess: r => { setMade(r); client.invalidateQueries({ queryKey: ['predictions'] }); },
  });

  const question = free ? text.trim() : t ? t.questionPattern
    .replace('{player}', players.data?.players.find(p => p.playerId === playerId)?.displayName ?? '…')
    .replace('{team}', m?.match.teams.find(x => x.teamId === teamId)?.name ?? '…')
    .replace('{threshold}', threshold != null ? String(threshold) : '…') : '';
  const friends = social.data?.friends ?? [];
  const toggle = (p: Person) => setInvited(x => (x.some(y => y.userId === p.userId) ? x.filter(y => y.userId !== p.userId) : [...x, p]));
  const preview = (
    <Box hot>
      <Text style={styles.tag}>{free ? 'POLL' : 'PREDICTION'}{m?.match.status === 'live' ? '  ·  LIVE' : ''}</Text>
      <Text style={styles.q}>{question || 'Pick an event to see it here'}</Text>
      {m ? <Muted>{m.match.title}{m.match.venue?.name ? ` · ${m.match.venue.name}` : ''}</Muted> : null}
      {m?.scoreboard?.summary ? <Muted>{m.scoreboard.summary}</Muted> : null}
      {step === 2 ? (
        <>
          <Text style={styles.row}>Visibility · {WHO[visibility] ?? visibility}</Text>
          <Text style={styles.row}>Shared with · {invited.length ? invited.map(p => p.displayName).join(', ') : 'nobody yet'}</Text>
        </>
      ) : null}
    </Box>
  );
  return (
    <Screen title="Create a prediction" fill>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 1100, width: '100%', alignSelf: 'center' }}>
        <SignedIn what="this">
          {match.isLoading || templates.isLoading ? <Loading /> : null}
          <Problem error={match.error ?? templates.error} />
          {!matchId ? (
            <Box><Text style={styles.h}>Pick a match first</Text><Muted>Predictions are made about a match. Open one, then choose Create prediction.</Muted><Button label="CHOOSE A MATCH" onPress={() => go('/bet')} /></Box>
          ) : made ? (
            <Box hot>
              <Text style={{ color: colors.text, fontSize: sizes.l, fontWeight: '800' }}>{made.moderationStatus === 'pending' ? 'Sent for review' : 'Your prediction is live'}</Text>
              <Text style={{ color: colors.text, fontSize: sizes.m }}>{made.question}</Text>
              {made.reward?.value ? <Muted>+{made.reward.value} pts for a correct answer.</Muted> : <Muted>A poll: no points, and it does not settle by itself.</Muted>}
              {made.share?.deepLink ? <Button secondary label="SHARE" onPress={() => Share.share({ message: made.question, url: made.share!.deepLink }).catch(() => undefined)} /> : null}
              <Button label="SEE COMMUNITY PREDICTIONS" onPress={() => go(`/predict/community?matchId=${encodeURIComponent(matchId)}`)} />
            </Box>
          ) : (
            <View style={{ flexDirection: wide ? 'row' : 'column', gap: spacing.l, alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: spacing.m, width: '100%' }}>
                <Text style={styles.step}>Step {step} of 2 · {step === 1 ? 'Choose what to predict' : 'Invite and publish'}</Text>
                {step === 1 ? (
                  <>
                    {templates.data?.freeTextEnabled ? (
                      <Wrap>
                        <Chip label="From a template" on={!free} onPress={() => setFree(false)} />
                        <Chip label="Ask my own question" on={free} onPress={() => setFree(true)} />
                      </Wrap>
                    ) : null}
                    {free ? (
                      <Box>
                        <TextInput value={text} onChangeText={setText} multiline placeholder="Will it rain before the match ends?" placeholderTextColor={colors.textDim} style={{ color: colors.text, fontSize: sizes.m, minHeight: 80, backgroundColor: colors.void, borderRadius: radius.md, padding: spacing.m, borderWidth: 1, borderColor: colors.border }} accessibilityLabel="Your question" />
                        <Muted>A poll: no points. {templates.data?.moderationRequired ? 'It is checked before others see it.' : ''}</Muted>
                      </Box>
                    ) : (
                      <>
                        <Box>
                          <Text style={styles.h}>Choose a match event</Text>
                          {templates.data?.templates.map(x => (
                            <Pressable key={x.templateId} accessibilityRole="button" accessibilityState={{ selected: templateId === x.templateId }} style={[styles.option, templateId === x.templateId && { borderColor: colors.predict, backgroundColor: `${colors.predict}22` }]} onPress={() => { setTemplateId(x.templateId); setThreshold(undefined); }}>
                              <Text style={styles.optTitle}>{x.title}</Text>
                              <Text style={styles.optSub}>{x.questionPattern}</Text>
                            </Pressable>
                          ))}
                        </Box>
                        {t?.requiresPlayer ? (
                          <Box><Text style={styles.h}>Which player?</Text><Wrap>{players.data?.players.map(p => <Chip key={p.playerId} label={p.displayName} on={playerId === p.playerId} onPress={() => setPlayerId(p.playerId)} />)}</Wrap></Box>
                        ) : null}
                        {t?.requiresTeam ? (
                          <Box><Text style={styles.h}>Which team?</Text><Wrap>{m?.match.teams.map(x => <Chip key={x.teamId} label={x.name} on={teamId === x.teamId} onPress={() => setTeamId(x.teamId)} />)}</Wrap></Box>
                        ) : null}
                        {t?.requiresThreshold ? (
                          <Box><Text style={styles.h}>How many?</Text><Wrap>{(t.thresholdChoices ?? []).map(n => <Chip key={n} label={String(n)} on={threshold === n} onPress={() => setThreshold(n)} />)}</Wrap></Box>
                        ) : null}
                      </>
                    )}
                    <View style={styles.actions}>
                      <Button secondary label="CANCEL" onPress={() => go(`/match/${encodeURIComponent(matchId)}`)} />
                      <Button label="CONTINUE TO INVITE FRIENDS" disabled={!ready} onPress={() => setStep(2)} />
                    </View>
                  </>
                ) : (
                  <>
                    <Box>
                      <Text style={styles.h}>Who can answer</Text>
                      <Wrap>{(templates.data?.visibilityOptions ?? ['friends', 'public']).map(v => <Chip key={v} label={WHO[v] ?? v} on={visibility === v} onPress={() => setVisibility(v)} />)}</Wrap>
                    </Box>
                    {needsPeople ? (
                      <Box>
                        <View style={styles.between}><Text style={styles.h}>Friends</Text><Text style={styles.optSub}>{invited.length} selected</Text></View>
                        {!friends.length ? <Muted>No friends to invite yet. Invite friends to see their picks beside yours.</Muted> : null}
                        {friends.map(f => {
                          const on = invited.some(p => p.userId === f.userId);
                          return (
                            <Pressable key={f.userId} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.option, on && { borderColor: colors.predict, backgroundColor: `${colors.predict}22` }]} onPress={() => toggle({ userId: f.userId, displayName: f.displayName } as Person)}>
                              <Text style={styles.optTitle}>{f.displayName}</Text>
                              <Text style={styles.optSub}>{f.isWatching ? 'Watching the match' : f.presence === 'online' ? 'Online' : 'Offline'}</Text>
                            </Pressable>
                          );
                        })}
                        <PeoplePicker label="Find someone else" picked={invited.map(p => p.userId)} onPick={toggle} />
                      </Box>
                    ) : null}
                    <Problem error={send.error} />
                    <View style={styles.actions}>
                      <Button secondary label="BACK" onPress={() => setStep(1)} />
                      <Button label="PUBLISH PREDICTION" busy={send.isPending} disabled={!ready} onPress={() => send.mutate()} />
                    </View>
                  </>
                )}
              </View>
              <View style={{ width: wide ? 360 : '100%', gap: spacing.s }}>
                <Text style={styles.h}>{step === 1 ? 'Live preview' : 'Review'}</Text>
                {preview}
              </View>
            </View>
          )}
        </SignedIn>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: { color: colors.textMuted, fontSize: sizes.s },
  h: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  tag: { color: colors.predict, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 0.8 },
  q: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  row: { color: colors.text, fontSize: sizes.s },
  option: { padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, gap: 2 },
  optTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  optSub: { color: colors.textMuted, fontSize: sizes.s },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.m, flexWrap: 'wrap' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
