/// <reference types="@cloudflare/workers-types" />
/**
 * POST /api/awards/nominations — public Puck Awards nominations.
 *
 * Light spam protection, no CAPTCHA: a honeypot field, a signed ticket from
 * /api/awards/status that enforces a minimum fill time, and generous per-IP
 * rate limits (a banquet hall on one wifi must still get through).
 * Stores one row per nominated category; nothing is ever read back publicly
 * except a count per category.
 */
import { BodyTooLargeError, readRequestTextLimited } from '../../lib/http';
import {
  NominationError,
  RATE_LIMITS,
  checkTicket,
  honeypotTripped,
  parseNominations,
} from '../../lib/puck-awards';
import {
  awardsSecret,
  categoryCounts,
  clientIp,
  config,
  isOpen,
  json,
  methodNotAllowed,
  notConfigured,
  takeRateLimit,
  type AwardsEnv,
} from '../../lib/puck-awards-server';

export const onRequestPost: PagesFunction<AwardsEnv> = async (context) => {
  const { DB } = context.env;
  const secret = awardsSecret(context.env);
  if (!secret) return notConfigured();

  const mediaType = (context.request.headers.get('Content-Type') ?? '').split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return json({ error: 'Forespørselen må være JSON.' }, 415);
  }
  let body: Record<string, unknown>;
  try {
    const raw = await readRequestTextLimited(context.request, 32 * 1024);
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('shape');
    body = parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof BodyTooLargeError) return json({ error: 'Forespørselen er for stor.' }, 413);
    return json({ error: 'Ugyldig forespørsel.' }, 400);
  }

  // Bots that fill the hidden field get a fake success and nothing is stored.
  if (honeypotTripped(body)) return json({ ok: true, count: 0 }, 201);

  if (!(await isOpen(DB))) return json({ error: 'Nominasjonen er stengt.' }, 409);

  const ticket = await checkTicket(secret, body.ticket);
  if (ticket === 'too-fast') {
    return json({ error: 'Det gikk litt for fort! Vent noen sekunder og send igjen.' }, 429);
  }
  if (ticket !== 'ok') {
    return json({ error: 'Skjemaet er utløpt. Last inn siden på nytt og prøv igjen.' }, 400);
  }

  let parsed;
  try {
    parsed = parseNominations(body, config);
  } catch (error) {
    if (error instanceof NominationError) return json({ error: error.message }, error.status);
    throw error;
  }

  const ip = clientIp(context.request);
  for (const limit of RATE_LIMITS) {
    if (!(await takeRateLimit(DB, secret, ip, limit))) {
      return json(
        { error: 'Veldig mange nominasjoner fra dette nettverket akkurat nå. Vent et par minutter og prøv igjen.' },
        429,
        { 'Retry-After': String(limit.windowSeconds) },
      );
    }
  }

  try {
    const submissionId = crypto.randomUUID();
    const insert = DB.prepare(
      `INSERT INTO award_nominations (award_year, category, nominee, reason, nominator, submission_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    await DB.batch(parsed.nominations.map((n) =>
      insert.bind(config.year, n.category, n.nominee, n.reason, parsed.nominator, submissionId),
    ));
    return json({ ok: true, count: parsed.nominations.length, counts: await categoryCounts(DB) }, 201);
  } catch (error) {
    console.error(JSON.stringify({
      event: 'award_nomination_error',
      kind: error instanceof Error ? error.name : 'Error',
    }));
    return json({ error: 'Noe gikk galt. Prøv igjen senere.' }, 500);
  }
};

export const onRequest = methodNotAllowed;
