import { app } from './app.js'
import { env } from './config/index.js'
import { pool } from './database/db.js'
const server = app.listen(env.port, '0.0.0.0', () =>
  console.log('Hotel listening on port', env.port),
)
process.on('SIGTERM', () => server.close(() => pool.end()))
