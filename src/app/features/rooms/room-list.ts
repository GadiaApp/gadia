import { Response } from '@core/api-client';
import { plain } from '@shared/texts';

export type Room = Response<'rooms.index'>[number];
export type Site = Response<'sites.index'>[number];
export type RoomType = Response<'room_types.index'>[number];

/** What the page knows about the rooms of the school */
export interface RoomPlan {
  rooms: Room[];
  sites: Site[];
  types: RoomType[];
}

export const LONGEST_SERIES = 100;

/** Names of the types of a room, in the order of the school */
export const nameTypes = (types: RoomType[], ids: string[]) =>
  types
    .filter(({ id }) => ids.includes(id))
    .map(({ name }) => name)
    .join(', ');

const isSame = (a: string, b: string) => plain(a.trim()) === plain(b.trim());

/** Finds the room that already has this name on the same site */
export const findTwin = (
  rooms: Room[],
  { id, name, siteId }: { id?: string; name: string; siteId: string },
) =>
  rooms.find(
    (room) =>
      room.id !== id && room.siteId === siteId && isSame(room.name, name),
  );

export interface Series {
  names: string[];

  /** Why there is no name, in a sentence */
  problem: string;
}

/**
 * Names from "B201" to "B210". The zeros at the start stay: "A001" is followed by "A002".
 */
export function nameSeries(from: string, until: string): Series {
  const [first, last] = [from, until].map((text) =>
    /^(.*?)(\d{1,9})$/.exec(text.trim()),
  );
  const refuse = (problem: string) => ({ names: [], problem });
  const count =
    first && last && first[1] === last[1]
      ? Number(last[2]) - Number(first[2]) + 1
      : 0;
  if (!first || count < 1)
    return refuse('Écrivez deux noms qui se suivent, comme B201 et B210.');
  if (count > LONGEST_SERIES)
    return refuse(
      `Une série compte ${LONGEST_SERIES} salles au plus. Celle-ci en ferait ${count}.`,
    );
  const [, start, digits] = first;
  const names = Array.from(
    { length: count },
    (_, index) =>
      start + String(Number(digits) + index).padStart(digits.length, '0'),
  );
  return { names, problem: '' };
}

/** Reads a number of places. An empty field is a capacity to fill later. */
export function readCapacity(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 5);
  return digits ? Number(digits) : null;
}
