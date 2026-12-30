#!/usr/bin/env node
/**
 * Sets up Google Search Console for puck.no and reads search data.
 *
 *   npm run search-console -- record              print the DNS TXT value
 *   npm run search-console -- setup --owner <e-mail>
 *                                                 verify, add property, send sitemap
 *   npm run search-console -- report --days 28    print searches, pages, sitemaps
 *
 * Needs GOOGLE_SERVICE_ACCOUNT_JSON, see LAUNCH.md B4. The repository is
 * public, so never commit the key or a report.
 */
import { parseArgs } from 'node:util';
import { KEY_VARIABLE, createClient, formatReport, parseServiceAccount } from './lib/search-console.mjs';

const USAGE = 'Usage: npm run search-console -- record | setup [--owner <e-mail>] | report [--days <1-480>]';

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { owner: { type: 'string' }, days: { type: 'string', default: '28' } },
  });
  const [command] = positionals;
  const days = Number(values.days);
  if (!['record', 'setup', 'report'].includes(command) || !Number.isInteger(days) || days < 1 || days > 480) {
    throw new Error(USAGE);
  }
  const client = await createClient(parseServiceAccount(process.env[KEY_VARIABLE]));
  if (command === 'record') {
    console.log(await client.verificationRecord());
  } else if (command === 'setup') {
    const { owners } = await client.setup({ owner: values.owner });
    console.log(`Verified, property added and sitemap sent. Owners: ${owners.length}`);
  } else {
    console.log(formatReport(await client.report({ days })));
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
