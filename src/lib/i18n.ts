export type Lang = 'no' | 'en';

export interface NavItem {
  label: string;
  href: string;
  external?: boolean;
  children?: NavItem[];
}

/** Main navigation. Tournaments are top level; the logo links home. */
function buildNavItems(lang: Lang): NavItem[] {
  const p = (path: string) => (lang === 'en' ? `/en${path}` : path);
  if (lang === 'en') {
    return [
      { label: 'Tournaments', href: p('/turneringer') },
      { label: 'News', href: p('/blog') },
      {
        label: 'Play table hockey',
        href: p('/spill-bordhockey'),
        children: [
          { label: 'Local leagues', href: p('/lokalligaer') },
          { label: 'Beginner guide', href: p('/beginner-guide') },
          { label: 'Learn table hockey', href: p('/lær-bordhockey') },
        ],
      },
      {
        label: 'Resources',
        href: p('/ressurser'),
        children: [
          { label: 'Timers', href: p('/timere') },
          {
            label: 'World ranking ITHF',
            href: 'https://stiga.trefik.cz/ithf/ranking/index.aspx',
            external: true,
          },
          { label: 'H2H statistics', href: 'https://h2h.puck.no/', external: true },
          { label: 'Tournament results', href: 'https://table-hockey.eu/', external: true },
          { label: 'World Championship 2027 qualification', href: p('/kvalifisering-mesterskap') },
          { label: 'Medal table and streaks', href: p('/adelskalender') },
        ],
      },
      { label: 'Galleries', href: p('/bilder') },
      {
        label: 'About us',
        href: p('/om-oss'),
        children: [
          { label: 'About us', href: p('/om-oss') },
          { label: 'Annual meeting minutes', href: p('/årsmøter') },
          { label: 'Puck Awards', href: p('/puck-awards') },
        ],
      },
    ];
  }
  return [
    { label: 'Turneringer', href: '/turneringer' },
    { label: 'Nyheter', href: '/blog' },
    {
      label: 'Spill bordhockey',
      href: '/spill-bordhockey',
      children: [
        { label: 'Lokalligaer', href: '/lokalligaer' },
        { label: 'Nybegynnerguide', href: '/nybegynnerguide' },
        { label: 'Lær bordhockey', href: '/lær-bordhockey' },
      ],
    },
    {
      label: 'Ressurser',
      href: '/ressurser',
      children: [
        { label: 'Timere', href: '/timere' },
        {
          label: 'Verdensranking ITHF',
          href: 'https://stiga.trefik.cz/ithf/ranking/index.aspx',
          external: true,
        },
        { label: 'H2H-statistikk', href: 'https://h2h.puck.no/', external: true },
        { label: 'Turneringsresultater', href: 'https://table-hockey.eu/', external: true },
        { label: 'Kvalifisering VM 2027', href: '/kvalifisering-mesterskap' },
        { label: 'Adelskalender og statistikk', href: '/adelskalender' },
      ],
    },
    { label: 'Bilder', href: '/bilder' },
    {
      label: 'Om oss',
      href: '/om-oss',
      children: [
        { label: 'Om oss', href: '/om-oss' },
        { label: 'Referat fra årsmøter', href: '/årsmøter' },
        { label: 'Puck Awards', href: '/puck-awards' },
      ],
    },
  ];
}

// All internal links use the trailing-slash form Cloudflare Pages serves.
const slashNav = (item: NavItem): NavItem => ({
  ...item,
  href:
    item.external || item.href === '/' || item.href.endsWith('/')
      ? item.href
      : `${item.href}/`,
  ...(item.children ? { children: item.children.map(slashNav) } : {}),
});

/** Main navigation, mirroring the old Wix site structure. */
export function navItems(lang: Lang): NavItem[] {
  return buildNavItems(lang).map(slashNav);
}

/** UI strings (chrome, not content). */
export const ui = {
  skipLink: { no: 'Hopp til innhold', en: 'Skip to content' },
  menuLabel: { no: 'Hovedmeny', en: 'Main menu' },
  openMenu: { no: 'Åpne meny', en: 'Open menu' },
  closeMenu: { no: 'Lukk meny', en: 'Close menu' },
  languageSwitcher: { no: 'Velg språk', en: 'Choose language' },
  latestNews: { no: 'Siste nytt', en: 'Latest news' },
  allNews: { no: 'Alle nyheter', en: 'All news' },
  nextTournament: { no: 'Terminliste', en: 'Tournament schedule' },
  upcoming: { no: 'Kommende', en: 'Upcoming' },
  ongoing: { no: 'Pågår i dag', en: 'Ongoing today' },
  ongoingTournaments: { no: 'Turneringer som pågår', en: 'Ongoing tournaments' },
  followLiveResults: { no: 'Følg resultater live', en: 'Follow live results' },
  viewResults: { no: 'Se resultater', en: 'View results' },
  watchLive: { no: 'Se direktesending', en: 'Watch live' },
  watchStream: { no: 'Se sendingen', en: 'Watch stream' },
  past: { no: 'Tidligere', en: 'Past' },
  upcomingTournaments: { no: 'Kommende turneringer', en: 'Upcoming tournaments' },
  pastTournaments: { no: 'Tidligere turneringer', en: 'Past tournaments' },
  noUpcomingTournaments: {
    no: 'Ingen kommende turneringer annonsert ennå.',
    en: 'No upcoming tournaments announced yet.',
  },
  location: { no: 'Sted', en: 'Venue' },
  partOf: { no: 'Del av', en: 'Part of' },
  classes: { no: 'Klasser', en: 'Classes' },
  onThisPage: { no: 'På denne siden', en: 'On this page' },
  overview: { no: 'Oversikt', en: 'Overview' },
  registration: { no: 'Påmelding', en: 'Registration' },
  registeredPlayers: { no: 'Påmeldte spillere', en: 'Registered players' },
  name: { no: 'Navn', en: 'Name' },
  country: { no: 'Land', en: 'Country' },
  wr: { no: 'WR', en: 'WR' },
  registerPlayer: { no: 'Registrer spiller', en: 'Register player' },
  openDocument: { no: 'Åpne dokument', en: 'Open document' },
  opensInNewTab: { no: '(åpnes i ny fane)', en: '(opens in new tab)' },
  categories: { no: 'Kategorier', en: 'Categories' },
  allPosts: { no: 'Alle innlegg', en: 'All posts' },
  pageOf: { no: 'Side', en: 'Page' },
  previous: { no: 'Forrige', en: 'Previous' },
  next: { no: 'Neste', en: 'Next' },
  published: { no: 'Publisert', en: 'Published' },
  by: { no: 'av', en: 'by' },
  play: { no: 'Spill av', en: 'Play' },
  pause: { no: 'Sett på pause', en: 'Pause' },
  images: { no: 'bilder', en: 'images' },
  close: { no: 'Lukk', en: 'Close' },
  previousImage: { no: 'Forrige bilde', en: 'Previous image' },
  nextImage: { no: 'Neste bilde', en: 'Next image' },
  photoOf: { no: 'Bilde', en: 'Image' },
  of: { no: 'av', en: 'of' },
  footerContact: { no: 'Kontakt', en: 'Contact' },
  shortcuts: { no: 'Snarveier', en: 'Shortcuts' },
  schedule: { no: 'Tidsskjema', en: 'Schedule' },
  results: { no: 'Resultater', en: 'Results' },
  resultsDescription: {
    no: 'Offisielle kampoppsett og resultater publiseres av SportScorpion.',
    en: 'Official schedules and results are published by SportScorpion.',
  },
  openResultsCentre: { no: 'Åpne hele resultatsenteret', en: 'Open full results centre' },
  matchesAndResults: { no: 'Kamper og resultater', en: 'Schedule and results' },
  bracket: { no: 'Sluttspilltre', en: 'Bracket' },
  standings: { no: 'Tabeller', en: 'Standings' },
  date: { no: 'Dato', en: 'Date' },
  prices: { no: 'Priser', en: 'Prices' },
  playingSystem: { no: 'Spillesystem', en: 'Playing system' },
  viewTournament: { no: 'Se turnering', en: 'View tournament' },
  tournaments: { no: 'Turneringer', en: 'Tournaments' },
  backToBlog: { no: 'Tilbake til bloggen', en: 'Back to the blog' },
} as const;

export type UiKey = keyof typeof ui;

export function t(lang: Lang, key: UiKey): string {
  return ui[key][lang];
}

/**
 * Blog post slug pairs (NO slug -> EN slug) for translated posts.
 * Used for the language switcher and hreflang.
 */
export const postMirrorsNoToEn: Record<string, string> = {
  'norway-open-2025-dramatikk-verdensstjerner-og-kanelboller':
    'norway-open-2025-drama-world-stars-and-cinnamon-buns',
  'hvem-vinner-bordhockey-nm-2025': 'who-will-win-the-norwegian-championship-2025',
  'adventskalender-2024-luke-1': 'advent-calendar-2024-door-1',
  'adventskalender-2024-luke-2': 'advent-calendar-2024-door-2',
  'nbhf-s-adventskalender-2024-luke-3': 'advent-calendar-2024-door-3',
  'adventskalender-2024-luke-4': 'advent-calendar-2024-door-4',
  'adventskalender-2024-luke-5': 'advent-calendar-2024-door-5',
  'adventskalender-2024-luke-6': 'advent-calendar-2024-door-6',
  'adventskalender-2024-luke-7': 'advent-calendar-2024-door-7',
  'adventskalender-2024-luke-8': 'advent-calendar-2024-door-8',
  'adventskalender-2024-luke-9': 'advent-calendar-2024-door-9',
  'adventskalender-2024-luke-10': 'advent-calendar-2024-door-10',
  'adventskalender-2024-luke-11': 'advent-calendar-2024-door-11',
  'adventskalender-2024-luke-12': 'advent-calendar-2024-door-12',
  'adventskalender-2024-luke-13': 'advent-calendar-2024-door-13',
  'adventskalender-2024-luke-14': 'advent-calendar-2024-door-14',
  'adventskalender-2024-luke-15': 'advent-calendar-2024-door-15',
  'adventskalender-2024-luke-16': 'advent-calendar-2024-door-16',
  'adventskalender-2024-luke-17': 'advent-calendar-2024-door-17',
  'adventskalender-2024-luke-18': 'advent-calendar-2024-door-18',
  'adventskalender-2024-luke-19': 'advent-calendar-2024-door-19',
  'adventskalender-2024-luke-20': 'advent-calendar-2024-door-20',
  'adventskalender-2024-luke-21': 'advent-calendar-2024-door-21',
  'adventskalender-2024-luke-22': 'advent-calendar-2024-door-22',
  'adventskalender-2024-luke-23': 'advent-calendar-2024-door-23',
  'adventskalender-2024-luke-24': 'advent-calendar-2024-door-24',
  'adventskalender-2024-resultater': 'advent-calendar-2024-results',
  'caics-suveren-i-trondheim-open': 'caics-dominant-in-trondheim-open',
  'forhåndstips-norway-open-2026': 'predictions-norway-open-2026',
  'forhåndstips-krohnengen-open-2026': 'predictions-krohnengen-open-2026',
  'forhåndstips-jæren-open-2025': 'predictions-jæren-open-2025',
  'forhåndtips-krohnengen-open-2024': 'predictions-krohnengen-open-2024',
  'hvem-kan-utfordre-magnus-i-årets-nm': 'who-can-challenge-magnus-in-this-years-nm',
  'medaljister-fra-jæren-open-2025': 'medalists-from-jæren-open-2025',
  'nm-2026-dabs-drama-og-10-gull-på-rad': 'nm-2026-dabs-drama-and-10-titles-in-a-row',
  'norge-med-gull-og-bronse-i-vm-i-umeå': 'norway-wins-gold-and-bronze-at-worlds-in-umea',
  'profetien-på-singsaker-trondheim-open-2026-oppsummert':
    'the-prophecy-of-singsaker-trondheim-open-2026-reviewed',
};
export const postMirrorsEnToNo: Record<string, string> = Object.fromEntries(
  Object.entries(postMirrorsNoToEn).map(([no, en]) => [en, no]),
);

/** Static page slug pairs when the Norwegian and English routes differ. */
export const pageMirrorsNoToEn: Record<string, string> = {
  personvern: 'privacy',
  nybegynnerguide: 'beginner-guide',
};
export const pageMirrorsEnToNo: Record<string, string> = Object.fromEntries(
  Object.entries(pageMirrorsNoToEn).map(([no, en]) => [en, no]),
);

/** Page slugs whose route differs from the old Wix slug (old -> new). */
export const renamedPages: Record<string, string> = {
  'services-1': 'spill-bordhockey',
};

/** Route path for a static page slug in a given language. */
export function pagePath(slug: string, lang: Lang): string {
  const s = renamedPages[slug] ?? slug;
  if (s === 'index') return lang === 'en' ? '/en/' : '/';
  return lang === 'en' ? `/en/${s}/` : `/${s}/`;
}
