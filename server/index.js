/* global process */
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import db from './db.js'
import { createToken, requireAuth, requireSecretary } from './auth.js'

const app = express()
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

app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }))
app.listen(process.env.PORT || 3333, () => console.log(`API rodando em http://localhost:${process.env.PORT || 3333}`))
