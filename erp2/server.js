const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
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
  department TEXT
)`);

db.exec(`CREATE TABLE IF NOT EXISTS login_history(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, at TEXT NOT NULL, ip TEXT, agent TEXT)`);

// Seed demo users (password for all: pass123)
if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
  const ins = db.prepare('INSERT INTO users(username,password,name,role,department) VALUES(?,?,?,?,?)');
  const h = bcrypt.hashSync('pass123', 10);
  [['principal1','Principal Kumar','principal',null],
   ['dean1','Dean Meena','dean',null],
   ['hod_cse','HOD Ravi','hod','CSE'],
   ['teacher1','Teacher Anitha','teacher','CSE'],
  ].forEach(([u,n,r,d]) => ins.run(u,h,n,r,d));
  console.log('Seeded demo users. Password: pass123');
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

// ---- Routes ----
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE username=? COLLATE NOCASE').get(username);
  if (!u || !bcrypt.compareSync(password || '', u.password))
    return res.status(400).json({ error: 'Invalid username or password' });
  const prev = db.prepare('SELECT at FROM login_history WHERE user_id=? ORDER BY id DESC LIMIT 1').get(u.id);
  const now = new Date().toISOString();
  db.prepare('INSERT INTO login_history(user_id,at,ip,agent) VALUES(?,?,?,?)')
    .run(u.id, now, req.ip || '', String(req.headers['user-agent'] || '').slice(0, 160));
  const user = { id: u.id, name: u.name, role: u.role, department: u.department, empNo: u.role === 'student' ? u.username : 10000 + u.id, last: prev ? prev.at : now };
  res.json({ token: jwt.sign(user, SECRET, { expiresIn: '8h' }), user });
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
  const username = String(b.username || '').trim();
  const name = String(b.name || '').trim();
  const password = String(b.password || '');
  const role = b.role;
  const department = String(b.department || '').trim();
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
    db.prepare('INSERT INTO users(username,password,name,role,department) VALUES(?,?,?,?,?)')
      .run(username, bcrypt.hashSync(password, 10), name, role, dept);
    res.json({ ok: true });
  } catch { res.status(400).json({ error: 'Username already exists' }); }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => res.status(400).json({ error: 'Bad request' }));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ERP running:\n  PC     -> http://localhost:${PORT}`);
  Object.values(require('os').networkInterfaces()).flat()
    .filter(n => n.family === 'IPv4' && !n.internal)
    .forEach(n => console.log(`  Mobile -> http://${n.address}:${PORT}  (same Wi-Fi)`));
});
