import { useState } from 'react'
import { Link, useParams } from 'react-router'
import Button from '../components/Button.jsx'
import { bookingDate } from '../services/bookingFormat.js'
import { ListFilters, ManagementState, ManagementTable } from './ManagementUI.jsx'
import { useAdminList, useAdminMutation, useManagementResource } from './useAdminManagement.js'

const statuses = [['active', 'Active'], ['blocked', 'Disabled']]
const labels = Object.fromEntries(statuses)

export default function AdminCustomersPage() {
  const list = useAdminList('/admin/customers')
  return <div className="admin-dashboard management-page">
    <ListFilters list={list} searchLabel="Name or email" filters={[{ name: 'status', label: 'Account status', options: statuses }]} />
    <ManagementTable list={list} label="Customers" empty="No customers match these filters."
      columns={['Customer', 'Email', 'Status', 'Registered', 'Bookings']}>
      {(customer) => <tr key={customer.id}>
        <th scope="row"><Link className="management-link" to={'/admin/customers/' + customer.id}>{customer.name}</Link></th>
        <td>{customer.email}</td><td>{labels[customer.status] ?? 'Unknown'}</td>
        <td>{bookingDate(customer.created_at.slice(0, 10))}</td><td>{customer.booking_count}</td>
      </tr>}
    </ManagementTable>
  </div>
}

export function AdminCustomerDetailPage() {
  const { id } = useParams()
  const path = '/admin/customers/' + encodeURIComponent(id)
  const resource = useManagementResource(path)
  const { mutate, busy, error } = useAdminMutation()
  const [notice, setNotice] = useState('')
  if (resource.loading || resource.error) return <ManagementState resource={resource} label="Loading customer" />
  const customer = resource.data
  const target = customer.status === 'active' ? 'blocked' : 'active'

  async function changeStatus() {
    setNotice('')
    if (await mutate(path, 'PATCH', { status: target })) {
      setNotice(target === 'blocked' ? 'Customer account disabled.' : 'Customer account enabled.')
      resource.reload()
    }
  }

  return <div className="admin-dashboard management-page">
    <div className="management-actions"><Button variant="outline" to="/admin/customers">Back to customers</Button>
      <Button to={'/admin/bookings?customer_id=' + id}>View bookings</Button></div>
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <section className="card admin-dashboard-panel">
      <h2>{customer.name}</h2>
      <dl className="management-details">
        <div><dt>Email</dt><dd>{customer.email}</dd></div>
        <div><dt>Phone</dt><dd>{customer.phone || '—'}</dd></div>
        <div><dt>Address</dt><dd>{customer.address || '—'}</dd></div>
        <div><dt>Account status</dt><dd>{labels[customer.status] ?? 'Unknown'}</dd></div>
        <div><dt>Registered</dt><dd>{bookingDate(customer.created_at.slice(0, 10))}</dd></div>
        <div><dt>Bookings</dt><dd>{customer.booking_count}</dd></div>
      </dl>
      <div className="management-actions"><Button variant={target === 'blocked' ? 'danger' : 'gold'} disabled={busy} onClick={changeStatus}>
        {target === 'blocked' ? 'Disable account' : 'Enable account'}
      </Button></div>
    </section>
  </div>
}
