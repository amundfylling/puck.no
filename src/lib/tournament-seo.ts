import type { SeoEntry } from './meta';

export interface TournamentSeoInput {
  lang: 'no' | 'en';
  name: string;
  /** Display date in the page language, e.g. "27. februar 2027" / "27 February 2027". */
  date: string;
  /** "Kvernhallen, Kvernaland", "Bergen" or "Krohnengen skole". */
  location: string | null;
  upcoming: boolean;
  registrationOpen: boolean;
  hasSchedule: boolean;
  hasPrices: boolean;
  hasResults: boolean;
}

const VENUE = /(?:skole|hallen|stue)$/i;
/** Places that take "på" in Norwegian; everything else takes "i". */
const TAKES_PA = /(?:skole|stue|^kvernaland|^jørpeland)$/i;

function atPlace(place: string, lang: 'no' | 'en'): string {
  const first = place.split(',')[0].trim();
  if (lang === 'no') return `${TAKES_PA.test(first) ? 'på' : 'i'} ${place}`;
  return `${VENUE.test(first) ? 'at' : 'in'} ${place}`;
}

function joinList(items: string[], lang: 'no' | 'en'): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${lang === 'en' ? 'and' : 'og'} ${items.at(-1)}`;
}

/**
 * Search title and description for a tournament page, built from the same
 * frontmatter the page shows, so every tournament gets its own snippet.
 */
export function tournamentSeo(input: TournamentSeoInput): SeoEntry {
  const { lang, name, date, location, upcoming } = input;
  const en = lang === 'en';

  // The name usually carries the year already ("Jæren Open 2027").
  const year = date.match(/\d{4}$/)?.[0];
  const shortDate = year && name.includes(year) ? date.replace(/\s*\d{4}$/, '') : date;
  const town = location?.split(',').at(-1)?.trim();
  const title = [
    `${name}: ${en ? 'table hockey' : 'bordhockey'}`,
    town && ` ${atPlace(town, lang)}`,
    en ? `, ${shortDate}` : ` ${shortDate}`,
  ].filter(Boolean).join('');

  const where = location ? ` ${atPlace(location, lang)}` : '';
  const intro = en
    ? `${name} ${upcoming ? 'is' : 'was'} a table hockey tournament${where} on ${date}.`
    : `${name} ${upcoming ? 'er' : 'var'} en bordhockeyturnering${where} ${date}.`;

  const contents = [
    !upcoming && input.hasResults && (en ? 'results' : 'resultater'),
    input.hasSchedule && (en ? 'schedule' : 'tidsskjema'),
    upcoming && input.hasPrices && (en ? 'prices' : 'priser'),
    en ? 'players' : 'deltakere',
  ].filter((item): item is string => Boolean(item));
  const list = joinList(contents, lang);
  const action = upcoming && input.registrationOpen
    ? (en ? `Register and see the ${list}.` : `Meld deg på og se ${list}.`)
    : (en ? `See the ${list}.` : `Se ${list}.`);

  return { title, description: `${intro} ${action}` };
}
