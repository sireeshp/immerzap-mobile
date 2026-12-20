import { api } from '@/api/http';
import { sendAttention } from '@/analytics/attention';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
jest.mock('@/api/http', () => ({ api: jest.fn(async () => ({ mode: 'on' })) }));
let mockConsent: boolean | undefined;
jest.mock('@/state/consent', () => ({ getAnalyticsChoice: () => mockConsent, onAnalyticsRefused: () => undefined }));
jest.mock('@/state/session', () => ({ getSession: () => ({ user: { userId: 'u1' } }) }));

const sample = { surface: 'content' as const, id: 'c1', dwellMs: 2000, onScreenMs: 3000 };

it('sends only with consent, and stops for good once the server says off', async () => {
  for (const answer of [undefined, false]) {
    mockConsent = answer;
    sendAttention([sample]);
  }
  expect(api).not.toHaveBeenCalled();
  mockConsent = true;
  sendAttention([]);
  expect(api).not.toHaveBeenCalled();
  (api as jest.Mock).mockResolvedValueOnce({ recorded: 0, mode: 'off' });
  sendAttention([sample]);
  await new Promise(done => setImmediate(done));
  sendAttention([sample]);
  expect(api).toHaveBeenCalledTimes(1);
  expect(api).toHaveBeenCalledWith('/attention/samples', { body: { samples: [sample] } });
});
