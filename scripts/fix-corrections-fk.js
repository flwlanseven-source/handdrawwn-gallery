import Database from 'better-sqlite3';
const db = new Database('./data/gallery.db');

db.pragma('foreign_keys = OFF');

const checkSQL = String.fromCharCode(39) + 'work' + String.fromCharCode(39);
const charSQL = String.fromCharCode(39) + 'character' + String.fromCharCode(39);

db.exec(`CREATE TABLE corrections_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL CHECK(field_name IN (${checkSQL}, ${charSQL})),
  ai_value TEXT,
  corrected_value TEXT,
  color_histogram TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

db.exec('INSERT INTO corrections_new SELECT * FROM corrections');
db.exec('DROP TABLE corrections');
db.exec('ALTER TABLE corrections_new RENAME TO corrections');
db.pragma('foreign_keys = ON');

const schema = db.prepare("SELECT sql FROM sqlite_master WHERE name='corrections'").get();
console.log('New schema:', schema.sql);
const count = db.prepare('SELECT COUNT(*) as cnt FROM corrections').get();
console.log('Records preserved:', count.cnt);
db.close();
