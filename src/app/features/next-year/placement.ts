import { Response } from '@core/api-client';

export type Placement = Response<'enrolments.placements'>[number];
export type Target = Response<'groups.overview'>['groups'][number];

const french = new Intl.Collator('fr', { numeric: true });

/** Stands for the pupils who were not here before */
export const ARRIVING = 'nouveaux';

/** A present class, with where its pupils go */
export interface FormerClass {
  id: string;
  name: string;
  levelId: string | null;
  pupils: Placement[];
  toPlace: number;
}

/**
 * Sorts the pupils by present class, in the order of the levels. Those who arrive come last.
 */
export function gatherClasses(
  placements: Placement[],
  levelIds: string[],
): FormerClass[] {
  const classes = new Map<string, FormerClass>();
  for (const pupil of placements) {
    const { id, name, levelId } = pupil.formerClass ?? {
      id: ARRIVING,
      name: 'Nouveaux élèves',
      levelId: null,
    };
    const known = classes.get(id) ?? {
      id,
      name,
      levelId,
      pupils: [],
      toPlace: 0,
    };
    known.pupils.push(pupil);
    if (!pupil.nextClass) known.toPlace++;
    classes.set(id, known);
  }
  const rank = ({ id, levelId }: FormerClass) => {
    if (id === ARRIVING) return Infinity;
    const index = levelIds.indexOf(levelId ?? '');
    return index < 0 ? levelIds.length : index;
  };
  return [...classes.values()].sort((a, b) =>
    rank(a) === rank(b) ? french.compare(a.name, b.name) : rank(a) - rank(b),
  );
}

/** A class with this many more pupils than the largest of the others is worth a word */
const CROWDED_BY = 4;

/**
 * Compares a class with the others of its level, once some pupils have joined it.
 */
export function compareClass(
  target: Target,
  classes: Target[],
  arriving: number,
) {
  const after = target.pupils + arriving;
  const others = classes
    .filter(
      ({ id, level }) => id !== target.id && level?.id === target.level?.id,
    )
    .map(({ pupils }) => pupils);
  if (!others.some((count) => count > 0))
    return { after, others: '', isCrowded: false };
  const [least, most] = [Math.min(...others), Math.max(...others)];
  const count = least === most ? least : `entre ${least} et ${most}`;
  const level = target.level ? ` de ${target.level.name}` : '';
  return {
    after,
    others: `Les autres classes${level} en ont ${count}.`,
    isCrowded: after - most >= CROWDED_BY,
  };
}
