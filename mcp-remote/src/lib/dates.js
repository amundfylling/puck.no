/**
 * Norwegian display-date parsing — copy of mcp/src/lib/dates.js
 * (itself a port of src/lib/dates.ts — keep all three in sync!).
 */
const NO_MONTHS = {
  januar: 0, februar: 1, mars: 2, april: 3, mai: 4, juni: 5,
  juli: 6, august: 7, september: 8, oktober: 9, november: 10, desember: 11,
};

export function parseNoDate(text) {
  const m = String(text ?? '').match(/(?:(\d{1,2})\s*[.–-]\s*)?(\d{1,2})\.?\s*([a-zæøå]+)\s*(\d{4})/i);
  if (!m) return null;
  const day = Number(m[2]);
  const month = NO_MONTHS[m[3].toLowerCase()];
  const year = Number(m[4]);
  if (month === undefined || !day || !year) return null;
  return new Date(year, month, day);
}

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "1.–3. mai 2026" → "1–3 May 2026" (same as formatNoDate in src/lib/dates.ts). */
export function formatEnglishDate(text) {
  const m = String(text ?? '').trim().match(/^(?:(\d{1,2})\.?\s*[–—-]\s*)?(\d{1,2})\.?\s*([a-zæøå]+)\s*(\d{4})$/i);
  const month = m && EN_MONTHS[NO_MONTHS[m[3].toLowerCase()]];
  if (!month) return text;
  return `${m[1] ? `${Number(m[1])}–` : ''}${Number(m[2])} ${month} ${m[4]}`;
}

export function endOfDay(d) {
  const c = new Date(d);
  c.setHours(23, 59, 59, 999);
  return c;
}

export function tournamentStatus(dateText, now = new Date()) {
  const date = parseNoDate(dateText);
  if (!date) return 'unknown';
  return endOfDay(date) >= now ? 'upcoming' : 'past';
}
