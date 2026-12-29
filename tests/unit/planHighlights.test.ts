import { highlights } from '@/billing/plans';

describe('highlights', () => {
  it('keeps "Everything in" first and adds the credits line', () => {
    const t = { planId: 'plus', name: 'Plus', price_minor_units: 499, currency: 'GBP', monthlyCredits: 100, features: ['No adverts', 'Everything in Free', 'Level 2 analysis'] };
    expect(highlights(t)).toEqual(['Everything in Free', 'No adverts', 'Level 2 analysis', '100 AI credits a month']);
  });
});
