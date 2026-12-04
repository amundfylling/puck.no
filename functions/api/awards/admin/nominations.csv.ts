/// <reference types="@cloudflare/workers-types" />
/**
 * GET /api/awards/admin/nominations.csv — every nomination for the current
 * award year as CSV (UTF-8 with BOM so Excel shows æøå). Password session required.
 */
import { csvField } from '../../../lib/csv';
import { allNominations, config, methodNotAllowed, requireSession, type AwardsEnv } from '../../../lib/puck-awards-server';

export const onRequestGet: PagesFunction<AwardsEnv> = async (context) => {
  const denied = await requireSession(context);
  if (denied) return denied;
  const names = new Map(config.categories.map((c) => [c.id, c.name]));
  const order = new Map(config.categories.map((c, i) => [c.id, i]));
  const rows = (await allNominations(context.env.DB)).sort(
    (a, b) => (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99) || a.id - b.id,
  );
  const header = 'id,kategori,nominert,begrunnelse,nominert_av,innsending,tidspunkt_utc';
  const lines = rows.map((r) => [
    r.id,
    csvField(names.get(r.category) ?? r.category),
    csvField(r.nominee),
    csvField(r.reason),
    csvField(r.nominator),
    csvField(r.submission_id),
    csvField(r.created_at),
  ].join(','));
  const csv = '﻿' + [header, ...lines].join('\r\n') + '\r\n';
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="puck-awards-${config.year}-nominasjoner.csv"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
};

export const onRequest = methodNotAllowed;
