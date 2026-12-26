import { Api } from '@core/api.types';

export type Academy = Api['closures.read_official']['query']['academy'];

/**
 * Names of the academies. The Moselle has two public holidays that the rest of its academy does not have.
 */
export const ACADEMIES: Record<Academy, string> = {
  'aix-marseille': 'Aix-Marseille',
  amiens: 'Amiens',
  besancon: 'Besançon',
  bordeaux: 'Bordeaux',
  'clermont-ferrand': 'Clermont-Ferrand',
  corse: 'Corse',
  creteil: 'Créteil',
  dijon: 'Dijon',
  grenoble: 'Grenoble',
  guadeloupe: 'Guadeloupe',
  guyane: 'Guyane',
  lille: 'Lille',
  limoges: 'Limoges',
  lyon: 'Lyon',
  martinique: 'Martinique',
  mayotte: 'Mayotte',
  montpellier: 'Montpellier',
  'nancy-metz': 'Nancy-Metz, hors Moselle',
  'nancy-metz-moselle': 'Nancy-Metz, en Moselle',
  nantes: 'Nantes',
  nice: 'Nice',
  normandie: 'Normandie',
  'orleans-tours': 'Orléans-Tours',
  paris: 'Paris',
  poitiers: 'Poitiers',
  polynesie: 'Polynésie française',
  reims: 'Reims',
  rennes: 'Rennes',
  reunion: 'La Réunion',
  'saint-pierre-et-miquelon': 'Saint-Pierre-et-Miquelon',
  strasbourg: 'Strasbourg',
  toulouse: 'Toulouse',
  versailles: 'Versailles',
};

const isAcademy = (value: string): value is Academy => value in ACADEMIES;

export const findAcademy = (value: string) => (isAcademy(value) ? value : null);
