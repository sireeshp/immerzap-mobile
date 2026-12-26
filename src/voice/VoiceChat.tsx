/** A spoken conversation with the AI. The server picks the persona, voice and tools; `onTool` carries out what it asks. */
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform, StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview';
import { apiBase } from '@/api/config';
import { api } from '@/api/http';
import { Button, Muted, Problem } from '@/components/ui';
import { colors, spacing } from '@/theme/tokens';
import { voicePage } from '@/voice/page';
import { tr } from '@/i18n/tr';

// react-native-webview 14 types don't resolve against RN 0.88 JSX typings yet.
const WebView = RNWebView as unknown as React.ComponentType<React.ComponentProps<typeof RNWebView> & { ref?: React.Ref<unknown> }>;

export interface ToolAnswer {
  ok: boolean; message: string;
  /** Run once the model has had its answer. Not called `then`: that would make the answer look like a promise. */
  after?: () => void;
}

interface Session { url: string; bargeIn?: boolean; maxSeconds?: number }

/** JSON that is safe to place inside a script. */
const literal = (value: unknown) => JSON.stringify(value).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** The server speaks these; any other language is refused, so it gets English. */
const LANGUAGES = ['en', 'hi', 'ar', 'es', 'fr'];
export function spoken(asked?: unknown): string {
  const code = String(asked || Intl.DateTimeFormat().resolvedOptions().locale || '').split('-')[0]!.toLowerCase();
  return LANGUAGES.includes(code) ? code : 'en';
}

export function VoiceChat({ purpose, context, language, onTool, onClose }: {
  purpose: 'assistant' | 'game_builder';
  context?: Record<string, unknown>;
  /** Defaults to the phone's own. */
  language?: unknown;
  onTool: (name: string, args: Record<string, unknown>) => ToolAnswer | Promise<ToolAnswer>;
  onClose: () => void;
}) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const [allowed, setAllowed] = useState<boolean | undefined>(Platform.OS === 'android' ? undefined : true);
  const [error, setError] = useState<unknown>(null);
  const later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const close = useRef(onClose);
  close.current = onClose;

  // Android asks at run time; the page can only use what the app has been given.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)
      .then(answer => setAllowed(answer === PermissionsAndroid.RESULTS.GRANTED))
      .catch(() => setAllowed(false));
  }, []);

  // The microphone never stays open behind another app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state === 'background') close.current(); });
    return () => { sub.remove(); clearTimeout(later.current); };
  }, []);

  const run = (js: string) => web.current?.injectJavaScript(`${js};true;`);

  const connect = async () => {
    try {
      const session = await api<Session>('/ai/voice/session', { body: { purpose, language: spoken(language), ...(context ? { context } : {}) } });
      const url = /^wss?:/.test(session.url) ? session.url : `${apiBase().replace(/^http/, 'ws')}${session.url}`;
      run(`window.connect(${literal({ ...session, url })})`);
    } catch (e) {
      setError(e);
    }
  };

  const message = async (event: WebViewMessageEvent) => {
    let m: { type?: string; call_id?: string; name?: string; arguments?: unknown };
    try { m = JSON.parse(event.nativeEvent.data); } catch { return; }
    if (m.type === 'ready') return connect();
    if (m.type === 'mic_denied') return setAllowed(false);
    if (m.type !== 'tool_call') return;
    const args = m.arguments && typeof m.arguments === 'object' ? (m.arguments as Record<string, unknown>) : {};
    let answer: ToolAnswer;
    try {
      answer = await onTool(m.name ?? '', args);
    } catch {
      answer = { ok: false, message: 'That did not work.' };
    }
    run(`window.toolResult(${literal(m.call_id ?? '')},${literal({ ok: answer.ok, message: answer.message })})`);
    // Give the model a moment to say what it did before the screen changes.
    if (answer.after) later.current = setTimeout(answer.after, 2000);
  };

  return (
    <View style={styles.root}>
      <Muted>{tr('While you talk, your voice is sent to an AI service. It cannot buy, bet or delete anything.')}</Muted>
      {allowed === false ? (
        <>
          <Muted>{tr('Immerzap needs the microphone for this. Allow it in your phone\'s settings, then try again.')}</Muted>
          <Button label={tr('OPEN SETTINGS')} onPress={() => Linking.openSettings()} />
        </>
      ) : null}
      {error ? <Problem error={error} /> : null}
      {allowed && !error ? (
        <View style={{ flex: 1 }}>
          <WebView
            ref={web}
            testID="voice-web"
            source={{ html: voicePage(), baseUrl: apiBase() }}
            javaScriptEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grant"
            onMessage={message}
            style={styles.root}
          />
        </View>
      ) : <View style={{ flex: 1 }} />}
      <Button secondary label={tr('END CONVERSATION')} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void, gap: spacing.s },
});
