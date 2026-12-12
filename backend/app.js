import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { fileURLToPath } from 'node:url'
import { env } from './config/index.js'
import { query } from './database/db.js'
import { Problem, ensure, send } from './validation.js'
import { auth, protect, csrf } from './middleware/auth.js'
import { catalog } from './routes/catalog.js'
import { customer } from './routes/customer.js'
import { management } from './routes/management.js'
import { reports } from './controllers/reports.js'
export const app = express()
if (env.prod) app.set('trust proxy', 1)
app.use(
  helmet({
    strictTransportSecurity: env.prod ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: env.prod ? [] : null,
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  }),
)
app.get('/health', async (req, res) => {
  await query('SELECT 1 FROM rooms LIMIT 1')
  send(res, { status: 'ok' })
})
app.use((req, res, next) => {
  ensure(!env.prod || req.secure, 426, 'HTTPS_REQUIRED', 'Use HTTPS.')
  next()
})
const api = express.Router()
app.use('/api/v1', api)
api.use(
  (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  },
  rateLimit({
    windowMs: 60000,
    limit: 240,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Try again later.' },
    },
  }),
  cookieParser(env.secret),
  csrf,
  express.json({ limit: '32kb' }),
  (req, res, next) => {
    req.body ??= {}
    ensure(
      !Array.isArray(req.body) &&
        Object.values(req.query).every((v) => typeof v === 'string'),
    )
    next()
  },
)
auth(api)
catalog(api)
const admin = express.Router()
api.use('/admin', protect('admin'), admin)
management(admin)
reports(admin)
customer(api)
app.use('/api', (req, res) =>
  res
    .status(404)
    .json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Unknown API route.' },
    }),
)
const path = (s) => fileURLToPath(new URL('../frontend/' + s, import.meta.url))
app.use(
  '/frontend/uploads',
  express.static(path('uploads'), {
    index: false,
    redirect: false,
    fallthrough: false,
  }),
)
app.use(express.static(path('react/dist'), { index: false, redirect: false }))
app.get(/.*/, (req, res) => {
  if (req.path.includes('.') || req.path.startsWith('/assets/'))
    return res.sendStatus(404)
  res.sendFile(path('react/dist/index.html'))
})
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  let error = err
  if (!(err instanceof Problem)) {
    if (err.code === 'ER_DUP_ENTRY' || err.code === 'ER_ROW_IS_REFERENCED_2')
      error = new Problem(
        409,
        'CONFLICT',
        'Record already exists or is in use.',
      )
    else if (err.name === 'MulterError' || err.type === 'entity.too.large')
      error = new Problem(413, 'TOO_LARGE', 'Check the file type and size.')
    else if (err.status === 404)
      error = new Problem(404, 'NOT_FOUND', 'File not found.')
    else if (err.type === 'entity.parse.failed')
      error = new Problem(400, 'INVALID_JSON', 'Invalid JSON.')
    else {
      console.error('Request failed', err.code || err.name)
      error = new Problem(
        503,
        'UNAVAILABLE',
        'Service temporarily unavailable.',
      )
    }
  }
  res
    .status(error.status)
    .json({
      success: false,
      error: { code: error.code, message: error.message },
    })
})
