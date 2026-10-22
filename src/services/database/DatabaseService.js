import * as SQLite from 'expo-sqlite';

class DatabaseService {
  constructor() {
    this.db = null;
    this.isInitialized = false;
    this.initPromise = this.initializeDatabase();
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

      await this.migratePatternRows();

    } catch (error) {
      console.error('Erreur création tables:', error);
      throw error;
    }
  }

  async migratePatternRows() {
    try {
      await this.db.execAsync(`ALTER TABLE projects ADD COLUMN pattern_rows TEXT DEFAULT '[]'`);
    } catch (e) {  }
    try {
      await this.db.execAsync(`ALTER TABLE subprojects ADD COLUMN pattern_rows TEXT DEFAULT '[]'`);
    } catch (e) {  }
  }

  async ensureInitialized() {
    if (!this.isInitialized) {
      await this.initPromise;
    }
    return true;
  }

  async executeSql(sql, params = []) {
    await this.ensureInitialized();
    try {
      const result = await this.db.runAsync(sql, params);
      return result;
    } catch (error) {
      console.error('SQL Error:', sql, params, error);
      throw error;
    }
  }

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
      const result = await this.executeSql(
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

  async deleteProject(projectId) {
    try {
      await this.ensureInitialized();
      console.log('Suppression projet ID:', projectId);

      await this.executeSql('DELETE FROM subprojects WHERE project_id = ?', [projectId]);
      await this.executeSql('DELETE FROM sessions WHERE project_id = ?', [projectId]);
      const result = await this.executeSql('DELETE FROM projects WHERE id = ?', [projectId]);

      return { success: true, message: 'Project deleted successfully', changes: result.changes };
    } catch (error) {
      console.error('Erreur suppression projet:', error);
      return { success: false, message: 'Error deleting project: ' + error.message };
    }
  }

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

  async createSubproject(projectId, subprojectData) {
    try {
      await this.ensureInitialized();
      const result = await this.executeSql(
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
      const result = await this.executeSql('DELETE FROM subprojects WHERE id = ?', [subprojectId]);
      return { success: true, message: 'Subproject deleted successfully', changes: result.changes };
    } catch (error) {
      console.error('Erreur suppression sous-projet:', error);
      return { success: false, message: 'Error deleting subproject: ' + error.message };
    }
  }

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
}

const databaseService = new DatabaseService();
export default databaseService;