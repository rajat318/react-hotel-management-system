import { useState } from 'react'
import { Link, useParams } from 'react-router'
import Button from '../components/Button.jsx'
import { bookingDate, bookingMoney } from '../services/bookingFormat.js'
import { BookingInvoice } from '../pages/InvoicePage.jsx'
import { ListFilters, ManagementState, ManagementTable } from './ManagementUI.jsx'
import { useAdminList, useAdminMutation, useManagementResource } from './useAdminManagement.js'

const statuses = [['confirmed', 'Confirmed'], ['cancelled', 'Cancelled'], ['completed', 'Completed']]
const labels = Object.fromEntries([...statuses, ['pending', 'Pending'], ['paid', 'Paid'], ['unverified', 'Unverified']])
const actions = { confirmed: 'Restore booking', cancelled: 'Cancel booking', completed: 'Mark stay completed' }

export default function AdminBookingsPage() {
  const list = useAdminList('/admin/bookings')
  return <div className="admin-dashboard management-page">
    {list.search.has('customer_id') && <div className="management-actions"><p>Bookings for customer #{list.search.get('customer_id')}</p>
      <Button size="sm" variant="outline" to="/admin/bookings">All customers</Button></div>}
    <ListFilters list={list} searchLabel="Booking number, guest or room" filters={[{ name: 'status', label: 'Booking status', options: statuses }]} />
    <ManagementTable list={list} label="Bookings" empty="No bookings match these filters."
      columns={['Booking', 'Guest', 'Room', 'Stay', 'Status', 'Payment', 'Total']}>
      {(booking) => <tr key={booking.id}>
        <th scope="row"><Link className="management-link" to={'/admin/bookings/' + booking.id}>#{booking.id}</Link></th>
        <td>{booking.guest_name}</td><td>{booking.room_number}</td>
        <td>{bookingDate(booking.check_in)} – {bookingDate(booking.check_out)}</td>
        <td>{labels[booking.booking_status] ?? 'Unknown'}</td><td>{labels[booking.payment_status] ?? 'Unknown'}</td>
        <td>{bookingMoney(booking.total_price)}</td>
      </tr>}
    </ManagementTable>
  </div>
}

export function AdminBookingDetailPage() {
  const { id } = useParams()
  const path = '/admin/bookings/' + encodeURIComponent(id)
  const resource = useManagementResource(path)
  const { mutate, busy, error } = useAdminMutation()
  const [notice, setNotice] = useState('')
  if (resource.loading || resource.error) return <ManagementState resource={resource} label="Loading booking" />
  const booking = resource.data

  async function changeStatus(status) {
    if (status === 'cancelled' && !window.confirm('Cancel booking #' + id + '?')) return
    setNotice('')
    if (await mutate(path, 'PATCH', { status })) {
      setNotice('Booking status updated.')
      resource.reload()
    }
  }

  return <div className="admin-dashboard management-page">
    <div className="management-actions"><Button variant="outline" to="/admin/bookings">Back to bookings</Button>
      <Button to={'/admin/bookings/' + id + '/invoice'}>View invoice</Button></div>
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <section className="card admin-dashboard-panel">
      <h2>Booking #{booking.id}</h2>
      <dl className="management-details">
        <div><dt>Guest</dt><dd>{booking.guest.name}</dd></div>
        <div><dt>Email</dt><dd>{booking.guest.email}</dd></div>
        <div><dt>Phone</dt><dd>{booking.guest.phone || '—'}</dd></div>
        <div><dt>Room</dt><dd>{booking.room.number} · {booking.room.type}</dd></div>
        <div><dt>Check-in</dt><dd>{bookingDate(booking.check_in)}</dd></div>
        <div><dt>Check-out</dt><dd>{bookingDate(booking.check_out)}</dd></div>
        <div><dt>Guests</dt><dd>{booking.guests}</dd></div>
        <div><dt>Booking status</dt><dd>{labels[booking.booking_status]}</dd></div>
        <div><dt>Payment status</dt><dd>{labels[booking.payment_status] ?? 'Unknown'}</dd></div>
        <div><dt>Recorded total</dt><dd>{bookingMoney(booking.total, booking.currency)}</dd></div>
      </dl>
      {booking.special_requests && <p>Special requests: {booking.special_requests}</p>}
      {booking.allowed_statuses.length > 0 && <div className="management-actions">
        {booking.allowed_statuses.map((status) => <Button key={status} variant={status === 'cancelled' ? 'danger' : 'gold'} disabled={busy}
          onClick={() => changeStatus(status)}>{actions[status]}</Button>)}
      </div>}
    </section>
  </div>
}

export function AdminInvoicePage() {
  const { id } = useParams()
  const resource = useManagementResource('/admin/bookings/' + encodeURIComponent(id) + '/invoice')
  if (resource.loading || resource.error) return <ManagementState resource={resource} label="Loading invoice" />
  return <BookingInvoice invoice={resource.data} backTo={'/admin/bookings/' + id} backLabel="Back to booking" />
}
