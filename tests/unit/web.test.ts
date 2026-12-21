import { bridged } from '@/web/WebView';
import { deleteItemAsync, getItemAsync, setItemAsync } from '@/web/secureStore';

it('gives a phone web page its message bridge and base address', () => {
  const html = bridged('<html><head><title>x</title></head><body></body></html>', 'https://api.test');
  expect(html).toMatch(/<head><base href="https:\/\/api\.test"><script>window\.ReactNativeWebView=/);
  expect(bridged('<p>no head</p>')).toMatch(/^<script>window\.ReactNativeWebView=/);
});

it('keeps values where the browser has no storage to offer', async () => {
  await setItemAsync('k', 'v');
  expect(await getItemAsync('k')).toBe('v');
  await deleteItemAsync('k');
  expect(await getItemAsync('k')).toBeNull();
});
