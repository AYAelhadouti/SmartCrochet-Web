// Runs DatabaseService against a REAL SQLite database (Node's built-in
// node:sqlite) to check syncing on a database left by an older version of the
// app: a browser that ran the dynamic-dashboard version at the same address
// has a stitch_events table with different columns.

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
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch (e) {
  DatabaseSync = null; // Node < 22.5: skip
}
const maybe = DatabaseSync ? describe : describe.skip;

async function freshService(setup) {
  jest.resetModules();
  // SQLite's default (and expo-sqlite's): foreign keys not enforced. node:sqlite turns them on.
  global.__realDb = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  if (setup) setup(global.__realDb);
  const service = require('../DatabaseService').default;
  await service.ensureInitialized();
  return service;
}

maybe('sync on a real SQLite database', () => {
  const TS = Date.UTC(2026, 10, 30, 20, 0, 0);

  test('old dynamic-dashboard stitch_events table is repaired and merging keeps everyone\'s stitches', async () => {
    const db = await freshService((raw) => {
      raw.exec(`CREATE TABLE stitch_events (
        id TEXT PRIMARY KEY, user_id TEXT, project_id TEXT NOT NULL, subproject_id TEXT,
        session_id TEXT NOT NULL, type TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1,
        ts INTEGER NOT NULL, stitch_type TEXT, source TEXT)`);
      // a row written by that older version (text project id, no event_uid)
      raw.prepare(`INSERT INTO stitch_events (id, project_id, session_id, type, count, ts, source)
        VALUES ('old-uuid-1', '3', 'abc', 'stitch', 5, ?, 'manual')`).run(TS - 60000);
    });

    // the web's project #3
    await db.executeSql(
      "INSERT INTO projects (id, user_id, name, created_at, updated_at) VALUES (3, 'u1', 'winter scarf', '2026-11-20 10:00:00', '2026-11-20 10:00:00')"
    );
    // a new tap on the web: used to fail with "no column named stitch_count"
    const saved = await db.addStitchEvent({ id: 'web-1', type: 'stitch', count: 1, ts: TS, projectId: '3', sessionId: 'k1', source: 'manual' });
    expect(saved).toEqual({ success: true });

    // the phone's copy in the cloud: same project, 2 events of its own
    const phone = {
      projects: [{ id: 3, user_id: 'u1', name: 'winter scarf', rows: 177, stitches: 13, created_at: '2026-11-20 10:00:00', updated_at: '2026-12-01 03:39:00' }],
      subprojects: [],
      sessions: [{ id: 6, project_id: 3, start_time: '2026-12-01 03:38:00', end_time: null, total_stitches: 0, total_rows: 0 }],
      stitchEvents: [
        { event_uid: 'phone-1', session_id: 6, session_key: 's6', project_id: 3, subproject_id: null, type: 'row', count: 1, stitch_count: 0, ts: TS + 1000, source: 'manual' },
        { event_uid: 'phone-2', session_id: 6, session_key: 's6', project_id: 3, subproject_id: null, type: 'stitch', count: 1, stitch_count: 1, ts: TS + 2000, source: 'manual' },
      ],
      deleted: { projects: [], subprojects: [], sessions: [] },
    };

    const { localContributed } = await db.mergeUserData('u1', phone);
    expect(localContributed).toBe(true); // the web has stitches the phone doesn't: upload the combined copy

    const res = await db.getStitchEvents(['3']);
    expect(res.success).toBe(true);
    const ids = res.events.map((e) => e.id).sort();
    expect(ids).toEqual(['legacy-old-uuid-1', 'phone-1', 'phone-2', 'web-1']);
    const stitches = res.events.filter((e) => e.type === 'stitch').reduce((a, e) => a + e.count, 0);
    expect(stitches).toBe(5 + 1 + 1);

    // the newer project row (the phone's counters) wins
    const project = await db.getProjectById(3);
    expect(project.rows).toBe(177);

    // merging the same copy again changes nothing (no duplicates)
    const again = await db.exportUserData('u1');
    await db.mergeUserData('u1', again);
    expect((await db.getStitchEvents(['3'])).events).toHaveLength(4);
  });

  test('a normal database: merge in both directions converges', async () => {
    const web = await freshService();
    await web.executeSql("INSERT INTO projects (id, user_id, name, created_at, updated_at) VALUES (1, 'u1', 'Hat', '2026-11-20 10:00:00', '2026-11-20 10:00:00')");
    await web.addStitchEvent({ id: 'w1', type: 'stitch', count: 1, ts: TS, projectId: '1', sessionId: 'a', source: 'manual' });
    const webCopy = await web.exportUserData('u1');

    const phone = await freshService();
    await phone.executeSql("INSERT INTO projects (id, user_id, name, created_at, updated_at) VALUES (1, 'u1', 'Hat', '2026-11-20 10:00:00', '2026-11-20 10:00:00')");
    await phone.addStitchEvent({ id: 'p1', type: 'stitch', count: 1, ts: TS + 1, projectId: '1', sessionId: 'b', source: 'manual' });

    await phone.mergeUserData('u1', webCopy);
    const ids = (await phone.getStitchEvents(['1'])).events.map((e) => e.id).sort();
    expect(ids).toEqual(['p1', 'w1']);
  });

  test('stitches linked to a part from an older version count the same on every device', async () => {
    const web = await freshService((raw) => {
      raw.exec(`CREATE TABLE stitch_events (
        id TEXT PRIMARY KEY, user_id TEXT, project_id TEXT NOT NULL, subproject_id TEXT,
        session_id TEXT NOT NULL, type TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1,
        ts INTEGER NOT NULL, stitch_type TEXT, source TEXT)`);
      for (let i = 0; i < 30; i++) {
        raw.prepare(`INSERT INTO stitch_events (id, project_id, subproject_id, session_id, type, count, ts, source)
          VALUES (?, '3', 'dyn-part-uuid', 'dynsess', 'stitch', 1, ?, 'manual')`).run(`old${i}`, TS + i * 2000);
      }
    });
    await web.executeSql(
      "INSERT INTO projects (id, user_id, name, created_at, updated_at) VALUES (3, 'u1', 'winter scarf', '2026-11-20 10:00:00', '2026-11-20 10:00:00')"
    );
    const webEvents = (await web.getStitchEvents(['3'])).events;
    const webCopy = await web.exportUserData('u1');

    const phone = await freshService();
    await phone.mergeUserData('u1', webCopy);
    const phoneEvents = (await phone.getStitchEvents(['3'])).events;

    const { buildSessions, summarize } = require('../../../analytics/metrics');
    const sum = (ev) => summarize(ev, buildSessions(ev));
    expect(phoneEvents).toHaveLength(30);
    expect(sum(phoneEvents)).toEqual(sum(webEvents));
  });

  test('stitches whose session is not in the backup are grouped the same on every device', async () => {
    const web = await freshService((raw) => {
      raw.exec(`CREATE TABLE stitch_events (
        id TEXT PRIMARY KEY, user_id TEXT, project_id TEXT NOT NULL, subproject_id TEXT,
        session_id TEXT NOT NULL, type TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1,
        ts INTEGER NOT NULL, stitch_type TEXT, source TEXT)`);
      // old rows pointing at session "5", which no longer exists
      for (let i = 0; i < 40; i++) {
        raw.prepare(`INSERT INTO stitch_events (id, project_id, session_id, type, count, ts, source)
          VALUES (?, '3', '5', 'stitch', 1, ?, 'manual')`).run(`n${i}`, TS + i * 1500);
      }
    });
    await web.executeSql(
      "INSERT INTO projects (id, user_id, name, created_at, updated_at) VALUES (3, 'u1', 'winter scarf', '2026-11-20 10:00:00', '2026-11-20 10:00:00')"
    );
    // plus a normal session on the web
    await web.executeSql("INSERT INTO sessions (id, project_id, start_time) VALUES (1, 3, '2026-12-01 10:00:00')");
    for (let i = 0; i < 10; i++) {
      await web.addStitchEvent({ id: `w${i}`, type: 'stitch', count: 1, ts: TS + 3600000 + i * 2000, projectId: '3', sessionId: 's1', source: 'manual' });
    }
    const webEvents = (await web.getStitchEvents(['3'])).events;
    const webCopy = await web.exportUserData('u1');

    const phone = await freshService();
    await phone.mergeUserData('u1', webCopy);
    const phoneEvents = (await phone.getStitchEvents(['3'])).events;

    const { buildSessions, summarize } = require('../../../analytics/metrics');
    const view = (ev) => {
      const sessions = buildSessions(ev);
      return { summary: summarize(ev, sessions), sessions: sessions.map((x) => [x.id, x.stitches, x.activeMs]) };
    };
    expect(view(phoneEvents)).toEqual(view(webEvents));
    expect(view(phoneEvents).summary.sessions).toBe(2);
  });
});
