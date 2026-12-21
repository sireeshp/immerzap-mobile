/** Turns on the website's offline copy. Not while developing, where it would serve old code. */
import { Platform } from 'react-native';

export function startOffline(): void {
  if (Platform.OS !== 'web' || __DEV__ || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(worker => {
      // Given a moment, so the first screen's pictures are in the list.
      setTimeout(() => worker.active?.postMessage({ keep: performance.getEntriesByType('resource').map(r => r.name) }), 4000);
    })
    .catch(() => undefined);
}
