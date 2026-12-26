import { Action } from '@core/abilities';

/**
 * What each right lets a person do. A right added to the API does not compile until it has a
 * text here.
 */
export const ACTION_NAMES: Record<Action, string> = {
  'pupil.identity': 'Voir le nom, la classe et les groupes des élèves',
  'pupil.record': 'Voir la date de naissance et les coordonnées des élèves',
  'pupil.guardians': 'Voir les responsables et savoir comment les joindre',
  'person.update': 'Modifier les fiches et les responsables',
  'family_account.manage':
    'Gérer les comptes des élèves et de leurs responsables',
  'staff.manage': 'Gérer le personnel',
  'log.read': 'Lire le journal',
  'school.update': 'Changer le nom et le logo de l’établissement',
  'rights.adjust': 'Régler les droits',
  'pupil.enrol': 'Inscrire les élèves dans les classes et les groupes',
  'class.manage': 'Gérer les classes, les groupes et les enseignements',
  'structure.view': 'Voir l’année, les matières et les salles',
  'import.run': 'Importer des élèves, des professeurs et des classes',
  'structure.manage': 'Gérer l’année, les matières et les salles',
};
