import {
  describeDays,
  findProblems,
  hasGapBefore,
  placeDays,
  placeMonths,
  proposePlan,
  sortPlans,
  summarize,
} from './calendar';

const YEAR = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
const term = (name: string, startsOn: string, endsOn: string) => ({
  name,
  startsOn,
  endsOn,
});

describe('School calendar', () => {
  it('proposes terms that the API accepts', () => {
    for (const model of ['trimesters', 'semesters'] as const) {
      const { terms } = proposePlan(model, YEAR, []);
      expect(findProblems(terms, YEAR)).toEqual([]);
      expect(terms.some((_, index) => hasGapBefore(terms, index))).toBeFalse();
      expect(terms[0].startsOn).toBe(YEAR.startsOn);
      expect(terms.at(-1)?.endsOn).toBe('2027-06-30');
    }
  });

  it('names the days that two terms share', () => {
    const terms = [
      term('1er trimestre', '2026-09-01', '2026-11-27'),
      term('2e trimestre', '2026-11-23', '2027-03-05'),
    ];
    const problems = findProblems(terms, YEAR);
    expect(problems.map(({ index, text }) => [index, text])).toEqual([
      [1, 'Commence avant la fin du 1er trimestre, le 27 novembre.'],
    ]);
    expect(summarize(problems)).toBe(
      'Deux périodes se chevauchent du 23 novembre au 27 novembre.',
    );
  });

  it('finds the dates that are missing, reversed or out of the year', () => {
    const textOf = (startsOn: string, endsOn: string) =>
      summarize(findProblems([term('1', startsOn, endsOn)], YEAR));
    expect(textOf('', '2026-11-27')).toBe('Donnez les deux dates.');
    expect(textOf('2026-11-27', '2026-11-26')).toBe(
      'La fin est avant le début.',
    );
    expect(textOf('2026-08-31', '2026-11-26')).toContain('en dehors');
    expect(textOf('2026-09-01', '2027-08-31')).toBe('');
  });

  it('tells a long gap from a weekend', () => {
    const terms = (startsOn: string) => [
      term('1', '2026-09-01', '2026-11-27'),
      term('2', startsOn, '2027-03-05'),
    ];
    expect(hasGapBefore(terms('2026-11-30'), 1)).toBeFalse();
    expect(hasGapBefore(terms('2026-12-07'), 1)).toBeTrue();
    expect(hasGapBefore(terms('2026-12-07'), 0)).toBeFalse();
  });

  it('shows the plan of the first level first', () => {
    const plan = (id: string, levelIds: string[]) => ({
      id,
      name: id,
      version: 1,
      levelIds,
      terms: [],
    });
    const levels = [
      { id: 'l1', name: 'Seconde' },
      { id: 'l2', name: 'Terminale' },
    ];
    const plans = [plan('none', []), plan('two', ['l2']), plan('one', ['l1'])];
    expect(sortPlans(plans, levels).map(({ id }) => id)).toEqual([
      'one',
      'two',
      'none',
    ]);
  });

  it('places days on the width of the year', () => {
    expect(placeDays(YEAR, YEAR)).toEqual({ left: 0, width: 100 });
    const day = { startsOn: '2026-11-11', endsOn: '2026-11-11' };
    expect(placeDays(day, YEAR).left).toBeCloseTo((71 / 365) * 100);
    expect(placeDays(day, YEAR).width).toBe(0.6);
    const months = placeMonths(YEAR);
    expect(months.length).toBe(12);
    expect(months[0]).toEqual({ name: 'sept.', left: 0 });
    expect(describeDays(day)).toBe('Le 11 novembre');
  });
});
