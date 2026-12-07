import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../services/revenueCatService', () => ({}));

const { getFreeTrialDays } = await import('./ProUpgrade');

describe('getFreeTrialDays', () => {
  it('reads a free Play offer from the RevenueCat intro price', () => {
    expect(getFreeTrialDays({ product: { introPrice: { price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 } } })).toBe(7);
    expect(getFreeTrialDays({ product: { introPrice: { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 2 } } })).toBe(14);
  });

  it('ignores paid intro prices and packages without an offer', () => {
    expect(getFreeTrialDays({ product: { introPrice: { price: 9.99, periodUnit: 'MONTH', periodNumberOfUnits: 1 } } })).toBe(0);
    expect(getFreeTrialDays({ product: { introPrice: null } })).toBe(0);
    expect(getFreeTrialDays(undefined)).toBe(0);
  });
});
