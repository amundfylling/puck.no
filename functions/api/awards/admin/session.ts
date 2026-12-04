/// <reference types="@cloudflare/workers-types" />
/**
 * /api/awards/admin/session — password login for the Puck Awards results page.
 *   GET    → { loggedIn }
 *   POST   { password } → sets an HttpOnly, SameSite=Strict session cookie
 *   DELETE → logs out
 * Failed attempts are rate limited per IP.
 */
import { BodyTooLargeError, readRequestTextLimited } from '../../../lib/http';
import {
  LOGIN_LIMIT,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  checkSession,
  createSession,
  readCookie,
  safeEqual,
} from '../../../lib/puck-awards';
import {
  awardsSecret,
  clientIp,
  json,
  methodNotAllowed,
  notConfigured,
  peekRateLimit,
  sameOrigin,
  takeRateLimit,
  type AwardsEnv,
} from '../../../lib/puck-awards-server';

const COOKIE_PATH = '/api/awards/admin';

function cookie(value: string, maxAge: number): string {
  return `${SESSION_COOKIE}=${value}; Path=${COOKIE_PATH}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

export const onRequestGet: PagesFunction<AwardsEnv> = async (context) => {
  const secret = awardsSecret(context.env);
  if (!secret) return notConfigured();
  const token = readCookie(context.request.headers.get('Cookie'), SESSION_COOKIE);
  return json({ loggedIn: await checkSession(secret, token) });
};

export const onRequestPost: PagesFunction<AwardsEnv> = async (context) => {
  const secret = awardsSecret(context.env);
  if (!secret) return notConfigured();
  if (!sameOrigin(context.request)) return json({ error: 'Ikke tilgang.' }, 403);

  const ip = clientIp(context.request);
  if (!(await peekRateLimit(context.env.DB, secret, ip, LOGIN_LIMIT))) {
    return json({ error: 'For mange forsøk. Vent et kvarter og prøv igjen.' }, 429);
  }

  let password: unknown;
  try {
    const raw = await readRequestTextLimited(context.request, 4 * 1024);
    password = (JSON.parse(raw) as { password?: unknown }).password;
  } catch (error) {
    if (error instanceof BodyTooLargeError) return json({ error: 'Forespørselen er for stor.' }, 413);
    return json({ error: 'Ugyldig forespørsel.' }, 400);
  }

  if (typeof password !== 'string' || !(await safeEqual(password, secret))) {
    await takeRateLimit(context.env.DB, secret, ip, LOGIN_LIMIT);
    return json({ error: 'Feil passord.' }, 401);
  }
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(await createSession(secret), SESSION_TTL_SECONDS) });
};

export const onRequestDelete: PagesFunction<AwardsEnv> = async (context) => {
  if (!sameOrigin(context.request)) return json({ error: 'Ikke tilgang.' }, 403);
  return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
};

export const onRequest = methodNotAllowed;
