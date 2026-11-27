/* global process, Buffer */
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import db from './db.js'
import { createToken, requireAuth, requireSecretary } from './auth.js'

const app = express()
const requireRole = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Voce nao tem permissao para este recurso.' })
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Muitas tentativas. Aguarde alguns minutos.' } })
const isValidEmail = (email) => typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
const isValidName = (name) => typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 120
const isValidDate = (date) => {
  if (typeof date !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return false
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1) return false
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return day <= daysInMonth
}
const isValidSubject = (subject) => typeof subject === 'string' && subject.trim().length >= 2 && subject.trim().length <= 80
const isValidGrade = (value) => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10)
const parseBoolean = (value) => value === true || value === false ? value : null
const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
const csrfCookieName = 'neb_csrf'
const firstAccessMaxAttempts = 5
const firstAccessCodeBytes = 8
const getCookie = (req, name) => req.headers.cookie?.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1)
const cookieSameSite = ['strict', 'lax', 'none'].includes(process.env.COOKIE_SAME_SITE) ? process.env.COOKIE_SAME_SITE : 'lax'
const cookieSecure = process.env.NODE_ENV === 'production' || cookieSameSite === 'none'
const csrfOptions = { httpOnly: false, sameSite: cookieSameSite, secure: cookieSecure, maxAge: 8 * 60 * 60 * 1000, path: '/' }
const sessionOptions = { httpOnly: true, sameSite: cookieSameSite, secure: cookieSecure, maxAge: 8 * 60 * 60 * 1000, path: '/' }

app.use(helmet())
const configuredOrigins = (process.env.CORS_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173')).split(',').map((origin) => origin.trim()).filter(Boolean)
app.use(cors({ origin: (origin, callback) => callback(null, !origin || configuredOrigins.includes(origin)), credentials: true, allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'] }))
app.use(express.json({ limit: '100kb' }))

app.get('/api/auth/csrf', (_req, res) => {
  const token = crypto.randomBytes(32).toString('hex')
  res.cookie(csrfCookieName, token, csrfOptions)
  return res.json({ token })
})

app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path === '/api/auth/csrf') return next()
  const cookieToken = getCookie(req, csrfCookieName)
  const headerToken = req.get('X-CSRF-Token')
  if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length || !crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))) return res.status(403).json({ error: 'Token CSRF ausente ou invalido.' })
  return next()
})

app.get('/api/health', (_req, res) => res.json({ ok: true }))

app.post('/api/auth/first-access', authLimiter, async (req, res) => {
  const { accessCode, password } = req.body
  if (typeof accessCode !== 'string' || accessCode.trim().length < 16 || accessCode.trim().length > 64) return res.status(400).json({ error: 'Informe um codigo de primeiro acesso valido.' })
  const client = await db.pool.connect()
  try {
    await client.query('BEGIN')
    const pending = await client.query('SELECT id, name, email, role, active, first_access_expires_at, first_access_attempts FROM users WHERE first_access_code = $1 AND first_access = TRUE FOR UPDATE', [accessCode.trim()])
    const user = pending.rows[0]
    if (!user || !user.active || !user.first_access_expires_at || new Date(user.first_access_expires_at) <= new Date() || user.first_access_attempts >= firstAccessMaxAttempts) {
      await client.query('COMMIT')
      return res.status(401).json({ error: 'Codigo de primeiro acesso invalido, expirado ou bloqueado.' })
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      await client.query('UPDATE users SET first_access_attempts = first_access_attempts + 1 WHERE id = $1 AND first_access_attempts < $2', [user.id, firstAccessMaxAttempts])
      await client.query('COMMIT')
      return res.status(401).json({ error: 'Codigo de primeiro acesso invalido, expirado ou bloqueado.' })
    }
    const hash = await bcrypt.hash(password, 12)
    const result = await client.query('UPDATE users SET password_hash = $1, first_access = FALSE, first_access_code = NULL, first_access_expires_at = NULL, first_access_attempts = 0 WHERE id = $2 AND active = TRUE AND first_access = TRUE RETURNING id, name, email, role, first_access', [hash, user.id])
    if (!result.rows[0]) {
      await client.query('ROLLBACK')
      return res.status(401).json({ error: 'Nao foi possivel concluir o primeiro acesso.' })
    }
    await client.query('COMMIT')
    const token = createToken(result.rows[0])
    res.cookie('neb_session', token, sessionOptions)
    return res.json({ user: result.rows[0] })
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('first-access error:', error)
    return res.status(500).json({ error: 'Nao foi possivel concluir o primeiro acesso.' })
  } finally { client.release() }
})

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const { email, password } = req.body
  if (!isValidEmail(email) || typeof password !== 'string' || password.length > 128) return res.status(400).json({ error: 'Informe um e-mail e uma senha validos.' })
  try {
    const result = await db.query('SELECT id, name, email, role, password_hash, first_access, active FROM users WHERE LOWER(email) = LOWER($1) AND active = TRUE AND first_access = FALSE', [email.trim()])
    const user = result.rows[0]
    if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'E-mail ou senha invalidos.' })
    const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role, first_access: user.first_access }
    res.cookie('neb_session', createToken(user), sessionOptions)
    return res.json({ user: safeUser })
  } catch (error) {
    console.error('login error:', error)
    return res.status(500).json({ error: 'Nao foi possivel realizar o login.' })
  }
})

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const result = await db.query('SELECT id, name, email, role, first_access FROM users WHERE id = $1', [req.user.sub])
  return res.json({ user: result.rows[0] || null })
})

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('neb_session', sessionOptions)
  return res.json({ ok: true })
})

app.post('/api/secretaria/users', requireAuth, requireSecretary, async (req, res) => {
  const { name, email, role } = req.body
  if (!isValidName(name) || !isValidEmail(email) || !['aluno', 'professor'].includes(role)) return res.status(400).json({ error: 'Nome, e-mail e perfil validos sao obrigatorios.' })
  const accessCode = crypto.randomBytes(firstAccessCodeBytes).toString('hex').toUpperCase()
  try {
    const result = await db.query("INSERT INTO users (name, email, role, first_access_code, first_access_expires_at) VALUES ($1, LOWER($2), $3, $4, NOW() + INTERVAL '24 hours') RETURNING id, name, email, role, first_access_code, first_access, first_access_expires_at", [name.trim(), email.trim(), role, accessCode])
    return res.status(201).json({ user: result.rows[0] })
  } catch (error) {
    console.error('secretaria user create error:', error)
    return res.status(409).json({ error: 'Nao foi possivel cadastrar. Verifique se o e-mail ja existe.' })
  }
})

app.get('/api/secretaria/users', requireAuth, requireSecretary, async (_req, res) => {
  const result = await db.query('SELECT id, name, email, role, first_access, created_at FROM users ORDER BY created_at DESC')
  return res.json({ users: result.rows })
})

app.post('/api/secretaria/users/:userId/reset-first-access', requireAuth, requireSecretary, async (req, res) => {
  if (!isUuid(req.params.userId)) return res.status(400).json({ error: 'Usuario invalido.' })
  const accessCode = crypto.randomBytes(firstAccessCodeBytes).toString('hex').toUpperCase()
  const result = await db.query("UPDATE users SET password_hash = NULL, first_access = TRUE, first_access_code = $1, first_access_expires_at = NOW() + INTERVAL '24 hours', first_access_attempts = 0 WHERE id = $2 AND role IN ('aluno', 'professor') RETURNING id, name, email, role, first_access_code, first_access_expires_at", [accessCode, req.params.userId])
  if (!result.rows[0]) return res.status(404).json({ error: 'Usuario nao encontrado.' })
  return res.json({ user: result.rows[0] })
})

app.get('/api/secretaria/classes', requireAuth, requireSecretary, async (_req, res) => {
  const result = await db.query(`SELECT c.id, c.name, c.school_year, c.shift, c.teacher_id, u.name AS teacher_name, COUNT(cs.student_id)::int AS student_count
    FROM classes c LEFT JOIN users u ON u.id = c.teacher_id LEFT JOIN class_students cs ON cs.class_id = c.id
    GROUP BY c.id, u.name ORDER BY c.school_year DESC, c.name`)
  return res.json({ classes: result.rows })
})

app.post('/api/secretaria/classes', requireAuth, requireSecretary, async (req, res) => {
  const { name, schoolYear, shift, teacherId } = req.body
  if (!isValidName(name) || !Number.isInteger(schoolYear) || schoolYear < 2020 || schoolYear > 2100 || !['manha', 'tarde', 'integral'].includes(shift) || typeof teacherId !== 'string') return res.status(400).json({ error: 'Nome, ano, turno e professor validos sao obrigatorios.' })
  try {
    const teacher = await db.query("SELECT id FROM users WHERE id = $1 AND role = 'professor' AND active = TRUE", [teacherId])
    if (!teacher.rows[0]) return res.status(400).json({ error: 'Professor nao encontrado.' })
    const result = await db.query('INSERT INTO classes (name, school_year, shift, teacher_id) VALUES ($1, $2, $3, $4) RETURNING *', [name.trim(), schoolYear, shift, teacherId])
    return res.status(201).json({ class: result.rows[0] })
  } catch (error) { console.error('class create error:', error); return res.status(500).json({ error: 'Nao foi possivel criar a turma.' }) }
})

app.patch('/api/secretaria/classes/:classId/teacher', requireAuth, requireSecretary, async (req, res) => {
  const { teacherId } = req.body
  if (typeof teacherId !== 'string') return res.status(400).json({ error: 'Professor invalido.' })
  const teacher = await db.query("SELECT id FROM users WHERE id = $1 AND role = 'professor' AND active = TRUE", [teacherId])
  if (!teacher.rows[0]) return res.status(400).json({ error: 'Professor nao encontrado.' })
  const result = await db.query('UPDATE classes SET teacher_id = $1 WHERE id = $2 RETURNING *', [teacherId, req.params.classId])
  if (!result.rows[0]) return res.status(404).json({ error: 'Turma nao encontrada.' })
  return res.json({ class: result.rows[0] })
})

app.post('/api/secretaria/classes/:classId/students', requireAuth, requireSecretary, async (req, res) => {
  const { studentId } = req.body
  if (typeof studentId !== 'string') return res.status(400).json({ error: 'Aluno invalido.' })
  try {
    const student = await db.query("SELECT id FROM users WHERE id = $1 AND role = 'aluno' AND active = TRUE", [studentId])
    if (!student.rows[0]) return res.status(400).json({ error: 'Aluno nao encontrado.' })
    const result = await db.query('INSERT INTO class_students (class_id, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING *', [req.params.classId, studentId])
    if (!result.rows[0]) return res.status(409).json({ error: 'Aluno ja esta vinculado a esta turma.' })
    return res.status(201).json({ enrollment: result.rows[0] })
  } catch (error) { console.error('class enrollment error:', error); return res.status(500).json({ error: 'Nao foi possivel vincular o aluno.' }) }
})

app.get('/api/teacher/classes', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const filter = req.user.role === 'admin' ? '' : 'WHERE c.teacher_id = $1'
  const params = req.user.role === 'admin' ? [] : [req.user.sub]
  const result = await db.query(`SELECT c.id, c.name, c.school_year, c.shift, c.teacher_id, COUNT(cs.student_id)::int AS student_count
    FROM classes c LEFT JOIN class_students cs ON cs.class_id = c.id ${filter} GROUP BY c.id ORDER BY c.school_year DESC, c.name`, params)
  return res.json({ classes: result.rows })
})

app.get('/api/teacher/classes/:classId/students', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const result = await db.query(`SELECT u.id, u.name, u.email FROM class_students cs JOIN users u ON u.id = cs.student_id
    JOIN classes c ON c.id = cs.class_id WHERE cs.class_id = $1 AND ($2 = 'admin' OR c.teacher_id = $3) ORDER BY u.name`, [req.params.classId, req.user.role, req.user.sub])
  return res.json({ students: result.rows })
})

app.post('/api/teacher/classes/:classId/attendance', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const { attendanceDate, shift, records = [] } = req.body
  if (!isValidDate(attendanceDate) || !['manha', 'tarde'].includes(shift) || !Array.isArray(records) || records.length > 200) return res.status(400).json({ error: 'Data, turno e lista de chamada validos sao obrigatorios.' })
  if (records.some((record) => !record || typeof record.studentId !== 'string' || parseBoolean(record.present) === null)) return res.status(400).json({ error: 'Cada registro precisa ter aluno e presenca booleana.' })
  if (new Set(records.map((record) => record.studentId)).size !== records.length) return res.status(400).json({ error: 'A lista de chamada nao pode repetir alunos.' })
  const ownership = await db.query("SELECT id FROM classes WHERE id = $1 AND ($2 = 'admin' OR teacher_id = $3)", [req.params.classId, req.user.role, req.user.sub])
  if (!ownership.rows[0]) return res.status(404).json({ error: 'Turma nao encontrada.' })
  const ids = [...new Set(records.map((record) => record.studentId))]
  const enrolled = await db.query('SELECT student_id FROM class_students WHERE class_id = $1 AND student_id = ANY($2::uuid[])', [req.params.classId, ids])
  if (enrolled.rows.length !== ids.length) return res.status(403).json({ error: 'A chamada contem aluno que nao pertence a esta turma.' })
  const client = await db.pool.connect()
  try {
    await client.query('BEGIN')
    for (const record of records) await client.query(`INSERT INTO attendance (class_id, student_id, attendance_date, shift, present, created_by)
      VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (class_id, student_id, attendance_date, shift)
      DO UPDATE SET present = EXCLUDED.present, created_by = EXCLUDED.created_by`, [req.params.classId, record.studentId, attendanceDate, shift, record.present, req.user.sub])
    await client.query('COMMIT')
    return res.json({ saved: records.length })
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('attendance error:', error)
    return res.status(500).json({ error: 'Nao foi possivel salvar a chamada.' })
  } finally { client.release() }
})

app.get('/api/teacher/classes/:classId/grades', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const result = await db.query(`SELECT g.id, g.student_id, u.name AS student_name, g.unit, g.subject, g.value, g.status, g.updated_at
    FROM grades g JOIN users u ON u.id = g.student_id JOIN classes c ON c.id = g.class_id
    WHERE g.class_id = $1 AND ($2 = 'admin' OR c.teacher_id = $3) ORDER BY u.name, g.unit, g.subject`, [req.params.classId, req.user.role, req.user.sub])
  return res.json({ grades: result.rows })
})

app.post('/api/teacher/classes/:classId/grades', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const { studentId, unit, subject, value, status = 'draft' } = req.body
  if (typeof studentId !== 'string' || !Number.isInteger(unit) || unit < 1 || unit > 4 || !isValidSubject(subject) || !isValidGrade(value) || !['draft', 'published'].includes(status)) return res.status(400).json({ error: 'Aluno, unidade, disciplina, nota e status validos sao obrigatorios.' })
  const ownership = await db.query("SELECT id FROM classes WHERE id = $1 AND ($2 = 'admin' OR teacher_id = $3)", [req.params.classId, req.user.role, req.user.sub])
  if (!ownership.rows[0]) return res.status(404).json({ error: 'Turma nao encontrada.' })
  const enrollment = await db.query('SELECT 1 FROM class_students WHERE class_id = $1 AND student_id = $2', [req.params.classId, studentId])
  if (!enrollment.rows[0]) return res.status(403).json({ error: 'O aluno nao pertence a esta turma.' })
  const client = await db.pool.connect()
  try {
    await client.query('BEGIN')
    const result = await client.query(`INSERT INTO grades (class_id, student_id, unit, subject, value, status, updated_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (class_id, student_id, unit, subject)
      DO UPDATE SET value = EXCLUDED.value, status = EXCLUDED.status, updated_by = EXCLUDED.updated_by, updated_at = NOW()
      RETURNING *`, [req.params.classId, studentId, unit, subject.trim(), value, status, req.user.sub])
    await client.query('COMMIT')
    return res.json({ grade: result.rows[0] })
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('grade update error:', error)
    return res.status(500).json({ error: 'Nao foi possivel salvar a nota.' })
  } finally { client.release() }
})

app.get('/api/teacher/grades/:gradeId/history', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const result = await db.query(`SELECT h.*, u.name AS editor_name FROM grade_history h
    JOIN users u ON u.id = h.edited_by JOIN grades g ON g.id = h.grade_id JOIN classes c ON c.id = g.class_id
    WHERE h.grade_id = $1 AND ($2 = 'admin' OR c.teacher_id = $3) ORDER BY h.edited_at DESC`, [req.params.gradeId, req.user.role, req.user.sub])
  return res.json({ history: result.rows })
})

app.get('/api/student/dashboard', requireAuth, requireRole('aluno'), async (req, res) => {
  const [attendance, grades, documents] = await Promise.all([
    db.query('SELECT a.attendance_date, a.shift, a.present, c.name AS class_name FROM attendance a JOIN classes c ON c.id = a.class_id WHERE a.student_id = $1 ORDER BY a.attendance_date DESC', [req.user.sub]),
    db.query("SELECT g.unit, g.subject, g.value, g.status, c.name AS class_name FROM grades g JOIN classes c ON c.id = g.class_id WHERE g.student_id = $1 AND g.status = 'published' ORDER BY g.unit, g.subject", [req.user.sub]),
    db.query('SELECT id, title, file_url, created_at FROM documents WHERE student_id = $1 ORDER BY created_at DESC', [req.user.sub]),
  ])
  return res.json({ attendance: attendance.rows, grades: grades.rows, documents: documents.rows })
})

app.use((_req, res) => res.status(404).json({ error: 'Rota nao encontrada.' }))
app.use((error, _req, res, _next) => {
  void _next
  console.error('unhandled api error:', error)
  return res.status(500).json({ error: 'Ocorreu um erro interno.' })
})
app.listen(process.env.PORT || 3333, () => console.log(`API rodando em http://localhost:${process.env.PORT || 3333}`))

