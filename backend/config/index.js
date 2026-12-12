import { X509Certificate } from 'node:crypto'
export function config(e) {
  const prod = e.NODE_ENV === 'production'
  function check(condition, key) {
    if (!condition) throw Error('Invalid configuration: ' + key)
  }
  function number(value, key, max = 65535) {
    check(/^[1-9]\d*$/.test(value) && +value <= max, key)
    return +value
  }
  check(['development', 'test', 'production'].includes(e.NODE_ENV), 'NODE_ENV')
  for (const key of [
    'DB_HOST',
    'DB_USER',
    'DB_PASSWORD',
    'DB_NAME',
    'JWT_SECRET',
  ])
    check(e[key]?.trim(), key)
  check(
    /^[a-z0-9_-]+$/i.test(e.DB_NAME) &&
      ![
        'hotel_db',
        'react_hotel_management_dev',
        'if0_43680520_hotel',
        'mysql',
        'sys',
        'performance_schema',
        'information_schema',
      ].includes(e.DB_NAME.toLowerCase()),
    'DB_NAME',
  )
  check(e.JWT_SECRET.length >= 32, 'JWT_SECRET')
  check(
    [e.EMAIL_ENABLED, e.ONLINE_PAYMENT_ENABLED].every(
      (v) => v === undefined || v === 'false',
    ),
    'Unsupported integrations',
  )
  const local = ['127.0.0.1', 'localhost', '::1'].includes(e.DB_HOST)
  check(
    e.DB_SSL === 'true' || (local && !prod && e.DB_SSL === 'false'),
    'DB_SSL',
  )
  let ssl
  if (e.DB_SSL === 'true') {
    const ca = e.DB_SSL_CA?.replaceAll('\\n', '\n')
    check(ca?.startsWith('-----BEGIN CERTIFICATE-----'), 'DB_SSL_CA')
    try {
      new X509Certificate(ca)
    } catch {
      check(false, 'DB_SSL_CA')
    }
    ssl = {
      ca,
      rejectUnauthorized: true,
      verifyIdentity: true,
      minVersion: 'TLSv1.2',
    }
  }
  return {
    prod,
    port: number(e.PORT ?? '3000', 'PORT'),
    secret: e.JWT_SECRET,
    expiry: number(e.JWT_EXPIRES_IN ?? '28800', 'JWT_EXPIRES_IN', 86400),
    db: {
      host: e.DB_HOST,
      user: e.DB_USER,
      password: e.DB_PASSWORD,
      database: e.DB_NAME,
      port: number(e.DB_PORT, 'DB_PORT'),
      ssl,
      connectionLimit: number(e.DB_POOL_SIZE ?? '5', 'DB_POOL_SIZE', 30),
      queueLimit: 50,
      connectTimeout: 8000,
      dateStrings: true,
      charset: 'utf8mb4',
      jsonStrings: true,
    },
  }
}
export const env = config(process.env)
