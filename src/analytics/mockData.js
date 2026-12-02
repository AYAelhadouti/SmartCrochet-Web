// Dummy stitch history for the user's REAL projects (from ProjectContext).
// Each project gets deterministic fake events from its creation date (max 90
// days back) up to now, so the dashboard always matches the project list:
// delete a project -> its history disappears; create one -> it appears with
// no history yet (use the counter or "Simulate live session" to add some).
// Turn off with USE_MOCK_DATA = false in ./config.

const DAY = 24 * 60 * 60 * 1000;
const MAX_HISTORY_DAYS = 90;
const STITCH_MIXES = [
  { sc: 0.7, hdc: 0.2, ch: 0.1 },
  { dc: 0.75, ch: 0.2, sl: 0.05 },
  { sc: 0.9, sl: 0.1 },
  { hdc: 0.5, dc: 0.3, ch: 0.2 },
];

// Small seeded PRNG so a project's history is identical on every reload.
function mulberry32(seed) {
  return function rand() {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// SQLite returns "YYYY-MM-DD HH:MM:SS" (UTC); Supabase/JS return ISO strings.
export function parseDate(value) {
  if (!value) return null;
  if (typeof value === 'number') return value;
  const s = String(value);
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) ? `${s.replace(' ', 'T')}Z` : s;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? null : ts;
}

function pickType(mix, r) {
  let acc = 0;
  for (const [type, w] of Object.entries(mix)) {
    acc += w;
    if (r < acc) return type;
  }
  return Object.keys(mix)[0];
}

export function generateProjectHistory(project, { now = Date.now() } = {}) {
  const pid = String(project.id);
  const rand = mulberry32(hash(pid + (project.name || '')));
  const created = parseDate(project.created_at) ?? now - MAX_HISTORY_DAYS * DAY;
  const from = Math.max(created, now - MAX_HISTORY_DAYS * DAY);

  const mix = STITCH_MIXES[hash(pid) % STITCH_MIXES.length];
  const baseSpeed = 9 + rand() * 6; // stitches/min
  const stitchesPerRow = 25 + Math.floor(rand() * 100);
  const events = [];
  let sinceRow = 0;
  let n = 0;
  let total = 0;
  const cap = Number(project.target_stitches) || Infinity; // never overshoot a real target

  const firstDay = new Date(from); firstDay.setHours(0, 0, 0, 0);
  for (let day = firstDay.getTime(); day < now && total < cap; day += DAY) {
    const weekend = [0, 6].includes(new Date(day).getDay());
    if (rand() > (weekend ? 0.55 : 0.35)) continue;

    const startHour = weekend && rand() < 0.5 ? 10 + rand() * 4 : 18 + rand() * 3;
    let ts = day + startHour * 3600 * 1000;
    if (ts < from || ts > now - 60 * 60 * 1000) continue; // only after creation, and in the past

    const elapsedDays = (day - from) / DAY;
    const speed = baseSpeed * (1 + Math.min(elapsedDays, 90) / 90 * 0.25) * (0.8 + rand() * 0.4);
    const endTs = ts + (15 + rand() * 45) * 60 * 1000;
    const sessionId = `mock_${pid}_${day}`;

    while (ts < endTs && total < cap) {
      ts += (60000 / speed) * (0.5 + rand());
      if (rand() < 0.01) ts += (2.5 + rand() * 4) * 60000; // occasional pause
      events.push({ id: `mock_${pid}_${n++}`, type: 'stitch', count: 1, ts, projectId: pid, sessionId, stitchType: pickType(mix, rand()), source: 'mock' });
      sinceRow += 1;
      total += 1;
      if (sinceRow >= stitchesPerRow) {
        sinceRow = 0;
        events.push({ id: `mock_${pid}_${n++}`, type: 'row', count: 1, ts: ts + 500, projectId: pid, sessionId, source: 'mock' });
      }
    }
  }
  return events;
}
