/// <reference types="@cloudflare/workers-types" />
/**
 * GET /api/awards/status — public state of the nomination form:
 * open/closed, a nomination COUNT per category (never names), and a signed
 * ticket the form sends back so the server can enforce a minimum fill time.
 */
import { createTicket } from '../../lib/puck-awards';
import {
  awardsSecret,
  categoryCounts,
  config,
  isOpen,
  json,
  methodNotAllowed,
  notConfigured,
  type AwardsEnv,
} from '../../lib/puck-awards-server';

export const onRequestGet: PagesFunction<AwardsEnv> = async (context) => {
  const secret = awardsSecret(context.env);
  if (!secret) return notConfigured();
  const [open, counts] = await Promise.all([isOpen(context.env.DB), categoryCounts(context.env.DB)]);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return json({
    year: config.year,
    open,
    closes: config.nominationsClose,
    counts,
    total,
    ticket: open ? await createTicket(secret) : null,
  });
};

export const onRequest = methodNotAllowed;
