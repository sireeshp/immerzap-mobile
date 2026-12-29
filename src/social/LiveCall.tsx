/** Voice and video for a LiveKit room, in a web view (the same client as the server's /watch/call page). */
import { useEffect, useState } from 'react';
import { Modal, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView as RNWebView } from 'react-native-webview';
import { apiBase } from '@/api/config';
import { colors, sizes, spacing, typography } from '@/theme/tokens';

// react-native-webview 14 types don't resolve against RN 0.88 JSX typings yet.
const WebView = RNWebView as unknown as React.ComponentType<React.ComponentProps<typeof RNWebView>>;

import type { UpgradeCardData } from '@/api/entitlements';
import { UpgradeNotice } from '@/components/UpgradeCard';
/** `perks` and `upgrade` come with the token: who may speak or use the camera is the server's call, and what to offer when not. */
export interface Call { url: string; token: string; /** Going live: what is published (the camera, or the screen with its sound). */ source?: 'camera' | 'screen'; perks?: { canSpeak?: boolean; canVideo?: boolean; vip?: boolean }; upgrade?: UpgradeCardData[] }

const page = (call: Call, micOn: boolean, viewOnly = false) => `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html,body{margin:0;height:100%;background:#06070c;color:#f1f3f8;font:14px system-ui}
  body{display:flex;flex-direction:column}
  #status{padding:8px 12px;color:#9aa3b8}
  #tiles{flex:1;display:grid;gap:8px;padding:0 8px;overflow:auto;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));grid-auto-rows:minmax(110px,1fr)}
  .tile{position:relative;background:#141726;border-radius:12px;overflow:hidden}
  .tile video{width:100%;height:100%;object-fit:cover}
  .tile span{position:absolute;left:8px;bottom:6px;background:rgba(0,0,0,.6);border-radius:6px;padding:2px 8px}
  nav{display:flex;gap:8px;justify-content:center;padding:10px}
  button{background:#1c2033;color:inherit;border:1px solid #333a55;border-radius:999px;padding:12px 18px;font:inherit}
  button.on{background:#5b8bff;border-color:#5b8bff}
</style>
<div id="status">Connecting…</div><div id="tiles"></div>
${viewOnly ? '' : `<nav>${call.perks?.canSpeak === false ? '' : '<button id="mic">Mic</button>'}${call.perks?.canVideo === false || call.source === 'screen' ? '' : '<button id="cam">Camera</button>'}${call.source === 'screen' ? '<button id="scr">Share screen</button>' : ''}</nav>`}
<script src="https://cdn.jsdelivr.net/npm/livekit-client@2.19.2/dist/livekit-client.umd.js"></script>
<script>
(async () => {
  const { url, token } = ${JSON.stringify(call).replace(/</g, '\\u003c')};
  const status = document.getElementById('status');
  const tiles = document.getElementById('tiles');
  const tile = p => {
    let el = document.getElementById('p_' + p.identity);
    if (!el) {
      el = document.createElement('div');
      el.className = 'tile';
      el.id = 'p_' + p.identity;
      el.appendChild(document.createElement('span'));
      tiles.appendChild(el);
    }
    el.querySelector('span').textContent = p.metadata || 'Guest';
    return el;
  };
  try {
    const { Room, RoomEvent, Track } = LivekitClient;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    const attach = (track, p) => {
      const media = track.attach();
      if (track.kind === Track.Kind.Video) { media.muted = true; media.playsInline = true; }
      tile(p).appendChild(media);
    };
    room
      .on(RoomEvent.TrackSubscribed, (track, _pub, p) => attach(track, p))
      .on(RoomEvent.TrackUnsubscribed, track => track.detach().forEach(el => el.remove()))
      .on(RoomEvent.LocalTrackPublished, pub => { if (pub.track.kind === Track.Kind.Video) attach(pub.track, room.localParticipant); })
      .on(RoomEvent.LocalTrackUnpublished, pub => pub.track.detach().forEach(el => el.remove()))
      .on(RoomEvent.ParticipantConnected, tile)
      .on(RoomEvent.ParticipantDisconnected, p => document.getElementById('p_' + p.identity)?.remove())
      .on(RoomEvent.AudioPlaybackStatusChanged, () => { if (!room.canPlaybackAudio) status.textContent = 'Tap anywhere to hear the others'; })
      .on(RoomEvent.Disconnected, () => { status.textContent = 'Call ended'; });
    document.body.addEventListener('click', () => room.startAudio().catch(() => undefined));
    await room.connect(url, token);
    if (!${viewOnly}) tile(room.localParticipant);
    room.remoteParticipants.forEach(tile);
    status.textContent = ${viewOnly} ? 'Live' : 'In call';
    if (${viewOnly}) return;
    const mic = document.getElementById('mic');
    const cam = document.getElementById('cam');
    const toggle = async (button, isOn, set) => {
      try {
        await room.startAudio().catch(() => undefined);
        await set(!isOn());
        status.textContent = 'In call';
      } catch (e) {
        const n = e && e.name;
        status.textContent = n === 'NotAllowedError' || n === 'SecurityError' ? 'The browser blocked the microphone or camera. Click the lock icon next to the address, allow Microphone and Camera for this site, then press the button again.'
          : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'No microphone or camera was found on this device.'
          : n === 'NotReadableError' ? 'Another app is using the microphone or camera. Close it and try again.'
          : 'Could not start: ' + ((e && e.message) || 'unknown error');
      }
      button.classList.toggle('on', isOn());
    };
    if (mic) mic.onclick = () => toggle(mic, () => room.localParticipant.isMicrophoneEnabled, v => room.localParticipant.setMicrophoneEnabled(v));
    if (cam) cam.onclick = () => toggle(cam, () => room.localParticipant.isCameraEnabled, v => room.localParticipant.setCameraEnabled(v));
    const scr = document.getElementById('scr');
    if (scr) scr.onclick = () => toggle(scr, () => room.localParticipant.isScreenShareEnabled, v => room.localParticipant.setScreenShareEnabled(v, { audio: true }));
    if (${micOn} && mic) mic.onclick();
  } catch (e) {
    status.textContent = 'Call unavailable: ' + e.message;
  }
})();
</script>`;

/** `micOn={false}` for audiences: they listen first and unmute if they want to. */
export function LiveCall({ call, onClose, micOn = true, viewOnly = false }: { call: Call | null; onClose: () => void; micOn?: boolean; viewOnly?: boolean }) {
  const [ready, setReady] = useState(Platform.OS !== 'android');
  const cards = call?.upgrade ?? [];

  // Android asks at run time; the page can only use what the app has been given.
  useEffect(() => {
    if (!call || viewOnly || Platform.OS !== 'android') return;
    PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      PermissionsAndroid.PERMISSIONS.CAMERA,
    ]).finally(() => setReady(true));
  }, [call]);

  return (
    <Modal visible={!!call} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <Pressable style={styles.close} onPress={onClose} accessibilityRole="button">
          <Text style={styles.closeText}>{viewOnly ? 'CLOSE' : 'CLOSE CALL'}</Text>
        </Pressable>
        {!viewOnly && cards.length ? <View style={{ gap: 8, paddingHorizontal: 12, paddingBottom: 8 }}>{cards.map((c, i) => <UpgradeNotice key={i} card={c} />)}</View> : null}
        <View style={{ flex: 1 }}>
          {call && ready ? (
            <WebView
              source={{ html: page(call, micOn, viewOnly), baseUrl: apiBase() }}
              javaScriptEnabled
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              mediaCapturePermissionGrantType="grant"
              style={styles.root}
            />
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
  close: { alignSelf: 'flex-end', padding: spacing.m },
  closeText: { color: colors.textMuted, fontSize: sizes.s, ...typography.eyebrow },
});
