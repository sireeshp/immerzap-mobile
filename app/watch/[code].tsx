/** A watch party: the shared video, who is here, chat and the call. */

import { column, WIDE_COLUMN } from '@/theme/roomy';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, KeyboardAvoidingView, Platform, FlatList, Pressable, Share, StyleSheet, Text, TextInput,
  View, useWindowDimensions,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useContentDetail } from '@/api/client';
import { go, leave, requireSignIn, useLeaveIfDisabled } from '@/components/ui';
import { useSession } from '@/state/session';
import { PlayerFlat } from '@/player/PlayerFlat';
import { useTimeUp } from '@/api/access';
import { CreditsFor } from '@/components/Credits';
import { PlayDrawer } from '@/play/PlayDrawer';
import { useGate } from '@/api/gate';
import { PlayerImmersive, type ImmersiveEvent } from '@/player/PlayerImmersive';
import { resolvePlayer } from '@/player/resolvePlayer';
import { watch, type Membership, type PartyState } from '@/watch/watchApi';
import { useAudience } from '@/watch/audience';
import { lockFor } from '@/components/access';
import { CallSheet } from '@/watch/CallSheet';
import { InvitePeople } from '@/watch/InvitePeople';
import { BoardEditor, SHARE_KINDS, SharedScreen, type Line, type Marker } from '@/watch/SharedScreen';
import { VideoDrawing } from '@/watch/VideoDrawing';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const REACTIONS = [
  { kind: 'goal', label: 'GOAL', color: '#59FF80' },
  { kind: 'clap', label: 'CLAP', color: '#FFD94D' },
  { kind: 'wow', label: 'WOW', color: '#80CCFF' },
  { kind: 'laugh', label: 'LOL', color: '#FF99E6' },
  { kind: 'fire', label: 'FIRE', color: '#FF8040' },
];

const IMMERSIVE = ['sphere360', 'sphere180', 'cubemap', 'stereo_tb', 'stereo_sbs'];

export default function PartyScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { width } = useWindowDimensions();
  const { signedIn, user, tier } = useSession();
  const [me, setMe] = useState<Membership>();
  const [failure, setFailure] = useState<unknown>();
  useLeaveIfDisabled(failure);
  const [party, setParty] = useState<PartyState>();
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [callUrl, setCallUrl] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [inviting, setInviting] = useState(false);
  // Lines being drawn on the video, until they are shared.
  const [strokes, setStrokes] = useState<Line[]>();
  const timeUp = useTimeUp();
  const hostOn = useGate()('match_host');
  const endsAt = useRef(0);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Reactions drift up over the video, then fade.
  const [bursts, setBursts] = useState<{ id: string; text: string; color: string; fade: Animated.Value }[]>([]);
  const seen = useRef(new Set<string>());

  const burst = useCallback((id: string, kind: string, who: string) => {
    const style = REACTIONS.find(r => r.kind === kind);
    if (!style) return;
    const fade = new Animated.Value(0);
    setBursts(list => [...list.slice(-5), { id, text: `${who}  ${style.label}`, color: style.color, fade }]);
    Animated.timing(fade, { toValue: 1, duration: 2600, useNativeDriver: true }).start(() =>
      setBursts(list => list.filter(b => b.id !== id)));
  }, []);

  // What the host's own player is doing, to pass on to everyone else.
  const host = useRef({ playing: false, position: 0, sentAt: 0 });

  useEffect(() => {
    watch.join(code, user?.displayName).then(setMe).catch(e => { setFailure(e); setError(e.message); });
  }, [code]);

  const refresh = useCallback(async () => {
    if (!me) return;
    try {
      const latest = await watch.state(code, me);
      setParty(latest);
      if (latest.round) endsAt.current = Date.now() + latest.round.secondsLeft * 1000;
      setError('');
      for (const r of latest.reactions ?? []) {
        if (!seen.current.has(r.id)) {
          seen.current.add(r.id);
          if (r.memberId !== me.memberId) burst(r.id, r.kind, r.name);
        }
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code, me, burst]);

  // Guests can watch; playing and chatting need an account.
  const act = async (fn: () => Promise<unknown>) => {
    if (!requireSignIn(signedIn)) return;
    try { await fn(); await refresh(); } catch (e) { setError((e as Error).message); }
  };

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, [refresh]);

  const { data, refetch } = useContentDetail(party?.moduleId, party?.contentId);
  // Signing in or changing plan changes what the server will hand over.
  useEffect(() => { if (party?.contentId) refetch(); }, [signedIn, tier]);
  const info = data?.item?.info;
  const refusal = lockFor(info?.access);
  const audience = useAudience(!timeUp && info?.primaryUrl ? party?.contentId : undefined);

  function share(playing: boolean, position: number) {
    if (!me || !party?.isHost) return;
    host.current.sentAt = Date.now();
    watch.setPlayback(code, me, playing, position).catch(e => setError(e.message));
  }

  function onPlayerEvent(e: ImmersiveEvent) {
    audience(e);
    const now = host.current;
    if (e.kind === 'play' || e.kind === 'pause') {
      now.playing = e.kind === 'play';
      share(now.playing, now.position);
    } else if (e.kind === 'progress') {
      const jumped = Math.abs(e.current - now.position) > 3;
      now.position = e.current;
      if (jumped || Date.now() - now.sentAt > 4000) share(now.playing, e.current);
    }
  }

  async function leave() {
    if (me) await watch.leave(code, me).catch(() => undefined);
    leave();
  }

  async function send() {
    const message = text.trim();
    if (!me || !message || !requireSignIn(signedIn)) return;
    setText('');
    await watch.send(code, me, message).catch(e => setError(e.message));
    refresh();
  }

  // Guests follow the host. A live stream has no shared position to seek to.
  const sync = party && !party.isHost
    ? { playing: party.playing, positionSec: info?.isLive ? undefined : party.positionSec }
    : undefined;
  const mode = info ? resolvePlayer(info, {}) : 'flat';
  // Drawings sit on flat video and on 360°; the other shapes have no agreed frame.
  const space = mode === 'flat' ? 'video' as const : mode === 'sphere360' ? 'sphere' as const : undefined;
  const shown = party?.sharedScreen?.kind === 'overlay' ? party.sharedScreen.data as { lines?: Line[]; markers?: Marker[]; space?: string; videoSec?: number } : undefined;
  // Shown within ten seconds of the moment it was drawn on, as the headset does; 0 means always.
  const onTime = !shown?.videoSec || Math.abs(host.current.position - shown.videoSec) <= 10;
  const visible = shown && onTime && (shown.space ?? 'video') === space ? shown : undefined;
  const drawing = strokes ? { lines: strokes } : visible;
  const onStroke = strokes ? (points: Line['points']) => setStrokes(all => all && [...all, { points }].slice(0, 30)) : undefined;

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={[{ flex: 1 }, column(WIDE_COLUMN)]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.code}>{tr('CODE')} {code}</Text>
            <Text style={styles.muted} numberOfLines={1}>{party?.title || info?.title || ''}</Text>
            {party?.startsAt && party.startsAt * 1000 > Date.now() ? (
              <Text style={styles.muted}>{tr('Starts')} {new Date(party.startsAt * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
            ) : null}
          </View>
          <Pressable style={styles.chip} onPress={() => Share.share({ message: `Watch with me on Immerzap. Code: ${code}` })}>
            <Text style={styles.chipText}>{tr('SHARE')}</Text>
          </Pressable>
          {signedIn ? (
            <Pressable style={styles.chip} onPress={() => setInviting(true)}>
              <Text style={styles.chipText}>{tr('INVITE')}</Text>
            </Pressable>
          ) : null}
          {hostOn ? (
            <Pressable style={styles.chip} onPress={() => go(`/host?watchCode=${encodeURIComponent(code)}`)}>
              <Text style={styles.chipText}>{tr('HOST')}</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.chip} onPress={leave}>
            <Text style={styles.chipText}>{tr('LEAVE')}</Text>
          </Pressable>
        </View>

        {timeUp ? (
          <Text style={[styles.muted, styles.pad]}>{tr('Today’s watch time is used up.')}</Text>
        ) : refusal ? (
          <View style={styles.pad}>
            <Text style={styles.muted}>{refusal.message}</Text>
            {refusal.path ? (
              <Pressable style={styles.chip} accessibilityRole="button" onPress={() => go(refusal.path!)}>
                <Text style={styles.chipText}>{refusal.label}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : info?.primaryUrl ? (
          IMMERSIVE.includes(mode) ? (
            <PlayerImmersive
              info={info} uri={info.primaryUrl} mode={mode as never}
              height={Math.round(((Math.min(width, WIDE_COLUMN) - 32) * 9) / 16)} onEvent={onPlayerEvent} sync={sync}
              drawing={space === 'sphere' ? drawing : undefined} onStroke={space === 'sphere' ? onStroke : undefined}
            />
          ) : (
            <PlayerFlat uri={info.primaryUrl} onEvent={onPlayerEvent} sync={sync}
              overlay={drawing || onStroke ? <VideoDrawing lines={drawing?.lines} markers={strokes ? undefined : visible?.markers} onStroke={onStroke} /> : null} />
          )
        ) : (
          <Text style={[styles.muted, styles.pad]}>{tr('Loading the video…')}</Text>
        )}

        {strokes && me && space ? (
          <View style={[styles.shareRow, styles.pad]}>
            <Text style={styles.muted}>{tr('Draw on the video with your finger.')}</Text>
            <Pressable style={styles.chip} onPress={() => setStrokes(strokes.slice(0, -1))}><Text style={styles.chipText}>{tr('UNDO')}</Text></Pressable>
            <Pressable style={styles.chip} onPress={() => setStrokes(undefined)}><Text style={styles.chipText}>{tr('CANCEL')}</Text></Pressable>
            <Pressable style={[styles.chip, !strokes.length && styles.off]} disabled={!strokes.length}
              onPress={() => act(() => watch.share(code, me, 'overlay', [], strokes, { videoSec: info?.isLive ? 0 : host.current.position, space }).then(() => setStrokes(undefined)))}>
              <Text style={styles.chipText}>{tr('SHARE DRAWING')}</Text>
            </Pressable>
          </View>
        ) : null}

        {party ? (
          <View style={styles.predict}>
            {party.leaderboard && party.leaderboard.some(l => l.points > 0) ? (
              <Text style={styles.board}>
                {party.leaderboard.slice(0, 3).map((l, i) => `${i + 1}. ${l.memberId === me?.memberId ? 'You' : l.name} ${l.points}`).join('    ')}
              </Text>
            ) : null}
            {!party.round ? (
              party.isHost ? (
                <Pressable style={styles.chip} onPress={() => me && act(() => watch.ask(code, me))}>
                  <Text style={styles.chipText}>{tr('ASK THE ROOM')}</Text>
                </Pressable>
              ) : (
                <Text style={styles.muted}>{tr('The host can ask the room a question. Answer right to climb the leaderboard.')}</Text>
              )
            ) : (
              <>
                <Text style={styles.question}>{party.round.question}</Text>
                {party.round.status === 'open' ? (
                  <Text style={styles.muted}>{tr('Closes in')} {Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000))}s</Text>
                ) : party.round.status === 'locked' ? (
                  <Text style={styles.muted}>{party.isHost ? 'Voting closed. Tap the right answer to call it.' : 'Voting closed. Waiting for the host.'}</Text>
                ) : null}
                {party.round.options.map((option, i) => {
                  const r = party.round!;
                  const mine = r.myChoice === i;
                  const right = r.status === 'resolved' && r.answer === i;
                  return (
                    <Pressable
                      key={option}
                      style={[styles.option, mine && styles.optionMine, right && styles.optionRight]}
                      onPress={() => {
                        if (!me) return;
                        if (r.status === 'open') act(() => watch.vote(code, me, r.n, i));
                        else if (r.status === 'locked' && party.isHost) act(() => watch.resolve(code, me, r.n, i));
                      }}
                    >
                      <Text style={styles.optionText}>
                        {option}{r.counts[i] ? `  (${r.counts[i]})` : ''}{mine ? '  ✓' : ''}{right ? '  ← answer' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
                {party.round.status === 'resolved' ? (
                  <Text style={styles.question}>
                    {party.round.answer === null || party.round.answer < 0 ? 'No winner this time.'
                      : party.round.myChoice === party.round.answer ? 'You got it! +100' : 'Not this time.'}
                  </Text>
                ) : null}
                {party.isHost && party.round.status === 'locked' ? (
                  <Pressable style={styles.chip} onPress={() => me && act(() => watch.resolve(code, me, party.round!.n, -1))}>
                    <Text style={styles.chipText}>{tr('NO WINNER')}</Text>
                  </Pressable>
                ) : null}
                {party.isHost && party.round.status === 'resolved' ? (
                  <Pressable style={styles.chip} onPress={() => me && act(() => watch.ask(code, me))}>
                    <Text style={styles.chipText}>{tr('ASK ANOTHER')}</Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        ) : null}

        <View style={styles.reactions} pointerEvents="box-none">
          {bursts.map(b => (
            <Animated.Text
              key={b.id}
              style={[styles.burst, { color: b.color, opacity: b.fade.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
                transform: [{ translateY: b.fade.interpolate({ inputRange: [0, 1], outputRange: [0, -90] }) }] }]}
            >
              {b.text}
            </Animated.Text>
          ))}
        </View>
        <View style={styles.reactRow}>
          {REACTIONS.map(r => (
            <Pressable
              key={r.kind}
              style={[styles.chip, { borderColor: r.color }]}
              onPress={() => {
                if (!me || !requireSignIn(signedIn)) return;
                const id = `me-${Date.now()}`;
                burst(id, r.kind, 'You');
                watch.react(code, me, r.kind).catch(() => undefined);
              }}
            >
              <Text style={[styles.chipText, { color: r.color }]}>{r.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.muted, styles.pad]}>
          {party?.isHost ? 'You are the host. Your play, pause and seek apply to everyone.' : 'Following the host.'}
        </Text>
        <View style={styles.people}>
          {party?.members.map(m => (
            <Text key={m.memberId} style={styles.person}>{m.name}</Text>
          ))}
          <Pressable
            style={[styles.chip, !party?.callAvailable && styles.off]}
            disabled={!party?.callAvailable || !me}
            onPress={() => me && requireSignIn(signedIn) && setCallUrl(watch.callUrl(code, me))}
          >
            <Text style={styles.chipText}>{party?.callAvailable ? 'JOIN CALL' : 'CALLS NOT SET UP'}</Text>
          </Pressable>
        </View>
        {error ? <Text style={[styles.error, styles.pad]}>{error}</Text> : null}

        <FlatList style={{ flex: 1 }} contentContainerStyle={styles.pad}
          data={party?.messages ?? []}
          keyExtractor={m => m.messageId}
          renderItem={({ item: m }) => (
            <Text style={styles.message}>
              <Text style={styles.sender}>{m.name}  </Text>
              {m.text}
            </Text>
          )}
          ListHeaderComponent={(
            <>
          {party ? (
            <Pressable style={styles.chip} onPress={() => setSharing(!sharing)}>
              <Text style={styles.chipText}>{sharing ? 'CLOSE SHARING' : 'SHARE A SCREEN'}</Text>
            </Pressable>
          ) : null}
          {sharing && me ? (
            <>
              <View style={styles.shareRow}>
                {space && info?.primaryUrl ? (
                  <Pressable style={styles.chip} onPress={() => { if (requireSignIn(signedIn)) { setStrokes([]); setSharing(false); } }}>
                    <Text style={styles.chipText}>{tr('Draw on the video')}</Text>
                  </Pressable>
                ) : null}
                {SHARE_KINDS.map(([kind, label]) => (
                  <Pressable key={kind} style={styles.chip} onPress={() => act(() => watch.share(code, me, kind).then(() => setSharing(false)))}>
                    <Text style={styles.chipText}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              <BoardEditor onShare={(markers, lines) => act(() => watch.share(code, me, 'board', markers, lines).then(() => setSharing(false)))} />
            </>
          ) : null}
          {party?.sharedScreen ? (
            <>
              <SharedScreen key={party.sharedScreen.version} shared={party.sharedScreen} />
              {me && (party.isHost || party.sharedScreen.memberId === me.memberId) ? (
                <Pressable style={styles.chip} onPress={() => act(() => watch.stopSharing(code, me))}>
                  <Text style={styles.chipText}>{tr('STOP SHARING')}</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
            </>
          )} />

        <CreditsFor target={code} />
        {party?.contentId ? <PlayDrawer key={party.contentId} contentId={party.contentId} /> : null}

        <View style={styles.composer}>
          <TextInput
            style={styles.input} value={text} onChangeText={setText} onSubmitEditing={send}
            placeholder={tr('Say something')} placeholderTextColor={colors.textDim} maxLength={300}
            returnKeyType="send"
          />
          <Pressable style={styles.chip} onPress={send}>
            <Text style={styles.chipText}>{tr('SEND')}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <CallSheet url={callUrl} onClose={() => setCallUrl(null)} />
      {inviting && me ? <InvitePeople code={code} me={me} onClose={() => setInviting(false)} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, padding: spacing.l },
  predict: { marginHorizontal: spacing.l, marginTop: spacing.s, padding: spacing.m, gap: 8, borderRadius: radius.md, backgroundColor: colors.surface },
  board: { color: '#FFD94D', fontSize: sizes.xs },
  question: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  option: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: spacing.m },
  optionMine: { borderColor: '#4A73F2', backgroundColor: '#4A73F233' },
  optionRight: { borderColor: '#2EAA5A', backgroundColor: '#2EAA5A33' },
  optionText: { color: colors.text, fontSize: sizes.s },
  reactions: { height: 44, alignItems: 'center', justifyContent: 'flex-end' },
  burst: { position: 'absolute', bottom: 0, fontSize: 26, fontWeight: '900' },
  reactRow: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: spacing.m, paddingVertical: spacing.s },
  code: { color: colors.text, fontSize: sizes.l, ...typography.title },
  muted: { color: colors.textMuted, fontSize: sizes.s },
  pad: { paddingHorizontal: spacing.l, paddingTop: spacing.s },
  people: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.s, paddingHorizontal: spacing.l, paddingTop: spacing.s },
  person: { color: colors.text, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 6 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 8 },
  chipText: { color: colors.text, fontSize: sizes.xs, ...typography.eyebrow },
  off: { opacity: 0.5 },
  error: { color: colors.live, fontSize: sizes.s },
  message: { color: colors.text, paddingVertical: 4 },
  sender: { color: colors.brand },
  shareRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s, paddingTop: spacing.s },
  composer: { flexDirection: 'row', gap: spacing.s, padding: spacing.m, alignItems: 'center' },
  input: { flex: 1, color: colors.text, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: 10 },
});
