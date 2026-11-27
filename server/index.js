/* global process */
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import db from './db.js'
import { createToken, requireAuth, requireSecretary } from './auth.js'

const app = express()
const requireRole = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Você não tem permissão para este recurso.' })
app.use(cors())
app.use(express.json())

app.get('/api/health', (_req, res) => res.json({ ok: true }))

app.post('/api/auth/first-access', async (req, res) => {
  const { accessCode, password } = req.body
  if (!accessCode || !password || password.length < 8) return res.status(400).json({ error: 'Informe o código e uma senha com pelo menos 8 caracteres.' })
  try {
    const result = await db.query('SELECT * FROM users WHERE first_access_code = $1 AND first_access = TRUE', [accessCode.trim()])
    const user = result.rows[0]
    if (!user) return res.status(404).json({ error: 'Código de primeiro acesso inválido ou já utilizado.' })
    const hash = await bcrypt.hash(password, 12)
    const updated = await db.query('UPDATE users SET password_hash = $1, first_access = FALSE, first_access_code = NULL WHERE id = $2 RETURNING id, name, email, role, first_access', [hash, user.id])
    return res.json({ user: updated.rows[0], token: createToken(updated.rows[0]) })
  } catch (error) { return res.status(500).json({ error: 'Não foi possível concluir o primeiro acesso.', detail: error.message }) }
})

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body
  try {
    const result = await db.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email])
    const user = result.rows[0]
    if (!user || !user.password_hash || !(await bcrypt.compare(password || '', user.password_hash))) return res.status(401).json({ error: 'E-mail ou senha inválidos.' })
    return res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, first_access: user.first_access }, token: createToken(user) })
  } catch (error) { return res.status(500).json({ error: 'Não foi possível realizar o login.', detail: error.message }) }
})

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const result = await db.query('SELECT id, name, email, role, first_access FROM users WHERE id = $1', [req.user.sub])
  return res.json({ user: result.rows[0] || null })
})

app.post('/api/secretaria/users', requireAuth, requireSecretary, async (req, res) => {
  const { name, email, role } = req.body
  if (!name || !email || !['aluno', 'professor'].includes(role)) return res.status(400).json({ error: 'Nome, e-mail e perfil válido são obrigatórios.' })
  const accessCode = crypto.randomBytes(4).toString('hex').toUpperCase()
  try {
    const result = await db.query('INSERT INTO users (name, email, role, first_access_code) VALUES ($1, LOWER($2), $3, $4) RETURNING id, name, email, role, first_access_code, first_access', [name, email, role, accessCode])
    return res.status(201).json({ user: result.rows[0] })
  } catch (error) { return res.status(409).json({ error: 'Não foi possível cadastrar. Verifique se o e-mail já existe.', detail: error.message }) }
})

app.get('/api/secretaria/users', requireAuth, requireSecretary, async (_req, res) => {
  const result = await db.query('SELECT id, name, email, role, first_access, created_at FROM users ORDER BY created_at DESC')
  return res.json({ users: result.rows })
})

app.get('/api/teacher/classes', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const result = await db.query(`SELECT c.id, c.name, c.school_year, c.shift, COUNT(cs.student_id)::int AS student_count
    FROM classes c LEFT JOIN class_students cs ON cs.class_id = c.id
    WHERE c.teacher_id = $1 GROUP BY c.id ORDER BY c.school_year DESC, c.name`, [req.user.sub])
  return res.json({ classes: result.rows })
})

app.get('/api/teacher/classes/:classId/students', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const result = await db.query(`SELECT u.id, u.name, u.email FROM class_students cs JOIN users u ON u.id = cs.student_id
    JOIN classes c ON c.id = cs.class_id WHERE cs.class_id = $1 AND ($2 = 'admin' OR c.teacher_id = $3) ORDER BY u.name`, [req.params.classId, req.user.role, req.user.sub])
  return res.json({ students: result.rows })
})

app.post('/api/teacher/classes/:classId/attendance', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const { attendanceDate, shift, records = [] } = req.body
  if (!attendanceDate || !['manha', 'tarde'].includes(shift) || !Array.isArray(records)) return res.status(400).json({ error: 'Data, turno e registros são obrigatórios.' })
  const ownership = await db.query("SELECT id FROM classes WHERE id = $1 AND ($2 = 'admin' OR teacher_id = $3)", [req.params.classId, req.user.role, req.user.sub])
  if (!ownership.rows[0]) return res.status(404).json({ error: 'Turma não encontrada.' })
  const client = await db.pool.connect()
  try {
    await client.query('BEGIN')
    for (const record of records) await client.query(`INSERT INTO attendance (class_id, student_id, attendance_date, shift, present, created_by)
      VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (class_id, student_id, attendance_date, shift)
      DO UPDATE SET present = EXCLUDED.present, created_by = EXCLUDED.created_by`, [req.params.classId, record.studentId, attendanceDate, shift, Boolean(record.present), req.user.sub])
    await client.query('COMMIT')
    return res.json({ saved: records.length })
  } catch (error) { await client.query('ROLLBACK'); return res.status(500).json({ error: 'Não foi possível salvar a chamada.', detail: error.message }) } finally { client.release() }
})

app.get('/api/teacher/classes/:classId/grades', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const result = await db.query(`SELECT g.id, g.student_id, u.name AS student_name, g.unit, g.subject, g.value, g.status, g.updated_at
    FROM grades g JOIN users u ON u.id = g.student_id JOIN classes c ON c.id = g.class_id
    WHERE g.class_id = $1 AND ($2 = 'admin' OR c.teacher_id = $3) ORDER BY u.name, g.unit, g.subject`, [req.params.classId, req.user.role, req.user.sub])
  return res.json({ grades: result.rows })
})

app.post('/api/teacher/classes/:classId/grades', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const { studentId, unit, subject, value, status = 'draft' } = req.body
  if (!studentId || !unit || !subject || (value !== null && (Number(value) < 0 || Number(value) > 10)) || !['draft', 'published'].includes(status)) return res.status(400).json({ error: 'Aluno, unidade, disciplina, nota e status válidos são obrigatórios.' })
  const ownership = await db.query("SELECT id FROM classes WHERE id = $1 AND ($2 = 'admin' OR teacher_id = $3)", [req.params.classId, req.user.role, req.user.sub])
  if (!ownership.rows[0]) return res.status(404).json({ error: 'Turma não encontrada.' })
  const previous = await db.query('SELECT id, value, status FROM grades WHERE class_id = $1 AND student_id = $2 AND unit = $3 AND subject = $4', [req.params.classId, studentId, unit, subject])
  const result = await db.query(`INSERT INTO grades (class_id, student_id, unit, subject, value, status, updated_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (class_id, student_id, unit, subject)
    DO UPDATE SET value = EXCLUDED.value, status = EXCLUDED.status, updated_by = EXCLUDED.updated_by, updated_at = NOW()
    RETURNING *`, [req.params.classId, studentId, unit, subject, value, status, req.user.sub])
  const old = previous.rows[0]
  if (old) await db.query('INSERT INTO grade_history (grade_id, old_value, new_value, old_status, new_status, edited_by) VALUES ($1, $2, $3, $4, $5, $6)', [result.rows[0].id, old.value, value, old.status, status, req.user.sub])
  return res.json({ grade: result.rows[0] })
})

app.get('/api/teacher/grades/:gradeId/history', requireAuth, requireRole('professor', 'admin'), async (req, res) => {
  const result = await db.query(`SELECT h.*, u.name AS editor_name FROM grade_history h JOIN users u ON u.id = h.edited_by
    WHERE h.grade_id = $1 ORDER BY h.edited_at DESC`, [req.params.gradeId])
  return res.json({ history: result.rows })
})

app.get('/api/student/dashboard', requireAuth, requireRole('aluno'), async (req, res) => {
  const [attendance, grades, documents] = await Promise.all([
    db.query(`SELECT a.attendance_date, a.shift, a.present, c.name AS class_name FROM attendance a JOIN classes c ON c.id = a.class_id WHERE a.student_id = $1 ORDER BY a.attendance_date DESC`, [req.user.sub]),
    db.query(`SELECT g.unit, g.subject, g.value, g.status, c.name AS class_name FROM grades g JOIN classes c ON c.id = g.class_id WHERE g.student_id = $1 AND g.status = 'published' ORDER BY g.unit, g.subject`, [req.user.sub]),
    db.query('SELECT id, title, file_url, created_at FROM documents WHERE student_id = $1 ORDER BY created_at DESC', [req.user.sub]),
  ])
  return res.json({ attendance: attendance.rows, grades: grades.rows, documents: documents.rows })
})

app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }))
app.listen(process.env.PORT || 3333, () => console.log(`API rodando em http://localhost:${process.env.PORT || 3333}`))
