// Pure functions: raw events (+ projects) -> dashboard metrics.
// No React, no storage — easy to unit test and reuse on the server later.
import {
  IDLE_GAP_MS, LIVE_WINDOW_MS, PACE_WINDOW_DAYS, ETA_RECENT_SESSIONS,
} from './config';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// Below this much crochet time a speed figure is just noise (2 stitches in 6 s ≠ 20 st/min).
const MIN_SPEED_SAMPLE_MS = MIN;

const LABELS = {
  en: { days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] },
  fr: { days: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'], months: ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'] },
};

const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };

// ---------------------------------------------------------------------------
// Time range -> window + chart buckets
// ---------------------------------------------------------------------------
export function rangeWindow(range, now = Date.now(), lang = 'en') {
  const L = LABELS[lang] || LABELS.en;
  const buckets = [];
  if (range === 'day') {
    const h = new Date(now); h.setMinutes(0, 0, 0);
    const first = h.getTime() - 23 * HOUR;
    for (let i = 0; i < 24; i++) {
      const start = first + i * HOUR;
      const hr = new Date(start).getHours();
      buckets.push({ start, end: start + HOUR, label: i % 4 === 0 ? `${hr}h` : '', fullLabel: `${hr}h` });
    }
  } else if (range === 'week' || range === 'month') {
    const n = range === 'week' ? 7 : 30;
    const first = addDays(startOfDay(now), -(n - 1));
    for (let i = 0; i < n; i++) {
      const start = addDays(first, i);
      const d = new Date(start);
      const label = range === 'week' ? L.days[d.getDay()] : (i % 5 === 0 ? `${d.getDate()}` : '');
      buckets.push({ start, end: addDays(first, i + 1), label, fullLabel: range === 'week' ? label : `${d.getDate()} ${L.months[d.getMonth()]}` });
    }
  } else {
    const d = new Date(now);
    for (let i = 11; i >= 0; i--) {
      const s = new Date(d.getFullYear(), d.getMonth() - i, 1).getTime();
      const e = new Date(d.getFullYear(), d.getMonth() - i + 1, 1).getTime();
      const m = L.months[new Date(s).getMonth()];
      buckets.push({ start: s, end: e, label: m, fullLabel: m });
    }
  }
  return { start: buckets[0].start, end: buckets[buckets.length - 1].end, buckets };
}

export function filterEvents(events, { projectId, start = -Infinity, end = Infinity } = {}) {
  const pid = projectId == null || projectId === 'all' ? null : String(projectId);
  return events.filter((e) => e.ts >= start && e.ts < end && (!pid || e.projectId === pid));
}

// ---------------------------------------------------------------------------
// Sessions (duration, speed) — derived from events grouped by sessionId
// ---------------------------------------------------------------------------
// Typed-in corrections change totals but say nothing about how fast you crochet.
export const isTimed = (e) => e.source !== 'edit';

export function buildSessions(events) {
  const map = new Map();
  for (const e of events) {
    if (!isTimed(e)) continue;
    let s = map.get(e.sessionId);
    if (!s) {
      s = { id: e.sessionId, projectId: e.projectId, subprojectIds: [], start: e.ts, end: e.ts, activeMs: 0, stitches: 0, rows: 0, stitchTypes: {}, _last: null };
      map.set(e.sessionId, s);
    }
    if (e.subprojectId != null && !s.subprojectIds.includes(String(e.subprojectId))) s.subprojectIds.push(String(e.subprojectId));
    if (s._last != null) {
      const gap = e.ts - s._last;
      if (gap > 0 && gap <= IDLE_GAP_MS) s.activeMs += gap;
    }
    s._last = e.ts;
    s.start = Math.min(s.start, e.ts);
    s.end = Math.max(s.end, e.ts);
    if (e.type === 'stitch') {
      s.stitches += e.count;
      if (e.stitchType) s.stitchTypes[e.stitchType] = (s.stitchTypes[e.stitchType] || 0) + e.count;
    } else if (e.type === 'row') {
      s.rows += e.count;
    }
  }
  return [...map.values()]
    .map(({ _last, ...s }) => ({
      ...s,
      durationMin: s.activeMs / MIN,
      speed: s.activeMs >= MIN_SPEED_SAMPLE_MS ? s.stitches / (s.activeMs / MIN) : 0,
    }))
    .sort((a, b) => b.start - a.start);
}

// Active crochet time contributed by each event (gap since previous event in
// the same session, if not an idle pause). Used for per-bucket speed.
function activeContributions(events) {
  const last = {};
  return events.map((e) => {
    if (!isTimed(e)) return 0;
    const prev = last[e.sessionId];
    last[e.sessionId] = e.ts;
    const gap = prev == null ? 0 : e.ts - prev;
    return gap > 0 && gap <= IDLE_GAP_MS ? gap : 0;
  });
}

// ---------------------------------------------------------------------------
// KPIs
// ---------------------------------------------------------------------------
export function summarize(events, sessions = buildSessions(events)) {
  let stitches = 0;
  let rows = 0;
  for (const e of events) {
    if (e.type === 'stitch') stitches += e.count;
    else if (e.type === 'row') rows += e.count;
  }
  const activeMin = sessions.reduce((a, s) => a + s.durationMin, 0);
  const timedStitches = sessions.reduce((a, s) => a + s.stitches, 0);
  const best = sessions.reduce((m, s) => (s.durationMin >= 5 && s.speed > m ? s.speed : m), 0);
  return {
    stitches,
    rows,
    sessions: sessions.length,
    activeMin,
    avgSessionMin: sessions.length ? activeMin / sessions.length : 0,
    avgSpeed: activeMin >= 1 ? timedStitches / activeMin : 0,
    bestSpeed: best,
  };
}

export function timeSeries(events, buckets) {
  const out = buckets.map((b) => ({ ...b, stitches: 0, rows: 0, activeMs: 0, timedStitches: 0 }));
  const contrib = activeContributions(events);
  let bi = 0;
  events.forEach((e, i) => {
    // events are sorted by ts; walk buckets forward
    while (bi < out.length && e.ts >= out[bi].end) bi++;
    if (bi >= out.length) return;
    if (e.ts < out[bi].start) return;
    const b = out[bi];
    if (e.type === 'stitch') b.stitches += e.count;
    else if (e.type === 'row') b.rows += e.count;
    b.activeMs += contrib[i];
    if (isTimed(e) && e.type === 'stitch') b.timedStitches += e.count;
  });
  return out.map((b) => ({
    ...b,
    minutes: b.activeMs / MIN,
    speed: b.activeMs >= MIN_SPEED_SAMPLE_MS ? b.timedStitches / (b.activeMs / MIN) : 0,
  }));
}

export function stitchTypeMix(events) {
  const mix = {};
  for (const e of events) {
    if (e.type === 'stitch' && e.stitchType) mix[e.stitchType] = (mix[e.stitchType] || 0) + e.count;
  }
  return Object.entries(mix)
    .map(([type, count]) => ({ type, count }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
}

// ---------------------------------------------------------------------------
// Project progress + estimated completion
// ---------------------------------------------------------------------------
export function projectProgress(project, allEvents, now = Date.now()) {
  const pid = String(project.id);
  const projectEvents = allEvents.filter((e) => e.projectId === pid);
  const sessions = buildSessions(projectEvents);

  const stitches = project.stitches ?? summarize(projectEvents, sessions).stitches;
  const rows = project.rows ?? summarize(projectEvents, sessions).rows;
  const targetStitches = Number(project.target_stitches) || null;
  const targetRows = Number(project.target_rows) || null;

  // Prefer stitch target; fall back to row target.
  const unit = targetStitches ? 'stitches' : targetRows ? 'rows' : null;
  const done = unit === 'stitches' ? stitches : rows;
  const target = unit === 'stitches' ? targetStitches : targetRows;
  const pct = target ? Math.min(1, done / target) : null;
  const remaining = target ? Math.max(0, target - done) : null;

  // Recent speed in the chosen unit per active minute.
  const recent = sessions.filter((s) => s.durationMin > 0).slice(0, ETA_RECENT_SESSIONS);
  const recentMin = recent.reduce((a, s) => a + s.durationMin, 0);
  const recentUnits = recent.reduce((a, s) => a + (unit === 'rows' ? s.rows : s.stitches), 0);
  const rate = recentMin > 0 ? recentUnits / recentMin : 0;

  // Pace: crochet minutes per calendar day on this project.
  const paceStart = now - PACE_WINDOW_DAYS * DAY;
  const paceMin = sessions.filter((s) => s.end >= paceStart).reduce((a, s) => a + s.durationMin, 0);
  const minutesPerDay = paceMin / PACE_WINDOW_DAYS;

  let remainingMin = null;
  let etaDate = null;
  if (remaining === 0) {
    remainingMin = 0;
  } else if (remaining != null && rate > 0) {
    remainingMin = remaining / rate;
    if (minutesPerDay > 0) etaDate = now + (remainingMin / minutesPerDay) * DAY;
  }

  return {
    id: pid,
    name: project.name,
    status: project.status,
    stitches, rows, targetStitches, targetRows,
    unit, done, target, pct, remaining,
    rate,               // units per active minute
    minutesPerDay,
    remainingMin,       // crochet time left
    etaDate,            // calendar estimate (ms) or null
    lastWorked: sessions[0]?.end ?? null,
  };
}

// ---------------------------------------------------------------------------
// Live session (last event within LIVE_WINDOW_MS)
// ---------------------------------------------------------------------------
export function liveSession(events, now = Date.now()) {
  const last = events[events.length - 1];
  if (!last || now - last.ts > LIVE_WINDOW_MS) return null;
  const sessionEvents = events.filter((e) => e.sessionId === last.sessionId);
  const [s] = buildSessions(sessionEvents);
  if (!s) return null;
  // speed over the last 60 seconds for a responsive "current speed"
  const windowStart = now - MIN;
  const lastMinute = sessionEvents.filter((e) => e.type === 'stitch' && e.ts >= windowStart)
    .reduce((a, e) => a + e.count, 0);
  return { ...s, elapsedMin: (now - s.start) / MIN, currentSpeed: lastMinute };
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------
export function formatDuration(min) {
  if (!min || min < 1) return `${Math.round((min || 0) * 60)}s`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

export function formatNumber(n) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatDate(ts, lang = 'en') {
  const d = new Date(ts);
  const L = LABELS[lang] || LABELS.en;
  return `${L.months[d.getMonth()]} ${d.getDate()}`;
}
