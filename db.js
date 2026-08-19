const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATABASE_PATH = process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'hospital.db');
fs.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });

const db = new Database(DATABASE_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS patients (
    token     TEXT PRIMARY KEY,
    name      TEXT NOT NULL,
    name_en   TEXT,
    age       TEXT,
    gender    TEXT,
    test      TEXT,
    status    TEXT NOT NULL DEFAULT 'registered',
    times     TEXT NOT NULL DEFAULT '{}',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notices (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    date      TEXT,
    title     TEXT NOT NULL,
    title_en  TEXT,
    is_new    INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    name      TEXT NOT NULL,
    role      TEXT,
    status    TEXT NOT NULL DEFAULT 'active',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS activity_log (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    t         TEXT,
    text      TEXT NOT NULL,
    text_en   TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS counters (
    name  TEXT PRIMARY KEY,
    value INTEGER NOT NULL
  );
`);

// ---- one-time seed, mirrors the original hardcoded demo data ----
const patientCount = db.prepare('SELECT COUNT(*) AS c FROM patients').get().c;
if (patientCount === 0) {
  const seedPatients = [
    { token: 'A018', name: 'दीपक बोहरा', nameEn: 'Dipak Bohara', age: '34', gender: 'M', test: 'CBC', status: 'processing', times: { registered: '10:15 AM', collected: '10:25 AM' } },
    { token: 'A019', name: 'सीता चौधरी', nameEn: 'Sita Chaudhary', age: '29', gender: 'F', test: 'Blood Sugar', status: 'processing', times: { registered: '10:12 AM', collected: '10:22 AM' } },
    { token: 'A020', name: 'गीता रावल', nameEn: 'Gita Rawal', age: '41', gender: 'F', test: 'Widal Test', status: 'collected', times: { registered: '10:05 AM', collected: '10:20 AM' } },
    { token: 'A021', name: 'रमेश जोशी', nameEn: 'Ramesh Joshi', age: '52', gender: 'M', test: 'Thyroid Profile', status: 'collected', times: { registered: '10:00 AM', collected: '10:18 AM' } },
    { token: 'A022', name: 'हरि शाही', nameEn: 'Hari Shahi', age: '38', gender: 'M', test: 'Urine Routine', status: 'waiting', times: { registered: '09:58 AM' } },
    { token: 'A023', name: 'किरण बिष्ट', nameEn: 'Kiran Bista', age: '27', gender: 'M', test: 'CBC', status: 'review', times: { registered: '09:50 AM', collected: '10:05 AM', processing: '10:30 AM' } },
    { token: 'A024', name: 'पूजा जोशी', nameEn: 'Pooja Joshi', age: '31', gender: 'F', test: 'X-Ray', status: 'ready', times: { registered: '09:30 AM', collected: '09:45 AM', processing: '10:00 AM', review: '10:20 AM', ready: '10:35 AM' } },
  ];
  const insertPatient = db.prepare(`
    INSERT INTO patients (token, name, name_en, age, gender, test, status, times)
    VALUES (@token, @name, @nameEn, @age, @gender, @test, @status, @times)
  `);
  const insertMany = db.transaction((rows) => {
    for (const p of rows) insertPatient.run({ ...p, times: JSON.stringify(p.times) });
  });
  insertMany(seedPatients);

  const seedNotices = [
    { date: '२०८१/०५/२२', title: 'निःशुल्क स्वास्थ्य शिविर सूचना', titleEn: 'Free health camp notice', isNew: 1 },
    { date: '२०८१/०५/१८', title: 'प्रयोगशाला समय परिवर्तन सम्बन्धी', titleEn: 'Laboratory timing change', isNew: 0 },
    { date: '२०८१/०५/१०', title: 'डिजिटल हस्ताक्षर प्रणाली लागू', titleEn: 'Digital signature system enabled', isNew: 0 },
  ];
  const insertNotice = db.prepare('INSERT INTO notices (date, title, title_en, is_new) VALUES (@date, @title, @titleEn, @isNew)');
  seedNotices.forEach((n) => insertNotice.run(n));

  const seedUsers = [
    { name: 'रमेश शर्मा', role: 'प्रयोगशाला प्राविधिक' },
    { name: 'सुनिता कार्की', role: 'रिसेप्सनिस्ट' },
    { name: 'डा. अनिल श्रेष्ठ', role: 'प्याथोलोजिस्ट' },
  ];
  const insertUser = db.prepare('INSERT INTO users (name, role, status) VALUES (@name, @role, @status)');
  seedUsers.forEach((u) => insertUser.run({ ...u, status: 'active' }));

  const seedActivity = [
    { t: '10:30 AM', text: 'टोकन A018 — प्रशोधनमा राखियो', textEn: 'Token A018 — placed in processing' },
    { t: '10:20 AM', text: 'टोकन A020 — नमूना संकलित', textEn: 'Token A020 — sample collected' },
  ];
  const insertActivity = db.prepare('INSERT INTO activity_log (t, text, text_en) VALUES (@t, @text, @textEn)');
  // insert oldest first so DESC ordering later reproduces the original order
  [...seedActivity].reverse().forEach((a) => insertActivity.run(a));

  db.prepare('INSERT INTO counters (name, value) VALUES (?, ?)').run('token_seq', 24);
}

module.exports = db;
