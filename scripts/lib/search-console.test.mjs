import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { jwtVerify } from 'jose';

import { createClient, formatReport, parseServiceAccount } from './search-console.mjs';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = {
  type: 'service_account',
  client_email: 'robot@example.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
};

/** Answers each request from `routes` ("METHOD url" -> body) and records it. */
function fakeGoogle(routes = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url, ...init });
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'abc' });
    const answer = routes[`${method} ${url}`];
    if (answer === undefined) return Response.json({ error: { message: 'unexpected request' } }, { status: 404 });
    return answer === null ? new Response(null, { status: 204 }) : Response.json(answer);
  };
  return { calls, fetchImpl };
}

const VERIFY = 'https://www.googleapis.com/siteVerification/v1';
const PROPERTY = 'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Apuck.no';
const SITEMAP = `${PROPERTY}/sitemaps/https%3A%2F%2Fwww.puck.no%2Fsitemap-index.xml`;

test('the client signs in with a valid, short-lived service account token', async () => {
  const google = fakeGoogle();
  await createClient(account, google.fetchImpl);
  const body = google.calls[0].body;
  assert.equal(body.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const { payload } = await jwtVerify(body.get('assertion'), publicKey, {
    issuer: account.client_email,
    audience: 'https://oauth2.googleapis.com/token',
  });
  assert.match(payload.scope, /auth\/siteverification .*auth\/webmasters$/);
  assert.ok(payload.exp - payload.iat <= 3600);
});

test('setup verifies the domain, adds the property, sends the sitemap and adds the owner', async () => {
  const google = fakeGoogle({
    [`POST ${VERIFY}/webResource?verificationMethod=DNS_TXT`]: { id: 'dns%3A%2F%2Fpuck.no', owners: [account.client_email] },
    [`PUT ${VERIFY}/webResource/dns%3A%2F%2Fpuck.no`]: { owners: [account.client_email, 'owner@example.com'] },
    [`PUT ${PROPERTY}`]: null,
    [`PUT ${SITEMAP}`]: null,
  });
  const client = await createClient(account, google.fetchImpl);
  assert.deepEqual(await client.setup({ owner: 'owner@example.com' }), {
    owners: [account.client_email, 'owner@example.com'],
  });
  const calls = google.calls.slice(1);
  assert.deepEqual(calls.map((c) => c.url), [
    `${VERIFY}/webResource?verificationMethod=DNS_TXT`,
    PROPERTY,
    SITEMAP,
    `${VERIFY}/webResource/dns%3A%2F%2Fpuck.no`,
  ]);
  assert.ok(calls.every((c) => c.headers.authorization === 'Bearer abc'));
  assert.deepEqual(JSON.parse(calls[3].body).owners, [account.client_email, 'owner@example.com']);
});

test('setup stops before adding the property when the DNS record is missing', async () => {
  const google = fakeGoogle({ [`PUT ${PROPERTY}`]: null, [`PUT ${SITEMAP}`]: null });
  const client = await createClient(account, google.fetchImpl);
  await assert.rejects(client.setup(), /Verifying the domain failed \(404\): unexpected request/);
  assert.equal(google.calls.length, 2);
});

test('a report covers full days and handles a property without data', async () => {
  const google = fakeGoogle({
    [`POST ${PROPERTY}/searchAnalytics/query`]: {},
    [`GET ${PROPERTY}/sitemaps`]: {},
  });
  const client = await createClient(account, google.fetchImpl);
  const report = await client.report({ days: 28, now: new Date('2027-01-31T10:00:00Z') });
  assert.equal(report.startDate, '2027-01-03');
  assert.equal(report.endDate, '2027-01-30');
  assert.match(formatReport(report), /No search data for this period yet\.[\s\S]*None sent/);
  const row = { clicks: 3, impressions: 40, ctr: 0.075, position: 4.26 };
  assert.match(
    formatReport({ ...report, totals: row, queries: [{ ...row, keys: ['bordhockey regler'] }] }),
    /Total: 3 clicks[\s\S]*bordhockey regler: 3 clicks, 40 impressions, position 4\.3/,
  );
});

test('a missing or broken key gives an error that does not repeat the key', () => {
  assert.throws(() => parseServiceAccount(''), /is not set/);
  assert.throws(() => parseServiceAccount('{"private_key": "SECRET'), (error) => !error.message.includes('SECRET'));
  assert.throws(() => parseServiceAccount('{"type":"authorized_user"}'), /not a service account key/);
  assert.deepEqual(parseServiceAccount(JSON.stringify(account, null, 2)), account);
});
