import * as SQLite from 'expo-sqlite';
import { mergeSnapshots } from '../syncMerge';

// Ids in stitch_events are written as whole-number text ("2676211139"): that is
// stored correctly whether the column is INTEGER (this version) or TEXT (a table
// left by an older version), where a bound number could become "2676211139.0".
const idParam = (v) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.trunc(n)) : String(v);
};
// Reading back: "2676211139.0" / 2676211139 / "2676211139" -> "2676211139"
const idText = (v) => {
  if (v == null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.trunc(n)) : String(v);
};

class DatabaseService {
  constructor() {
    this.db = null;
    this.isInitialized = false;
    this.changeListeners = new Set();
    this.muteChanges = 0; // > 0 while a restore writes data that is already in the cloud
    this.initPromise = this.initializeDatabase();
  }

  /**
   * Called after every write to the user's crochet data (projects, parts,
   * sessions, stitch events). Used by the automatic cloud backup.
   * Returns an unsubscribe function.
   */
  onChange(listener) {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  notifyChange(sql) {
    if (this.muteChanges > 0 || this.changeListeners.size === 0) return;
    const m = /^\s*(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(\w+)/i.exec(sql);
    if (!m || m[2].toLowerCase() === 'users') return; // reads and login data don't need a backup
    this.changeListeners.forEach((fn) => { try { fn(m[2]); } catch (e) { /* ignore */ } });
  }

  async initializeDatabase() {
    try {
      console.log('Initialisation de la base de données...');
      this.db = await SQLite.openDatabaseAsync('SmartCrochetDB');
      console.log('Base de données ouverte');
      await this.createTables();
      this.isInitialized = true;
      console.log('Base de données initialisée avec succès');
      return true;
    } catch (error) {
      console.error('Erreur initialisation DB:', error);
      this.isInitialized = false;
      throw error;
    }
  }

  async createTables() {
    try {
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          name TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
      console.log('Table users créée');

      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS projects (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          hook_size TEXT,
          yarn_type TEXT,
          color TEXT,
          target_stitches INTEGER,
          target_rows INTEGER,
          pattern_url TEXT,
          notes TEXT,
          stitches INTEGER DEFAULT 0,
          rows INTEGER DEFAULT 0,
          status TEXT DEFAULT 'active',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
      console.log('Table projects créée');

      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER NOT NULL,
          start_time DATETIME NOT NULL,
          end_time DATETIME,
          total_stitches INTEGER DEFAULT 0,
          total_rows INTEGER DEFAULT 0,
          notes TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
      console.log('Table sessions créée');

      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS subprojects (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          stitches INTEGER DEFAULT 0,
          rows INTEGER DEFAULT 0,
          target_stitches INTEGER,
          target_rows INTEGER,
          notes TEXT,
          status TEXT DEFAULT 'active',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );
      `);
      console.log('Table subprojects créée');

      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS stitch_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id INTEGER NOT NULL,
          stitch_count INTEGER NOT NULL,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (session_id) REFERENCES sessions(id)
        );
      `);
      console.log('Table stitch_events créée');

      await this.migratePatternRows();
      await this.migrateStitchEvents();

      // Deleted projects / parts / sessions, so syncing with another device
      // doesn't bring them back (see src/services/syncMerge.js).
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS deleted_rows (
          tbl TEXT NOT NULL,
          row_id INTEGER NOT NULL,
          user_id TEXT,
          deleted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (tbl, row_id)
        );
      `);
      // v2: a deletion is remembered with the deleted row's identity (when it was
      // created / started), so it never removes a different row that happens to
      // have the same number on another device. ident '' = unknown (older data).
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS sync_tombstones (
          tbl TEXT NOT NULL,
          row_id INTEGER NOT NULL,
          ident TEXT NOT NULL DEFAULT '',
          user_id TEXT,
          deleted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (tbl, row_id, ident)
        );
      `);
      try {
        await this.db.execAsync(`INSERT OR IGNORE INTO sync_tombstones (tbl, row_id, ident, user_id)
          SELECT tbl, row_id, '', user_id FROM deleted_rows`);
      } catch (e) { /* nothing to copy */ }

    } catch (error) {
      console.error('Erreur création tables:', error);
      throw error;
    }
  }

  async migratePatternRows() {
    try {
      await this.db.execAsync(`ALTER TABLE projects ADD COLUMN pattern_rows TEXT DEFAULT '[]'`);
    } catch (e) { /* column already exists */ }
    try {
      await this.db.execAsync(`ALTER TABLE subprojects ADD COLUMN pattern_rows TEXT DEFAULT '[]'`);
    } catch (e) { /* column already exists */ }
  }

  /**
   * stitch_events v2: one row per counter change (stitch or row, +/-), used by the
   * Analytics dashboard. Old columns (session_id, stitch_count, timestamp) are kept
   * so older backups still restore; new columns are added in place.
   */
  async migrateStitchEvents() {
    // A browser that ran another version of the app at the same address can
    // already have a stitch_events table with different columns (e.g. the
    // dynamic-dashboard version). Add every column this version uses.
    const columns = [
      'session_id INTEGER DEFAULT 0',
      'stitch_count INTEGER DEFAULT 0',
      'timestamp DATETIME',
      'event_uid TEXT',
      'session_key TEXT',
      'project_id INTEGER',
      'subproject_id INTEGER',
      'type TEXT',
      'count INTEGER',
      'ts INTEGER',
      'stitch_type TEXT',
      'source TEXT',
    ];
    for (const col of columns) {
      try {
        await this.db.execAsync(`ALTER TABLE stitch_events ADD COLUMN ${col}`);
      } catch (e) { /* column already exists */ }
    }
    try {
      await this.db.execAsync('CREATE INDEX IF NOT EXISTS idx_stitch_events_project_ts ON stitch_events (project_id, ts)');
    } catch (e) { /* ignore */ }
    // Rows written by an older version have no event_uid: give them a stable one,
    // so syncing never counts them twice or merges them away.
    try {
      await this.db.execAsync("UPDATE stitch_events SET event_uid = 'legacy-' || id WHERE event_uid IS NULL AND id IS NOT NULL");
    } catch (e) { /* ignore */ }
  }

  async ensureInitialized() {
    if (!this.isInitialized) {
      await this.initPromise;
    }
    return true;
  }

  // for operations that modify data: INSERT, UPDATE, DELETE
  async executeSql(sql, params = []) {
    await this.ensureInitialized();
    try {
      const result = await this.db.runAsync(sql, params);
      this.notifyChange(sql);
      return result;
    } catch (error) {
      console.error('SQL Error:', sql, params, error);
      throw error;
    }
  }
// for operations that read data: SELECT
  async query(sql, params = []) {
    await this.ensureInitialized();
    try {
      const result = await this.db.getAllAsync(sql, params);
      return result;
    } catch (error) {
      console.error('Query Error:', sql, params, error);
      throw error;
    }
  }

  // ─── PROJECTS ────────────────────────────────────────────────────────────────

  async getProjectById(projectId) {
    try {
      await this.ensureInitialized();
      const projects = await this.query(`SELECT * FROM projects WHERE id = ?`, [projectId]);
      return projects.length > 0 ? projects[0] : null;
    } catch (error) {
      console.error('Erreur récupération projet:', error);
      return null;
    }
  }

  async getUserProjects(userId) {
    try {
      await this.ensureInitialized();
      const projects = await this.query(
        `SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC`,
        [userId]
      );
      return { success: true, projects: projects || [] };
    } catch (error) {
      console.error('Erreur récupération projets:', error);
      return { success: false, message: error.message, projects: [] };
    }
  }

  async createProject(userId, projectData) {
    try {
      await this.ensureInitialized();
      const result = await this.insertWithNewId('projects',
        `INSERT INTO projects (
          user_id, name, description, hook_size, yarn_type, color,
          target_stitches, target_rows, pattern_url, notes, stitches, rows, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          projectData.name,
          projectData.description || '',
          projectData.hookSize || '5.0',
          projectData.yarnType || '',
          projectData.color || '',
          projectData.targetStitches || null,
          projectData.targetRows || null,
          projectData.patternUrl || '',
          projectData.notes || '',
          projectData.stitches || 0,
          projectData.rows || 0,
          projectData.status || 'active'
        ]
      );

      const projects = await this.query(`SELECT * FROM projects WHERE id = ?`, [result.lastInsertRowId]);
      if (projects.length > 0) {
        return { success: true, project: projects[0], message: 'Project created successfully' };
      }

      return {
        success: true,
        project: {
          id: result.lastInsertRowId,
          user_id: userId,
          name: projectData.name,
          description: projectData.description || '',
          hook_size: projectData.hookSize || '5.0',
          yarn_type: projectData.yarnType || '',
          color: projectData.color || '',
          target_stitches: projectData.targetStitches || null,
          target_rows: projectData.targetRows || null,
          pattern_url: projectData.patternUrl || '',
          notes: projectData.notes || '',
          stitches: projectData.stitches || 0,
          rows: projectData.rows || 0,
          status: projectData.status || 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        },
        message: 'Project created successfully'
      };
    } catch (error) {
      console.error('Erreur création projet:', error);
      return { success: false, message: 'Error creating project: ' + error.message };
    }
  }

  async updateProject(projectId, updates) {
    try {
      await this.ensureInitialized();
      console.log('Mise à jour projet ID:', projectId, updates);

      const dbFields = [];
      const values = [];

      if (updates.name !== undefined)          { dbFields.push('name = ?');           values.push(updates.name); }
      if (updates.description !== undefined)   { dbFields.push('description = ?');    values.push(updates.description); }
      if (updates.hookSize !== undefined)      { dbFields.push('hook_size = ?');      values.push(updates.hookSize); }
      if (updates.yarnType !== undefined)      { dbFields.push('yarn_type = ?');      values.push(updates.yarnType); }
      if (updates.color !== undefined)         { dbFields.push('color = ?');          values.push(updates.color); }
      if (updates.targetStitches !== undefined){ dbFields.push('target_stitches = ?');values.push(updates.targetStitches); }
      if (updates.targetRows !== undefined)    { dbFields.push('target_rows = ?');    values.push(updates.targetRows); }
      if (updates.patternUrl !== undefined)    { dbFields.push('pattern_url = ?');    values.push(updates.patternUrl); }
      if (updates.notes !== undefined)         { dbFields.push('notes = ?');          values.push(updates.notes); }
      if (updates.status !== undefined)        { dbFields.push('status = ?');         values.push(updates.status); }
      if (updates.stitches !== undefined)      { dbFields.push('stitches = ?');       values.push(updates.stitches); }
      if (updates.rows !== undefined)          { dbFields.push('rows = ?');           values.push(updates.rows); }
      if (updates.patternRows !== undefined)   { dbFields.push('pattern_rows = ?');   values.push(updates.patternRows); }

      if (dbFields.length === 0) {
        return { success: false, message: 'No updates to perform' };
      }

      dbFields.push('updated_at = CURRENT_TIMESTAMP');
      values.push(projectId);

      const sql = `UPDATE projects SET ${dbFields.join(', ')} WHERE id = ?`;
      await this.executeSql(sql, values);

      return { success: true, message: 'Project updated successfully' };
    } catch (error) {
      console.error('Erreur mise à jour projet:', error);
      return { success: false, message: 'Error updating project: ' + error.message };
    }
  }

  /** Remember a deletion so a sync merge with another device doesn't undo it. */
  async rememberDeletion(tbl, rowId) {
    try {
      const ownerSql = {
        projects: 'SELECT user_id, created_at AS ident FROM projects WHERE id = ?',
        subprojects: 'SELECT p.user_id, sp.created_at AS ident FROM subprojects sp JOIN projects p ON p.id = sp.project_id WHERE sp.id = ?',
        sessions: `SELECT p.user_id, s.start_time AS ident FROM sessions s
          LEFT JOIN subprojects sp ON sp.id = s.project_id
          LEFT JOIN projects p ON p.id = CASE WHEN sp.id IS NOT NULL THEN sp.project_id ELSE s.project_id END
          WHERE s.id = ?`,
      }[tbl];
      const owner = ownerSql ? await this.query(ownerSql, [rowId]) : [];
      const userId = owner?.[0]?.user_id ?? null;
      const ident = owner?.[0]?.ident ?? null;
      await this.executeSql(
        'INSERT OR REPLACE INTO sync_tombstones (tbl, row_id, ident, user_id) VALUES (?, ?, ?, ?)',
        [tbl, Number(rowId), ident != null ? String(ident) : '', userId != null ? String(userId) : null]
      );
    } catch (e) { /* never block a delete */ }
  }

  async deleteProject(projectId) {
    try {
      await this.ensureInitialized();
      console.log('Suppression projet ID:', projectId);

      await this.rememberDeletion('projects', projectId);
      // Delete dashboard events and subprojects first (cascade-safe)
      await this.executeSql('DELETE FROM stitch_events WHERE CAST(project_id AS INTEGER) = ?', [projectId]);
      await this.executeSql('DELETE FROM subprojects WHERE project_id = ?', [projectId]);
      await this.executeSql('DELETE FROM sessions WHERE project_id = ?', [projectId]);
      const result = await this.executeSql('DELETE FROM projects WHERE id = ?', [projectId]);

      return { success: true, message: 'Project deleted successfully', changes: result.changes };
    } catch (error) {
      console.error('Erreur suppression projet:', error);
      return { success: false, message: 'Error deleting project: ' + error.message };
    }
  }

  // ─── SUBPROJECTS ─────────────────────────────────────────────────────────────

  async getSubprojectsByProjectId(projectId) {
    try {
      await this.ensureInitialized();
      const subprojects = await this.query(
        `SELECT * FROM subprojects WHERE project_id = ? ORDER BY created_at ASC`,
        [projectId]
      );
      return { success: true, subprojects: subprojects || [] };
    } catch (error) {
      console.error('Erreur récupération sous-projets:', error);
      return { success: false, message: error.message, subprojects: [] };
    }
  }

  async getSubprojectById(subprojectId) {
    try {
      await this.ensureInitialized();
      const rows = await this.query(`SELECT * FROM subprojects WHERE id = ?`, [subprojectId]);
      return rows.length > 0 ? rows[0] : null;
    } catch (error) {
      console.error('Erreur récupération sous-projet:', error);
      return null;
    }
  }

  /** All parts of all of this user's projects (for the Analytics dashboard). */
  async getUserSubprojects(userId) {
    try {
      await this.ensureInitialized();
      const subprojects = await this.query(
        `SELECT sp.* FROM subprojects sp
         JOIN projects p ON p.id = sp.project_id
         WHERE p.user_id = ?
         ORDER BY sp.created_at ASC`,
        [userId]
      );
      return { success: true, subprojects: subprojects || [] };
    } catch (error) {
      console.error('Erreur récupération sous-projets utilisateur:', error);
      return { success: false, message: error.message, subprojects: [] };
    }
  }

  async createSubproject(projectId, subprojectData) {
    try {
      await this.ensureInitialized();
      const result = await this.insertWithNewId('subprojects',
        `INSERT INTO subprojects (
          project_id, name, description, stitches, rows,
          target_stitches, target_rows, notes, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          subprojectData.name,
          subprojectData.description || '',
          subprojectData.stitches || 0,
          subprojectData.rows || 0,
          subprojectData.targetStitches || null,
          subprojectData.targetRows || null,
          subprojectData.notes || '',
          subprojectData.status || 'active'
        ]
      );

      const rows = await this.query(`SELECT * FROM subprojects WHERE id = ?`, [result.lastInsertRowId]);
      if (rows.length > 0) {
        return { success: true, subproject: rows[0], message: 'Subproject created successfully' };
      }

      return {
        success: true,
        subproject: {
          id: result.lastInsertRowId,
          project_id: projectId,
          name: subprojectData.name,
          description: subprojectData.description || '',
          stitches: 0,
          rows: 0,
          target_stitches: subprojectData.targetStitches || null,
          target_rows: subprojectData.targetRows || null,
          notes: subprojectData.notes || '',
          status: subprojectData.status || 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        },
        message: 'Subproject created successfully'
      };
    } catch (error) {
      console.error('Erreur création sous-projet:', error);
      return { success: false, message: 'Error creating subproject: ' + error.message };
    }
  }

  async updateSubproject(subprojectId, updates) {
    try {
      await this.ensureInitialized();

      const dbFields = [];
      const values = [];

      if (updates.name !== undefined)          { dbFields.push('name = ?');           values.push(updates.name); }
      if (updates.description !== undefined)   { dbFields.push('description = ?');    values.push(updates.description); }
      if (updates.stitches !== undefined)      { dbFields.push('stitches = ?');       values.push(updates.stitches); }
      if (updates.rows !== undefined)          { dbFields.push('rows = ?');           values.push(updates.rows); }
      if (updates.targetStitches !== undefined){ dbFields.push('target_stitches = ?');values.push(updates.targetStitches); }
      if (updates.targetRows !== undefined)    { dbFields.push('target_rows = ?');    values.push(updates.targetRows); }
      if (updates.notes !== undefined)         { dbFields.push('notes = ?');          values.push(updates.notes); }
      if (updates.status !== undefined)        { dbFields.push('status = ?');         values.push(updates.status); }
      if (updates.patternRows !== undefined)   { dbFields.push('pattern_rows = ?');   values.push(updates.patternRows); }

      if (dbFields.length === 0) {
        return { success: false, message: 'No updates to perform' };
      }

      dbFields.push('updated_at = CURRENT_TIMESTAMP');
      values.push(subprojectId);

      const sql = `UPDATE subprojects SET ${dbFields.join(', ')} WHERE id = ?`;
      await this.executeSql(sql, values);

      return { success: true, message: 'Subproject updated successfully' };
    } catch (error) {
      console.error('Erreur mise à jour sous-projet:', error);
      return { success: false, message: 'Error updating subproject: ' + error.message };
    }
  }

  async deleteSubproject(subprojectId) {
    try {
      await this.ensureInitialized();
      await this.rememberDeletion('subprojects', subprojectId);
      await this.executeSql('DELETE FROM stitch_events WHERE CAST(subproject_id AS INTEGER) = ?', [subprojectId]);
      const result = await this.executeSql('DELETE FROM subprojects WHERE id = ?', [subprojectId]);
      return { success: true, message: 'Subproject deleted successfully', changes: result.changes };
    } catch (error) {
      console.error('Erreur suppression sous-projet:', error);
      return { success: false, message: 'Error deleting subproject: ' + error.message };
    }
  }

  // ─── USERS ───────────────────────────────────────────────────────────────────

  async createUser(email, password, name) {
    try {
      await this.ensureInitialized();
      const result = await this.executeSql(
        'INSERT INTO users (email, password, name) VALUES (?, ?, ?)',
        [email, password, name]
      );
      return { success: true, userId: result.lastInsertRowId };
    } catch (error) {
      if (error.message.includes('UNIQUE')) {
        return { success: false, message: 'This email is already in use' };
      }
      return { success: false, message: error.message };
    }
  }

  async getUserByEmail(email) {
    try {
      await this.ensureInitialized();
      const users = await this.query('SELECT * FROM users WHERE email = ?', [email]);
      if (users.length > 0) {
        return { success: true, user: users[0] };
      }
      return { success: false, message: 'User not found' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  // ─── MISC ─────────────────────────────────────────────────────────────────────

  async checkDatabaseStatus() {
    try {
      await this.ensureInitialized();
      const tables = await this.query("SELECT name FROM sqlite_master WHERE type='table'");
      return {
        success: true,
        isInitialized: this.isInitialized,
        tables: tables.map(t => t.name),
        tableCount: tables.length
      };
    } catch (error) {
      return { success: false, isInitialized: this.isInitialized, error: error.message };
    }
  }

  // ─── SESSIONS ───────────────────────────────────────────────────────────────────

  /**
   * Save one dashboard event (see src/analytics/eventStore.js for the shape).
   * session_id links to the sessions table when the event happened in a counting
   * session ('s<id>' keys); otherwise it is 0 and session_key groups the events.
   */
  async addStitchEvent(event) {
    try {
      const m = /^s(\d+)$/.exec(String(event.sessionId || ''));
      await this.executeSql(
        `INSERT INTO stitch_events (
          event_uid, session_id, session_key, project_id, subproject_id,
          type, count, stitch_count, ts, timestamp, stitch_type, source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(event.id),
          m ? idParam(m[1]) : '0',
          String(event.sessionId),
          idParam(event.projectId),
          event.subprojectId != null ? idParam(event.subprojectId) : null,
          event.type,
          event.count,
          event.type === 'stitch' ? event.count : 0,
          event.ts,
          new Date(event.ts).toISOString(),
          event.stitchType || null,
          event.source || 'manual',
        ]
      );
      return { success: true };
    } catch (error) {
      console.error('Error saving stitch event:', error);
      return { success: false, message: error.message };
    }
  }

  /** Dashboard events of these projects, oldest first, in the eventStore shape. */
  async getStitchEvents(projectIds) {
    try {
      await this.ensureInitialized();
      const ids = (projectIds || []).map(Number).filter((n) => Number.isFinite(n));
      if (ids.length === 0) return { success: true, events: [] };
      const placeholders = ids.map(() => '?').join(', ');
      const rows = await this.query(
        `SELECT * FROM stitch_events WHERE CAST(project_id AS INTEGER) IN (${placeholders}) AND ts IS NOT NULL ORDER BY ts ASC`,
        ids
      );
      const events = (rows || []).map((r) => ({
        id: r.event_uid || `db${r.id}`,
        type: r.type || 'stitch',
        count: Number(r.count ?? r.stitch_count) || 0,
        ts: Number(r.ts),
        projectId: idText(r.project_id),
        subprojectId: idText(r.subproject_id),
        sessionId: r.session_key
          || (Number(r.session_id) ? `s${idText(r.session_id)}` : (r.session_id ? String(r.session_id) : `db${r.id}`)),
        stitchType: r.stitch_type || undefined,
        source: r.source || 'manual',
      }));
      // The same event stored twice (possible in data from older versions) is
      // counted once, exactly like the merge does, so all devices agree.
      const seen = new Set();
      const unique = events.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
      return { success: true, events: unique };
    } catch (error) {
      console.error('Error loading stitch events:', error);
      return { success: false, message: error.message, events: [] };
    }
  }

  async logStitchEvent(sessionId, stitchCount) {
    try {
        await this.executeSql(
            `INSERT INTO stitch_events (session_id, stitch_count) VALUES (?, ?)`,
            [sessionId, stitchCount]
        );
    } catch (error) {
        console.error('Error logging stitch event:', error);
    }
  }

  async startSession(projectId) {
    try {
        const result = await this.insertWithNewId('sessions',
            `INSERT INTO sessions (project_id, start_time) VALUES (?, CURRENT_TIMESTAMP)`,
            [projectId]
        );
        return result.lastInsertRowId;
    } catch (error) {
        console.error('Error starting session:', error);
        return null;
      }
  }

  async endSession(sessionId, totalStitches, totalRows) {
      try {
          await this.executeSql(
              `UPDATE sessions SET end_time = CURRENT_TIMESTAMP, total_stitches = ?, total_rows = ? WHERE id = ?`,
              [totalStitches, totalRows, sessionId]
          );
      } catch (error) {
          console.error('Error ending session:', error);
      }
  }

  /**
   * Sessions for a project: rows where project_id is this project or one of its subprojects.
   * Joins resolve names (whole project vs part).
   */
  async getProjectSessions(parentProjectId, limit = 50) {
    await this.ensureInitialized();
    const lim = Math.min(Math.max(1, parseInt(String(limit), 10) || 50), 200);
    const sql = `
      SELECT
        s.id,
        s.project_id AS scope_id,
        s.start_time,
        s.end_time,
        s.total_stitches,
        s.total_rows,
        sp.name AS subproject_name,
        CASE WHEN sp.id IS NOT NULL THEN 1 ELSE 0 END AS is_subproject,
        p.name AS project_name
      FROM sessions s
      LEFT JOIN subprojects sp ON sp.id = s.project_id
      LEFT JOIN projects p ON p.id = CASE WHEN sp.id IS NOT NULL THEN sp.project_id ELSE s.project_id END
      WHERE s.project_id = ? OR s.project_id IN (SELECT id FROM subprojects WHERE project_id = ?)
      ORDER BY datetime(s.start_time) DESC
      LIMIT ?
    `;
    return await this.query(sql, [parentProjectId, parentProjectId, lim]);
  }

  async deleteSession(sessionId) {
    await this.ensureInitialized();
    await this.rememberDeletion('sessions', sessionId);
    await this.executeSql('DELETE FROM stitch_events WHERE session_id = ?', [sessionId]);
    await this.executeSql('DELETE FROM sessions WHERE id = ?', [sessionId]);
  }

  async withTransaction(work) {
    await this.ensureInitialized();
    await this.db.execAsync('BEGIN');
    try {
      const result = await work();
      await this.db.execAsync('COMMIT');
      return result;
    } catch (error) {
      await this.db.execAsync('ROLLBACK');
      throw error;
    }
  }

  /**
   * Snapshot of this account's crochet data (not login credentials).
   * Session rows may point at a project id or a subproject id.
   */
  async exportUserData(userId) {
    await this.ensureInitialized();
    const projects = await this.query('SELECT * FROM projects WHERE user_id = ?', [userId]);
    const projectIds = projects.map((p) => p.id);
    let subprojects = [];
    if (projectIds.length > 0) {
      const placeholders = projectIds.map(() => '?').join(', ');
      subprojects = await this.query(
        `SELECT * FROM subprojects WHERE project_id IN (${placeholders})`,
        projectIds
      );
    }
    const scopeIds = [...projectIds, ...subprojects.map((s) => s.id)];
    let sessions = [];
    if (scopeIds.length > 0) {
      const placeholders = scopeIds.map(() => '?').join(', ');
      sessions = await this.query(
        `SELECT * FROM sessions WHERE project_id IN (${placeholders})`,
        scopeIds
      );
    }
    const sessionIds = sessions.map((s) => s.id);
    let stitchEvents = [];
    if (sessionIds.length > 0 || projectIds.length > 0) {
      // Old rows are linked by session only; dashboard rows also carry project_id.
      const sp = sessionIds.length ? sessionIds.map(() => '?').join(', ') : 'NULL';
      const pp = projectIds.length ? projectIds.map(() => '?').join(', ') : 'NULL';
      stitchEvents = await this.query(
        `SELECT * FROM stitch_events WHERE CAST(session_id AS INTEGER) IN (${sp}) OR CAST(project_id AS INTEGER) IN (${pp})`,
        [...sessionIds, ...projectIds]
      );
    }
    let deleted = { projects: [], subprojects: [], sessions: [] };
    try {
      const rows = await this.query('SELECT * FROM sync_tombstones WHERE user_id = ?', [String(userId)]);
      for (const r of rows || []) {
        if (deleted[r.tbl]) deleted[r.tbl].push(r.ident ? { id: Number(r.row_id), ident: String(r.ident) } : Number(r.row_id));
      }
    } catch (e) { /* older database without the table */ }
    return {
      version: 2,
      projects,
      subprojects,
      sessions,
      stitchEvents,
      deleted,
    };
  }

  /**
   * Combine another device's snapshot with this device's data instead of
   * replacing it (see syncMerge.js). Returns whether this device had data the
   * other one didn't (then it should upload the combined copy).
   */
  async mergeUserData(userId, remoteSnapshot) {
    const local = await this.exportUserData(userId);
    const { snapshot, localContributed } = mergeSnapshots(local, remoteSnapshot || {});
    await this.replaceUserData(userId, snapshot);
    const after = await this.exportUserData(userId);
    console.log(`[sync] merge: this device had ${local.projects.length} projects / ${local.stitchEvents.length} stitch events, `
      + `cloud had ${(remoteSnapshot?.projects || []).length} / ${(remoteSnapshot?.stitchEvents || []).length}, `
      + `combined ${snapshot.projects.length} / ${snapshot.stitchEvents.length}, saved here ${after.projects.length} / ${after.stitchEvents.length}`);
    if (after.stitchEvents.length < snapshot.stitchEvents.length) {
      console.warn('[sync] some stitch events were not saved on this device', {
        projectIds: snapshot.projects.map((p) => p.id),
        eventProjectIds: [...new Set(snapshot.stitchEvents.map((e) => e.project_id))],
      });
    }
    return { localContributed };
  }

  /**
   * Replace this account's local projects, parts, sessions, and stitch events
   * with a snapshot from backup. Ids are remapped so links stay intact.
   */
  async replaceUserData(userId, snapshot) {
    const projects = snapshot?.projects || [];
    const subprojects = snapshot?.subprojects || [];
    const sessions = snapshot?.sessions || [];
    const stitchEvents = snapshot?.stitchEvents || [];

    this.muteChanges += 1;
    try {
      await this.withTransaction(async () => {
        await this.executeSql(
          'DELETE FROM stitch_events WHERE CAST(project_id AS INTEGER) IN (SELECT id FROM projects WHERE user_id = ?)',
          [userId]
        );
        await this.executeSql(
          `DELETE FROM stitch_events WHERE session_id IN (
            SELECT id FROM sessions WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)
            OR project_id IN (
              SELECT id FROM subprojects WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)
            )
          )`,
          [userId, userId]
        );
        await this.executeSql(
          `DELETE FROM sessions WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)
            OR project_id IN (
              SELECT id FROM subprojects WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)
            )`,
          [userId, userId]
        );
        await this.executeSql(
          'DELETE FROM subprojects WHERE project_id IN (SELECT id FROM projects WHERE user_id = ?)',
          [userId]
        );
        await this.executeSql('DELETE FROM projects WHERE user_id = ?', [userId]);

        // Remembered deletions travel with the data.
        const deleted = snapshot?.deleted || {};
        try {
          await this.executeSql('DELETE FROM sync_tombstones WHERE user_id = ?', [String(userId)]);
          for (const tbl of ['projects', 'subprojects', 'sessions']) {
            for (const entry of deleted[tbl] || []) {
              const rowId = typeof entry === 'object' ? entry.id : entry;
              const ident = typeof entry === 'object' ? entry.ident : null;
              await this.executeSql(
                'INSERT OR REPLACE INTO sync_tombstones (tbl, row_id, ident, user_id) VALUES (?, ?, ?, ?)',
                [tbl, Number(rowId), ident != null ? String(ident) : '', String(userId)]
              );
            }
          }
        } catch (e) { /* older database without the table */ }

        const projectIdMap = new Map();
        for (const project of projects) {
          const result = await this.insertKeepingId('projects',
            `INSERT INTO projects (
              user_id, name, description, hook_size, yarn_type, color,
              target_stitches, target_rows, pattern_url, notes, stitches, rows, status,
              pattern_rows, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              project.name,
              project.description || '',
              project.hook_size || '5.0',
              project.yarn_type || '',
              project.color || '',
              project.target_stitches ?? null,
              project.target_rows ?? null,
              project.pattern_url || '',
              project.notes || '',
              project.stitches || 0,
              project.rows || 0,
              project.status || 'active',
              project.pattern_rows || '[]',
              project.created_at || null,
              project.updated_at || null,
            ],
            project.id
          );
          projectIdMap.set(Number(project.id), result.lastInsertRowId);
        }

        const subIdMap = new Map();
        const subprojectIds = new Set(subprojects.map((s) => Number(s.id)));
        for (const sub of subprojects) {
          const parentId = projectIdMap.get(Number(sub.project_id));
          if (parentId == null) continue;
          const result = await this.insertKeepingId('subprojects',
            `INSERT INTO subprojects (
              project_id, name, description, stitches, rows, target_stitches, target_rows,
              notes, status, pattern_rows, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              parentId,
              sub.name,
              sub.description || '',
              sub.stitches || 0,
              sub.rows || 0,
              sub.target_stitches ?? null,
              sub.target_rows ?? null,
              sub.notes || '',
              sub.status || 'active',
              sub.pattern_rows || '[]',
              sub.created_at || null,
              sub.updated_at || null,
            ],
            sub.id
          );
          subIdMap.set(Number(sub.id), result.lastInsertRowId);
        }

        const sessionIdMap = new Map();
        for (const session of sessions) {
          const scopeId = subprojectIds.has(Number(session.project_id))
            ? subIdMap.get(Number(session.project_id))
            : projectIdMap.get(Number(session.project_id));
          if (scopeId == null) continue;
          const result = await this.insertKeepingId('sessions',
            `INSERT INTO sessions (
              project_id, start_time, end_time, total_stitches, total_rows, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              scopeId,
              session.start_time,
              session.end_time ?? null,
              session.total_stitches || 0,
              session.total_rows || 0,
              session.notes || '',
              session.created_at || null,
            ],
            session.id
          );
          sessionIdMap.set(Number(session.id), result.lastInsertRowId);
        }

        for (const event of stitchEvents) {
          const sessionId = event.session_id ? sessionIdMap.get(Number(event.session_id)) : null;
          const projectId = event.project_id != null ? projectIdMap.get(Number(event.project_id)) : null;
          if (projectId == null) {
            // Old-style row (session only)
            if (sessionId == null) continue;
            try {
              await this.executeSql(
                'INSERT INTO stitch_events (session_id, stitch_count, timestamp) VALUES (?, ?, ?)',
                [sessionId, event.stitch_count, event.timestamp || null]
              );
            } catch (e) { /* old-style row (not used by the dashboard): skip */ }
            continue;
          }
          // Dashboard row: remap project, part and session ids.
          // Part not on this account (e.g. a part id from an older version of the
          // app): keep the stitch on its project rather than dropping it, so every
          // device counts the same stitches.
          const subprojectId = event.subproject_id != null && event.subproject_id !== ''
            ? (subIdMap.get(Number(event.subproject_id)) ?? null)
            : null;
          const linked = sessionId != null;
          await this.executeSql(
            `INSERT INTO stitch_events (
              event_uid, session_id, session_key, project_id, subproject_id,
              type, count, stitch_count, ts, timestamp, stitch_type, source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              event.event_uid || null,
              linked ? idParam(sessionId) : '0',
              // Same grouping key the sending device used, even when the session
              // itself isn't in the backup (see getStitchEvents).
              linked ? `s${sessionId}` : (event.session_key
                || (event.session_id
                  ? (Number.isNaN(Number(event.session_id)) ? String(event.session_id) : `s${idText(event.session_id)}`)
                  : null)),
              idParam(projectId),
              subprojectId != null ? idParam(subprojectId) : null,
              event.type || 'stitch',
              event.count ?? event.stitch_count ?? 0,
              event.stitch_count ?? 0,
              event.ts ?? null,
              event.timestamp || null,
              event.stitch_type || null,
              event.source || 'manual',
            ]
          );
        }
      });
    } finally {
      this.muteChanges -= 1;
    }
  }

  /**
   * INSERT that keeps the row's original id when it is free on this device, so
   * ids (and URLs like /projects/5) stay the same across devices after a restore.
   * Falls back to a new id if another account on this device already uses it.
   */
  async insertKeepingId(table, sql, params, wantedId) {
    const id = Number(wantedId);
    if (Number.isInteger(id) && id > 0) {
      const taken = await this.query(`SELECT id FROM ${table} WHERE id = ?`, [id]);
      if (!taken || taken.length === 0) {
        const withId = sql
          .replace(new RegExp(`INSERT INTO ${table} \\(`), `INSERT INTO ${table} (id, `)
          .replace(/VALUES \(/, 'VALUES (?, ');
        const result = await this.executeSql(withId, [id, ...params]);
        return { ...result, lastInsertRowId: id };
      }
    }
    return this.executeSql(sql, params);
  }

  /**
   * INSERT a new project / part / session with a random 10-digit id instead of
   * "next number": two devices adding rows between syncs (e.g. both starting a
   * counting session) then practically never pick the same id, so a sync never
   * has to renumber a row that is open on screen.
   */
  async insertWithNewId(table, sql, params) {
    for (let attempt = 0; ; attempt++) {
      const id = 1000000000 + Math.floor(Math.random() * 8999999999);
      const withId = sql
        .replace(new RegExp(`INSERT INTO ${table} \\(`), `INSERT INTO ${table} (id, `)
        .replace(/VALUES \(/, 'VALUES (?, ');
      try {
        return await this.executeSql(withId, [id, ...params]);
      } catch (e) {
        if (attempt >= 2 || !/UNIQUE|constraint/i.test(String(e?.message))) throw e;
      }
    }
  }

  /** True when this account has no projects on this device yet. */
  async hasLocalData(userId) {
    await this.ensureInitialized();
    const rows = await this.query('SELECT COUNT(*) AS n FROM projects WHERE user_id = ?', [userId]);
    return Number(rows?.[0]?.n) > 0;
  }
}


const databaseService = new DatabaseService();
export default databaseService;