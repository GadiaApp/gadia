import { Response } from '@core/api-client';

import { Course } from './course-texts';

export type Level = Response<'levels.index'>[number];

/** The level of each class and group of a year */
export type LevelOf = ReadonlyMap<string, string | undefined>;

/** How long a subject lasts each week in the classes and groups of one level */
export interface LevelDuration {
  level: Level;
  count: number;

  /** Null when it is not set, or when the classes differ */
  minutes: number | null;
  isMixed: boolean;
}

export const mapLevels = ({ groups }: Response<'groups.overview'>): LevelOf =>
  new Map(groups.map((group) => [group.id, group.level?.id]));

/** Leaves out the levels without a course, and the courses that gather several levels */
export const durationsOf = (
  courses: Course[],
  levels: Level[],
  levelOf: LevelOf,
): LevelDuration[] =>
  levels.flatMap((level) => {
    const durations = courses
      .filter(
        ({ groups }) =>
          groups.length > 0 &&
          groups.every(({ id }) => levelOf.get(id) === level.id),
      )
      .map(({ weeklyMinutes }) => weeklyMinutes);
    if (!durations.length) return [];
    const isMixed = new Set(durations).size > 1;
    const minutes = isMixed ? null : durations[0];
    return [{ level, count: durations.length, minutes, isMixed }];
  });
