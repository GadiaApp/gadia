import {
  Access,
  describeAccess,
  describeEvent,
  SecurityEvent,
} from './log-sentences';

const LEA = { id: 'lea', firstName: 'Léa', lastName: 'Martin' };
const ENZO = { id: 'enzo', firstName: 'Enzo', lastName: 'Rey' };
const JADE = { id: 'jade', firstName: 'Jade', lastName: 'Brun' };
const GONE = { id: 'gone', firstName: null, lastName: null };

const event = (more: object) =>
  describeEvent({
    id: '1',
    kind: 'signed_in',
    detail: null,
    person: LEA,
    actor: LEA,
    address: '10.0.0.1',
    userAgent: null,
    createdAt: '2026-12-24T10:00:00.000Z',
    ...more,
  } as SecurityEvent);
const access = (more: object) =>
  describeAccess({
    id: '1',
    action: 'pupil.record',
    person: JADE,
    lentBy: null,
    targetKind: 'pupil',
    targetPerson: LEA,
    targetGroup: null,
    targetCourse: null,
    isRefused: false,
    isChange: false,
    createdAt: '2026-12-24T10:00:00.000Z',
    ...more,
  } as Access);

describe('Sentences of the logs', () => {
  const events: [string, object][] = [
    ['Connexion de Léa Martin', {}],
    ['Connexion d’Enzo Rey', { person: ENZO, actor: null }],
    [
      'Connexion refusée à un identifiant inconnu',
      { kind: 'sign_in_failed', person: null, actor: null },
    ],
    [
      'Compte de Léa Martin désactivé, par Jade Brun',
      { kind: 'account_disabled', actor: JADE },
    ],
    [
      'Code d’activation créé pour Léa Martin, depuis le serveur',
      { kind: 'code_issued', actor: null, address: null },
    ],
    [
      'Lien de mot de passe envoyé à Léa Martin',
      { kind: 'password_link_sent', actor: null, address: null },
    ],
    [
      'Mot de passe de Léa Martin changé avec un lien',
      { kind: 'password_reset' },
    ],
    [
      'Adresse de récupération d’Enzo Rey enregistrée',
      {
        kind: 'recovery_email_changed',
        detail: 'set',
        person: ENZO,
        actor: ENZO,
      },
    ],
    [
      'Adresse de récupération de Léa Martin retirée',
      { kind: 'recovery_email_changed', detail: 'removed' },
    ],
    [
      'Mot de passe de Léa Martin accepté, sans le code de vérification ensuite',
      { kind: 'second_step_abandoned', actor: null, address: null },
    ],
    [
      'Rôle Direction donné à une personne supprimée, par Jade Brun',
      { kind: 'role_given', detail: 'management', person: GONE, actor: JADE },
    ],
    [
      'Accès d’Enzo Rey, responsable d’un élève : retiré, par Jade Brun',
      {
        kind: 'guardian_access_changed',
        detail: 'none',
        person: ENZO,
        actor: JADE,
      },
    ],
    [
      'Accès des enseignants aux responsables de leurs élèves : désactivé, par Jade Brun',
      {
        kind: 'setting_changed',
        detail: 'teacher.pupil.guardians off',
        person: null,
        actor: JADE,
      },
    ],
    [
      'Logo de l’établissement changé, par une personne supprimée',
      { kind: 'school_changed', detail: 'logo', person: null, actor: GONE },
    ],
    [
      'Enseignement donné à Enzo Rey : EPS | 2de A, 2de B, du 3 mars 2027 au 21 mars 2027, par Jade Brun',
      {
        kind: 'teaching_given',
        detail: 'EPS | 2de A, 2de B | 2027-03-03 / 2027-03-21',
        person: ENZO,
        actor: JADE,
      },
    ],
    [
      'Enseignement d’Enzo Rey modifié : EPS | 2de A, à partir du 1er mars 2027, par Jade Brun',
      {
        kind: 'teaching_changed',
        detail: 'EPS | 2de A | 2027-03-01',
        person: ENZO,
        actor: JADE,
      },
    ],
    [
      'Enseignement donné à Enzo Rey : Option | 2 | 2de | A, à partir du 1er mars 2027, par Jade Brun',
      {
        kind: 'teaching_given',
        detail: 'Option | 2 | 2de | A | 2027-03-01',
        person: ENZO,
        actor: JADE,
      },
    ],
    [
      'Enseignement donné à Enzo Rey : EPS | 2de A | 2027-99-99, par Jade Brun',
      {
        kind: 'teaching_given',
        detail: 'EPS | 2de A | 2027-99-99',
        person: ENZO,
        actor: JADE,
      },
    ],
    [
      'Enseignement de Léa Martin terminé, par Jade Brun',
      { kind: 'teaching_ended', actor: JADE },
    ],
  ];
  for (const [sentence, more] of events)
    it(sentence, () => expect(event(more)).toBe(sentence));

  const accesses: [string, object][] = [
    ['Jade Brun a consulté les coordonnées de Léa Martin', {}],
    [
      'Jade Brun, au nom d’Enzo Rey, a modifié la fiche de Léa Martin',
      { lentBy: ENZO, action: 'person.update', isChange: true },
    ],
    [
      'Jade Brun n’a pas eu le droit d’ouvrir ou de modifier le journal',
      {
        action: 'log.read',
        isRefused: true,
        targetKind: null,
        targetPerson: null,
      },
    ],
    [
      'Une personne supprimée a consulté la liste du personnel',
      {
        person: GONE,
        action: 'staff.manage',
        targetKind: 'list',
        targetPerson: null,
      },
    ],
    [
      'Jade Brun a consulté les responsables des élèves de 2de B',
      {
        action: 'pupil.guardians',
        targetKind: 'group',
        targetPerson: null,
        targetGroup: '2de B',
      },
    ],
    [
      'Jade Brun a consulté le journal d’une personne supprimée',
      { action: 'log.read', targetKind: 'log', targetPerson: GONE },
    ],
    [
      'Jade Brun a consulté les alertes de l’accueil',
      { action: 'log.read', targetKind: 'alerts', targetPerson: null },
    ],
    [
      'Jade Brun a modifié les inscriptions des élèves de 2de B',
      {
        action: 'pupil.enrol',
        isChange: true,
        targetKind: 'group',
        targetPerson: null,
        targetGroup: '2de B',
      },
    ],
    [
      'Jade Brun a modifié la classe ou le groupe 2de B',
      {
        action: 'class.manage',
        isChange: true,
        targetKind: 'group',
        targetPerson: null,
        targetGroup: '2de B',
      },
    ],
    [
      'Jade Brun a consulté l’enseignement EPS',
      {
        action: 'class.manage',
        targetKind: 'course',
        targetPerson: null,
        targetCourse: 'EPS',
      },
    ],
    [
      'Jade Brun a modifié un enseignement supprimé',
      {
        action: 'class.manage',
        isChange: true,
        targetKind: 'course',
        targetPerson: null,
      },
    ],
    [
      'Jade Brun a modifié l’année, les matières ou les salles',
      {
        action: 'structure.manage',
        isChange: true,
        targetKind: 'structure',
        targetPerson: null,
      },
    ],
  ];
  for (const [sentence, more] of accesses)
    it(sentence, () => expect(access(more)).toBe(sentence));
});
