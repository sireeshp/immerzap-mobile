/** Voice and video for a LiveKit room, in a web view (the same client as the server's /watch/call page). */
import { useEffect, useState } from 'react';
import { Modal, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView as RNWebView } from 'react-native-webview';
import { apiBase } from '@/api/config';
import { colors, sizes, spacing, typography } from '@/theme/tokens';

// react-native-webview 14 types don't resolve against RN 0.88 JSX typings yet.
const WebView = RNWebView as unknown as React.ComponentType<React.ComponentProps<typeof RNWebView>>;

export interface Call { url: string; token: string }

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
${viewOnly ? '' : '<nav><button id="mic">Mic</button><button id="cam">Camera</button></nav>'}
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
      .on(RoomEvent.Disconnected, () => { status.textContent = 'Call ended'; });
    await room.connect(url, token);
    if (!${viewOnly}) tile(room.localParticipant);
    room.remoteParticipants.forEach(tile);
    status.textContent = ${viewOnly} ? 'Live' : 'In call';
    if (${viewOnly}) return;
    const mic = document.getElementById('mic');
    const cam = document.getElementById('cam');
    const toggle = async (button, isOn, set) => {
      try { await set(!isOn()); } catch (e) { status.textContent = 'Allow microphone and camera access to use them'; }
      button.classList.toggle('on', isOn());
    };
    mic.onclick = () => toggle(mic, () => room.localParticipant.isMicrophoneEnabled, v => room.localParticipant.setMicrophoneEnabled(v));
    cam.onclick = () => toggle(cam, () => room.localParticipant.isCameraEnabled, v => room.localParticipant.setCameraEnabled(v));
    if (${micOn}) mic.onclick();
  } catch (e) {
    status.textContent = 'Call unavailable: ' + e.message;
  }
})();
</script>`;

/** `micOn={false}` for audiences: they listen first and unmute if they want to. */
export function LiveCall({ call, onClose, micOn = true, viewOnly = false }: { call: Call | null; onClose: () => void; micOn?: boolean; viewOnly?: boolean }) {
  const [ready, setReady] = useState(Platform.OS !== 'android');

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
