const SITE = 'https://www.puck.no';
const ORGANIZATION_ID = `${SITE}/#organization`;
const ORGANIZATION_NAME = 'Norges Bordhockeyforbund';
const LOGO = `${SITE}/media/images/nbhf-logo.png`;

type JsonLd = Record<string, unknown>;

/** The federation itself; shared by both front pages. */
export const organizationJsonLd: JsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SportsOrganization',
  '@id': ORGANIZATION_ID,
  name: ORGANIZATION_NAME,
  alternateName: ['NBHF', 'Norwegian Table Hockey Association'],
  url: `${SITE}/`,
  // Google requires at least 112x112 px; this file is 1080x1080.
  logo: LOGO,
  sport: 'Table hockey',
  email: 'amund.fylling@puck.no',
  address: { '@type': 'PostalAddress', addressCountry: 'NO' },
};

/** Preferred site name in search results. Google reads it from the root front page only. */
export const websiteJsonLd: JsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE}/#website`,
  name: ORGANIZATION_NAME,
  alternateName: ['Bordhockeyforbundet', 'NBHF', 'puck.no'],
  url: `${SITE}/`,
  publisher: { '@id': ORGANIZATION_ID },
};

export interface BlogPostingInput {
  title: string;
  /** Path without trailing slash, e.g. "/post/norway-open-2026". */
  path: string;
  lang: 'no' | 'en';
  author: string;
  pubDate: Date;
  description?: string | null;
  cover?: string | null;
}

export function blogPostingJsonLd(post: BlogPostingInput): JsonLd {
  const url = `${SITE}${post.path}/`;
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    ...(post.description && { description: post.description }),
    ...(post.cover && { image: new URL(post.cover, SITE).href }),
    datePublished: post.pubDate.toISOString(),
    inLanguage: post.lang,
    // "Styret" is the federation's board, not a person.
    author: { '@type': post.author === 'Styret' ? 'Organization' : 'Person', name: post.author },
    publisher: {
      '@type': 'SportsOrganization',
      '@id': ORGANIZATION_ID,
      name: ORGANIZATION_NAME,
      url: `${SITE}/`,
      logo: { '@type': 'ImageObject', url: LOGO },
    },
    url,
    mainEntityOfPage: url,
  };
}
