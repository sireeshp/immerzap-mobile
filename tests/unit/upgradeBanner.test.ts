import { nextPlan } from '@/components/UpgradeBanner';

const t = (planId: string, price: number, features: string[]) => ({ planId, name: planId, price_minor_units: price, features });
const tiers = [t('vip', 1999, ['Everything in Pro', 'Priority']), t('free', 0, ['Chat']), t('plus', 499, ['Everything in Free', 'No ads']), t('pro', 999, ['Everything in Plus', 'AI'])];

describe('nextPlan', () => {
  it('offers the plan one step up with what it adds', () => {
    expect(nextPlan(tiers, 'free')?.plan.planId).toBe('plus');
    expect(nextPlan(tiers, 'free')?.gains).toEqual(['No ads']);
    expect(nextPlan(tiers, 'plus')?.plan.planId).toBe('pro');
  });
  it('offers nothing on the top plan', () => expect(nextPlan(tiers, 'vip')).toBeUndefined());
});
