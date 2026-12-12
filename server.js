'use strict';
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || './storage');
const QUOTA_BYTES = Number(process.env.QUOTA_GB || 100) * 1024 ** 3;
const MAX_FILE_BYTES = 10 * 1024 ** 3;
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(STORAGE_DIR, { recursive: true });
fs.mkdirSync(path.join(STORAGE_DIR, 'tmp'), { recursive: true });

const db = new Database(path.join(DATA_DIR, 'popdrop.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS folders (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 path TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,path)
);
CREATE TABLE IF NOT EXISTS files (
 id TEXT PRIMARY KEY,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 original_name TEXT NOT NULL,
 stored_name TEXT NOT NULL,
 mime_type TEXT NOT NULL,
 size INTEGER NOT NULL,
 folder TEXT NOT NULL DEFAULT '/',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

const isProd = process.env.NODE_ENV === 'production';
if (isProd && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  console.error('SESSION_SECRET must be set to a random value of at least 32 characters in production.');
  process.exit(1);
}
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"]
} } }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(session({
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: DATA_DIR }),
  secret: process.env.SESSION_SECRET || 'development-only-change-this-secret-before-deploying',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: isProd, maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public'), { index: false, maxAge: isProd ? '1h' : 0 }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const upload = multer({
  dest: path.join(STORAGE_DIR, 'tmp'),
  limits: { fileSize: MAX_FILE_BYTES, files: 20 }
});
const countUsers = db.prepare('SELECT COUNT(*) AS count FROM users');
const usedBytes = db.prepare('SELECT COALESCE(SUM(size),0) AS used FROM files WHERE user_id = ?');
const listFiles = db.prepare('SELECT id, original_name AS name, mime_type AS mime, size, folder, created_at AS createdAt FROM files WHERE user_id = ? ORDER BY created_at DESC');
const getFile = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?');

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' });
  next();
}
function safeFolder(folder) {
  let value = String(folder || '/').replace(/\\/g, '/');
  if (!value.startsWith('/')) value = '/' + value;
  if (value.includes('..') || value.includes('\0')) throw new Error('ชื่อโฟลเดอร์ไม่ถูกต้อง');
  return value.replace(/\/{2,}/g, '/').slice(0, 240) || '/';
}
function safeName(name) {
  return path.basename(String(name || 'file')).replace(/[\r\n\0]/g, '_').slice(0, 240) || 'file';
}
function summary(userId) {
  const used = Number(usedBytes.get(userId).used);
  return { used, quota: QUOTA_BYTES, remaining: Math.max(0, QUOTA_BYTES - used), percent: Math.min(100, used / QUOTA_BYTES * 100) };
}
function asyncRoute(fn) { return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next); }

app.get('/api/status', (req, res) => {
  res.json({ setupRequired: countUsers.get().count === 0, authenticated: !!req.session.userId, quotaGB: Number(process.env.QUOTA_GB || 100) });
});
app.post('/api/setup', authLimiter, asyncRoute(async (req, res) => {
  if (countUsers.get().count !== 0) return res.status(403).json({ error: 'ระบบตั้งค่าบัญชีเริ่มต้นเสร็จแล้ว' });
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'กรุณากรอกอีเมลให้ถูกต้อง' });
  if (password.length < 12) return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 12 ตัวอักษร' });
  const hash = await bcrypt.hash(password, 12);
  const result = db.prepare('INSERT INTO users(email,password_hash) VALUES(?,?)').run(email, hash);
  req.session.userId = Number(result.lastInsertRowid);
  req.session.email = email;
  res.json({ ok: true });
}));
app.post('/api/login', authLimiter, asyncRoute(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) return res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'ไม่สามารถเริ่มเซสชันได้' });
    req.session.userId = user.id; req.session.email = user.email;
    req.session.save(() => res.json({ ok: true }));
  });
}));
app.post('/api/logout', requireAuth, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/me', requireAuth, (req, res) => res.json({ email: req.session.email, storage: summary(req.session.userId) }));
app.get('/api/files', requireAuth, (req, res) => {
  let folder;
  try { folder = safeFolder(req.query.folder || '/'); } catch { return res.status(400).json({ error: 'โฟลเดอร์ไม่ถูกต้อง' }); }
  const all = listFiles.all(req.session.userId);
  const folderRows = db.prepare('SELECT path FROM folders WHERE user_id = ?').all(req.session.userId);
  const folders = [...new Set(folderRows.map(row => row.path).filter(f => f !== folder && f.startsWith(folder === '/' ? '/' : folder + '/')).map(f => {
    const rest = f.slice(folder === '/' ? 1 : folder.length + 1);
    return rest.split('/')[0];
  }).filter(Boolean))].sort();
  res.json({ files: all.filter(f => f.folder === folder), folders, storage: summary(req.session.userId), currentFolder: folder });
});
app.post('/api/folders', requireAuth, (req, res) => {
  try {
    const parent = safeFolder(req.body.parent || '/');
    const name = safeName(req.body.name).replace(/[\/]/g, '').trim();
    if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อโฟลเดอร์' });
    const folder = (parent === '/' ? '' : parent) + '/' + name;
    db.prepare('INSERT OR IGNORE INTO folders(user_id,path) VALUES(?,?)').run(req.session.userId, folder);
    res.json({ ok: true, folder });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/upload', requireAuth, upload.array('files', 20), (req, res) => {
  const uploaded = req.files || [];
  try {
    const folder = safeFolder(req.body.folder || '/');
    const total = uploaded.reduce((sum, f) => sum + f.size, 0);
    if (summary(req.session.userId).used + total > QUOTA_BYTES) {
      uploaded.forEach(f => fs.rmSync(f.path, { force: true }));
      return res.status(413).json({ error: 'พื้นที่จัดเก็บไม่เพียงพอ กรุณาลบไฟล์หรือเพิ่มพื้นที่' });
    }
    const insert = db.prepare('INSERT INTO files(id,user_id,original_name,stored_name,mime_type,size,folder) VALUES(?,?,?,?,?,?,?)');
    const transaction = db.transaction(() => {
      for (const f of uploaded) {
        const id = crypto.randomUUID();
        const stored = id + path.extname(safeName(f.originalname)).slice(0, 16);
        fs.renameSync(f.path, path.join(STORAGE_DIR, stored));
        insert.run(id, req.session.userId, safeName(f.originalname), stored, f.mimetype || 'application/octet-stream', f.size, folder);
      }
    });
    transaction();
    res.json({ ok: true, count: uploaded.length, storage: summary(req.session.userId) });
  } catch (e) {
    uploaded.forEach(f => { try { fs.rmSync(f.path, { force: true }); } catch {} });
    res.status(400).json({ error: e.message || 'อัปโหลดไม่สำเร็จ' });
  }
});
app.get('/api/download/:id', requireAuth, (req, res) => {
  const file = getFile.get(req.params.id, req.session.userId);
  if (!file) return res.status(404).json({ error: 'ไม่พบไฟล์' });
  const full = path.join(STORAGE_DIR, path.basename(file.stored_name));
  if (!fs.existsSync(full)) return res.status(404).json({ error: 'ไม่พบข้อมูลไฟล์บนเซิร์ฟเวอร์' });
  res.download(full, file.original_name);
});
app.delete('/api/files/:id', requireAuth, (req, res) => {
  const file = getFile.get(req.params.id, req.session.userId);
  if (!file) return res.status(404).json({ error: 'ไม่พบไฟล์' });
  db.prepare('DELETE FROM files WHERE id = ? AND user_id = ?').run(file.id, req.session.userId);
  fs.rmSync(path.join(STORAGE_DIR, path.basename(file.stored_name)), { force: true });
  res.json({ ok: true, storage: summary(req.session.userId) });
});
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, req, res, next) => {
  console.error(err);
  if (err instanceof multer.MulterError) return res.status(413).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'ไฟล์ใหญ่เกิน 10 GB ต่อไฟล์' : 'อัปโหลดไฟล์ไม่สำเร็จ' });
  res.status(500).json({ error: 'เกิดข้อผิดพลาดในระบบ กรุณาลองอีกครั้ง' });
});
app.listen(PORT, () => console.log(`Popdrop is running on port ${PORT}`));
