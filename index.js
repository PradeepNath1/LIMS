require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./db');

const PORT = process.env.PORT || 3000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

function nowTime() {
  const now = new Date();
  let h = now.getHours();
  const m = now.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function toPatient(row) {
  return {
    token: row.token,
    name: row.name,
    nameEn: row.name_en,
    age: row.age,
    gender: row.gender,
    test: row.test,
    status: row.status,
    times: JSON.parse(row.times || '{}'),
  };
}

function toNotice(row) {
  return { id: row.id, date: row.date, title: row.title, titleEn: row.title_en, isNew: !!row.is_new };
}

function toUser(row) {
  return { id: row.id, name: row.name, role: row.role, status: row.status };
}

function toActivity(row) {
  return { id: row.id, t: row.t, text: row.text, textEn: row.text_en };
}

function logActivity(text, textEn) {
  db.prepare('INSERT INTO activity_log (t, text, text_en) VALUES (?, ?, ?)').run(nowTime(), text, textEn || null);
  // keep only the most recent 50 rows so the table doesn't grow unbounded
  db.prepare(`
    DELETE FROM activity_log WHERE id NOT IN (
      SELECT id FROM activity_log ORDER BY id DESC LIMIT 50
    )
  `).run();
}

const statusMap = {
  registered: { ne: 'दर्ता भयो', en: 'Registered' },
  waiting: { ne: 'प्रतीक्षामा', en: 'Waiting' },
  collected: { ne: 'नमूना संकलित', en: 'Sample Collected' },
  processing: { ne: 'प्रशोधनमा', en: 'Processing' },
  review: { ne: 'डाक्टर प्रमाणिकरण', en: 'Doctor Verification' },
  ready: { ne: 'तयार', en: 'Ready' },
};
const statusOrder = ['registered', 'waiting', 'collected', 'processing', 'review', 'ready'];

// ---------------------------------------------------------------------------
// Health check
// ---------------------------------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', env: NODE_ENV, time: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// Patients
// ---------------------------------------------------------------------------
app.get('/api/patients', (req, res) => {
  const rows = db.prepare('SELECT * FROM patients ORDER BY created_at ASC').all();
  res.json(rows.map(toPatient));
});

app.post('/api/patients', (req, res) => {
  const { name, age, gender, test, contact } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: 'name is required' });

  const counter = db.prepare('SELECT value FROM counters WHERE name = ?').get('token_seq');
  const next = (counter ? counter.value : 24) + 1;
  db.prepare('UPDATE counters SET value = ? WHERE name = ?').run(next, 'token_seq');
  const token = 'A0' + next;

  const times = { registered: nowTime() };
  db.prepare(`
    INSERT INTO patients (token, name, name_en, age, gender, test, status, times)
    VALUES (?, ?, ?, ?, ?, ?, 'registered', ?)
  `).run(token, name.trim(), name.trim(), age || '—', gender || 'M', test || '', JSON.stringify(times));

  logActivity(`नयाँ बिरामी दर्ता — ${token}`, `New patient registered — ${token}`);

  const row = db.prepare('SELECT * FROM patients WHERE token = ?').get(token);
  res.status(201).json(toPatient(row));
});

app.get('/api/patients/:token', (req, res) => {
  const row = db.prepare('SELECT * FROM patients WHERE token = ?').get(req.params.token);
  if (!row) return res.status(404).json({ error: 'patient not found' });
  res.json(toPatient(row));
});

// Advance (or explicitly set) a patient's status
app.patch('/api/patients/:token/status', (req, res) => {
  const { token } = req.params;
  const row = db.prepare('SELECT * FROM patients WHERE token = ?').get(token);
  if (!row) return res.status(404).json({ error: 'patient not found' });

  let { status } = req.body || {};
  if (!status) {
    // no explicit status given -> advance to the next stage in the pipeline
    const idx = statusOrder.indexOf(row.status);
    status = statusOrder[idx + 1];
    if (!status) return res.status(400).json({ error: 'patient already at final status' });
  }
  if (!statusOrder.includes(status)) return res.status(400).json({ error: 'invalid status' });

  const times = JSON.parse(row.times || '{}');
  times[status] = nowTime();
  db.prepare('UPDATE patients SET status = ?, times = ? WHERE token = ?').run(status, JSON.stringify(times), token);

  const label = statusMap[status];
  logActivity(`टोकन ${token} — ${label.ne}`, `Token ${token} — ${label.en}`);

  const updated = db.prepare('SELECT * FROM patients WHERE token = ?').get(token);
  res.json(toPatient(updated));
});

// ---------------------------------------------------------------------------
// Notices
// ---------------------------------------------------------------------------
app.get('/api/notices', (req, res) => {
  const rows = db.prepare('SELECT * FROM notices ORDER BY id DESC').all();
  res.json(rows.map(toNotice));
});

app.post('/api/notices', (req, res) => {
  const { date, title, titleEn } = req.body || {};
  if (!title || !title.trim()) return res.status(400).json({ error: 'title is required' });
  const info = db.prepare('INSERT INTO notices (date, title, title_en, is_new) VALUES (?, ?, ?, 1)')
    .run(date || '', title.trim(), titleEn || null);
  const row = db.prepare('SELECT * FROM notices WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(toNotice(row));
});

app.delete('/api/notices/:id', (req, res) => {
  const info = db.prepare('DELETE FROM notices WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'notice not found' });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
app.get('/api/users', (req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY id ASC').all();
  res.json(rows.map(toUser));
});

app.post('/api/users', (req, res) => {
  const { name, role } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: 'name is required' });
  const info = db.prepare('INSERT INTO users (name, role, status) VALUES (?, ?, ?)').run(name.trim(), role || '', 'active');
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(toUser(row));
});

// ---------------------------------------------------------------------------
// Activity log
// ---------------------------------------------------------------------------
app.get('/api/activity', (req, res) => {
  const rows = db.prepare('SELECT * FROM activity_log ORDER BY id DESC LIMIT 8').all();
  res.json(rows.map(toActivity));
});

app.post('/api/activity', (req, res) => {
  const { text, textEn } = req.body || {};
  if (!text) return res.status(400).json({ error: 'text is required' });
  logActivity(text, textEn);
  const row = db.prepare('SELECT * FROM activity_log ORDER BY id DESC LIMIT 1').get();
  res.status(201).json(toActivity(row));
});

// Fallback: send the SPA shell for any non-API route
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Mahakali LIMS server running at http://localhost:${PORT} [${NODE_ENV}]`);
});
