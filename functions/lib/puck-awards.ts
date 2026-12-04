/**
 * Puck Awards nominations: pure validation, spam checks and signed tokens
 * shared by the /api/awards/* endpoints. The award config (year, deadline,
 * categories) lives in src/data/puck-awards.json and is passed in so this
 * stays testable. D1 access lives in puck-awards-store.ts.
 */
import { osloDate } from './tournament-date.ts';

export interface AwardCategory {
  id: string;
  name: string;
}

export interface AwardsConfig {
  year: number;
  open: boolean;
  /** Last Norwegian calendar date nominations are accepted (inclusive). */
  nominationsClose: string;
  categories: AwardCategory[];
}

export interface Nomination {
  category: string;
  nominee: string;
  reason: string | null;
}

export interface ParsedNominations {
  nominations: Nomination[];
  nominator: string | null;
}

export const MAX_NOMINEE_LENGTH = 120;
export const MAX_REASON_LENGTH = 2000;
export const MAX_NOMINATOR_LENGTH = 120;

export class NominationError extends Error {
  readonly status = 400;
}

/** True until the end of the Norwegian calendar date in nominationsClose. */
export function beforeDeadline(config: AwardsConfig, now = new Date()): boolean {
  return osloDate(now) <= config.nominationsClose;
}

/**
 * Nominations are open when the admin switch is on (or, before anyone has
 * touched it, the config default) and the deadline has not passed.
 */
export function nominationsOpen(config: AwardsConfig, now = new Date(), switchOpen: boolean | null = null): boolean {
  return (switchOpen ?? config.open) && beforeDeadline(config, now);
}

/** Collapse whitespace and strip control characters from a one-line field. */
function cleanLine(value: unknown, max: number, field: string): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') throw new NominationError(`Ugyldig verdi for ${field}.`);
  const cleaned = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  if (cleaned.length > max) throw new NominationError(`${field} kan være maks ${max} tegn.`);
  return cleaned;
}

/** Like cleanLine, but keeps line breaks in free-text reasons. */
function cleanText(value: unknown, max: number, field: string): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') throw new NominationError(`Ugyldig verdi for ${field}.`);
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!cleaned) return null;
  if (cleaned.length > max) throw new NominationError(`${field} kan være maks ${max} tegn.`);
  return cleaned;
}

/**
 * Validate a submission: an object of { [categoryId]: { nominee, reason } }
 * plus an optional nominator name. Empty categories are skipped; at least
 * one nominee is required, unknown categories are rejected.
 */
export function parseNominations(body: Record<string, unknown>, config: AwardsConfig): ParsedNominations {
  const raw = body.nominations;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new NominationError('Ugyldig forespørsel.');
  }
  const known = new Map(config.categories.map((category) => [category.id, category]));
  const nominations: Nomination[] = [];
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    const category = known.get(id);
    if (!category) throw new NominationError('Ukjent kategori.');
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new NominationError('Ugyldig forespørsel.');
    }
    const { nominee, reason } = entry as Record<string, unknown>;
    const name = cleanLine(nominee, MAX_NOMINEE_LENGTH, `Nominert (${category.name})`);
    const why = cleanText(reason, MAX_REASON_LENGTH, `Begrunnelse (${category.name})`);
    if (!name) {
      if (why) throw new NominationError(`Skriv hvem du nominerer til ${category.name}.`);
      continue;
    }
    nominations.push({ category: id, nominee: name, reason: why });
  }
  if (nominations.length === 0) {
    throw new NominationError('Nominer noen i minst én kategori.');
  }
  return {
    nominations,
    nominator: cleanLine(body.nominator, MAX_NOMINATOR_LENGTH, 'Navnet ditt'),
  };
}

/* ------------------------------------------------------------------ */
/* Spam protection                                                     */
/* ------------------------------------------------------------------ */

/** A real person needs at least this long between loading and sending. */
export const MIN_FILL_MS = 4_000;
/** Form tickets older than this are refused (the page asks for a reload). */
export const MAX_TICKET_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Per-IP limits, generous on purpose: a whole banquet hall shares one wifi
 * (one public IP) and may all nominate within a few minutes. The limits only
 * stop scripted floods; honeypot + fill time catch simple bots first.
 */
export const RATE_LIMITS = [
  { kind: 'nom-min', windowSeconds: 60, max: 60 },
  { kind: 'nom-hour', windowSeconds: 60 * 60, max: 400 },
] as const;
/** Failed password attempts per IP per 15 minutes on the results page. */
export const LOGIN_LIMIT = { kind: 'login', windowSeconds: 15 * 60, max: 10 } as const;

/** Honeypot: a visually hidden field people never see or fill in. */
export function honeypotTripped(body: Record<string, unknown>): boolean {
  const value = body.website;
  return typeof value === 'string' ? value.trim() !== '' : value != null && value !== false;
}

/* ------------------------------------------------------------------ */
/* HMAC helpers (Web Crypto, works in Workers and Node ≥ 20)           */
/* ------------------------------------------------------------------ */

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(secret: string, purpose: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`puck-awards:${purpose}:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

/** Constant-time string comparison (both sides are hashed first). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x[i] ^ y[i];
  return diff === 0 && a.length === b.length;
}

/** Signed "form loaded at" ticket, so the fill time cannot be faked by the client. */
export async function createTicket(secret: string, now = Date.now()): Promise<string> {
  const issued = String(now);
  return `${issued}.${await hmacHex(secret, 'ticket', issued)}`;
}

export type TicketCheck = 'ok' | 'invalid' | 'too-fast' | 'expired';

export async function checkTicket(secret: string, ticket: unknown, now = Date.now()): Promise<TicketCheck> {
  if (typeof ticket !== 'string' || ticket.length > 100) return 'invalid';
  const [issued, signature] = ticket.split('.');
  if (!issued || !/^\d{10,16}$/.test(issued) || !signature) return 'invalid';
  if (!(await safeEqual(signature, await hmacHex(secret, 'ticket', issued)))) return 'invalid';
  const age = now - Number(issued);
  if (age < MIN_FILL_MS) return 'too-fast';
  if (age > MAX_TICKET_AGE_MS) return 'expired';
  return 'ok';
}

/** Results-page session: "<expires>.<hmac>", keyed on the password itself so
 * changing AWARDS_ADMIN_PASSWORD signs every existing session out. */
export const SESSION_COOKIE = 'puck_awards_admin';
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

export async function createSession(secret: string, now = Date.now()): Promise<string> {
  const expires = String(Math.floor(now / 1000) + SESSION_TTL_SECONDS);
  return `${expires}.${await hmacHex(secret, 'session', expires)}`;
}

export async function checkSession(secret: string, token: string | null | undefined, now = Date.now()): Promise<boolean> {
  if (!token || token.length > 100) return false;
  const [expires, signature] = token.split('.');
  if (!expires || !/^\d{9,12}$/.test(expires) || !signature) return false;
  if (Number(expires) * 1000 < now) return false;
  return safeEqual(signature, await hmacHex(secret, 'session', expires));
}

/** Read one cookie from a Cookie header. */
export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

/** Hash an IP for rate limiting so the database never holds it in clear text. */
export async function hashIp(secret: string, ip: string): Promise<string> {
  return (await hmacHex(secret, 'ip', ip)).slice(0, 32);
}

/** Group nominee spellings case- and whitespace-insensitively for the tally. */
export function nomineeKey(name: string): string {
  return name.normalize('NFKC').toLocaleLowerCase('nb').replace(/[\s.,!]+/g, ' ').trim();
}
