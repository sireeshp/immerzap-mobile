/** Make a question about a match from the server's templates (or a free-text poll), choose who sees it, and send it. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type Href } from 'expo-router';
import { SheetContext, useRouteParams } from '@/components/sheetContext';
import { useContext } from 'react';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Chip, go, Loading, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { newKey } from '@/play/quote';
import { useMatchExperience, useResource, type Player } from '@/match/api';
import { createCommunity, useSocial, useTemplates, type Community } from '@/predict/api';
import { Box, SignedIn } from '@/predict/parts';
import { PeoplePicker, type Person } from '@/social/PeoplePicker';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

/** A template's wording without the raw {slots}: "Will a player you pick score at least a number you pick of runs?" */
const plain = (q: string) => q.replace('{player}', 'a player you pick').replace('{team}', 'a team you pick').replace('{threshold}', 'a number you pick');

const WHO: Record<string, string> = { friends: 'My friends', circle: 'A circle', private_invite: 'Only people I pick', public: 'Everyone' };

export default function CreatePrediction() {
  const sheet = useContext(SheetContext);
  const { matchId = '', invite, inviteName } = useRouteParams<{ matchId?: string; invite?: string; inviteName?: string }>();
  const { gutter, width } = useRoomy();
  const client = useQueryClient();
  const match = useMatchExperience(matchId);
  const m = match.data;
  const templates = useTemplates(m?.match.sport ?? '', matchId);
  const players = useResource<{ players: Player[] }>(m?.resources.players, 'players', m?.revision);
  const [free, setFree] = useState(false);
  const [text, setText] = useState('');
  const [templateId, setTemplateId] = useState<string>();
  const [playerId, setPlayerId] = useState<string>();
  const [teamId, setTeamId] = useState<string>();
  const [threshold, setThreshold] = useState<number>();
  const [visibility, setVisibility] = useState('friends');
  // Coming from an invite that found this person already on Immerzap: they start out chosen.
  const [invited, setInvited] = useState<Person[]>(() => (invite ? [{ userId: String(invite), displayName: inviteName ? String(inviteName) : 'Your friend' }] : []));
  const [made, setMade] = useState<Community>();
  const [step, setStep] = useState<1 | 2>(1);
  const social = useSocial(matchId, true);
  // Inside the dialog the window is wide but the dialog is narrow: stack there, side by side only on a full page.
  const wide = !sheet && width >= 1000;
  const key = useState(() => newKey('pred'))[0];
  const t = templates.data?.templates.find(x => x.templateId === templateId);
  // Challenges already running on this match (the ones this person can see): the same question is never made twice.
  const running = useQuery({ queryKey: ['predictions', 'community', 'dupes', matchId], queryFn: () => api<{ items: Community[] }>(`/predictions/community?matchId=${encodeURIComponent(matchId)}`), enabled: !!matchId, retry: false });
  const live = (running.data?.items ?? []).filter(x => x.status === 'open');
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const sameParams = (a?: Record<string, unknown>, b?: Record<string, unknown>) => ['playerId', 'teamId', 'threshold'].every(k => (a?.[k] ?? null) === (b?.[k] ?? null));
  // A template matches by its id when the server reports it; the question text is the fallback (and the only test for a typed poll).
  const dupOf = (id: string, text: string, params: Record<string, unknown>) =>
    live.find(x => (x.templateId ? x.templateId === id && sameParams(x.parameters, params) : false) || (!!text && !text.includes('…') && norm(x.question) === norm(text)));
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
  const params = { ...(playerId ? { playerId } : {}), ...(teamId ? { teamId } : {}), ...(threshold != null ? { threshold } : {}) };
  const duplicate = free ? (text.trim().length > 3 ? dupOf('free_text', text.trim(), {}) : undefined) : t && ready ? dupOf(t.templateId, question, params) : undefined;
  const friends = social.data?.friends ?? [];
  const toggle = (p: Person) => setInvited(x => (x.some(y => y.userId === p.userId) ? x.filter(y => y.userId !== p.userId) : [...x, p]));
  const preview = (
    <Box hot>
      <Text style={styles.tag}>{free ? 'POLL' : 'PREDICTION'}{m?.match.status === 'live' ? '  ·  LIVE' : ''}</Text>
      <Text style={[styles.q, !question && { fontSize: sizes.l, color: colors.textMuted }]}>{question || 'Pick an event below to see your challenge here'}</Text>
      {m ? <Muted>{m.match.title}{m.match.venue?.name ? ` · ${m.match.venue.name}` : ''}</Muted> : null}
      {m?.scoreboard?.summary ? <Muted>{m.scoreboard.summary}</Muted> : null}
      {step === 2 ? (
        <>
          <Text style={styles.row}>{tr('Visibility ·')} {WHO[visibility] ?? visibility}</Text>
          <Text style={styles.row}>{tr('Shared with ·')} {invited.length ? invited.map(p => p.displayName).join(', ') : 'nobody yet'}</Text>
        </>
      ) : null}
    </Box>
  );
  return (
    <Screen title={tr('Create a challenge')} fill wide={1100} backTo={matchId ? (`/match/${encodeURIComponent(matchId)}` as Href) : undefined}>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12, paddingBottom: 80, maxWidth: 1100, width: '100%', alignSelf: 'center' }}>
        <SignedIn what="this">
          {match.isLoading || templates.isLoading ? <Loading /> : null}
          <Problem error={match.error ?? templates.error} />
          {!matchId ? (
            <Box><Text style={styles.h}>{tr('Pick a match first')}</Text><Muted>{tr('Predictions are made about a match. Open one, then choose Create a challenge.')}</Muted><Button label={tr('CHOOSE A MATCH')} onPress={() => go('/predict')} /></Box>
          ) : made ? (
            <Box hot>
              <Text style={{ color: colors.text, fontSize: sizes.l, fontWeight: '800' }}>{made.moderationStatus === 'pending' ? 'Sent for review' : 'Your prediction is live'}</Text>
              <Text style={{ color: colors.text, fontSize: sizes.m }}>{made.question}</Text>
              {made.reward?.value ? <Muted>+{made.reward.value} {tr('pts for a correct answer.')}</Muted> : <Muted>{tr('A poll: no points, and it does not settle by itself.')}</Muted>}
              {made.share?.deepLink ? <Button secondary label={tr('SHARE')} onPress={() => Share.share({ message: made.question, url: made.share!.deepLink }).catch(() => undefined)} /> : null}
              <Button label={tr('SEE COMMUNITY PREDICTIONS')} onPress={() => go(`/predict/community?matchId=${encodeURIComponent(matchId)}`)} />
            </Box>
          ) : (
            <View style={{ flexDirection: wide ? 'row' : 'column', gap: spacing.l, alignItems: 'flex-start' }}>
              {!wide ? <View style={{ width: '100%', gap: spacing.s }}>{preview}</View> : null}
              <View style={{ flex: 1, gap: spacing.m, width: '100%' }}>
                <Text style={styles.step}>{tr('Step')} {step} {tr('of 2 ·')} {step === 1 ? 'Choose what to predict' : 'Invite and publish'}</Text>
                {step === 1 ? (
                  <>
                    {templates.data?.freeTextEnabled ? (
                      <Wrap>
                        <Chip label={tr('From a template')} on={!free} onPress={() => setFree(false)} />
                        <Chip label={tr('Ask my own question')} on={free} onPress={() => setFree(true)} />
                      </Wrap>
                    ) : null}
                    {free ? (
                      <Box>
                        <TextInput value={text} onChangeText={setText} multiline placeholder={tr('Will it rain before the match ends?')} placeholderTextColor={colors.textDim} style={{ color: colors.text, fontSize: sizes.m, minHeight: 80, backgroundColor: colors.void, borderRadius: radius.md, padding: spacing.m, borderWidth: 1, borderColor: colors.border }} accessibilityLabel={tr('Your question')} />
                        <Muted>{tr('A poll: no points.')} {templates.data?.moderationRequired ? 'It is checked before others see it.' : ''}</Muted>
                      </Box>
                    ) : (
                      <>
                        <Box>
                          <Text style={styles.h}>{tr('Choose a match event')}</Text>
                          {templates.data?.templates.map(x => {
                            // A template with nothing to fill in can only run once per match.
                            const taken = !x.requiresPlayer && !x.requiresTeam && !x.requiresThreshold && !!dupOf(x.templateId, x.questionPattern, {});
                            return (
                              <Pressable key={x.templateId} disabled={taken} accessibilityRole="button" accessibilityState={{ selected: templateId === x.templateId, disabled: taken }} style={[styles.option, templateId === x.templateId && { borderColor: colors.predict, backgroundColor: `${colors.predict}22` }, taken && { opacity: 0.5 }]} onPress={() => { setTemplateId(x.templateId); setThreshold(undefined); }}>
                                <Text style={styles.optTitle}>{x.title}</Text>
                                <Text style={styles.optSub}>{taken ? 'Already running on this match' : plain(x.questionPattern)}</Text>
                              </Pressable>
                            );
                          })}
                        </Box>
                        {t?.requiresPlayer ? (
                          <Box><Text style={styles.h}>{tr('Which player?')}</Text><Wrap>{players.data?.players.map(p => <Chip key={p.playerId} label={p.displayName} on={playerId === p.playerId} onPress={() => setPlayerId(p.playerId)} />)}</Wrap></Box>
                        ) : null}
                        {t?.requiresTeam ? (
                          <Box><Text style={styles.h}>{tr('Which team?')}</Text><Wrap>{m?.match.teams.map(x => <Chip key={x.teamId} label={x.name} on={teamId === x.teamId} onPress={() => setTeamId(x.teamId)} />)}</Wrap></Box>
                        ) : null}
                        {t?.requiresThreshold ? (
                          <Box><Text style={styles.h}>{tr('How many?')}</Text><Wrap>{(((t.requiresTeam && t.thresholdChoicesBySide && m?.match.teams.find(x => x.teamId === teamId)?.side === 'away') ? t.thresholdChoicesBySide.away : (t.requiresTeam && t.thresholdChoicesBySide && teamId) ? t.thresholdChoicesBySide.home : undefined) ?? t.thresholdChoices ?? []).map(n => <Chip key={n} label={String(n)} on={threshold === n} onPress={() => setThreshold(n)} />)}</Wrap></Box>
                        ) : null}
                      </>
                    )}
                    {duplicate ? <Text style={styles.dup}>{tr('A challenge like this is already running on this match, so another is not needed. Answer the one that is open, or change this one.')}</Text> : null}
                    <View style={styles.actions}>
                      <Button secondary label={tr('CANCEL')} onPress={() => (sheet ? sheet.close() : go(`/match/${encodeURIComponent(matchId)}`))} />
                      <Button label={tr('CONTINUE TO INVITE FRIENDS')} disabled={!ready || !!duplicate} onPress={() => setStep(2)} />
                    </View>
                  </>
                ) : (
                  <>
                    <Box>
                      <Text style={styles.h}>{tr('Who can answer')}</Text>
                      <Wrap>{(templates.data?.visibilityOptions ?? ['friends', 'public']).map(v => <Chip key={v} label={WHO[v] ?? v} on={visibility === v} onPress={() => setVisibility(v)} />)}</Wrap>
                    </Box>
                    {needsPeople ? (
                      <Box>
                        <View style={styles.between}><Text style={styles.h}>{tr('Friends')}</Text><Text style={styles.optSub}>{invited.length} {tr('selected')}</Text></View>
                        {!friends.length ? <Muted>{tr('No friends to invite yet. Invite friends to see their picks beside yours.')}</Muted> : null}
                        {friends.map(f => {
                          const on = invited.some(p => p.userId === f.userId);
                          return (
                            <Pressable key={f.userId} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.option, on && { borderColor: colors.predict, backgroundColor: `${colors.predict}22` }]} onPress={() => toggle({ userId: f.userId, displayName: f.displayName } as Person)}>
                              <Text style={styles.optTitle}>{f.displayName}</Text>
                              <Text style={styles.optSub}>{f.isWatching ? 'Watching the match' : f.presence === 'online' ? 'Online' : 'Offline'}</Text>
                            </Pressable>
                          );
                        })}
                        <PeoplePicker label={tr('Find someone else')} picked={invited.map(p => p.userId)} onPick={toggle} />
                        {/* A friend who has no account yet: invite them to Immerzap and the match. */}
                        <Button secondary label={tr('INVITE BY EMAIL OR PHONE')} onPress={() => go(`/invite?kind=match&target=${encodeURIComponent(matchId ?? '')}`)} />
                      </Box>
                    ) : null}
                    <Problem error={send.error} />
                    <View style={styles.actions}>
                      <Button secondary label={tr('BACK')} onPress={() => setStep(1)} />
                      <Button label={tr('PUBLISH PREDICTION')} busy={send.isPending} disabled={!ready || !!duplicate} onPress={() => send.mutate()} />
                    </View>
                  </>
                )}
              </View>
              {wide ? (
                <View style={{ width: 360, gap: spacing.s }}>
                  <Text style={styles.h}>{step === 1 ? 'Live preview' : 'Review'}</Text>
                  {preview}
                </View>
              ) : null}
            </View>
          )}
        </SignedIn>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dup: { color: '#FFC857', fontSize: sizes.s },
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
