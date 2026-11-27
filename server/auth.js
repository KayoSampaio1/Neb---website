/* global process */
import jwt from 'jsonwebtoken'

function createToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '8h' })
}

function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Não autenticado.' })
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET)
    return next()
  } catch {
    return res.status(401).json({ error: 'Sessão expirada.' })
  }
}

function requireSecretary(req, res, next) {
  if (!['secretaria', 'admin'].includes(req.user.role)) return res.status(403).json({ error: 'Acesso restrito à secretaria.' })
  return next()
}

export { createToken, requireAuth, requireSecretary }
