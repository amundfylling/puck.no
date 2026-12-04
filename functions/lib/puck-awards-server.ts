/// <reference types="@cloudflare/workers-types" />
/**
 * Puck Awards: D1 access and shared response helpers for /api/awards/*.
 * Pure logic (validation, tokens, limits) lives in puck-awards.ts.
 */
import awardsConfig from '../../src/data/puck-awards.json';
import {
  SESSION_COOKIE,
  checkSession,
  hashIp,
  nominationsOpen,
  readCookie,
  type AwardsConfig,
} from './puck-awards.ts';

export interface AwardsEnv extends CloudflareEnv {
  DB: D1Database;
  /** Password for /puck-awards/resultater/. Also keys the form tickets,
   * sessions and IP hashes, so the public form needs it too. */
  AWARDS_ADMIN_PASSWORD?: string;
}

export const config = awardsConfig as AwardsConfig;

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...headers,
    },
  });
}

export const methodNotAllowed: PagesFunction<AwardsEnv> = async () =>
  json({ error: 'Metoden er ikke tillatt.' }, 405);

/** The configured secret, or null (endpoints then fail closed with 503). */
export function awardsSecret(env: AwardsEnv): string | null {
  const secret = env.AWARDS_ADMIN_PASSWORD?.trim();
  return secret && secret.length >= 8 ? secret : null;
}

export function notConfigured(): Response {
  console.error(JSON.stringify({ event: 'configuration_error', component: 'puck_awards' }));
  return json({ error: 'Puck Awards er ikke ferdig satt opp. Kontakt amund.fylling@puck.no.' }, 503);
}

export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? 'unknown';
}

/** Admin switch for the year: true/false, or null if never set. */
export async function readSwitch(db: D1Database, year = config.year): Promise<boolean | null> {
  const row = await db
    .prepare('SELECT open FROM award_settings WHERE award_year = ?')
    .bind(year)
    .first<{ open: number }>();
  return row ? row.open === 1 : null;
}

export async function writeSwitch(db: D1Database, open: boolean, year = config.year): Promise<void> {
  await db
    .prepare(
      `INSERT INTO award_settings (award_year, open, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(award_year) DO UPDATE SET open = excluded.open, updated_at = excluded.updated_at`,
    )
    .bind(year, open ? 1 : 0)
    .run();
}

export async function isOpen(db: D1Database, now = new Date()): Promise<boolean> {
  return nominationsOpen(config, now, await readSwitch(db));
}

/** Nomination count per category id (every configured category present). */
export async function categoryCounts(db: D1Database, year = config.year): Promise<Record<string, number>> {
  const { results } = await db
    .prepare('SELECT category, COUNT(*) AS n FROM award_nominations WHERE award_year = ? GROUP BY category')
    .bind(year)
    .all<{ category: string; n: number }>();
  const counts: Record<string, number> = Object.fromEntries(config.categories.map((c) => [c.id, 0]));
  for (const row of results) if (row.category in counts) counts[row.category] = Number(row.n);
  return counts;
}

function windowStart(windowSeconds: number, now: number): number {
  return Math.floor(now / 1000 / windowSeconds) * windowSeconds;
}

interface Limit {
  kind: string;
  windowSeconds: number;
  max: number;
}

/** Count one hit; returns false once the window's limit is exceeded. */
export async function takeRateLimit(
  db: D1Database,
  secret: string,
  ip: string,
  limit: Limit,
  now = Date.now(),
): Promise<boolean> {
  const bucket = `${limit.kind}:${await hashIp(secret, ip)}`;
  const row = await db
    .prepare(
      `INSERT INTO award_rate_limits (bucket, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(bucket, window_start) DO UPDATE SET count = count + 1
       RETURNING count`,
    )
    .bind(bucket, windowStart(limit.windowSeconds, now))
    .first<{ count: number }>();
  // Prune stale windows now and then (cheap, indexed on window_start).
  if (Math.random() < 0.05) {
    await db
      .prepare('DELETE FROM award_rate_limits WHERE window_start < ?')
      .bind(Math.floor(now / 1000) - 2 * 24 * 60 * 60)
      .run();
  }
  return (row?.count ?? 0) <= limit.max;
}

/** Current hits in the window without counting a new one. */
export async function peekRateLimit(
  db: D1Database,
  secret: string,
  ip: string,
  limit: Limit,
  now = Date.now(),
): Promise<boolean> {
  const bucket = `${limit.kind}:${await hashIp(secret, ip)}`;
  const row = await db
    .prepare('SELECT count FROM award_rate_limits WHERE bucket = ? AND window_start = ?')
    .bind(bucket, windowStart(limit.windowSeconds, now))
    .first<{ count: number }>();
  return (row?.count ?? 0) < limit.max;
}

/** Null when the request carries a valid results-page session, else a 401. */
export async function requireSession(context: EventContext<AwardsEnv, string, unknown>): Promise<Response | null> {
  const secret = awardsSecret(context.env);
  if (!secret) return notConfigured();
  const token = readCookie(context.request.headers.get('Cookie'), SESSION_COOKIE);
  if (!(await checkSession(secret, token))) return json({ error: 'Logg inn for å se resultatene.' }, 401);
  return null;
}

/** Same-origin check for state-changing admin requests (the cookie is
 * SameSite=Strict too; this is defence in depth). */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) return request.headers.get('Sec-Fetch-Site') !== 'cross-site';
  return origin === new URL(request.url).origin;
}

export interface NominationRow {
  id: number;
  category: string;
  nominee: string;
  reason: string | null;
  nominator: string | null;
  submission_id: string;
  created_at: string;
}

export async function allNominations(db: D1Database, year = config.year): Promise<NominationRow[]> {
  const { results } = await db
    .prepare(
      `SELECT id, category, nominee, reason, nominator, submission_id, created_at
       FROM award_nominations WHERE award_year = ? ORDER BY id ASC`,
    )
    .bind(year)
    .all<NominationRow>();
  return results;
}
