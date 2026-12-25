import {
  describeFunction,
  describeLinks,
  describeType,
  ListedPerson,
} from './person-texts';

const person = (more: object) =>
  ({
    roles: [],
    classes: [],
    functions: [],
    subjects: [],
    guardians: 0,
    children: 0,
    ...more,
  }) as unknown as ListedPerson;

describe('Texts about a person', () => {
  it('names the type once, whatever the number of roles', () => {
    expect(describeType(person({ roles: ['pupil'] }))).toBe('Élève');
    const roles = ['guardian', 'teacher', 'management'];
    expect(describeType(person({ roles }))).toBe('Personnel, responsable');
    expect(describeType(person({}))).toBe('Aucun');
  });

  it('gives the class, the role with its levels and the subjects', () => {
    expect(describeFunction(person({ classes: ['2de B'] }))).toBe('2de B');
    const functions = [
      { role: 'school_life', levels: ['Seconde', 'Première'] },
      { role: 'admin', levels: [] },
    ];
    expect(describeFunction(person({ functions, subjects: ['Latin'] }))).toBe(
      'Vie scolaire (Seconde, Première), Administrateur, Latin',
    );
    expect(describeFunction(person({}))).toBe('');
  });

  it('counts the links, and stays silent without any or without the right', () => {
    expect(describeLinks(person({ guardians: 2 }))).toBe('2 responsables');
    expect(describeLinks(person({ guardians: 1, children: 3 }))).toBe(
      '1 responsable, 3 enfants',
    );
    expect(describeLinks(person({}))).toBe('');
    expect(describeLinks(person({ guardians: null, children: null }))).toBe('');
  });
});
