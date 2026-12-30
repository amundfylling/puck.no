/**
 * Small Google Search Console client that signs in as a service account, so
 * setup and reports need no browser. `fetchImpl` can be replaced in tests.
 */
import { SignJWT, importPKCS8 } from 'jose';

export const DOMAIN = 'puck.no';
export const PROPERTY = `sc-domain:${DOMAIN}`;
export const SITEMAP = 'https://www.puck.no/sitemap-index.xml';
export const KEY_VARIABLE = 'GOOGLE_SERVICE_ACCOUNT_JSON';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const VERIFICATION_API = 'https://www.googleapis.com/siteVerification/v1';
const SEARCH_API = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(PROPERTY)}`;
const SCOPES = [
  'https://www.googleapis.com/auth/siteverification',
  'https://www.googleapis.com/auth/webmasters',
].join(' ');
const SITE = { type: 'INET_DOMAIN', identifier: DOMAIN };

/** Reads the key file's content. Errors never repeat any part of the key. */
export function parseServiceAccount(value) {
  if (!value?.trim()) throw new Error(`${KEY_VARIABLE} is not set`);
  let key;
  try {
    key = JSON.parse(value);
  } catch {
    throw new Error(`${KEY_VARIABLE} is not valid JSON; it must hold the whole key file`);
  }
  if (key.type !== 'service_account' || !key.client_email || !key.private_key) {
    throw new Error(`${KEY_VARIABLE} is not a service account key`);
  }
  return key;
}

async function readJson(response, what) {
  const text = await response.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    // Google answers some errors with HTML; the status code is enough then.
  }
  if (!response.ok) {
    const reason = body.error_description ?? body.error?.message ?? 'no details';
    throw new Error(`${what} failed (${response.status}): ${reason}`);
  }
  return body;
}

export async function createClient(serviceAccount, fetchImpl = fetch) {
  const key = await importPKCS8(serviceAccount.private_key, 'RS256');
  const assertion = await new SignJWT({ scope: SCOPES })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(serviceAccount.client_email)
    .setAudience(TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(key);
  const { access_token: accessToken } = await readJson(
    await fetchImpl(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    }),
    'Google sign-in',
  );

  const call = async (what, method, url, body) =>
    readJson(
      await fetchImpl(url, {
        method,
        headers: {
          authorization: `Bearer ${accessToken}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      what,
    );
  const search = (what, dates, dimensions, rowLimit) =>
    call(what, 'POST', `${SEARCH_API}/searchAnalytics/query`, { ...dates, dimensions, rowLimit })
      .then((result) => result.rows ?? []);

  return {
    /** The TXT value that proves ownership of the domain. It is not a secret. */
    async verificationRecord() {
      const { token } = await call('Getting the DNS value', 'POST', `${VERIFICATION_API}/token`, {
        site: SITE,
        verificationMethod: 'DNS_TXT',
      });
      return token;
    },

    /** Safe to run again. `owner` also gets full access, next to the service account. */
    async setup({ owner } = {}) {
      const resource = await call(
        'Verifying the domain',
        'POST',
        `${VERIFICATION_API}/webResource?verificationMethod=DNS_TXT`,
        { site: SITE },
      );
      await call('Adding the property', 'PUT', SEARCH_API);
      await call('Sending the sitemap', 'PUT', `${SEARCH_API}/sitemaps/${encodeURIComponent(SITEMAP)}`);
      const owners = resource.owners ?? [];
      if (!owner || owners.includes(owner)) return { owners };
      // resource.id is already URL-encoded by Google.
      const updated = await call('Adding the owner', 'PUT', `${VERIFICATION_API}/webResource/${resource.id}`, {
        site: SITE,
        owners: [...owners, owner],
      });
      return { owners: updated.owners ?? [] };
    },

    async report({ days = 28, limit = 20, now = new Date() } = {}) {
      const day = (offset) => new Date(now.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
      const dates = { startDate: day(days), endDate: day(1) };
      const [totals, queries, pages, sitemaps] = await Promise.all([
        search('Reading totals', dates, [], 1),
        search('Reading searches', dates, ['query'], limit),
        search('Reading pages', dates, ['page'], limit),
        call('Reading sitemaps', 'GET', `${SEARCH_API}/sitemaps`),
      ]);
      return { ...dates, totals: totals[0] ?? null, queries, pages, sitemaps: sitemaps.sitemap ?? [] };
    },
  };
}

export function formatReport({ startDate, endDate, totals, queries, pages, sitemaps }) {
  const line = (row, label) =>
    `${label}: ${row.clicks} clicks, ${row.impressions} impressions, position ${row.position.toFixed(1)}`;
  return [
    `${DOMAIN}, ${startDate} to ${endDate}`,
    totals ? line(totals, 'Total') : 'No search data for this period yet.',
    ...(queries.length ? ['', 'Searches', ...queries.map((row) => line(row, row.keys[0]))] : []),
    ...(pages.length ? ['', 'Pages', ...pages.map((row) => line(row, row.keys[0]))] : []),
    '',
    'Sitemaps',
    ...(sitemaps.length
      ? sitemaps.map((s) => `${s.path}: last read ${s.lastDownloaded ?? 'never'}, ${s.errors ?? 0} errors, ${s.warnings ?? 0} warnings`)
      : ['None sent']),
  ].join('\n');
}
