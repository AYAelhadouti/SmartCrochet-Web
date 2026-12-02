import {
  buildSessions, summarize, timeSeries, rangeWindow, projectProgress, liveSession, stitchTypeMix, filterEvents,
} from '../metrics';
import { generateProjectHistory, parseDate } from '../mockData';

const MIN = 60 * 1000;
const T0 = new Date(2026, 10, 20, 18, 0, 0).getTime();

// 60 stitches, one every 5 s (12 st/min), with a row every 20 stitches.
function steadySession({ start = T0, n = 60, every = 5000, projectId = 'p1', sessionId = 's1' } = {}) {
  const ev = [];
  for (let i = 0; i < n; i++) {
    const ts = start + i * every;
    ev.push({ type: 'stitch', count: 1, ts, projectId, sessionId, stitchType: i % 3 ? 'sc' : 'dc' });
    if ((i + 1) % 20 === 0) ev.push({ type: 'row', count: 1, ts: ts + 1, projectId, sessionId });
  }
  return ev;
}

describe('analytics metrics', () => {
  test('session duration and speed ignore idle pauses', () => {
    const a = steadySession();
    const b = steadySession({ start: a[a.length - 1].ts + 10 * MIN }); // 10 min pause, same session
    const [s] = buildSessions([...a, ...b]);
    expect(s.stitches).toBe(120);
    expect(s.rows).toBe(6);
    expect(s.durationMin).toBeCloseTo(2 * (59 * 5) / 60, 1);
    expect(s.speed).toBeGreaterThan(11.5);
    expect(s.speed).toBeLessThan(12.5);
  });

  test('summary nets out undo events', () => {
    const ev = [...steadySession(), { type: 'stitch', count: -1, ts: T0 + 400000, projectId: 'p1', sessionId: 's1' }];
    expect(summarize(ev).stitches).toBe(59);
  });

  test('time series puts stitches in the right bucket', () => {
    const win = rangeWindow('week', T0 + 5 * MIN);
    const series = timeSeries(steadySession(), win.buckets);
    expect(series).toHaveLength(7);
    expect(series[6].stitches).toBe(60);
    expect(series.slice(0, 6).every((b) => b.stitches === 0)).toBe(true);
  });

  test('stitch type mix', () => {
    const mix = stitchTypeMix(steadySession());
    expect(mix).toEqual([{ type: 'sc', count: 40 }, { type: 'dc', count: 20 }]);
  });

  test('estimated completion uses recent speed and daily pace', () => {
    const ev = steadySession();
    const p = projectProgress({ id: 'p1', name: 'Scarf', stitches: 60, target_stitches: 600 }, ev, T0 + 10 * MIN);
    expect(p.pct).toBeCloseTo(0.1);
    expect(p.remaining).toBe(540);
    expect(p.remainingMin).toBeGreaterThan(40); // 540 / ~12 st/min ≈ 45 min
    expect(p.remainingMin).toBeLessThan(50);
    expect(p.etaDate).toBeGreaterThan(T0);
  });

  test('live session detection', () => {
    const ev = steadySession();
    const last = ev[ev.length - 1].ts;
    expect(liveSession(ev, last + 30 * 1000).stitches).toBe(60);
    expect(liveSession(ev, last + 10 * MIN)).toBeNull();
  });

  test('dummy history follows the real project and starts at its creation date', () => {
    const now = T0;
    const old = { id: 7, name: 'test', created_at: '2026-10-18 14:00:00' };
    const fresh = { id: 8, name: 'Test dashboard', created_at: new Date(now - 30 * MIN).toISOString() };
    const a = generateProjectHistory(old, { now });
    const b = generateProjectHistory(old, { now });
    expect(a.length).toBe(b.length); // deterministic
    expect(a.length).toBeGreaterThan(500);
    expect(a.every((e) => e.projectId === '7' && e.ts >= parseDate(old.created_at) && e.ts <= now)).toBe(true);
    expect(generateProjectHistory(fresh, { now })).toHaveLength(0); // brand-new project: no fake past
    const sum = summarize(a);
    expect(sum.avgSpeed).toBeGreaterThan(5);
    expect(sum.avgSpeed).toBeLessThan(25);
  });

  test('typed-in corrections count toward totals but not speed or time', () => {
    const taps = steadySession(); // 60 taps at 12 st/min
    const edit = { type: 'stitch', count: 500, ts: T0 + 6 * MIN, projectId: 'p1', sessionId: 's1', source: 'edit' };
    const ev = [...taps, edit];
    const sum = summarize(ev);
    expect(sum.stitches).toBe(560);
    expect(sum.avgSpeed).toBeGreaterThan(11.5);
    expect(sum.avgSpeed).toBeLessThan(12.5);
    const [s] = buildSessions(ev);
    expect(s.stitches).toBe(60);
    expect(s.durationMin).toBeLessThan(5);
  });

  test('sessions remember which subproject the taps came from', () => {
    const ev = steadySession().map((e) => ({ ...e, subprojectId: 42 }));
    expect(buildSessions(ev)[0].subprojectIds).toEqual(['42']);
  });
});
