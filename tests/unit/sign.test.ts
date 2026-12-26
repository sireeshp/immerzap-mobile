/** The client-gate signature must equal the one the API computes (values from src/services/client_gate.py `sign`). */
import { createHash as mockHash } from 'crypto';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { appKeyId: 'ios-1', appKeySecret: 's3cret' } } } }));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digest: async (_a: string, data: Uint8Array) => new Uint8Array(mockHash('sha256').update(Buffer.from(data)).digest()).buffer,
}));

import { canonicalQuery, gateHeaders, hmacHex } from '@/api/sign';

it('matches the server for a POST with a query and a body', async () => {
  const h = await gateHeaders('POST', "https://api.immerzap.com/predictions/community?b=2&a=x%20y&a=1&c=it's", '{"q":"hé"}', 1700000000_000);
  expect(h['X-App-Key']).toBe('ios-1');
  expect(h['X-App-Ts']).toBe('1700000000');
  expect(h['X-App-Sig']).toBe('9c6ae4a16c369d58646b0389e993a8b25e454895a3846ba9842248851318bedb');
});

it('matches the server for a GET with nothing but a path', async () => {
  const h = await gateHeaders('GET', 'https://api.immerzap.com/containers/container_home', undefined, 1700000000_000);
  expect(h['X-App-Sig']).toBe('a37a70c482430ca46a32c50ed2a45b17d297bbc75246b7e3669d96abf9942f22');
});

it('handles a secret longer than the hash block', async () => {
  expect(await hmacHex('k'.repeat(100), '1700000000\nGET\n/x\na=1\ne3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')).toBe('7a4ab877c70e55a3b643cd62c96707fd41e9b11020fe298b46fcd5617dbd9592');
});

it('sorts and encodes the query as Python urlencode does', () => {
  expect(canonicalQuery("b=2&a=x%20y&a=1&c=it's")).toBe('a=1&a=x+y&b=2&c=it%27s');
  expect(canonicalQuery('')).toBe('');
});
