const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const SECRET = process.env.JWT_SECRET || 'change-this-secret-in-production';
const PORT = process.env.PORT || 3000;
const db = new Database(path.join(__dirname, 'erp.db'));

// Roles (higher number = higher authority)
const LEVEL = { student: 1, teacher: 2, hod: 3, dean: 4, principal: 5 };
const ROLES = Object.keys(LEVEL);

db.exec(`CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  department TEXT,
  email TEXT,
  phone TEXT
)`);

// Safe migration for existing databases created before email/phone columns existed
const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map(c => c.name));
if (!userCols.has('email')) db.exec('ALTER TABLE users ADD COLUMN email TEXT');
if (!userCols.has('phone')) db.exec('ALTER TABLE users ADD COLUMN phone TEXT');

db.exec(`CREATE TABLE IF NOT EXISTS login_history(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, at TEXT NOT NULL, ip TEXT, agent TEXT)`);

db.exec(`CREATE TABLE IF NOT EXISTS password_resets(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  channel TEXT NOT NULL,
  target TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
)`);

// Seed demo users (password for all: pass123)
if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
  const ins = db.prepare('INSERT INTO users(username,password,name,role,department,email,phone) VALUES(?,?,?,?,?,?,?)');
  const h = bcrypt.hashSync('pass123', 10);
  [['principal1','Principal Kumar','principal',null,'principal@jeppiaarcollege.edu','9876543210'],
   ['dean1','Dean Meena','dean',null,'dean@jeppiaarcollege.edu','9876543211'],
   ['hod_cse','HOD Ravi','hod','CSE','hod.cse@jeppiaarcollege.edu','9876543212'],
   ['teacher1','Teacher Anitha','teacher','CSE','teacher1@jeppiaarcollege.edu','9876543213'],
  ].forEach(([u,n,r,d,e,p]) => ins.run(u,h,n,r,d,e,p));
  console.log('Seeded demo users. Password: pass123');
} else {
  const updDemo = db.prepare('UPDATE users SET email=COALESCE(email,?), phone=COALESCE(phone,?) WHERE username=?');
  [['principal1','principal@jeppiaarcollege.edu','9876543210'],
   ['dean1','dean@jeppiaarcollege.edu','9876543211'],
   ['hod_cse','hod.cse@jeppiaarcollege.edu','9876543212'],
   ['teacher1','teacher1@jeppiaarcollege.edu','9876543213'],
  ].forEach(([u,e,p]) => updDemo.run(e,p,u));
}

// ---- Student data (imported from data/students.json) ----
db.exec(`CREATE TABLE IF NOT EXISTS student_profile(
  user_id INTEGER PRIMARY KEY, reg_no TEXT UNIQUE NOT NULL, year INTEGER, section TEXT, dob TEXT, phone TEXT, email TEXT,
  father_phone TEXT, mother_phone TEXT, guardian_phone TEXT, stay TEXT)`);
const STUDENT_PASSWORD = 'jpr@123'; // common initial password for every student
function importStudents() {
  const file = path.join(__dirname, 'data', 'students.json');
  if (!fs.existsSync(file)) return;
  if (db.prepare('SELECT COUNT(*) c FROM student_profile').get().c > 0) return;
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  const hash = bcrypt.hashSync(STUDENT_PASSWORD, 10); // same password -> hash once
  const insU = db.prepare("INSERT OR IGNORE INTO users(username,password,name,role,department) VALUES(?,?,?,'student','CSE')");
  const getU = db.prepare('SELECT id FROM users WHERE username=?');
  const insP = db.prepare(`INSERT OR REPLACE INTO student_profile(user_id,reg_no,year,section,dob,phone,email,father_phone,mother_phone,guardian_phone,stay)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
  db.transaction(() => {
    db.prepare("DELETE FROM users WHERE username='student1'").run(); // old demo student
    for (const x of list) {
      insU.run(x.reg_no, hash, x.name);
      insP.run(getU.get(x.reg_no).id, x.reg_no, x.year, x.section, x.dob, x.phone, x.email, x.father_phone, x.mother_phone, x.guardian_phone, x.stay);
    }
  })();
  console.log(`Imported ${list.length} students. Login: Reg No / ${STUDENT_PASSWORD}`);
}
importStudents();

// ---- Fees & Pending List ----
db.exec(`CREATE TABLE IF NOT EXISTS fees(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE NOT NULL,
  reg_no TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026-2027',
  fee_type TEXT NOT NULL DEFAULT 'Tuition Fee',
  total_amount INTEGER NOT NULL DEFAULT 85000,
  paid_amount INTEGER NOT NULL DEFAULT 85000,
  pending_amount INTEGER NOT NULL DEFAULT 0,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'Paid',
  updated_at TEXT
)`);
function seedFees() {
  if (db.prepare('SELECT COUNT(*) c FROM fees').get().c > 0) return;
  const students = db.prepare(`SELECT u.id, p.reg_no, p.year, p.stay FROM users u JOIN student_profile p ON p.user_id=u.id ORDER BY p.reg_no`).all();
  if (!students.length) return;
  const ins = db.prepare(`INSERT OR IGNORE INTO fees(user_id,reg_no,academic_year,fee_type,total_amount,paid_amount,pending_amount,due_date,status,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`);
  const now = new Date().toISOString();
  db.transaction(() => {
    students.forEach((s, i) => {
      const isHostel = /hostel/i.test(s.stay || '');
      const total = isHostel ? 135000 : 85000;
      const feeType = isHostel ? 'Tuition + Hostel Fee' : 'Tuition & Exam Fee';
      const pending = (i % 6 === 0) ? ((i % 3 === 0) ? 25000 : (i % 2 === 0 ? 15000 : 12000)) : 0;
      const paid = total - pending;
      const status = pending > 0 ? 'Pending' : 'Paid';
      const due = pending > 0 ? '2026-12-31' : '';
      ins.run(s.id, s.reg_no, '2026-2027', feeType, total, paid, pending, due, status, now);
    });
  })();
}
seedFees();

// ---- Attendance Management (Staff: Principal, Dean, HOD, Teacher) ----
db.exec(`CREATE TABLE IF NOT EXISTS attendance_records(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reg_no TEXT NOT NULL,
  att_date TEXT NOT NULL,
  period TEXT NOT NULL,
  subject TEXT NOT NULL,
  att_type TEXT NOT NULL DEFAULT 'regular',
  status TEXT NOT NULL DEFAULT 'Present',
  marked_by TEXT,
  updated_at TEXT,
  UNIQUE(reg_no, att_date, period, att_type)
)`);
db.exec(`CREATE TABLE IF NOT EXISTS substitutions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  period TEXT NOT NULL,
  year INTEGER NOT NULL,
  section TEXT NOT NULL,
  subject TEXT NOT NULL,
  absent_staff TEXT NOT NULL,
  sub_staff TEXT NOT NULL,
  notes TEXT,
  created_by TEXT,
  created_at TEXT
)`);
db.exec(`CREATE TABLE IF NOT EXISTS holidays(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Academic'
)`);
db.exec(`CREATE TABLE IF NOT EXISTS syllabus(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  code TEXT NOT NULL,
  subject TEXT NOT NULL,
  unit TEXT NOT NULL,
  topic TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'In Progress',
  updated_by TEXT
)`);
function seedAttendanceMeta() {
  if (db.prepare('SELECT COUNT(*) c FROM holidays').get().c === 0) {
    const insH = db.prepare('INSERT OR IGNORE INTO holidays(date,title,type) VALUES(?,?,?)');
    [['2026-12-25', 'Christmas', 'Public Holiday'],
     ['2027-01-01', 'New Year Day', 'Public Holiday'],
     ['2027-01-14', 'Pongal', 'Festival Holiday'],
     ['2027-01-15', 'Thiruvalluvar Day', 'Festival Holiday'],
     ['2027-01-26', 'Republic Day', 'National Holiday'],
     ['2027-02-20', 'Annual Symposium / Tech Fest', 'College Event']
    ].forEach(([d, t, c]) => insH.run(d, t, c));
  }
  if (db.prepare('SELECT COUNT(*) c FROM syllabus').get().c === 0) {
    const insS = db.prepare('INSERT INTO syllabus(year,code,subject,unit,topic,status,updated_by) VALUES(?,?,?,?,?,?,?)');
    [[2, 'CS3491', 'Artificial Intelligence & ML', 'Unit I - Problem Solving', 'Search Algorithms & Heuristics', 'Completed', 'HOD Ravi'],
     [2, 'CS3491', 'Artificial Intelligence & ML', 'Unit II - Probabilistic Reasoning', 'Bayesian Networks & Inference', 'In Progress', 'Teacher Anitha'],
     [2, 'CS3452', 'Theory of Computation', 'Unit III - Context-Free Grammars', 'Pushdown Automata & Pumping Lemma', 'In Progress', 'Teacher Anitha'],
     [3, 'CS3691', 'Embedded Systems & IoT', 'Unit II - IoT Architecture', 'Protocols, MQTT & CoAP', 'Completed', 'HOD Ravi'],
     [3, 'CCS335', 'Cloud Computing (Elective)', 'Unit IV - Virtualization & Containers', 'Docker, Kubernetes & Serverless', 'In Progress', 'Teacher Anitha'],
     [4, 'CS3711', 'Project Work & Ethics', 'Phase I - Review', 'System Architecture & Prototype Demo', 'Completed', 'HOD Ravi']
    ].forEach(r => insS.run(...r));
  }
  if (db.prepare('SELECT COUNT(*) c FROM substitutions').get().c === 0) {
    db.prepare(`INSERT INTO substitutions(date,period,year,section,subject,absent_staff,sub_staff,notes,created_by,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`).run('2026-12-14', 'Period 3', 3, 'A', 'Embedded Systems & IoT', 'Teacher Anitha', 'HOD Ravi', 'Department Review Meeting', 'HOD Ravi', new Date().toISOString());
  }
}
seedAttendanceMeta();

// ---- Exam - CIA Marks ----
db.exec(`CREATE TABLE IF NOT EXISTS cia_marks(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  section TEXT NOT NULL,
  subject TEXT NOT NULL,
  exam_type TEXT NOT NULL,
  student_id INTEGER NOT NULL,
  reg_no TEXT NOT NULL,
  activity_mark INTEGER,
  retest_mark INTEGER,
  max_mark INTEGER NOT NULL DEFAULT 50,
  remarks TEXT,
  updated_by INTEGER,
  updated_at TEXT
)`);
function seedCiaMarks() {
  if (db.prepare('SELECT COUNT(*) c FROM cia_marks').get().c > 0) return;
  const students = db.prepare('SELECT u.id, p.reg_no, p.year, p.section FROM users u JOIN student_profile p ON p.user_id=u.id ORDER BY p.reg_no').all();
  if (!students.length) return;
  const subj = { 2: 'CS3301 · Data Structures', 3: 'CS3501 · Operating Systems', 4: 'CS3701 · Compiler Design' };
  const ins = db.prepare(`INSERT INTO cia_marks(year,section,subject,exam_type,student_id,reg_no,activity_mark,retest_mark,max_mark,remarks,updated_by,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
  const now = new Date().toISOString();
  db.transaction(() => {
    students.forEach((s, i) => {
      const incomplete = i % 9 === 0;
      const low = !incomplete && i % 13 === 4;
      const act = incomplete ? null : (low ? 19 + (i % 5) : 28 + (i % 21));
      const ret = low ? 32 + (i % 10) : null;
      const rem = incomplete ? 'Pending submission' : (low ? 'Retest cleared' : '');
      ins.run(s.year, s.section, subj[s.year] || 'CS3501 · Operating Systems', 'CIA 1', s.id, s.reg_no, act, ret, 50, rem, 1, now);
    });
  })();
}
seedCiaMarks();

// ---- Exam - SEA & Question Papers ----
db.exec(`CREATE TABLE IF NOT EXISTS sea_results(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  section TEXT NOT NULL,
  semester INTEGER NOT NULL,
  subject TEXT NOT NULL,
  student_id INTEGER NOT NULL,
  reg_no TEXT NOT NULL,
  grade TEXT NOT NULL,
  gpa REAL NOT NULL,
  arrears INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
)`);
db.exec(`CREATE TABLE IF NOT EXISTS question_papers(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,
  subject TEXT NOT NULL,
  year INTEGER NOT NULL,
  semester INTEGER NOT NULL,
  exam_session TEXT NOT NULL,
  regulation TEXT NOT NULL DEFAULT 'R2021',
  notes TEXT
)`);
function seedSeaMeta() {
  if (db.prepare('SELECT COUNT(*) c FROM sea_results').get().c === 0) {
    const students = db.prepare('SELECT u.id, p.reg_no, p.year, p.section FROM users u JOIN student_profile p ON p.user_id=u.id ORDER BY p.reg_no').all();
    if (students.length) {
      const subj = { 2: ['CS3301 · Data Structures', 3], 3: ['CS3501 · Operating Systems', 5], 4: ['CS3701 · Compiler Design', 7] };
      const grades = [['O', 9.4], ['A+', 8.8], ['A', 8.1], ['B+', 7.14], ['B', 6.56], ['C', 5.98], ['RA', 5.2]];
      const ins = db.prepare(`INSERT INTO sea_results(year,section,semester,subject,student_id,reg_no,grade,gpa,arrears,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)`);
      const now = new Date().toISOString();
      db.transaction(() => {
        students.forEach((s, i) => {
          const [sub, sem] = subj[s.year] || ['CS3501 · Operating Systems', 5];
          const [g, gp] = (i % 12 === 0) ? ['RA', 5.2] : grades[i % 6];
          ins.run(s.year, s.section, sem, sub, s.id, s.reg_no, g, gp, g === 'RA' ? 1 : 0, now);
        });
      })();
    }
  }
  if (db.prepare('SELECT COUNT(*) c FROM question_papers').get().c === 0) {
    const insQ = db.prepare('INSERT INTO question_papers(code,subject,year,semester,exam_session,regulation,notes) VALUES(?,?,?,?,?,?,?)');
    [['CS3701', 'Compiler Design', 4, 7, 'Nov / Dec 2025', 'R2021', 'Part A & B with lexical / parsing problems'],
     ['CS3702', 'Cryptography & Network Security', 4, 7, 'Apr / May 2025', 'R2021', 'RSA, AES & digital signature questions'],
     ['CS3501', 'Operating Systems', 3, 5, 'Nov / Dec 2025', 'R2021', 'Deadlock, paging & scheduling case studies'],
     ['CS3502', 'Database Management Systems', 3, 5, 'Apr / May 2025', 'R2021', 'Normalization, SQL & B+ tree questions'],
     ['CS3301', 'Data Structures', 2, 3, 'Nov / Dec 2025', 'R2021', 'Trees, graphs & hashing solved set'],
     ['CS3302', 'Object Oriented Programming', 2, 3, 'Apr / May 2025', 'R2021', 'Java generics, streams & exception handling']
    ].forEach(r => insQ.run(...r));
  }
}
seedSeaMeta();

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---- Middleware ----
function auth(req, res, next) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  try { req.user = jwt.verify(t, SECRET); next(); }
  catch { res.status(401).json({ error: 'Login required' }); }
}
const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Access denied' });

// ---- Helpers for Register Number lookup, masking, and OTP delivery ----
function cleanPhone(raw) {
  const parts = String(raw || '').split(/[\/,]/).map(s => s.trim()).filter(Boolean);
  for (const p of parts) {
    const digits = p.replace(/[^\d+]/g, '');
    if (digits.replace(/\D/g, '').length >= 7) return digits;
  }
  return '';
}
function cleanEmail(raw) {
  const s = String(raw || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '';
}
function maskEmail(email) {
  if (!email) return null;
  const [user, dom] = email.split('@');
  const head = user.slice(0, 2);
  const tail = user.length > 3 ? user.slice(-1) : '';
  return `${head}${'*'.repeat(Math.max(3, user.length - head.length - tail.length))}${tail}@${dom}`;
}
function maskPhone(phone) {
  if (!phone) return null;
  const d = phone.replace(/\D/g, '');
  return d.length <= 4 ? '*'.repeat(d.length) : `${'*'.repeat(d.length - 4)}${d.slice(-4)}`;
}
function findAccount(regNo) {
  const key = String(regNo || '').trim();
  if (!key) return null;
  const row = db.prepare(`
    SELECT u.id, u.username, u.name, u.role, u.department,
      COALESCE(NULLIF(u.email,''), p.email) AS email,
      COALESCE(NULLIF(u.phone,''), p.phone) AS phone
    FROM users u
    LEFT JOIN student_profile p ON p.user_id = u.id
    WHERE u.username = ? COLLATE NOCASE OR p.reg_no = ? COLLATE NOCASE
    LIMIT 1
  `).get(key, key);
  if (!row) return null;
  return { ...row, email: cleanEmail(row.email), phone: cleanPhone(row.phone) };
}
async function deliverOtp(channel, target, otp, user) {
  const subject = 'College ERP - Password Reset OTP';
  const text = `Hi ${user.name}, your College ERP password reset OTP is ${otp}. It is valid for 10 minutes.`;
  if (channel === 'email') {
    if (process.env.RESEND_API_KEY) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM || 'College ERP <onboarding@resend.dev>', to: [target], subject, text })
      });
      if (!r.ok) throw new Error('Email provider rejected request');
      return { delivery: 'live' };
    }
    if (process.env.EMAIL_WEBHOOK_URL) {
      const r = await fetch(process.env.EMAIL_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: target, subject, text, otp, regNo: user.username })
      });
      if (!r.ok) throw new Error('Email webhook failed');
      return { delivery: 'live' };
    }
  } else if (channel === 'phone') {
    const sid = process.env.TWILIO_ACCOUNT_SID, tok = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
    if (sid && tok && from) {
      const to = target.startsWith('+') ? target : `+91${target.replace(/\D/g, '')}`;
      const body = new URLSearchParams({ To: to, From: from, Body: text });
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${tok}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
        body
      });
      if (!r.ok) throw new Error('SMS provider rejected request');
      return { delivery: 'live' };
    }
    if (process.env.SMS_WEBHOOK_URL) {
      const r = await fetch(process.env.SMS_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: target, message: text, otp, regNo: user.username })
      });
      if (!r.ok) throw new Error('SMS webhook failed');
      return { delivery: 'live' };
    }
  }
  console.log(`[OTP:${channel.toUpperCase()}] RegNo=${user.username} Target=${target} OTP=${otp}`);
  return { delivery: 'demo' };
}
function checkOtpRow(userId, otp) {
  const code = String(otp || '').trim();
  if (!/^\d{6}$/.test(code)) return { error: 'Please enter a valid 6-digit OTP' };
  const row = db.prepare('SELECT * FROM password_resets WHERE user_id=? AND used=0 ORDER BY id DESC LIMIT 1').get(userId);
  if (!row) return { error: 'No active OTP found. Please request a new OTP.' };
  if (Date.now() > row.expires_at) {
    db.prepare('UPDATE password_resets SET used=1 WHERE id=?').run(row.id);
    return { error: 'OTP has expired. Please request a new OTP.' };
  }
  if (row.attempts >= 5) {
    db.prepare('UPDATE password_resets SET used=1 WHERE id=?').run(row.id);
    return { error: 'Too many invalid attempts. Please request a new OTP.' };
  }
  if (!bcrypt.compareSync(code, row.otp_hash)) {
    db.prepare('UPDATE password_resets SET attempts=attempts+1 WHERE id=?').run(row.id);
    const left = Math.max(0, 4 - row.attempts);
    return { error: left ? `Invalid OTP (${left} attempt${left === 1 ? '' : 's'} left)` : 'Too many invalid attempts. Please request a new OTP.' };
  }
  return { row };
}

// ---- Routes ----
app.post('/api/login', (req, res) => {
  const b = req.body || {};
  const regNo = String(b.regNo || b.username || '').trim();
  const password = b.password || '';
  const u = db.prepare('SELECT * FROM users WHERE username=? COLLATE NOCASE').get(regNo);
  if (!u || !bcrypt.compareSync(password, u.password))
    return res.status(400).json({ error: 'Invalid register number or password' });
  const prev = db.prepare('SELECT at FROM login_history WHERE user_id=? ORDER BY id DESC LIMIT 1').get(u.id);
  const now = new Date().toISOString();
  db.prepare('INSERT INTO login_history(user_id,at,ip,agent) VALUES(?,?,?,?)')
    .run(u.id, now, req.ip || '', String(req.headers['user-agent'] || '').slice(0, 160));
  const user = { id: u.id, name: u.name, role: u.role, department: u.department, empNo: u.role === 'student' ? u.username : 10000 + u.id, last: prev ? prev.at : now };
  res.json({ token: jwt.sign(user, SECRET, { expiresIn: '8h' }), user });
});

app.post('/api/forgot-password/lookup', (req, res) => {
  const acc = findAccount((req.body || {}).regNo);
  if (!acc) return res.status(404).json({ error: 'No account found with this Register Number' });
  const channels = { email: maskEmail(acc.email), phone: maskPhone(acc.phone) };
  if (!channels.email && !channels.phone)
    return res.status(400).json({ error: 'No email ID or mobile number is registered for this account. Contact your HOD or admin.' });
  res.json({ ok: true, regNo: acc.username, name: acc.name, channels });
});

app.post('/api/forgot-password/send-otp', async (req, res) => {
  const b = req.body || {};
  const channel = b.channel === 'phone' ? 'phone' : (b.channel === 'email' ? 'email' : '');
  if (!channel) return res.status(400).json({ error: 'Choose Email ID or Mobile Number' });
  const acc = findAccount(b.regNo);
  if (!acc) return res.status(404).json({ error: 'No account found with this Register Number' });
  const target = channel === 'email' ? acc.email : acc.phone;
  if (!target) return res.status(400).json({ error: `No ${channel === 'email' ? 'email ID' : 'mobile number'} registered for this account` });

  const latest = db.prepare('SELECT created_at FROM password_resets WHERE user_id=? AND used=0 ORDER BY id DESC LIMIT 1').get(acc.id);
  if (latest && Date.now() - latest.created_at < 30000) {
    const wait = Math.ceil((30000 - (Date.now() - latest.created_at)) / 1000);
    return res.status(429).json({ error: `Please wait ${wait}s before requesting another OTP` });
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  const otpHash = bcrypt.hashSync(otp, 8);
  const now = Date.now();
  try {
    const result = await deliverOtp(channel, target, otp, acc);
    db.transaction(() => {
      db.prepare('UPDATE password_resets SET used=1 WHERE user_id=? AND used=0').run(acc.id);
      db.prepare('INSERT INTO password_resets(user_id,channel,target,otp_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)')
        .run(acc.id, channel, target, otpHash, now + 10 * 60 * 1000, now);
    })();
    const maskedTarget = channel === 'email' ? maskEmail(target) : maskPhone(target);
    res.json({
      ok: true,
      channel,
      maskedTarget,
      expiresInMinutes: 10,
      delivery: result.delivery,
      ...(result.delivery === 'demo' ? { demoOtp: otp } : {})
    });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Failed to send OTP' });
  }
});

app.post('/api/forgot-password/verify-otp', (req, res) => {
  const b = req.body || {};
  const acc = findAccount(b.regNo);
  if (!acc) return res.status(404).json({ error: 'No account found with this Register Number' });
  const check = checkOtpRow(acc.id, b.otp);
  if (check.error) return res.status(400).json({ error: check.error });
  res.json({ ok: true });
});

app.post('/api/forgot-password/reset', (req, res) => {
  const b = req.body || {};
  const acc = findAccount(b.regNo);
  if (!acc) return res.status(404).json({ error: 'No account found with this Register Number' });
  const newPassword = String(b.newPassword || '');
  if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const check = checkOtpRow(acc.id, b.otp);
  if (check.error) return res.status(400).json({ error: check.error });
  db.transaction(() => {
    db.prepare('UPDATE users SET password=? WHERE id=?').run(bcrypt.hashSync(newPassword, 10), acc.id);
    db.prepare('UPDATE password_resets SET used=1 WHERE id=?').run(check.row.id);
  })();
  res.json({ ok: true, message: 'Password reset successfully. You can now sign in.' });
});

app.get('/api/history', auth, (req, res) =>
  res.json(db.prepare('SELECT at,ip,agent FROM login_history WHERE user_id=? ORDER BY id DESC LIMIT 50').all(req.user.id)));

app.get('/api/students', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  res.json(db.prepare(`SELECT u.id,u.name,u.department,p.reg_no,p.year,p.section,p.dob,p.phone,p.email,p.father_phone,p.mother_phone,p.guardian_phone,p.stay
    FROM users u JOIN student_profile p ON p.user_id=u.id WHERE (? IS NULL OR u.department=?) ORDER BY p.year DESC,p.section,u.name`).all(dept, dept));
});
app.get('/api/profile', auth, (req, res) =>
  res.json(db.prepare('SELECT * FROM student_profile WHERE user_id=?').get(req.user.id) || null));

app.get('/api/fees/pending', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const showAll = req.query.all === '1';
  const rows = db.prepare(`
    SELECT f.user_id, u.name, u.department, p.reg_no, p.year, p.section, p.phone, p.stay,
      f.academic_year, f.fee_type, f.total_amount, f.paid_amount, f.pending_amount, f.due_date, f.status, f.updated_at
    FROM fees f
    JOIN users u ON u.id = f.user_id
    JOIN student_profile p ON p.user_id = f.user_id
    WHERE (? IS NULL OR u.department = ?)
      AND (? = 1 OR f.pending_amount > 0)
    ORDER BY f.pending_amount DESC, p.year DESC, p.section, u.name
  `).all(dept, dept, showAll ? 1 : 0);
  const pendingRows = rows.filter(r => r.pending_amount > 0);
  const totalPendingAmount = pendingRows.reduce((sum, r) => sum + (r.pending_amount || 0), 0);
  res.json({ rows, summary: { totalPendingStudents: pendingRows.length, totalPendingAmount } });
});

app.get('/api/fees/my', auth, (req, res) => {
  const row = db.prepare(`
    SELECT f.user_id, u.name, u.department, p.reg_no, p.year, p.section, p.stay,
      f.academic_year, f.fee_type, f.total_amount, f.paid_amount, f.pending_amount, f.due_date, f.status, f.updated_at
    FROM fees f
    JOIN users u ON u.id = f.user_id
    JOIN student_profile p ON p.user_id = f.user_id
    WHERE f.user_id = ?
  `).get(req.user.id);
  res.json(row || null);
});

app.post('/api/fees/update', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const userId = Number(b.userId);
  const total = Math.round(Number(b.totalAmount));
  const paid = Math.round(Number(b.paidAmount));
  if (!Number.isInteger(userId) || userId <= 0 || !Number.isFinite(total) || total < 0 || !Number.isFinite(paid) || paid < 0)
    return res.status(400).json({ error: 'Valid student and fee amounts are required' });
  if (paid > total) return res.status(400).json({ error: 'Paid amount cannot exceed total amount' });
  const stu = db.prepare('SELECT u.id, u.department, p.reg_no FROM users u JOIN student_profile p ON p.user_id=u.id WHERE u.id=?').get(userId);
  if (!stu) return res.status(404).json({ error: 'Student not found' });
  if ((req.user.role === 'hod' || req.user.role === 'teacher') && stu.department !== req.user.department)
    return res.status(403).json({ error: 'Access denied' });
  const pending = total - paid;
  const status = pending > 0 ? 'Pending' : 'Paid';
  const feeType = String(b.feeType || 'Tuition & Exam Fee').trim() || 'Tuition & Exam Fee';
  const dueDate = pending > 0 ? String(b.dueDate || '2026-12-31').trim() : '';
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO fees(user_id,reg_no,academic_year,fee_type,total_amount,paid_amount,pending_amount,due_date,status,updated_at)
    VALUES(?,?,'2026-2027',?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET
      fee_type=excluded.fee_type, total_amount=excluded.total_amount, paid_amount=excluded.paid_amount,
      pending_amount=excluded.pending_amount, due_date=excluded.due_date, status=excluded.status, updated_at=excluded.updated_at
  `).run(stu.id, stu.reg_no, feeType, total, paid, pending, dueDate, status, now);
  res.json({ ok: true, pendingAmount: pending, status });
});

// ---- Attendance Routes ----
app.get('/api/attendance/sheet', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const year = Number(req.query.year) || 3;
  const section = String(req.query.section || 'A').toUpperCase();
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  const period = String(req.query.period || 'Period 1');
  const attType = ['regular', 'elective', 'special'].includes(req.query.type) ? req.query.type : 'regular';
  const students = db.prepare(`
    SELECT u.id, u.name, p.reg_no, p.year, p.section,
      COALESCE(ar.status, 'Present') AS status,
      COALESCE(ar.subject, '') AS saved_subject
    FROM users u
    JOIN student_profile p ON p.user_id = u.id
    LEFT JOIN attendance_records ar ON ar.reg_no = p.reg_no AND ar.att_date = ? AND ar.period = ? AND ar.att_type = ?
    WHERE (? IS NULL OR u.department = ?) AND p.year = ? AND p.section = ?
    ORDER BY p.reg_no
  `).all(date, period, attType, dept, dept, year, section);
  res.json({ date, year, section, period, attType, students });
});

app.post('/api/attendance/mark', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const date = String(b.date || '').trim();
  const period = String(b.period || 'Period 1').trim();
  const subject = String(b.subject || 'CSE Core').trim();
  const attType = ['regular', 'elective', 'special'].includes(b.attType) ? b.attType : 'regular';
  const entries = Array.isArray(b.entries) ? b.entries : [];
  if (!date || !entries.length) return res.status(400).json({ error: 'Date and student entries are required' });
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO attendance_records(reg_no,att_date,period,subject,att_type,status,marked_by,updated_at)
    VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(reg_no,att_date,period,att_type) DO UPDATE SET
      subject=excluded.subject, status=excluded.status, marked_by=excluded.marked_by, updated_at=excluded.updated_at
  `);
  db.transaction(() => {
    for (const e of entries) {
      const st = ['Present', 'Absent', 'OD'].includes(e.status) ? e.status : 'Present';
      if (e.regNo) stmt.run(String(e.regNo), date, period, subject, attType, st, req.user.name, now);
    }
  })();
  res.json({ ok: true, count: entries.length });
});

app.get('/api/attendance/substitutions', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) =>
  res.json(db.prepare('SELECT id, date AS sub_date, period, year, section, subject, absent_staff AS original_staff, sub_staff AS substitute_staff, notes AS reason, created_by, created_at FROM substitutions ORDER BY date DESC, id DESC LIMIT 50').all()));

app.post('/api/attendance/substitutions', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const subDate = String(b.subDate || '').trim();
  const period = String(b.period || '').trim();
  const year = Number(b.year) || 2;
  const section = String(b.section || 'A').trim();
  const subject = String(b.subject || '').trim();
  const originalStaff = String(b.originalStaff || '').trim();
  const substituteStaff = String(b.substituteStaff || '').trim();
  const reason = String(b.reason || '').trim();
  if (!subDate || !period || !subject || !originalStaff || !substituteStaff)
    return res.status(400).json({ error: 'All substitution fields are required' });
  db.prepare(`INSERT INTO substitutions(date,period,year,section,subject,absent_staff,sub_staff,notes,created_by,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run(subDate, period, year, section, subject, originalStaff, substituteStaff, reason, req.user.name, new Date().toISOString());
  res.json({ ok: true });
});

app.get('/api/attendance/timetable', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  res.json([
    { day: 'Monday', p1: 'CS3491 AI & ML (II-A)', p2: 'CS3452 TOC (II-B)', p3: 'CS3691 IoT (III-A)', p4: 'CCS335 Cloud (III-B)', p5: 'CS3711 Project (IV-A)' },
    { day: 'Tuesday', p1: 'CS3452 TOC (II-A)', p2: 'CS3491 AI & ML (II-C)', p3: 'CCS335 Cloud (III-A)', p4: 'CS3691 IoT Lab (III-A)', p5: 'CS3711 Review (IV-B)' },
    { day: 'Wednesday', p1: 'CS3691 IoT (III-B)', p2: 'CS3491 AI Lab (II-A)', p3: 'CS3452 TOC (II-C)', p4: 'Elective Track (III)', p5: 'Placement Prep (IV)' },
    { day: 'Thursday', p1: 'CCS335 Cloud (III-C)', p2: 'CS3691 IoT (III-A)', p3: 'CS3491 AI & ML (II-B)', p4: 'Seminar / Mentoring', p5: 'Project Lab (IV)' },
    { day: 'Friday', p1: 'CS3452 TOC (II-B)', p2: 'CS3691 IoT (III-C)', p3: 'Special / OD Hour', p4: 'CS3491 AI & ML (II-A)', p5: 'Department Sync' }
  ]);
});

app.get('/api/attendance/syllabus', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) =>
  res.json(db.prepare('SELECT * FROM syllabus ORDER BY year, code, id').all()));

app.post('/api/attendance/syllabus', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const id = Number(b.id);
  if (id > 0) {
    const status = b.status === 'Completed' ? 'Completed' : 'In Progress';
    db.prepare('UPDATE syllabus SET status=?, updated_by=? WHERE id=?').run(status, req.user.name, id);
    return res.json({ ok: true });
  }
  const year = Number(b.year) || 2;
  const code = String(b.code || '').trim();
  const subject = String(b.subject || '').trim();
  const unit = String(b.unit || '').trim();
  const topic = String(b.topic || '').trim();
  if (!code || !subject || !unit || !topic) return res.status(400).json({ error: 'All syllabus fields are required' });
  db.prepare('INSERT INTO syllabus(year,code,subject,unit,topic,status,updated_by) VALUES(?,?,?,?,?,?,?)')
    .run(year, code, subject, unit, topic, 'In Progress', req.user.name);
  res.json({ ok: true });
});

app.get('/api/attendance/holidays', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) =>
  res.json(db.prepare('SELECT id, date AS h_date, title, type AS category FROM holidays ORDER BY date').all()));

app.post('/api/attendance/holidays', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const hDate = String(b.hDate || '').trim();
  const title = String(b.title || '').trim();
  const category = String(b.category || 'Academic').trim() || 'Academic';
  if (!hDate || !title) return res.status(400).json({ error: 'Date and holiday title are required' });
  db.prepare('INSERT OR REPLACE INTO holidays(date,title,type) VALUES(?,?,?)').run(hDate, title, category);
  res.json({ ok: true });
});

app.get('/api/attendance/reports', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const rows = db.prepare(`
    SELECT u.id, u.name, p.reg_no, p.year, p.section,
      COUNT(ar.id) AS marked_sessions,
      SUM(CASE WHEN ar.status IN ('Present','OD') THEN 1 ELSE 0 END) AS present_sessions
    FROM users u
    JOIN student_profile p ON p.user_id = u.id
    LEFT JOIN attendance_records ar ON ar.reg_no = p.reg_no
    WHERE (? IS NULL OR u.department = ?)
    GROUP BY u.id
    ORDER BY p.year DESC, p.section, p.reg_no
  `).all(dept, dept).map((r, idx) => {
    const baseTotal = 40;
    const basePresent = 35 + (idx % 5);
    const total = baseTotal + (r.marked_sessions || 0);
    const present = basePresent + (r.present_sessions || 0);
    const pct = Math.min(100, Math.round((present / total) * 100));
    return { ...r, total, present, pct };
  });
  res.json(rows);
});

app.get('/api/attendance/my', auth, (req, res) => {
  const stu = db.prepare('SELECT reg_no, year, section FROM student_profile WHERE user_id=?').get(req.user.id);
  if (!stu) return res.json(null);
  const rec = db.prepare(`SELECT COUNT(*) total, SUM(CASE WHEN status IN ('Present','OD') THEN 1 ELSE 0 END) present FROM attendance_records WHERE reg_no=?`).get(stu.reg_no);
  const total = 40 + (rec.total || 0), present = 37 + (rec.present || 0);
  res.json({ regNo: stu.reg_no, year: stu.year, section: stu.section, total, present, pct: Math.min(100, Math.round((present / total) * 100)) });
});

// ---- Exam - CIA Routes (Staff: Principal, Dean, HOD, Teacher) ----
app.get('/api/cia/sheet', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const year = Number(req.query.year) || 4;
  const section = String(req.query.section || 'A').toUpperCase();
  const examType = String(req.query.exam || 'CIA 1').trim();
  const defaultSubj = { 2: 'CS3301 · Data Structures', 3: 'CS3501 · Operating Systems', 4: 'CS3701 · Compiler Design' };
  const subject = String(req.query.subject || defaultSubj[year] || 'CS3501 · Operating Systems').trim();
  const rows = db.prepare(`
    SELECT u.id AS student_id, u.name, p.reg_no, p.year, p.section,
      c.id AS cia_id, c.activity_mark, c.retest_mark, COALESCE(c.max_mark, 50) AS max_mark, COALESCE(c.remarks, '') AS remarks
    FROM users u
    JOIN student_profile p ON p.user_id = u.id
    LEFT JOIN cia_marks c ON c.student_id = u.id AND c.exam_type = ? AND c.subject = ?
    WHERE (? IS NULL OR u.department = ?) AND p.year = ? AND p.section = ?
    ORDER BY p.reg_no
  `).all(examType, subject, dept, dept, year, section);
  res.json({ year, section, examType, subject, rows });
});

app.get('/api/cia/marks', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const mode = String(req.query.mode || 'all');
  let cond = '1=1';
  if (mode === 'incomplete') cond = 'c.activity_mark IS NULL';
  else if (mode === 'retest') cond = '(c.retest_mark IS NOT NULL OR (c.activity_mark IS NOT NULL AND c.activity_mark < 25))';
  const rows = db.prepare(`
    SELECT c.*, u.name, u.department
    FROM cia_marks c
    JOIN users u ON u.id = c.student_id
    WHERE (? IS NULL OR u.department = ?) AND ${cond}
    ORDER BY c.year DESC, c.section, c.reg_no
  `).all(dept, dept);
  res.json(rows);
});

app.post('/api/cia/save', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const entries = Array.isArray(b.entries) ? b.entries : [];
  if (!entries.length) return res.status(400).json({ error: 'No mark entries provided' });
  const now = new Date().toISOString();
  const findRow = db.prepare('SELECT id FROM cia_marks WHERE student_id=? AND exam_type=? AND subject=?');
  const updRow = db.prepare('UPDATE cia_marks SET activity_mark=?, retest_mark=?, remarks=?, updated_by=?, updated_at=? WHERE id=?');
  const insRow = db.prepare(`INSERT INTO cia_marks(year,section,subject,exam_type,student_id,reg_no,activity_mark,retest_mark,max_mark,remarks,updated_by,updated_at)
    VALUES(?,?,?,?,?,?,?,?,50,?,?,?)`);
  const parseMark = v => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Math.round(Number(v));
    if (!Number.isFinite(n) || n < 0 || n > 50) throw new Error('Marks must be between 0 and 50');
    return n;
  };
  try {
    db.transaction(() => {
      for (const e of entries) {
        const sid = Number(e.studentId);
        if (!sid) continue;
        const act = parseMark(e.activityMark);
        const ret = parseMark(e.retestMark);
        const rem = String(e.remarks || '').trim();
        const exam = String(e.examType || b.examType || 'CIA 1').trim();
        const subj = String(e.subject || b.subject || 'CS3501 · Operating Systems').trim();
        const existing = e.ciaId ? { id: Number(e.ciaId) } : findRow.get(sid, exam, subj);
        if (existing && existing.id) {
          updRow.run(act, ret, rem, req.user.id, now, existing.id);
        } else {
          insRow.run(Number(e.year) || 4, String(e.section || 'A'), subj, exam, sid, String(e.regNo || ''), act, ret, rem, req.user.id, now);
        }
      }
    })();
    res.json({ ok: true, count: entries.length });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Invalid mark values' });
  }
});

app.get('/api/cia/performance', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const rows = db.prepare(`
    SELECT c.year, c.section, c.subject, c.exam_type, c.activity_mark, c.retest_mark, c.max_mark
    FROM cia_marks c JOIN users u ON u.id = c.student_id
    WHERE (? IS NULL OR u.department = ?)
  `).all(dept, dept);
  const completed = rows.filter(r => r.activity_mark !== null);
  const incomplete = rows.length - completed.length;
  const retests = rows.filter(r => r.retest_mark !== null || (r.activity_mark !== null && r.activity_mark < 25)).length;
  const scores = completed.map(r => Math.max(r.activity_mark || 0, r.retest_mark || 0));
  const passed = scores.filter(s => s >= 25).length;
  const avg = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0;
  const highest = scores.length ? Math.max(...scores) : 0;
  const byYear = [2, 3, 4].map(y => {
    const yr = rows.filter(r => r.year === y);
    const comp = yr.filter(r => r.activity_mark !== null);
    const yScores = comp.map(r => Math.max(r.activity_mark || 0, r.retest_mark || 0));
    const yPass = yScores.filter(s => s >= 25).length;
    return {
      year: y,
      total: yr.length,
      incomplete: yr.length - comp.length,
      avg: yScores.length ? Math.round((yScores.reduce((a, b) => a + b, 0) / yScores.length) * 10) / 10 : 0,
      passPct: yScores.length ? Math.round((yPass / yScores.length) * 100) : 0
    };
  });
  res.json({
    total: rows.length,
    completed: completed.length,
    incomplete,
    retests,
    passPct: scores.length ? Math.round((passed / scores.length) * 100) : 0,
    avg,
    highest,
    byYear
  });
});

app.get('/api/cia/my', auth, (req, res) => {
  res.json(db.prepare('SELECT exam_type, subject, activity_mark, retest_mark, max_mark, remarks, updated_at FROM cia_marks WHERE student_id=? ORDER BY exam_type, subject').all(req.user.id));
});

// ---- Exam - SEA Routes (Staff: Principal, Dean, HOD, Teacher) ----
app.get('/api/sea/results', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const arrearsOnly = req.query.arrears === '1';
  const rows = db.prepare(`
    SELECT s.*, u.name, u.department
    FROM sea_results s
    JOIN users u ON u.id = s.student_id
    WHERE (? IS NULL OR u.department = ?)
      AND (? = 0 OR s.arrears > 0 OR s.grade = 'RA')
    ORDER BY s.year DESC, s.section, s.reg_no
  `).all(dept, dept, arrearsOnly ? 1 : 0);
  res.json(rows);
});

app.get('/api/sea/performance', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const dept = (req.user.role === 'hod' || req.user.role === 'teacher') ? req.user.department : null;
  const rows = db.prepare(`
    SELECT s.year, s.section, s.semester, s.subject, s.grade, s.gpa, s.arrears
    FROM sea_results s JOIN users u ON u.id = s.student_id
    WHERE (? IS NULL OR u.department = ?)
  `).all(dept, dept);
  const total = rows.length;
  const arrearStudents = rows.filter(r => r.arrears > 0 || r.grade === 'RA').length;
  const passPct = total ? Math.round(((total - arrearStudents) / total) * 100) : 0;
  const avgGpa = total ? Math.round((rows.reduce((a, b) => a + (b.gpa || 0), 0) / total) * 100) / 100 : 0;
  const topGpa = total ? Math.max(...rows.map(r => r.gpa || 0)) : 0;
  const gradeCounts = {};
  for (const r of rows) gradeCounts[r.grade] = (gradeCounts[r.grade] || 0) + 1;
  const byYear = [2, 3, 4].map(y => {
    const yr = rows.filter(r => r.year === y);
    const arr = yr.filter(r => r.arrears > 0 || r.grade === 'RA').length;
    return {
      year: y,
      total: yr.length,
      arrears: arr,
      avgGpa: yr.length ? Math.round((yr.reduce((a, b) => a + (b.gpa || 0), 0) / yr.length) * 100) / 100 : 0,
      passPct: yr.length ? Math.round(((yr.length - arr) / yr.length) * 100) : 0
    };
  });
  const bySection = [];
  for (const y of [2, 3, 4]) {
    for (const sec of ['A', 'B', 'C']) {
      const grp = rows.filter(r => r.year === y && r.section === sec);
      if (!grp.length) continue;
      const arr = grp.filter(r => r.arrears > 0 || r.grade === 'RA').length;
      bySection.push({
        year: y,
        section: sec,
        total: grp.length,
        arrears: arr,
        avgGpa: Math.round((grp.reduce((a, b) => a + (b.gpa || 0), 0) / grp.length) * 100) / 100,
        passPct: Math.round(((grp.length - arr) / grp.length) * 100)
      });
    }
  }
  res.json({ total, arrearStudents, passPct, avgGpa, topGpa, gradeCounts, byYear, bySection });
});

app.post('/api/sea/update', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const id = Number(b.id);
  const grade = String(b.grade || '').trim().toUpperCase();
  const gpa = Number(b.gpa);
  const arrears = Math.max(0, Math.round(Number(b.arrears ?? (grade === 'RA' ? 1 : 0))));
  if (!id || !['O', 'A+', 'A', 'B+', 'B', 'C', 'RA'].includes(grade) || !Number.isFinite(gpa) || gpa < 0 || gpa > 10)
    return res.status(400).json({ error: 'Valid grade (O/A+/A/B+/B/C/RA) and GPA (0-10) required' });
  db.prepare('UPDATE sea_results SET grade=?, gpa=?, arrears=?, updated_at=? WHERE id=?')
    .run(grade, Math.round(gpa * 100) / 100, arrears, new Date().toISOString(), id);
  res.json({ ok: true });
});

app.get('/api/sea/papers', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) =>
  res.json(db.prepare('SELECT * FROM question_papers ORDER BY year DESC, semester DESC, code').all()));

app.post('/api/sea/papers', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const b = req.body || {};
  const code = String(b.code || '').trim().toUpperCase();
  const subject = String(b.subject || '').trim();
  const year = Number(b.year) || 3;
  const semester = Number(b.semester) || (year * 2 - 1);
  const examSession = String(b.examSession || '').trim();
  const regulation = String(b.regulation || 'R2021').trim() || 'R2021';
  const notes = String(b.notes || '').trim();
  if (!code || !subject || !examSession) return res.status(400).json({ error: 'Subject code, subject and exam session are required' });
  db.prepare('INSERT INTO question_papers(code,subject,year,semester,exam_session,regulation,notes) VALUES(?,?,?,?,?,?,?)')
    .run(code, subject, year, semester, examSession, regulation, notes);
  res.json({ ok: true });
});

app.get('/api/sea/my', auth, (req, res) => {
  res.json(db.prepare('SELECT semester, subject, grade, gpa, arrears, updated_at FROM sea_results WHERE student_id=? ORDER BY semester, subject').all(req.user.id));
});

app.get('/api/me', auth, (req, res) => res.json(req.user));

// Role-wise dashboard menu
const STAFF_MENU = ['Notice Board', 'Student', 'Fees', 'Attendance', 'Exam - CIA', 'Exam - SEA', 'Library', 'Staff', 'Profile', 'Support', 'Login History'];
const MENUS = {
  principal: STAFF_MENU, dean: STAFF_MENU, hod: STAFF_MENU, teacher: STAFF_MENU,
  student: ['Notice Board', 'Fees', 'Attendance', 'Exam - CIA', 'Exam - SEA', 'Library', 'Profile', 'Support', 'Login History']
};
app.get('/api/dashboard', auth, (req, res) =>
  res.json({ role: req.user.role, menu: MENUS[req.user.role] }));

// List users: you can see only roles below you (and same-department for hod/teacher)
app.get('/api/users', auth, allow('principal', 'dean', 'hod', 'teacher'), (req, res) => {
  const me = req.user;
  let rows = db.prepare('SELECT id,username,name,role,department FROM users').all()
    .filter(u => LEVEL[u.role] < LEVEL[me.role]);
  if (me.role === 'hod' || me.role === 'teacher') rows = rows.filter(u => u.department === me.department);
  res.json(rows);
});

// Create user: only for roles lower than yours
app.post('/api/users', auth, allow('principal', 'dean', 'hod'), (req, res) => {
  const b = req.body || {};
  const username = String(b.regNo || b.username || '').trim();
  const name = String(b.name || '').trim();
  const password = String(b.password || '');
  const role = b.role;
  const department = String(b.department || '').trim();
  const email = cleanEmail(b.email) || null;
  const phone = cleanPhone(b.phone) || null;
  if (!username || !password || !name || !ROLES.includes(role))
    return res.status(400).json({ error: 'All fields required' });
  if (LEVEL[role] >= LEVEL[req.user.role])
    return res.status(403).json({ error: 'You cannot create this role' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const dept = req.user.role === 'hod' ? req.user.department : (department || null);
  if (['hod', 'teacher', 'student'].includes(role) && !dept)
    return res.status(400).json({ error: 'Department is required for this role' });
  try {
    db.prepare('INSERT INTO users(username,password,name,role,department,email,phone) VALUES(?,?,?,?,?,?,?)')
      .run(username, bcrypt.hashSync(password, 10), name, role, dept, email, phone);
    res.json({ ok: true });
  } catch { res.status(400).json({ error: 'Register number already exists' }); }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => res.status(400).json({ error: 'Bad request' }));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ERP running:\n  PC     -> http://localhost:${PORT}`);
  Object.values(require('os').networkInterfaces()).flat()
    .filter(n => n.family === 'IPv4' && !n.internal)
    .forEach(n => console.log(`  Mobile -> http://${n.address}:${PORT}  (same Wi-Fi)`));
});
