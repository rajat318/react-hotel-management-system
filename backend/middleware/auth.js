import { adminEmail } from '../administrator.js'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import { randomBytes } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import { query } from '../database/db.js'
import { env } from '../config/index.js'
import { ensure, send, email, password, text } from '../validation.js'

const cookie = { secure: env.prod, httpOnly: true, sameSite: 'lax', path: '/' }
const key = (role) => (env.prod ? '__Host-' : '') + 'hotel_' + role
const dummy = await bcrypt.hash(randomBytes(32).toString('hex'), 12)
export function csrf(req, res, next) {
  const role = /^\/admin(?:\/|$)/i.test(req.path) ? 'admin' : 'user'
  const name = key(role) + '_csrf'
  const token = req.signedCookies[name]
  if (
    req.method === 'GET' &&
    ['/auth/csrf', '/admin/auth/csrf'].includes(req.path)
  ) {
    const csrfToken = token || randomBytes(32).toString('hex')
    res.cookie(name, csrfToken, { ...cookie, signed: true })
    return send(res, { csrfToken })
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method))
    ensure(
      token && token === req.get('X-CSRF-Token'),
      403,
      'CSRF_INVALID',
      'Refresh and try again.',
    )
  next()
}
async function identity(req, res, role) {
  const token = req.cookies[key(role)]
  if (!token) return null
  let claims
  try {
    claims = jwt.verify(token, env.secret, {
      algorithms: ['HS256'],
      audience: role,
      issuer: 'hotel',
    })
  } catch {
    return null
  }
  if (role === 'admin' && Date.now() / 1000 - claims.iat >= 1800) return null
  const [u] = await query(
    "SELECT id,name,email,address,phone,password_version FROM users WHERE id=? AND role=? AND status='active'",
    [claims.id, role],
  )
  if (!u || u.password_version !== claims.version) return null
  if (role === 'admin') issue(res, u, role, claims.exp)
  delete u.password_version
  return u
}
function issue(
  res,
  u,
  role,
  exp = Math.floor(Date.now() / 1000) +
    Math.min(env.expiry, role === 'admin' ? 28800 : 86400),
) {
  const token = jwt.sign(
    { id: u.id, version: u.password_version, exp },
    env.secret,
    { audience: role, issuer: 'hotel' },
  )
  res.cookie(key(role), token, { ...cookie, expires: new Date(exp * 1000) })
}
function startSession(res, account, status = 200) {
  const { id, name, role } = account
  res.clearCookie(key(role === 'admin' ? 'user' : 'admin'), cookie)
  issue(res, account, role)
  return send(res, { role, user: { id, name } }, status)
}
export const protect = (role) => async (req, res, next) => {
  req.user = ensure(
    await identity(req, res, role),
    401,
    role === 'admin' ? 'ADMIN_AUTH_REQUIRED' : 'AUTH_REQUIRED',
    'Sign in to continue.',
  )
  next()
}
export function auth(api) {
  const limit = rateLimit({
    windowMs: 900000,
    limit: 15,
    skipSuccessfulRequests: true,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Try again later.' },
    },
  })
  api.post('/auth/login', limit, async (req, res) => {
    const { email: address, password: p } = req.body
    ensure(
      typeof p === 'string' &&
        p.length &&
        Buffer.byteLength(p) <= 72 &&
        !p.includes('\0'),
    )
    const [u] = await query(
      "SELECT id,name,role,password,password_version FROM users WHERE email=? AND role IN ('admin','user') AND status='active'",
      [email(address)],
    )
    const valid = await bcrypt.compare(
      p,
      (u?.password || dummy).replace(/^\$2y\$/, '$2b$'),
    )
    ensure(valid && u, 401, 'INVALID_CREDENTIALS', 'Invalid email or password.')
    startSession(res, u)
  })
  for (const role of ['user', 'admin']) {
    const base = role === 'admin' ? '/admin/auth' : '/auth'
    api.get(base + '/session', async (req, res) => {
      const u = await identity(req, res, role)
      send(res, {
        authenticated: !!u,
        user: u ? { id: u.id, name: u.name } : null,
        role: u ? role : null,
      })
    })
    api.post(base + '/logout', async (req, res) => {
      const u = await identity(req, res, role)
      if (u)
        await query(
          'UPDATE users SET password_version=password_version+1 WHERE id=?',
          [u.id],
        )
      res.clearCookie(key(role), cookie)
      send(res, { message: 'You have been signed out.' })
    })
  }
  api.post(
    '/auth/register',
    rateLimit({
      limit: 10,
      windowMs: 900000,
      message: {
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Try again later.' },
      },
    }),
    async (req, res) => {
      const b = req.body
      ensure(
        b.password === b.confirm_password,
        422,
        'PASSWORD_MISMATCH',
        'Passwords do not match.',
      )
      const address = email(b.email)
      ensure(
        address !== adminEmail,
        409,
        'EMAIL_EXISTS',
        'Email already registered.',
      )
      const name = text(b.name, 100, true)
      const values = [
        name,
        address,
        text(b.phone, 20),
        await bcrypt.hash(password(b.password), 12),
      ]
      try {
        const { insertId } = await query(
          "INSERT INTO users(name,email,phone,password,role,password_version) VALUES(?,?,?,?,'user',0)",
          values,
        )
        startSession(
          res,
          { id: insertId, name, role: 'user', password_version: 0 },
          201,
        )
      } catch (e) {
        ensure(
          e.code !== 'ER_DUP_ENTRY',
          409,
          'EMAIL_EXISTS',
          'Email already registered.',
        )
        throw e
      }
    },
  )
  api.post(['/auth/forgot-password', '/auth/reset-password'], () =>
    ensure(
      false,
      503,
      'EMAIL_DISABLED',
      'Email password recovery is disabled. Please contact the hotel.',
    ),
  )
}
