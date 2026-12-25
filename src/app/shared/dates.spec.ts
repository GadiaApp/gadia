import { formatDay, formatMoment, yearAfter } from './dates';

describe('Dates', () => {
  it('writes the first day of a month as in French', () => {
    expect(formatDay('2026-09-01')).toBe('1er septembre 2026');
    expect(formatDay('2026-09-11')).toBe('11 septembre 2026');
    expect(formatDay('2026-09-21')).toBe('21 septembre 2026');
    expect(formatMoment('2026-09-01T10:00:00')).toContain('1er septembre');
  });

  it('counts a year as the API does', () => {
    expect(yearAfter('2026-12-24')).toBe('2027-12-24');
    expect(yearAfter('2028-02-29')).toBe('2029-02-28');
    expect(yearAfter('20260-01-01')).toBe('');
    expect(yearAfter('')).toBe('');
  });
});
