import { describeDevice } from './device-name';

describe('describeDevice', () => {
  const WEBKIT = 'AppleWebKit/537.36 (KHTML, like Gecko)';
  const names: [string | null, string][] = [
    [
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${WEBKIT} Chrome/140.0 Safari/537.36 Edg/140.0`,
      'Edge sur Windows',
    ],
    [
      `Mozilla/5.0 (Linux; Android 15) ${WEBKIT} Chrome/140.0 Mobile Safari/537.36`,
      'Chrome sur Android',
    ],
    [
      `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${WEBKIT} Version/18.0 Safari/604.1`,
      'Safari sur iPhone',
    ],
    [
      'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
      'Firefox sur Linux',
    ],
    ['curl/8.7.1', 'Appareil inconnu'],
    [null, 'Appareil inconnu'],
  ];
  for (const [userAgent, name] of names)
    it(`finds ${name} in ${userAgent}`, () =>
      expect(describeDevice(userAgent)).toBe(name));
});
