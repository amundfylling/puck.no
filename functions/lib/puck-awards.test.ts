import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MIN_FILL_MS,
  NominationError,
  checkSession,
  checkTicket,
  createSession,
  createTicket,
  hashIp,
  honeypotTripped,
  nominationsOpen,
  nomineeKey,
  parseNominations,
  readCookie,
  safeEqual,
  type AwardsConfig,
} from './puck-awards.ts';

const config: AwardsConfig = {
  year: 2027,
  open: true,
  nominationsClose: '2027-04-02',
  categories: [
    { id: 'sportspucken', name: 'Sportspucken' },
    { id: 'hjemaspucken', name: 'Hjemåspucken' },
  ],
};

test('nominations close after the last Norwegian calendar date', () => {
  assert.equal(nominationsOpen(config, new Date('2027-04-02T21:59:00Z')), true);
  assert.equal(nominationsOpen(config, new Date('2027-04-02T22:01:00Z')), false);
  assert.equal(nominationsOpen({ ...config, open: false }, new Date('2026-10-14T12:00:00Z')), false);
});

test('the admin switch overrides the config default but never the deadline', () => {
  const before = new Date('2027-01-10T12:00:00Z');
  assert.equal(nominationsOpen(config, before, false), false);
  assert.equal(nominationsOpen({ ...config, open: false }, before, true), true);
  assert.equal(nominationsOpen(config, new Date('2027-04-03T08:00:00Z'), true), false);
});

test('empty categories are skipped and text is normalised', () => {
  const parsed = parseNominations({
    nominations: {
      sportspucken: { nominee: '  Ola\tNordmann ', reason: 'Vant alt.\r\n\r\n\r\n\r\nIgjen.' },
      hjemaspucken: { nominee: '', reason: '' },
    },
    nominator: '   ',
  }, config);
  assert.deepEqual(parsed, {
    nominations: [{ category: 'sportspucken', nominee: 'Ola Nordmann', reason: 'Vant alt.\n\nIgjen.' }],
    nominator: null,
  });
});

test('rejects unknown categories, empty submissions and reasons without a nominee', () => {
  assert.throws(() => parseNominations({ nominations: { tullepucken: { nominee: 'X' } } }, config), NominationError);
  assert.throws(() => parseNominations({ nominations: { sportspucken: { nominee: ' ' } } }, config), /minst én/);
  assert.throws(() => parseNominations({ nominations: { sportspucken: { reason: 'Fordi' } } }, config), /hvem du nominerer/);
  assert.throws(() => parseNominations({ nominations: [] }, config), NominationError);
  assert.throws(
    () => parseNominations({ nominations: { sportspucken: { nominee: 'x'.repeat(121) } } }, config),
    /maks 120/,
  );
});

const SECRET = 'test-password-123';

test('form tickets enforce a minimum fill time and reject tampering', async () => {
  const issued = 1_800_000_000_000;
  const ticket = await createTicket(SECRET, issued);
  assert.equal(await checkTicket(SECRET, ticket, issued + 1000), 'too-fast');
  assert.equal(await checkTicket(SECRET, ticket, issued + MIN_FILL_MS + 1), 'ok');
  assert.equal(await checkTicket(SECRET, ticket, issued + 25 * 60 * 60 * 1000), 'expired');
  const [ts, sig] = ticket.split('.');
  assert.equal(await checkTicket(SECRET, `${Number(ts) - 60_000}.${sig}`, issued + 10_000), 'invalid');
  assert.equal(await checkTicket('another-password', ticket, issued + 10_000), 'invalid');
  assert.equal(await checkTicket(SECRET, undefined), 'invalid');
  assert.equal(await checkTicket(SECRET, 'garbage'), 'invalid');
});

test('sessions expire and are tied to the password', async () => {
  const now = 1_800_000_000_000;
  const token = await createSession(SECRET, now);
  assert.equal(await checkSession(SECRET, token, now + 60_000), true);
  assert.equal(await checkSession(SECRET, token, now + 13 * 60 * 60 * 1000), false);
  assert.equal(await checkSession('changed-password', token, now + 60_000), false);
  const [exp, sig] = token.split('.');
  assert.equal(await checkSession(SECRET, `${Number(exp) + 86_400}.${sig}`, now), false);
  assert.equal(await checkSession(SECRET, null, now), false);
});

test('honeypot, cookies, constant-time compare and IP hashing', async () => {
  assert.equal(honeypotTripped({}), false);
  assert.equal(honeypotTripped({ website: '' }), false);
  assert.equal(honeypotTripped({ website: 'http://spam.example' }), true);
  assert.equal(readCookie('a=1; puck_awards_admin=x.y; b=2', 'puck_awards_admin'), 'x.y');
  assert.equal(readCookie(null, 'puck_awards_admin'), null);
  assert.equal(await safeEqual('hunter22', 'hunter22'), true);
  assert.equal(await safeEqual('hunter22', 'hunter23'), false);
  const hashed = await hashIp(SECRET, '203.0.113.7');
  assert.match(hashed, /^[0-9a-f]{32}$/);
  assert.equal(hashed.includes('203'), false);
});

test('nominee spellings are grouped case- and space-insensitively', () => {
  assert.equal(nomineeKey('  Magnus   Klippen '), nomineeKey('magnus klippen'));
  assert.equal(nomineeKey('ØYVIND HANSEN!'), nomineeKey('øyvind hansen'));
  assert.notEqual(nomineeKey('Vegard Klippen'), nomineeKey('Vegard Klippet'));
});
