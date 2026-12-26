import { stateCode } from '@/api/states';
import { startingBots } from '@/shows/api';
import { hostScore } from '@/host/api';
import { money } from '@/components/ui';
import { activityFor } from '@/social/Live';
import { tierMeets } from '@/state/session';
import { productId } from '@/shop/api';

it('tells friends only the section, never the screen', () => {
  expect(activityFor('/casino/live/roulette-1')).toEqual({ type: 'casino', name: 'Casino' });
  expect(activityFor('/watch/ABC123')).toEqual({ type: 'watching', name: 'A watch party' });
  expect(activityFor('/casinos')).toBeNull();
  expect(activityFor('/social/messages')).toBeNull();
});

it('shortens state names for the geo headers', () => {
  expect(stateCode('US', 'California')).toBe('CA');
  expect(stateCode('US', 'NJ')).toBe('NJ');
});

it('writes football and cricket scores', () => {
  expect(hostScore({ home: 2, away: 1 })).toBe('2 - 1');
  expect(hostScore({ home: 54, away: 12, wickets: { home: 3, away: 0 } })).toBe('54/3 - 12/0');
});

it('fills every seat with computers when a phone can only watch', () => {
  expect(startingBots({ minPlayers: 6 })).toBe(5);
  expect(startingBots({ minPlayers: 2, crossPlay: 'headset_to_play' })).toBe(2);
  expect(startingBots({ minPlayers: 1 })).toBe(0);
});

it('formats money from minor units', () => {
  expect(money(150)).toMatch(/1\.50/);
  expect(money(5, 'eur')).toMatch(/0\.05/);
  // Whole units x100 in every currency: 1000 yen arrives as 100000 and has no decimals.
  expect(money(100000, 'jpy')).toMatch(/1,000(?!\.)/);
});

it('locks content an unknown plan asks for', () => {
  expect(tierMeets('free', 'premium')).toBe(false);
  expect(tierMeets('pro', 'plus')).toBe(true);
  expect(tierMeets('vip', 'something-new')).toBe(false);
});

it('turns a listed product id into the one the cart wants', () => {
  expect(productId({ contentId: 'printful_42' } as never)).toBe('42');
});
