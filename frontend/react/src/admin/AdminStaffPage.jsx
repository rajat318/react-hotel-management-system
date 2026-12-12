import { useState } from 'react'
import { Link, useParams } from 'react-router'
import Button from '../components/Button.jsx'
import { bookingDate, bookingMoney } from '../services/bookingFormat.js'
import { ListFilters, ManagementState, ManagementTable } from './ManagementUI.jsx'
import { useAdminList, useAdminMutation, useManagementResource } from './useAdminManagement.js'

const staffStatuses = [['active', 'Active'], ['inactive', 'Inactive']]
const salaryStatuses = { paid: 'Paid', pending: 'Pending' }

function StaffEditor({ staff, onSaved, onClose }) {
  const { mutate, busy, error } = useAdminMutation()
  async function save(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    const data = await mutate(staff ? '/admin/staff/' + staff.id : '/admin/staff', staff ? 'PATCH' : 'POST', body)
    if (data) onSaved(staff ? 'Staff details updated.' : 'Staff member added.')
  }

  return <section className="card admin-dashboard-panel management-editor">
    <h2>{staff ? 'Staff details' : 'Add staff member'}</h2>
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <form onSubmit={save}>
      <fieldset disabled={busy} className="management-fields">
        <label>Name<input name="name" defaultValue={staff?.name} maxLength={100} required /></label>
        <label>Role<input name="role" defaultValue={staff?.role} maxLength={100} required /></label>
        <label>Department<input name="department" defaultValue={staff?.department ?? ''} maxLength={100} /></label>
        <label>Email<input name="email" type="email" defaultValue={staff?.email ?? ''} maxLength={150} /></label>
        <label>Phone<input name="phone" type="tel" defaultValue={staff?.phone ?? ''} maxLength={20} /></label>
        <label>Monthly salary (₹)<input name="monthly_salary" type="number" min="0" max="99999999.99" step="0.01" defaultValue={staff?.monthly_salary ?? '0.00'} required /></label>
        <label>Join date<input name="join_date" type="date" defaultValue={staff?.join_date ?? ''} /></label>
        <label>Status<select name="status" defaultValue={staff?.status ?? 'active'}>{staffStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </fieldset>
      <div className="management-actions"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save staff details'}</Button>
        {onClose && <Button variant="outline" onClick={onClose} disabled={busy}>Close</Button>}</div>
    </form>
  </section>
}

export default function AdminStaffPage() {
  const list = useAdminList('/admin/staff')
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const summary = list.data?.summary
  const departments = list.data?.departments ?? []
  return <div className="admin-dashboard management-page">
    <div className="management-actions"><Button onClick={() => setAdding(true)}>Add staff member</Button></div>
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    {summary && <section className="card admin-dashboard-panel">
      <h2>Staff and payroll summary</h2>
      <dl className="management-details">
        <div><dt>Total staff</dt><dd>{summary.total_staff}</dd></div>
        <div><dt>Active staff</dt><dd>{summary.active_staff}</dd></div>
        <div><dt>Active monthly salary load</dt><dd>{bookingMoney(summary.active_salary_load)}</dd></div>
        <div><dt>Recorded salaries paid</dt><dd>{bookingMoney(summary.total_paid)}</dd></div>
        <div><dt>Pending salaries</dt><dd>{bookingMoney(summary.total_pending)}</dd></div>
      </dl>
    </section>}
    {adding && <StaffEditor onClose={() => setAdding(false)} onSaved={(message) => {
      setAdding(false); setNotice(message); list.reload()
    }} />}
    <ListFilters list={list} searchLabel="Staff name, email, role or department" filters={[
      { name: 'status', label: 'Status', options: staffStatuses },
      { name: 'department', label: 'Department', options: departments.map((name) => [name, name]) },
    ]} />
    <ManagementTable list={list} label="Staff" empty="No staff match these filters." columns={['Name', 'Role', 'Department', 'Monthly salary', 'Status']}>
      {(staff) => <tr key={staff.id}>
        <th scope="row"><Link className="management-link" to={'/admin/staff/' + staff.id}>{staff.name}</Link></th>
        <td>{staff.role}</td><td>{staff.department || '—'}</td><td>{bookingMoney(staff.monthly_salary)}</td>
        <td>{staff.status === 'active' ? 'Active' : 'Inactive'}</td>
      </tr>}
    </ManagementTable>
  </div>
}

function SalaryEditor({ staff, record, onSaved, onClose }) {
  const { mutate, busy, error } = useAdminMutation()
  const [today] = useState(() => {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date())
    const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
    return [date.year, date.month, date.day].join('-')
  })
  async function save(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    if (await mutate('/admin/staff/' + staff.id + '/salary', 'POST', body)) onSaved('Salary record saved.')
  }
  return <section className="card admin-dashboard-panel management-editor">
    <h2>{record ? 'Edit pending salary record' : 'Record a salary'}</h2>
    <p>Record a pending or completed payment. This form does not transfer funds.</p>
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <form onSubmit={save}>
      <fieldset disabled={busy} className="management-fields">
        <label>Salary month<input name="salary_month" type="month" defaultValue={record?.salary_month ?? today.slice(0, 7)} readOnly={Boolean(record)} required /></label>
        <label>Amount (₹)<input name="amount" type="number" min="0.01" max="99999999.99" step="0.01" defaultValue={record?.amount ?? staff.monthly_salary} required /></label>
        <label>Payment date<input name="payment_date" type="date" defaultValue={record?.payment_date ?? today} required /></label>
        <label>Payment status<select name="payment_status" defaultValue={record?.payment_status ?? 'pending'}>
          <option value="pending">Pending</option><option value="paid">Paid</option>
        </select></label>
        <label className="management-wide">Notes<textarea name="notes" maxLength={2000} rows={3} defaultValue={record?.notes ?? ''} /></label>
      </fieldset>
      <div className="management-actions"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save salary record'}</Button>
        <Button variant="outline" onClick={onClose} disabled={busy}>Close</Button></div>
    </form>
  </section>
}

export function AdminStaffDetailPage() {
  const { id } = useParams()
  const prefix = '/admin/staff/' + encodeURIComponent(id)
  const staff = useManagementResource(prefix)
  const salaries = useAdminList(prefix + '/salary')
  const [editor, setEditor] = useState(null)
  const [notice, setNotice] = useState('')
  if (staff.loading || staff.error) return <ManagementState resource={staff} label="Loading staff member" />
  return <div className="admin-dashboard management-page">
    <div className="management-actions"><Button to="/admin/staff" variant="outline">Back to staff</Button>
      <Button onClick={() => setEditor({ record: null })}>Record a salary</Button></div>
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    <StaffEditor key={JSON.stringify(staff.data)} staff={staff.data} onSaved={(message) => { setNotice(message); staff.reload() }} />
    {editor && <SalaryEditor key={editor.record?.id ?? 'new'} staff={staff.data} record={editor.record}
      onClose={() => setEditor(null)} onSaved={(message) => { setNotice(message); setEditor(null); salaries.reload() }} />}
    <h2>Salary history</h2>
    <ManagementTable list={salaries} label="Salary history" empty="No salary records for this staff member."
      columns={['Month', 'Amount', 'Payment date', 'Status', 'Notes', 'Actions']}>
      {(record) => <tr key={record.id}>
        <th scope="row">{record.salary_month}</th><td>{bookingMoney(record.amount)}</td>
        <td>{bookingDate(record.payment_date)}</td><td>{salaryStatuses[record.payment_status]}</td><td>{record.notes || '—'}</td>
        <td>{record.payment_status === 'pending' && <Button size="sm" variant="outline" onClick={() => setEditor({ record })}>Edit</Button>}</td>
      </tr>}
    </ManagementTable>
  </div>
}
