import { compare, ordered } from '@/components/PlanCompare';

jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));

it('gives each plan its own features and those it says it includes', () => {
  const rows = compare([
    { planId: 'free', name: 'Free', features: ['Live & VOD'] },
    { planId: 'plus', name: 'Plus', features: ['Everything in Free', 'HD streams', '100 AI credits/mo'], monthlyCredits: 100 },
    { planId: 'solo', name: 'Solo', features: ['Creator tools'] },
  ]);
  expect(rows).toEqual([
    { label: 'Live & VOD', values: [true, true, false] },
    { label: 'HD streams', values: [false, true, false] },
    { label: 'Creator tools', values: [false, false, true] },
    { label: 'AI credits a month', values: [false, '100', false] },
  ]);
});

it('lines the server’s comparison up with the plans on screen', () => {
  const tiers = [{ planId: 'free', name: 'Free', features: [] }, { planId: 'vip', name: 'VIP', features: [] }];
  expect(ordered(tiers, [
    { label: '4K', values: { free: false, vip: true } },
    { label: 'AI credits / month', values: { free: 0, vip: 1330 } },
    { label: 'New', values: {} },
  ])).toEqual([
    { label: '4K', values: [false, true] },
    { label: 'AI credits / month', values: [false, '1330'] },
    { label: 'New', values: [false, false] },
  ]);
});
