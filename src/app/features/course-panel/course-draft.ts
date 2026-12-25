import { Response } from '@core/api-client';
import { SchoolYear } from '@core/school-years';
import { Course } from '@shared/course-texts';
import { formatSpan, today } from '@shared/dates';

type Person = Course['teachers'][number]['teacher'];

/** Somebody of a course that is being written */
export interface Member {
  /** Known by the API once it is saved */
  id?: string;
  person: Person;

  /** During the whole year: the dates are not asked */
  isWhole: boolean;

  /** Has finished: it stays in the history, and nothing changes it */
  isOver: boolean;

  /** Does not work here yet, and will need another password */
  isNew: boolean;
  startsOn: string;

  /** Empty to go on until the end of the year */
  endsOn: string;
}

export type FoundTeacher = Response<'teachers.index'>[number];

export function readTeam({ teachers }: Course, year: SchoolYear): Member[] {
  return teachers.map(({ id, teacher, startsOn, endsOn }) => ({
    id,
    person: teacher,
    isWhole:
      startsOn <= year.startsOn && (endsOn === null || endsOn >= year.endsOn),
    isOver: endsOn !== null && endsOn < today(),
    isNew: false,
    startsOn,
    endsOn: endsOn ?? '',
  }));
}

export function writeTeam(team: Member[]) {
  return team
    .filter(({ isOver }) => !isOver)
    .map(({ id, person, isWhole, startsOn, endsOn }) => {
      const teacherId = person.id;
      if (!id && isWhole) return { teacherId };
      return { ...(id && { id }), teacherId, startsOn, endsOn: endsOn || null };
    });
}

export function describeRole(member: Member, team: Member[], year: SchoolYear) {
  const { isOver, isWhole, startsOn, endsOn } = member;
  if (isOver) return `A enseigné ${formatSpan(startsOn, endsOn)}`;
  const whole = team.filter((one) => one.isWhole).length;
  if (!isWhole) return whole ? 'Remplaçant' : 'Une partie de l’année';
  return whole > 1
    ? 'Professeurs ensemble, toute l’année'
    : year.state === 'upcoming'
      ? 'Titulaire, toute l’année à venir'
      : 'Titulaire, toute l’année';
}

const time = (day: string) => new Date(`${day}T12:00`).getTime();

/** Where the period of somebody stands in the year, in percent */
export function placeInYear(
  { startsOn, endsOn }: Pick<Member, 'startsOn' | 'endsOn'>,
  year: SchoolYear,
) {
  const [first, last] = [time(year.startsOn), time(year.endsOn)];
  const place = (day: string) =>
    Math.min(100, Math.max(0, ((time(day) - first) / (last - first)) * 100));
  const start = place(startsOn || year.startsOn);
  const width = place(endsOn || year.endsOn) - start;
  return { start, width: Math.max(1.5, width) };
}

const MOST_MINUTES = 3000;

/** 90 for "1,5". Null when nothing is written, and undefined when it is not a duration. */
export function readHours(text: string) {
  const typed = text.trim().replace(',', '.');
  if (!typed) return null;
  const minutes = Math.round(Number(typed) * 60);
  return minutes >= 1 && minutes <= MOST_MINUTES ? minutes : undefined;
}

export const writeHours = (minutes: number | null) =>
  minutes === null
    ? ''
    : String(Math.round((minutes / 60) * 100) / 100).replace('.', ',');
