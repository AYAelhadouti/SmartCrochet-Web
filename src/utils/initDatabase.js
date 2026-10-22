import * as SQLite from 'expo-sqlite';
import { Alert } from 'react-native';

export const initDatabase = async () => {
  try {
    console.log('Initialisation de la base de données...');
    
    const db = await SQLite.openDatabaseAsync('SmartCrochetDB');
    console.log('Base de données ouverte');
    
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Table users créée');
    
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        stitches INTEGER DEFAULT 0,
        rows INTEGER DEFAULT 0,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      );
    `);
    console.log('Table projects créée');
    
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        start_time DATETIME NOT NULL,
        end_time DATETIME,
        total_stitches INTEGER DEFAULT 0,
        total_rows INTEGER DEFAULT 0,
        FOREIGN KEY (project_id) REFERENCES projects (id)
      );
    `);
    console.log('Table sessions créée');
    
    const tables = await db.getAllAsync(
      "SELECT name FROM sqlite_master WHERE type='table'"
    );
    console.log('Tables disponibles:', tables);
    
    Alert.alert('Succès', 'Base de données initialisée avec ' + tables.length + ' tables');
    
    return db;
  } catch (error) {
    console.error('Erreur initialisation DB:', error);
    Alert.alert('Erreur', 'Impossible d\'initialiser la base de données: ' + error.message);
    throw error;
  }
};

export const testDatabase = async () => {
  try {
    const db = await initDatabase();
    
    await db.runAsync(
      'INSERT OR IGNORE INTO users (email, password, name) VALUES (?, ?, ?)',
      ['test@smartcrochet.com', 'test123', 'Utilisateur Test']
    );
    
    const users = await db.getAllAsync('SELECT * FROM users');
    console.log('Utilisateurs dans la DB:', users);
    
    Alert.alert('Test réussi', `Base de données fonctionnelle avec ${users.length} utilisateur(s)`);
    
    return users;
  } catch (error) {
    console.error('Test échoué:', error);
    Alert.alert('Test échoué', error.message);
  }
};