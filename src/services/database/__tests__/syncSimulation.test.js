// Randomized two-device sync simulation on REAL SQLite (Node's node:sqlite).
//
// Two devices ("web" and "phone") share one cloud copy. Each scenario plays a
// random history on both devices - projects, parts, counting sessions, taps,
// rows, typed edits, Smart Hook counts, counting without a session, deletions,
// projects/sessions created on both devices with the same id, and rows left by
// an older version of the app - while syncing in a random order following the
// same rules as AutoBackup (merge before upload; download when nothing unsaved).
//
// After the devices have synced, the test checks that:
//   1. both devices show exactly the same dashboard (totals, sessions, time,
//      speed - for all projects and for each project),
//   2. no stitch was lost: every event recorded on either device is still there,
//      unless its project / part / session was deleted.

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => {
    const db = global.__realDb;
    return {
      execAsync: async (sql) => { db.exec(sql); },
      runAsync: async (sql, params = []) => {
        const r = db.prepare(sql).run(...params);
        return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
      },
      getAllAsync: async (sql, params = []) => db.prepare(sql).all(...params),
    };
  }),
}));

let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); } catch (e) { DatabaseSync = null; }
const maybe = DatabaseSync ? describe : describe.skip;

const USER = 'u1';
const clone = (x) => JSON.parse(JSON.stringify(x));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sqlTime = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);

async function newDevice(name, withLegacyTable, legacyRows) {
  jest.resetModules();
  const raw = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  global.__realDb = raw;
  if (withLegacyTable) {
    raw.exec(`CREATE TABLE stitch_events (
      id TEXT PRIMARY KEY, user_id TEXT, project_id TEXT NOT NULL, subproject_id TEXT,
      session_id TEXT NOT NULL, type TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1,
      ts INTEGER NOT NULL, stitch_type TEXT, source TEXT)`);
    for (const r of legacyRows) {
      raw.prepare(`INSERT INTO stitch_events (id, project_id, subproject_id, session_id, type, count, ts, source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(r.id, r.project_id, r.subproject_id, r.session_id, r.type, r.count, r.ts, r.source);
    }
  }
  const db = require('../DatabaseService').default;
  await db.ensureInitialized();
  return { name, raw, db, seen: null, dirty: false, session: null, recorded: new Map() };
}

async function runScenario(seed) {
  const rnd = mulberry32(seed);
  // the app picks random ids for new rows: make them repeatable too
  const idRnd = mulberry32(seed * 7919 + 1);
  jest.spyOn(Math, 'random').mockImplementation(idRnd);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const chance = (p) => rnd() < p;
  let clock = Date.UTC(2026, 10, 25, 12, 0, 0) + seed * 1000;
  const tick = (min = 1000, max = 20000) => { clock += Math.floor(min + rnd() * (max - min)); return clock; };
  let version = 0;
  let uid = 0;
  const nextUid = (d) => `${d.name}-e${++uid}`;

  // Older-version rows on the web (text project ids, unknown sessions / parts).
  const legacy = [];
  if (chance(0.6)) {
    const n = 5 + Math.floor(rnd() * 30);
    const sess = pick(['5', 'old-session-uuid', '0']);
    for (let i = 0; i < n; i++) {
      legacy.push({
        id: `legacy-row-${i}`, project_id: pick(['1', '2']), subproject_id: pick([null, null, 'old-part-uuid', '7']),
        session_id: chance(0.8) ? sess : `other-${i % 3}`, type: chance(0.85) ? 'stitch' : 'row',
        count: chance(0.9) ? 1 : 3, ts: clock - 86400000 + i * 3000, source: pick(['manual', 'manual', 'device', 'edit']),
      });
    }
  }
  const web = await newDevice('web', legacy.length > 0, legacy);
  const phone = await newDevice('phone', false, []);
  const devices = [web, phone];
  let cloud = null; // { snapshot, updatedAt, deviceId }
  // identities (creation / start time) of deleted projects, parts and sessions
  const deleted = { projects: new Set(), parts: new Set(), sessions: new Set() };

  const upload = async (d) => {
    if (cloud && cloud.deviceId !== d.name && cloud.updatedAt !== d.seen) {
      await d.db.mergeUserData(USER, clone(cloud.snapshot));
      d.seen = cloud.updatedAt;
    }
    const snapshot = await d.db.exportUserData(USER);
    cloud = { snapshot: clone(snapshot), updatedAt: `v${++version}`, deviceId: d.name };
    d.seen = cloud.updatedAt;
    d.dirty = false;
  };
  const download = async (d) => {
    if (!cloud || d.dirty || d.session || cloud.deviceId === d.name || cloud.updatedAt === d.seen) return;
    const { localContributed } = await d.db.mergeUserData(USER, clone(cloud.snapshot));
    d.seen = cloud.updatedAt;
    if (localContributed) d.dirty = true;
  };

  const projectsOf = async (d) => (await d.db.query('SELECT * FROM projects WHERE user_id = ?', [USER]));
  const partsOf = async (d) => (await d.db.query(
    'SELECT sp.* FROM subprojects sp JOIN projects p ON p.id = sp.project_id WHERE p.user_id = ?', [USER]));

  const act = async (d) => {
    const projects = await projectsOf(d);
    const r = rnd();
    if (projects.length === 0 || r < 0.08) {
      const res = await d.db.createProject(USER, { name: `${d.name}-P${++uid}` });
      await d.db.executeSql('UPDATE projects SET created_at = ?, updated_at = ? WHERE id = ?', [sqlTime(tick()), sqlTime(clock), res.project.id]);
    } else if (r < 0.14) {
      const p = pick(projects);
      const res = await d.db.createSubproject(p.id, { name: `${d.name}-part${++uid}` });
      await d.db.executeSql('UPDATE subprojects SET created_at = ?, updated_at = ? WHERE id = ?', [sqlTime(tick()), sqlTime(clock), res.subproject.id]);
    } else if (r < 0.30 && !d.session) {
      const parts = (await partsOf(d));
      const p = pick(projects);
      const myParts = parts.filter((s) => s.project_id === p.id);
      const part = myParts.length && chance(0.4) ? pick(myParts) : null;
      const sid = await d.db.startSession(part ? part.id : p.id);
      await d.db.executeSql('UPDATE sessions SET start_time = ? WHERE id = ?', [sqlTime(tick()), sid]);
      d.session = { id: sid, projectId: p.id, partId: part ? part.id : null, ident: sqlTime(clock) };
    } else if (r < 0.75) {
      // count a burst (in the open session, or without a session)
      const s = d.session || { id: null, projectId: pick(projects).id, partId: null, ident: null };
      const proj = (await d.db.query('SELECT created_at FROM projects WHERE id = ?', [s.projectId]))[0];
      const part = s.partId != null ? (await d.db.query('SELECT created_at FROM subprojects WHERE id = ?', [s.partId]))[0] : null;
      if (!proj || (s.partId != null && !part)) {
        // deleted on the other device while counting here: that session is over
        d.session = null;
        return;
      }
      const autoKey = `auto-${d.name}-${uid}`;
      const n = 1 + Math.floor(rnd() * 15);
      for (let i = 0; i < n; i++) {
        const gap = chance(0.05) ? 200000 : undefined; // sometimes a long pause
        const ts = gap ? (clock += gap) : tick(500, 6000);
        const id = nextUid(d);
        await d.db.addStitchEvent({
          id, type: chance(0.85) ? 'stitch' : 'row', count: chance(0.1) ? -1 : (chance(0.1) ? 4 : 1), ts,
          projectId: String(s.projectId), subprojectId: s.partId != null ? String(s.partId) : undefined,
          sessionId: s.id ? `s${s.id}` : autoKey, source: pick(['manual', 'manual', 'manual', 'device', 'edit']),
        });
        d.recorded.set(id, { project: proj.created_at, part: part ? part.created_at : null, session: s.ident });
      }
      if (chance(0.3)) await d.db.updateProject(s.projectId, { rows: Math.floor(rnd() * 100) });
    } else if (r < 0.85 && d.session) {
      await d.db.endSession(d.session.id, 0, 0);
      d.session = null;
    } else if (r < 0.89) {
      const sessions = await d.db.query('SELECT * FROM sessions');
      const victim = sessions.length ? pick(sessions) : null;
      if (victim && (!d.session || d.session.id !== victim.id)) {
        deleted.sessions.add(victim.start_time);
        await d.db.deleteSession(victim.id);
      }
    } else if (r < 0.92) {
      const parts = await partsOf(d);
      const victim = parts.length ? pick(parts) : null;
      if (victim && (!d.session || d.session.partId !== victim.id)) {
        deleted.parts.add(victim.created_at);
        await d.db.deleteSubproject(victim.id);
      }
    } else if (r < 0.94 && projects.length > 1) {
      const victim = pick(projects);
      if (!d.session || d.session.projectId !== victim.id) {
        deleted.projects.add(victim.created_at);
        await d.db.deleteProject(victim.id);
      }
    } else {
      return; // idle
    }
    d.dirty = true;
  };

  // Start: the web has the account; the phone gets it on first sync.
  await act(web); await act(web);
  await upload(web);
  await download(phone);

  for (let step = 0; step < 60; step++) {
    const d = pick(devices);
    const x = rnd();
    if (x < 0.65) await act(d);
    else if (x < 0.85) { if (d.dirty) await upload(d); }
    else await download(d);
  }

  // Everyone stops counting, then the devices settle.
  for (const d of devices) {
    if (d.session) { await d.db.endSession(d.session.id, 0, 0); d.session = null; d.dirty = true; }
  }
  for (let round = 0; round < 6; round++) {
    for (const d of devices) {
      await download(d);
      if (d.dirty) await upload(d);
    }
  }
  for (const d of devices) await download(d);

  return { web, phone, deleted, cloud };
}

async function dashboardOf(d) {
  const { buildSessions, summarize } = require('../../../analytics/metrics');
  const projects = await d.db.query('SELECT id, name FROM projects WHERE user_id = ? ORDER BY name', [USER]);
  const events = (await d.db.getStitchEvents(projects.map((p) => String(p.id)))).events
    .filter((e) => projects.some((p) => String(p.id) === e.projectId));
  const view = (ev) => {
    const sessions = buildSessions(ev);
    return {
      summary: summarize(ev, sessions),
      sessions: sessions.map((s) => [s.stitches, s.rows, s.activeMs, s.start]).sort((a, b) => a[3] - b[3] || a[0] - b[0]),
    };
  };
  const byName = {};
  for (const p of projects) byName[p.name] = view(events.filter((e) => e.projectId === String(p.id)));
  return { all: view(events), byName, projects: projects.map((p) => p.name), eventIds: new Set(events.map((e) => e.id)) };
}

maybe('randomized two-device sync on real SQLite', () => {
  afterEach(() => jest.restoreAllMocks());

  // SIM_SCENARIOS=1000 npx jest syncSimulation  -> a longer run
  const SEEDS = Array.from({ length: Number(process.env.SIM_SCENARIOS) || 120 }, (_, i) => i + 1);

  test.each(SEEDS)('scenario %i: both devices show the same dashboard and nothing is lost', async (seed) => {
    const { web, phone, deleted } = await runScenario(seed);
    const a = await dashboardOf(web);
    const b = await dashboardOf(phone);

    // 1. identical dashboards
    expect(b.projects).toEqual(a.projects);
    expect(b.all).toEqual(a.all);
    expect(b.byName).toEqual(a.byName);

    // 2. nothing lost: every recorded stitch is on both devices unless its
    //    project, part or session was deleted on one of them.
    const lost = [];
    for (const d of [web, phone]) {
      for (const [id, owner] of d.recorded) {
        const wasDeleted = deleted.projects.has(owner.project)
          || (owner.part && deleted.parts.has(owner.part))
          || (owner.session && deleted.sessions.has(owner.session));
        if (wasDeleted) continue;
        if (!a.eventIds.has(id) || !b.eventIds.has(id)) lost.push({ id, owner, onWeb: a.eventIds.has(id), onPhone: b.eventIds.has(id) });
      }
    }
    expect(lost).toEqual([]);
  });
});
