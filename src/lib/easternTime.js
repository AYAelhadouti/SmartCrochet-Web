/**
 * Display times in US Eastern (EST/EDT). Matches Montreal/Toronto/New York wall clock.
 */
export const APP_TIME_ZONE = 'America/New_York';

/**
 * SQLite CURRENT_TIMESTAMP / datetime('now') are UTC but returned without a timezone.
 * `new Date('2026-04-10T02:00:00')` is parsed as *local* wall time, so a real 10pm Eastern
 * instant (stored as 02:00 UTC) shows as 2am. Treat naive "YYYY-MM-DD HH:mm:ss" as UTC.
 */
export function parseSqliteUtcDate(value) {
  if (value == null || value === '') return null;
  const s = String(value).trim();
  const normalized = s.includes('T') ? s : s.replace(' ', 'T');
  const hasTimeZone = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(normalized);
  const iso = hasTimeZone ? normalized : `${normalized}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseFlexibleDate(value) {
  return parseSqliteUtcDate(value);
}

function localeForLanguage(language) {
  return language === 'fr' ? 'fr-CA' : 'en-US';
}

export function formatDateTimeEastern(value, language = 'en') {
  const d = parseFlexibleDate(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat(localeForLanguage(language), {
    timeZone: APP_TIME_ZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

/** Short numeric date (lists, cards). */
export function formatDateEastern(value, language = 'en') {
  const d = parseFlexibleDate(value);
  if (!d) return null;
  return new Intl.DateTimeFormat(localeForLanguage(language), {
    timeZone: APP_TIME_ZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(d);
}

/** Long date (e.g. profile). */
export function formatDateEasternLong(value, language = 'en') {
  const d = parseFlexibleDate(value);
  if (!d) return null;
  return new Intl.DateTimeFormat(localeForLanguage(language), {
    timeZone: APP_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}
