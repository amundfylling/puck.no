import assert from 'node:assert/strict';
import test from 'node:test';
import type { Post } from '../../src/lib/content.ts';
import { buildFeed } from '../../src/lib/rss.ts';

test('links and images in the news feed work outside puck.no', () => {
  const post = {
    body: [
      '[Meld deg på](/turneringer/norway-open-2026/) eller [les mer](https://example.com/side).',
      '![Bilde](/media/images/bilde.png)',
      '<a href="//example.com/ekstern">Ekstern</a>',
    ].join('\n\n'),
    data: { title: 'Nytt', slug: 'nytt', author: 'NBHF', pubDate: new Date('2026-01-01'), categories: [], description: null },
  } as unknown as Post;
  const feed = buildFeed([post], 'no');
  assert.match(feed, /href="https:\/\/www\.puck\.no\/turneringer\/norway-open-2026\/"/);
  assert.match(feed, /src="https:\/\/www\.puck\.no\/media\/images\/bilde\.png"/);
  assert.match(feed, /href="https:\/\/example\.com\/side"/);
  assert.match(feed, /href="\/\/example\.com\/ekstern"/);
  assert.doesNotMatch(feed, /(?:href|src)="\/(?!\/)/);
});
