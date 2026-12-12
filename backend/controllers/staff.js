import { query, transaction } from '../database/db.js'
import {
  fields,
  choice,
  date,
  ensure,
  found,
  id,
  phone,
  email,
  money,
  send,
  text,
  today,
} from '../validation.js'
import { filters, page } from '../services/pages.js'
const record = async (q, n, lock = false) =>
  found(
    (
      await q('SELECT * FROM staff WHERE id=?' + (lock ? ' FOR UPDATE' : ''), [
        n,
      ])
    )[0],
  )
export function staff(api) {
  api.get('/staff', async ({ query: b }, res) => {
    const f = filters(b, ['name', 'email', 'role', 'department'], 'status', [
      'active',
      'inactive',
    ])
    if (b.department) f.add('department=?', text(b.department))
    const [summary] = await query(
      "SELECT COUNT(*) AS total_staff,COUNT(CASE WHEN status='active' THEN 1 END) AS active_staff,COALESCE(SUM(CASE WHEN status='active' THEN monthly_salary END),0.00) AS active_salary_load,(SELECT COALESCE(SUM(amount),0.00) FROM salary_payments WHERE payment_status='paid') AS total_paid,(SELECT COALESCE(SUM(amount),0.00) FROM salary_payments WHERE payment_status='pending') AS total_pending FROM staff",
    )
    const departments = (
      await query(
        "SELECT DISTINCT department FROM staff WHERE department<>'' ORDER BY department",
      )
    ).map((r) => r.department)
    send(res, {
      ...(await page(
        b,
        'id,name,role,department,monthly_salary,join_date,status',
        'staff',
        f,
        'name,id',
      )),
      summary,
      departments,
    })
  })
  api.get('/staff/:id', async (req, res) =>
    send(res, await record(query, id(req.params.id))),
  )
  async function save(req, res) {
    const keys = [
      'name',
      'email',
      'phone',
      'role',
      'department',
      'monthly_salary',
      'join_date',
      'status',
    ]
    fields(req.body, keys)
    const n = req.params.id && id(req.params.id)
    send(
      res,
      await transaction(async (q) => {
        const b = {
          status: 'active',
          monthly_salary: '0',
          ...(n && (await record(q, n, true))),
          ...req.body,
        }
        const values = [
          text(b.name, 100, true),
          b.email ? email(b.email) : null,
          phone(b.phone ?? ''),
          text(b.role, 100, true),
          text(b.department ?? ''),
          money(b.monthly_salary),
          b.join_date ? date(b.join_date) : null,
          choice(b.status, ['active', 'inactive']),
        ]
        if (n)
          await q(
            'UPDATE staff SET ' +
              keys.map((k) => k + '=?').join(',') +
              ' WHERE id=?',
            [...values, n],
          )
        return record(
          q,
          n ||
            (
              await q(
                'INSERT INTO staff(' +
                  keys.join(',') +
                  ') VALUES(?,?,?,?,?,?,?,?)',
                values,
              )
            ).insertId,
        )
      }),
      n ? 200 : 201,
    )
  }
  api.post('/staff', save)
  api.patch('/staff/:id', save)
  api.get('/staff/:id/salary', async (req, res) => {
    const n = id(req.params.id)
    await record(query, n)
    const f = filters(req.query)
    f.add('staff_id=?', n)
    send(
      res,
      await page(
        req.query,
        'id,salary_month,amount,payment_date,payment_status,notes',
        'salary_payments',
        f,
        'salary_month DESC,id DESC',
      ),
    )
  })
  api.post('/staff/:id/salary', async (req, res) => {
    fields(req.body, [
      'salary_month',
      'amount',
      'payment_date',
      'payment_status',
      'notes',
    ])
    const n = id(req.params.id),
      b = req.body,
      month = text(b.salary_month, 7, true)
    const amount = money(b.amount),
      paid = date(b.payment_date),
      status = choice(b.payment_status, ['paid', 'pending']),
      notes = text(b.notes, 2000)
    ensure(
      /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) &&
        +amount > 0 &&
        (status !== 'paid' || paid <= today()),
    )
    send(
      res,
      await transaction(async (q) => {
        await record(q, n, true)
        const [old] = await q(
          'SELECT * FROM salary_payments WHERE staff_id=? AND salary_month=? FOR UPDATE',
          [n, month],
        )
        const args = [amount, paid, status, notes]
        let payment = old?.id
        if (old?.payment_status === 'paid') {
          ensure(
            status === 'paid' &&
              amount === old.amount &&
              paid === old.payment_date &&
              notes === (old.notes ?? ''),
            409,
            'SALARY_ALREADY_PAID',
            'A paid salary cannot be changed.',
          )
        } else if (old)
          await q(
            'UPDATE salary_payments SET amount=?,payment_date=?,payment_status=?,notes=? WHERE id=?',
            [...args, payment],
          )
        else
          payment = (
            await q(
              'INSERT INTO salary_payments(staff_id,salary_month,amount,payment_date,payment_status,notes) VALUES(?,?,?,?,?,?)',
              [n, month, ...args],
            )
          ).insertId
        return { id: payment, payment_status: status }
      }),
    )
  })
}
