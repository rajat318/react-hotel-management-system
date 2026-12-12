export class Problem extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}
export function ensure(
  value,
  status = 422,
  code = 'VALIDATION_ERROR',
  message = 'Check the submitted fields.',
) {
  if (!value) throw new Problem(status, code, message)
  return value
}
export function found(row) {
  return ensure(row, 404, 'NOT_FOUND', 'Record not found.')
}
export function fields(body, keys) {
  ensure(
    body &&
      Object.keys(body).length &&
      Object.keys(body).every((k) => keys.includes(k)),
  )
}
export function text(v = '', max = 100, required = false) {
  ensure(
    typeof v === 'string' &&
      [...v.trim()].length <= max &&
      !v.includes('\0') &&
      (!required || v.trim()),
  )
  return v.trim()
}
export function id(v, max = 2147483647) {
  ensure(
    ['string', 'number'].includes(typeof v) &&
      /^[1-9]\d*$/.test(v) &&
      +v <= max,
  )
  return +v
}
export function choice(v, list) {
  ensure(list.includes(v))
  return v
}
export function email(v) {
  const s = text(v, 150, true).toLowerCase()
  ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
  return s
}
export function phone(v, max = 20) {
  const s = text(v, max)
  ensure(
    !s ||
      (/^\+?[\d(). -]+$/.test(s) && /^\d{7,15}$/.test(s.replace(/\D/g, ''))),
  )
  return s
}
export function password(s) {
  ensure(
    typeof s === 'string' &&
      s.trim() &&
      !s.includes('\0') &&
      [...s].length >= 15 &&
      Buffer.byteLength(s) <= 72,
    422,
    'WEAK_PASSWORD',
    'Use at least 15 characters and at most 72 bytes.',
  )
  return s
}
export function money(v) {
  ensure(
    ['string', 'number'].includes(typeof v) &&
      /^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(v),
  )
  return Number(v).toFixed(2)
}
export function date(s) {
  ensure(
    typeof s === 'string' &&
      /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
    422,
    'INVALID_DATES',
    'Enter valid stay dates.',
  )
  return s
}
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10)
export const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000
export const send = (res, data, status = 200) =>
  res.status(status).json({ success: true, data })
