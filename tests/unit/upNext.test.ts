import { nextAfter } from '@/watch/upNext';

jest.mock('@/api/client', () => ({ api: {}, useLayout: jest.fn() }));

const video = (contentId: string, more = {}) => ({ contentId, info: { title: contentId, primaryUrl: 'u' }, ...more });
const rows = [{ modules: [
  { moduleId: 'one', items: [video('a'), video('ad', { ad: {} }), video('b'), video('c')] },
  { moduleId: 'two', items: [video('z')] },
] }] as never;

it('takes the next video in the row, skipping adverts, and goes round at the end', () => {
  expect(nextAfter(rows, 'one', 'a')?.contentId).toBe('b');
  expect(nextAfter(rows, 'one', 'c')?.contentId).toBe('a');
  expect(nextAfter(rows, 'one', 'c')?.moduleId).toBe('one');
});

it('looks in other rows when its own has nothing else', () => {
  expect(nextAfter(rows, 'two', 'z')?.contentId).toBe('a');
  expect(nextAfter([undefined], 'one', 'a')).toBeUndefined();
});
