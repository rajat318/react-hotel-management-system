import { query } from '../database/db.js'
import { id, text, choice } from '../validation.js'
// Only controllers supply SQL expressions. All request values remain bound.
export function filters(b, columns = [], statusColumn = '', statuses = []) {
  const conditions = [],
    args = []
  function add(sql, ...values) {
    conditions.push(sql)
    args.push(...values)
  }
  if (columns.length && b.q) {
    const term = '%' + text(b.q, 100).replace(/[!_%]/g, '!$&') + '%'
    add(
      '(' + columns.map((c) => c + " LIKE ? ESCAPE '!'").join(' OR ') + ')',
      ...columns.map(() => term),
    )
  }
  if (statusColumn && b.status)
    add(statusColumn + '=?', choice(b.status, statuses))
  return {
    add,
    args,
    get where() {
      return conditions.length ? ' WHERE ' + conditions.join(' AND ') : ''
    },
  }
}
export async function page(b, columns, source, filter, order) {
  const size = id(b.per_page ?? 12, 50)
  const { where, args } = filter
  const from = ' FROM ' + source + where
  const [{ total }] = await query('SELECT COUNT(*) AS total' + from, args)
  const pages = Math.max(1, Math.ceil(total / size)),
    current = Math.min(id(b.page ?? 1), pages)
  const items = await query(
    'SELECT ' +
      columns +
      from +
      ' ORDER BY ' +
      order +
      ' LIMIT ' +
      size +
      ' OFFSET ' +
      (current - 1) * size,
    args,
  )
  return { items, total, pages, page: current }
}
