// Unit tests for src/services/database/DatabaseService.js
// We mock `expo-sqlite` so tests can run in plain Node.

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
}));

const loadDatabaseService = async (dbOverrides = {}) => {
  jest.resetModules();

  const SQLite = require('expo-sqlite');
  const fakeDb = {
    execAsync: jest.fn().mockResolvedValue(undefined),
    runAsync: jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 1 }),
    getAllAsync: jest.fn().mockResolvedValue([]),
    ...dbOverrides,
  };

  SQLite.openDatabaseAsync.mockReset();
  SQLite.openDatabaseAsync.mockResolvedValue(fakeDb);

  // Import after mocks so the singleton gets created with our fake db.
  const databaseService = require('../DatabaseService').default;
  await databaseService.ensureInitialized();

  return { databaseService, fakeDb, SQLite };
};

describe('DatabaseService', () => {
  test('initializeDatabase opens database and creates tables', async () => {
    const { fakeDb, SQLite, databaseService } = await loadDatabaseService();

    expect(databaseService.isInitialized).toBe(true);
    expect(SQLite.openDatabaseAsync).toHaveBeenCalledWith('SmartCrochetDB');

    const execSqls = fakeDb.execAsync.mock.calls.map((c) => c[0]);

    expect(execSqls.some((s) => s.includes('CREATE TABLE IF NOT EXISTS users'))).toBe(true);
    expect(execSqls.some((s) => s.includes('CREATE TABLE IF NOT EXISTS projects'))).toBe(true);
    expect(execSqls.some((s) => s.includes('CREATE TABLE IF NOT EXISTS sessions'))).toBe(true);
    expect(execSqls.some((s) => s.includes('CREATE TABLE IF NOT EXISTS subprojects'))).toBe(true);

    // Migration calls (safe to run multiple times in production).
    expect(execSqls.some((s) => s.includes('ALTER TABLE projects ADD COLUMN pattern_rows'))).toBe(true);
    expect(execSqls.some((s) => s.includes('ALTER TABLE stitch_events ADD COLUMN project_id'))).toBe(true);
    expect(execSqls.some((s) => s.includes('ALTER TABLE subprojects ADD COLUMN pattern_rows'))).toBe(true);
  });

  test('executeSql delegates to db.runAsync', async () => {
    const { databaseService, fakeDb } = await loadDatabaseService({
      runAsync: jest.fn().mockResolvedValue({ changes: 2 }),
    });

    const result = await databaseService.executeSql('UPDATE projects SET name = ? WHERE id = ?', ['A', 3]);

    expect(fakeDb.runAsync).toHaveBeenCalledWith(
      'UPDATE projects SET name = ? WHERE id = ?',
      ['A', 3]
    );
    expect(result).toEqual({ changes: 2 });
  });

  test('query delegates to db.getAllAsync', async () => {
    const { databaseService, fakeDb } = await loadDatabaseService({
      getAllAsync: jest.fn().mockResolvedValue([{ id: 1 }]),
    });

    const rows = await databaseService.query('SELECT * FROM projects WHERE id = ?', [1]);

    expect(fakeDb.getAllAsync).toHaveBeenCalledWith('SELECT * FROM projects WHERE id = ?', [1]);
    expect(rows).toEqual([{ id: 1 }]);
  });

  test('getProjectById returns first row when found', async () => {
    const { databaseService, fakeDb } = await loadDatabaseService({
      getAllAsync: jest.fn().mockResolvedValue([{ id: 5, name: 'Test' }]),
    });

    const project = await databaseService.getProjectById(5);

    expect(fakeDb.getAllAsync).toHaveBeenCalled();
    expect(project).toEqual({ id: 5, name: 'Test' });
  });

  test('getProjectById returns null when no rows', async () => {
    const { databaseService } = await loadDatabaseService({
      getAllAsync: jest.fn().mockResolvedValue([]),
    });

    const project = await databaseService.getProjectById(999);
    expect(project).toBeNull();
  });

  test('createProject returns inserted row when SELECT returns rows', async () => {
    const { databaseService } = await loadDatabaseService({
      runAsync: jest.fn().mockResolvedValue({ lastInsertRowId: 42 }),
      getAllAsync: jest.fn().mockImplementation(async (sql) => {
        if (sql.includes('FROM projects WHERE id = ?')) {
          return [{ id: 42, name: 'P1', user_id: 7, hook_size: '6.0' }];
        }
        return [];
      }),
    });

    const result = await databaseService.createProject(7, {
      name: 'P1',
      hookSize: '6.0',
      description: 'Desc',
      targetStitches: 100,
      targetRows: 50,
      color: '#ff00ff',
      patternUrl: 'https://example.com/pattern',
      notes: 'Note',
      stitches: 1,
      rows: 2,
      status: 'active',
    });

    expect(result.success).toBe(true);
    expect(result.project).toEqual(expect.objectContaining({ id: 42, name: 'P1' }));
    expect(result.message).toBe('Project created successfully');
  });

  test('createProject falls back to manual project object when SELECT returns no rows', async () => {
    const { databaseService } = await loadDatabaseService({
      runAsync: jest.fn().mockResolvedValue({ lastInsertRowId: 42 }),
      getAllAsync: jest.fn().mockResolvedValue([]),
    });

    const result = await databaseService.createProject(7, {
      name: 'P1',
      hookSize: '6.0',
      targetStitches: 100,
      targetRows: 50,
      status: 'active',
    });

    expect(result.success).toBe(true);
    expect(result.project).toEqual(
      expect.objectContaining({
        id: 42,
        user_id: 7,
        name: 'P1',
        hook_size: '6.0',
        target_stitches: 100,
        target_rows: 50,
        status: 'active',
        created_at: expect.any(String),
        updated_at: expect.any(String),
      })
    );
  });

  test('updateProject updates only provided fields and appends timestamp', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1 });
    const { databaseService, fakeDb } = await loadDatabaseService({ runAsync });

    const result = await databaseService.updateProject(9, {
      name: 'Updated Name',
      rows: 12,
      patternRows: '[1,2,3]',
    });

    expect(result).toEqual({ success: true, message: 'Project updated successfully' });
    expect(fakeDb.runAsync).toHaveBeenCalledWith(
      'UPDATE projects SET name = ?, rows = ?, pattern_rows = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      ['Updated Name', 12, '[1,2,3]', 9]
    );
  });

  test('updateProject returns no-op message when no updates are provided', async () => {
    const { databaseService, fakeDb } = await loadDatabaseService();

    const result = await databaseService.updateProject(9, {});

    expect(result).toEqual({ success: false, message: 'No updates to perform' });
    expect(fakeDb.runAsync).not.toHaveBeenCalledWith(expect.stringContaining('UPDATE projects'), expect.any(Array));
  });

  test('deleteProject remembers the deletion, then deletes events, subprojects, sessions, project', async () => {
    const runAsync = jest
      .fn()
      .mockResolvedValueOnce({ changes: 1 })
      .mockResolvedValueOnce({ changes: 5 })
      .mockResolvedValueOnce({ changes: 2 })
      .mockResolvedValueOnce({ changes: 3 })
      .mockResolvedValueOnce({ changes: 1 });
    const { databaseService, fakeDb } = await loadDatabaseService({ runAsync });

    const result = await databaseService.deleteProject(13);

    expect(result).toEqual({
      success: true,
      message: 'Project deleted successfully',
      changes: 1,
    });
    expect(fakeDb.runAsync.mock.calls.slice(-5)).toEqual([
      ['INSERT OR REPLACE INTO sync_tombstones (tbl, row_id, ident, user_id) VALUES (?, ?, ?, ?)', ['projects', 13, '', null]],
      ['DELETE FROM stitch_events WHERE CAST(project_id AS INTEGER) = ?', [13]],
      ['DELETE FROM subprojects WHERE project_id = ?', [13]],
      ['DELETE FROM sessions WHERE project_id = ?', [13]],
      ['DELETE FROM projects WHERE id = ?', [13]],
    ]);
  });

  test('createSubproject falls back to manual subproject object when SELECT returns no rows', async () => {
    const { databaseService } = await loadDatabaseService({
      runAsync: jest.fn().mockResolvedValue({ lastInsertRowId: 88 }),
      getAllAsync: jest.fn().mockResolvedValue([]),
    });

    const result = await databaseService.createSubproject(7, {
      name: 'Sleeve',
      description: 'Part A',
      targetStitches: 24,
      targetRows: 16,
      notes: 'track increases',
      status: 'active',
    });

    expect(result.success).toBe(true);
    expect(result.subproject).toEqual(
      expect.objectContaining({
        id: 88,
        project_id: 7,
        name: 'Sleeve',
        description: 'Part A',
        stitches: 0,
        rows: 0,
        target_stitches: 24,
        target_rows: 16,
        notes: 'track increases',
        status: 'active',
      })
    );
  });

  test('updateSubproject builds SQL from provided fields', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1 });
    const { databaseService, fakeDb } = await loadDatabaseService({ runAsync });

    const result = await databaseService.updateSubproject(21, {
      name: 'Updated Sleeve',
      stitches: 9,
      status: 'done',
    });

    expect(result).toEqual({ success: true, message: 'Subproject updated successfully' });
    expect(fakeDb.runAsync).toHaveBeenCalledWith(
      'UPDATE subprojects SET name = ?, stitches = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      ['Updated Sleeve', 9, 'done', 21]
    );
  });

  test('deleteSubproject returns delete result changes', async () => {
    const { databaseService } = await loadDatabaseService({
      runAsync: jest.fn().mockResolvedValue({ changes: 4 }),
    });

    const result = await databaseService.deleteSubproject(4);
    expect(result).toEqual({
      success: true,
      message: 'Subproject deleted successfully',
      changes: 4,
    });
  });

  test('getProjectSessions queries project and subproject sessions with limit', async () => {
    const rows = [
      {
        id: 1,
        scope_id: 3,
        start_time: '2026-01-01 12:00:00',
        end_time: null,
        total_stitches: 5,
        total_rows: 1,
        subproject_name: null,
        is_subproject: 0,
        project_name: 'Hat',
      },
    ];
    const { databaseService, fakeDb } = await loadDatabaseService({
      getAllAsync: jest.fn().mockResolvedValue(rows),
    });

    const result = await databaseService.getProjectSessions(3, 100);

    expect(fakeDb.getAllAsync).toHaveBeenCalledTimes(1);
    const [sql, params] = fakeDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('FROM sessions s');
    expect(sql).toContain('LEFT JOIN subprojects sp');
    expect(sql).toContain('WHERE s.project_id = ? OR s.project_id IN (SELECT id FROM subprojects WHERE project_id = ?)');
    expect(sql).toContain('LIMIT ?');
    expect(params).toEqual([3, 3, 100]);
    expect(result).toEqual(rows);
  });

  test('getProjectSessions clamps limit to 1–200', async () => {
    const getAllAsync = jest.fn().mockResolvedValue([]);
    const { databaseService, fakeDb } = await loadDatabaseService({ getAllAsync });

    await databaseService.getProjectSessions(1, 9999);
    expect(fakeDb.getAllAsync.mock.calls[0][1][2]).toBe(200);

    // 0 parses as 0 then `|| 50` applies before max(1, …) → effective 50
    await databaseService.getProjectSessions(1, 0);
    expect(fakeDb.getAllAsync.mock.calls[1][1][2]).toBe(50);

    await databaseService.getProjectSessions(1, -5);
    expect(fakeDb.getAllAsync.mock.calls[2][1][2]).toBe(1);
  });

  test('deleteSession remembers the deletion, removes stitch_events then session', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1 });
    const { databaseService, fakeDb } = await loadDatabaseService({ runAsync });

    await databaseService.deleteSession(55);

    expect(fakeDb.runAsync.mock.calls).toEqual([
      ['INSERT OR REPLACE INTO sync_tombstones (tbl, row_id, ident, user_id) VALUES (?, ?, ?, ?)', ['sessions', 55, '', null]],
      ['DELETE FROM stitch_events WHERE session_id = ?', [55]],
      ['DELETE FROM sessions WHERE id = ?', [55]],
    ]);
  });
  test('addStitchEvent stores a dashboard event linked to its counting session', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1 });
    const { databaseService, fakeDb } = await loadDatabaseService({ runAsync });

    const ts = Date.UTC(2026, 10, 20, 18, 0, 0);
    const res = await databaseService.addStitchEvent({
      id: 'e1', type: 'stitch', count: 1, ts, projectId: '3', subprojectId: '8', sessionId: 's42', source: 'device',
    });

    expect(res).toEqual({ success: true });
    const [sql, params] = fakeDb.runAsync.mock.calls[fakeDb.runAsync.mock.calls.length - 1];
    expect(sql).toContain('INSERT INTO stitch_events');
    expect(params).toEqual(['e1', '42', 's42', '3', '8', 'stitch', 1, 1, ts, new Date(ts).toISOString(), null, 'device']);
  });

  test('getStitchEvents maps rows to the dashboard event shape', async () => {
    const getAllAsync = jest.fn().mockResolvedValue([
      { id: 1, event_uid: 'e1', session_id: 42, session_key: 's42', project_id: 3, subproject_id: null, type: 'row', count: 1, ts: 1000, source: 'manual' },
    ]);
    const { databaseService } = await loadDatabaseService({ getAllAsync });

    const res = await databaseService.getStitchEvents(['3']);
    expect(res.success).toBe(true);
    expect(res.events).toEqual([
      { id: 'e1', type: 'row', count: 1, ts: 1000, projectId: '3', subprojectId: undefined, sessionId: 's42', stitchType: undefined, source: 'manual' },
    ]);
  });

  test('insertKeepingId reuses the original id when it is free', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 99 });
    const getAllAsync = jest.fn().mockResolvedValue([]);
    const { databaseService } = await loadDatabaseService({ runAsync, getAllAsync });

    const res = await databaseService.insertKeepingId(
      'projects', 'INSERT INTO projects (user_id, name) VALUES (?, ?)', ['u1', 'Scarf'], 5
    );
    expect(res.lastInsertRowId).toBe(5);
    expect(runAsync).toHaveBeenLastCalledWith('INSERT INTO projects (id, user_id, name) VALUES (?, ?, ?)', [5, 'u1', 'Scarf']);
  });

  test('insertKeepingId falls back to a new id when the original is taken', async () => {
    const runAsync = jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 99 });
    const getAllAsync = jest.fn().mockResolvedValue([{ id: 5 }]);
    const { databaseService } = await loadDatabaseService({ runAsync, getAllAsync });

    const res = await databaseService.insertKeepingId(
      'projects', 'INSERT INTO projects (user_id, name) VALUES (?, ?)', ['u1', 'Scarf'], 5
    );
    expect(res.lastInsertRowId).toBe(99);
    expect(runAsync).toHaveBeenLastCalledWith('INSERT INTO projects (user_id, name) VALUES (?, ?)', ['u1', 'Scarf']);
  });
});

