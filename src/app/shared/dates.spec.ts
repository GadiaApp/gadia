import { yearAfter } from './dates';

describe('Dates', () => {
  it('counts a year as the API does', () => {
    expect(yearAfter('2026-12-24')).toBe('2027-12-24');
    expect(yearAfter('2028-02-29')).toBe('2029-02-28');
    expect(yearAfter('20260-01-01')).toBe('');
    expect(yearAfter('')).toBe('');
  });
});
