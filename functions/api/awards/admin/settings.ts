/// <reference types="@cloudflare/workers-types" />
/**
 * POST /api/awards/admin/settings { open: boolean } — the open/close switch.
 * Takes effect immediately (the public page reads it from /api/awards/status).
 */
import { BodyTooLargeError, readRequestTextLimited } from '../../../lib/http';
import { json, methodNotAllowed, requireSession, sameOrigin, writeSwitch, type AwardsEnv } from '../../../lib/puck-awards-server';

export const onRequestPost: PagesFunction<AwardsEnv> = async (context) => {
  const denied = await requireSession(context);
  if (denied) return denied;
  if (!sameOrigin(context.request)) return json({ error: 'Ikke tilgang.' }, 403);
  let open: unknown;
  try {
    open = (JSON.parse(await readRequestTextLimited(context.request, 1024)) as { open?: unknown }).open;
  } catch (error) {
    if (error instanceof BodyTooLargeError) return json({ error: 'Forespørselen er for stor.' }, 413);
    return json({ error: 'Ugyldig forespørsel.' }, 400);
  }
  if (typeof open !== 'boolean') return json({ error: 'Ugyldig verdi.' }, 400);
  await writeSwitch(context.env.DB, open);
  return json({ ok: true, switchOpen: open });
};

export const onRequest = methodNotAllowed;
