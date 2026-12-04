/// <reference types="@cloudflare/workers-types" />
/**
 * GET /api/awards/admin/results — everything the results page needs:
 * the open/closed state, every nomination, and a per-category tally that
 * groups spellings of the same nominee. Password session required.
 */
import { beforeDeadline, nomineeKey } from '../../../lib/puck-awards';
import {
  allNominations,
  config,
  json,
  methodNotAllowed,
  readSwitch,
  requireSession,
  type AwardsEnv,
} from '../../../lib/puck-awards-server';

export const onRequestGet: PagesFunction<AwardsEnv> = async (context) => {
  const denied = await requireSession(context);
  if (denied) return denied;

  const [rows, switchOpen] = await Promise.all([allNominations(context.env.DB), readSwitch(context.env.DB)]);
  const switchValue = switchOpen ?? config.open;
  const deadlineOk = beforeDeadline(config);

  const categories = config.categories.map((category) => {
    const mine = rows.filter((r) => r.category === category.id);
    const groups = new Map<string, { name: string; count: number; spellings: Map<string, number> }>();
    for (const row of mine) {
      const key = nomineeKey(row.nominee);
      const group = groups.get(key) ?? { name: row.nominee, count: 0, spellings: new Map() };
      group.count += 1;
      group.spellings.set(row.nominee, (group.spellings.get(row.nominee) ?? 0) + 1);
      groups.set(key, group);
    }
    const tally = [...groups.values()]
      .map((g) => {
        // Show the most common spelling.
        const [name] = [...g.spellings.entries()].sort((a, b) => b[1] - a[1])[0];
        return { name, count: g.count, spellings: [...g.spellings.keys()] };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'nb'));
    return {
      id: category.id,
      name: category.name,
      total: mine.length,
      tally,
      nominations: mine.map((r) => ({
        id: r.id,
        nominee: r.nominee,
        reason: r.reason,
        nominator: r.nominator,
        createdAt: r.created_at,
      })),
    };
  });

  return json({
    year: config.year,
    closes: config.nominationsClose,
    switchOpen: switchValue,
    deadlinePassed: !deadlineOk,
    open: switchValue && deadlineOk,
    total: rows.length,
    submissions: new Set(rows.map((r) => r.submission_id)).size,
    categories,
  });
};

export const onRequest = methodNotAllowed;
