import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { META_DESCRIPTION_MAX_LENGTH } from '../../src/lib/meta.ts';
import { blogPostingJsonLd, organizationJsonLd, websiteJsonLd } from '../../src/lib/structured-data.ts';
import { tournamentSeo } from '../../src/lib/tournament-seo.ts';

const upcoming = {
  lang: 'no',
  name: 'Jæren Open 2027',
  date: '27. februar 2027',
  location: 'Kvernhallen, Kvernaland',
  upcoming: true,
  registrationOpen: true,
  hasSchedule: true,
  hasPrices: true,
  hasResults: false,
};

test('an upcoming tournament gets a title with place and date and a call to register', () => {
  assert.deepEqual(tournamentSeo(upcoming), {
    title: 'Jæren Open 2027: bordhockey på Kvernaland 27. februar',
    description:
      'Jæren Open 2027 er en bordhockeyturnering i Kvernhallen, Kvernaland 27. februar 2027. Meld deg på og se tidsskjema, priser og deltakere.',
  });
  assert.deepEqual(tournamentSeo({ ...upcoming, lang: 'en', date: '27 February 2027' }), {
    title: 'Jæren Open 2027: table hockey in Kvernaland, 27 February',
    description:
      'Jæren Open 2027 is a table hockey tournament at Kvernhallen, Kvernaland on 27 February 2027. Register and see the schedule, prices and players.',
  });
});

test('a past tournament never invites registration and only promises results it has', () => {
  const past = { ...upcoming, upcoming: false };
  assert.match(tournamentSeo(past).description, / var en .* Se tidsskjema og deltakere\.$/);
  assert.match(tournamentSeo({ ...past, hasResults: true }).description, /Se resultater, tidsskjema og deltakere\.$/);
  assert.doesNotMatch(tournamentSeo({ ...upcoming, registrationOpen: false }).description, /Meld deg på/);
});

test('tournament titles handle other places and names without a year', () => {
  const title = (extra) => tournamentSeo({ ...upcoming, ...extra }).title;
  assert.equal(title({ name: 'NM 2027 - Åpen klasse', location: 'Bergen', date: '3. april 2027' }),
    'NM 2027 - Åpen klasse: bordhockey i Bergen 3. april');
  assert.equal(title({ name: 'Krohnengen Open 2026', location: 'Krohnengen skole', date: '17. oktober 2026' }),
    'Krohnengen Open 2026: bordhockey på Krohnengen skole 17. oktober');
  assert.equal(title({ name: 'Sudden Death Cup', location: null, date: '24. august 2025' }),
    'Sudden Death Cup: bordhockey 24. august 2025');
});

test('blog posts are described as articles with absolute URLs', () => {
  const post = {
    title: 'NM 2026',
    path: '/post/nm-2026',
    lang: 'no',
    author: 'Magnus Klippen',
    pubDate: new Date('2026-05-04T00:00:00Z'),
    description: null,
    cover: '/media/images/jæren.webp',
  };
  const ld = blogPostingJsonLd(post);
  assert.equal(ld['@type'], 'BlogPosting');
  assert.equal(ld.url, 'https://www.puck.no/post/nm-2026/');
  assert.equal(ld.image, 'https://www.puck.no/media/images/j%C3%A6ren.webp');
  assert.equal(ld.datePublished, '2026-05-04T00:00:00.000Z');
  assert.deepEqual(ld.author, { '@type': 'Person', name: 'Magnus Klippen' });
  assert.equal(blogPostingJsonLd({ ...post, author: 'Styret' }).author['@type'], 'Organization');
  assert.ok(!('description' in ld));
  assert.ok(!('image' in blogPostingJsonLd({ ...post, cover: null })));
});

test('the site name and organization markup agree, and the logo file exists', async () => {
  assert.equal(websiteJsonLd.name, organizationJsonLd.name);
  assert.equal(websiteJsonLd.publisher['@id'], organizationJsonLd['@id']);
  const logo = new URL(organizationJsonLd.logo).pathname;
  await readFile(new URL(`../../public${logo}`, import.meta.url));
});

test('static pages have their own meta description', async () => {
  const seen = new Map();
  for (const dir of ['', 'en/']) {
    for (const page of ['services-1', 'lokalligaer', 'lær-bordhockey', 'turneringer', 'timere', 'ressurser', 'bilder', 'årsmøter']) {
      const source = await readFile(new URL(`../../src/content/pages/${dir}${page}.md`, import.meta.url), 'utf8');
      const description = source.match(/^description: "(.+)"$/m)?.[1];
      assert.ok(description, `${dir}${page} has no description`);
      assert.ok(description.length <= META_DESCRIPTION_MAX_LENGTH, `${dir}${page} is too long`);
      assert.ok(!seen.has(description), `${dir}${page} repeats ${seen.get(description)}`);
      seen.set(description, `${dir}${page}`);
    }
  }
});

test('redirect rules stay within the limits Cloudflare Pages enforces', async () => {
  const lines = (await readFile(new URL('../../public/_redirects', import.meta.url), 'utf8')).split('\n');
  const rules = lines.filter((line) => line && !line.startsWith('#')).map((line) => line.split(/\s+/));
  const sources = rules.map(([from]) => from);
  assert.equal(new Set(sources).size, sources.length, 'duplicate source');
  assert.ok(lines.every((line) => line.length <= 1000), 'line over 1000 characters');

  // Pages counts every rule after the first dynamic one as dynamic (max 100).
  const firstDynamic = sources.findIndex((from) => from.includes('*'));
  assert.ok(firstDynamic <= 2000, 'too many exact rules');
  assert.ok(sources.slice(firstDynamic).every((from) => from.includes('*')), 'exact rule after a * rule');
  assert.ok(sources.length - firstDynamic <= 100, 'too many * rules');
});
