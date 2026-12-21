import { api } from '@/api/http';
import { watch } from '@/watch/watchApi';

jest.mock('@/api/http', () => ({ apiBase: () => 'http://api.test', api: jest.fn() }));

it('joins once when asked twice before the first answer', async () => {
  jest.mocked(api).mockResolvedValue({ code: '123456', memberId: 'm1', key: 'k' });
  const [a, b] = await Promise.all([watch.join('123456'), watch.join('123456')]);
  expect(a).toEqual(b);
  expect(api).toHaveBeenCalledTimes(1);
});
