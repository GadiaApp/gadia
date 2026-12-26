import { Response } from '@core/api-client';
import { counted, plain } from '@shared/texts';

export type Subject = Response<'subjects.index'>[number];
export type SubjectTeacher = Response<'subject_teachers.index'>[number];

/** Names of the colours of the design system, in the order of their numbers */
export const COLOURS = [
  'Violet',
  'Rose',
  'Vert d’eau',
  'Bleu',
  'Orange',
  'Prune',
  'Ocre',
  'Vert',
  'Sapin',
  'Magenta',
  'Bleu nuit',
  'Bronze',
  'Indigo',
  'Gris',
].map((name, index) => ({ name, number: index + 1 }));

export const colourName = (colour: number) =>
  COLOURS.find(({ number }) => number === colour)?.name ?? '';

/** The colour that the fewest subjects have, to tell a new one apart */
export function freeColour(subjects: Subject[]) {
  const uses = COLOURS.map(
    ({ number }) => subjects.filter(({ colour }) => colour === number).length,
  );
  return uses.indexOf(Math.min(...uses)) + 1;
}

/** Finds the other subject that already has this name */
export const findTwin = (subjects: Subject[], name: string, id?: string) =>
  subjects.find(
    (one) => one.id !== id && plain(one.name.trim()) === plain(name.trim()),
  );

/** "Claire Martin", "Claire Martin, Enzo Rey", then "Claire Martin et 2 autres" */
export const shorten = (names: string[]) =>
  names.length > 2
    ? `${names[0]} et ${counted(names.length - 1, 'autre')}`
    : names.join(', ');
