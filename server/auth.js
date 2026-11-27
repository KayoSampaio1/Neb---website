/* global process */
import 'dotenv/config'
import jwt from 'jsonwebtoken'
import db from './db.js'

const JWT_SECRET = process.env.JWT_SECRET
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET ausente ou fraco: use uma chave com pelo menos 32 caracteres.')

const JWT_ISSUER = process.env.JWT_ISSUER || 'neb-api'
const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'neb-web'
const VALID_ROLES = ['aluno', 'professor', 'secretaria', 'admin']
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function createToken(user) {
  return jwt.sign({ sub: user.id, tokenType: 'session' }, JWT_SECRET, {
    expiresIn: '8h',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  })
}

function getToken(req) {
  const cookieToken = req.headers.cookie?.split(';').map((item) => item.trim()).find((item) => item.startsWith('neb_session='))?.slice('neb_session='.length)
  const bearer = req.headers.authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1]
  return cookieToken || bearer
}

async function requireAuth(req, res, next) {
  const token = getToken(req)
  if (!token) return res.status(401).json({ error: 'Nao autenticado.' })

  let payload
  try {
    payload = jwt.verify(token, JWT_SECRET, { issuer: JWT_ISSUER, audience: JWT_AUDIENCE })
  } catch {
    return res.status(401).json({ error: 'Sessao expirada ou invalida.' })
  }

  if (payload.tokenType !== 'session' || typeof payload.sub !== 'string' || !UUID_PATTERN.test(payload.sub)) return res.status(401).json({ error: 'Sessao invalida.' })

  try {
    const result = await db.query('SELECT id, name, email, role, first_access, active FROM users WHERE id = $1', [payload.sub])
    const user = result.rows[0]
    if (!user || !user.active || user.first_access || !VALID_ROLES.includes(user.role)) return res.status(401).json({ error: 'Sessao invalida.' })
    req.user = { sub: user.id, name: user.name, email: user.email, role: user.role }
    return next()
  } catch (error) {
    console.error('session lookup error:', error)
    return next(error)
  }
}

function requireSecretary(req, res, next) {
  if (!['secretaria', 'admin'].includes(req.user.role)) return res.status(403).json({ error: 'Acesso restrito a secretaria.' })
  return next()
}

export { createToken, requireAuth, requireSecretary }

