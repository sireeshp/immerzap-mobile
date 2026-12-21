/** Browser stand-in for react-native-webview: an iframe with the same message bridge. */
import { createElement, forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';

type Source = { uri?: string; html?: string; baseUrl?: string };
export interface WebViewMessageEvent { nativeEvent: { data: string } }
interface Props { source?: Source; onMessage?: (e: WebViewMessageEvent) => void; testID?: string }

/** Gives a page written for a phone web view the object it posts messages to. */
export function bridged(html: string, baseUrl?: string): string {
  const head = `${baseUrl ? `<base href="${baseUrl.replace(/"/g, '&quot;')}">` : ''}`
    + '<script>window.ReactNativeWebView={postMessage:function(m){parent.postMessage({immerzapWebView:String(m)},"*")}};</script>';
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, h => h + head) : head + html;
}

export const WebView = forwardRef<{ injectJavaScript: (js: string) => void }, Props>(({ source, onMessage, testID }, ref) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const doc = useMemo(() => (source?.html ? bridged(source.html, source.baseUrl) : undefined), [source?.html, source?.baseUrl]);

  useImperativeHandle(ref, () => ({
    injectJavaScript(js: string) {
      // Only pages we wrote ourselves: another site's page cannot be scripted.
      try { (frame.current?.contentWindow as (Window & { eval: (s: string) => unknown }) | null)?.eval(js); } catch { /* another origin */ }
    },
  }), []);

  useEffect(() => {
    if (!onMessage) return;
    const hear = (e: MessageEvent) => {
      const data = (e.data as { immerzapWebView?: string } | null)?.immerzapWebView;
      if (e.source === frame.current?.contentWindow && typeof data === 'string') onMessage({ nativeEvent: { data } });
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [onMessage]);

  return createElement('iframe', {
    ref: frame,
    title: 'Immerzap player',
    'data-testid': testID,
    ...(doc ? { srcDoc: doc } : { src: source?.uri }),
    allow: 'autoplay; fullscreen; encrypted-media; microphone; camera; display-capture; gyroscope; accelerometer; xr-spatial-tracking',
    allowFullScreen: true,
    style: { border: 0, width: '100%', height: '100%', flex: 1, background: '#000' },
  });
});
WebView.displayName = 'WebView';
export default WebView;
