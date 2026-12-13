import BookingBadge from '../components/BookingBadge.jsx'
import { useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import Button from '../components/Button.jsx'
import { apiDownload } from '../services/api.js'
import { bookingDate, bookingMoney } from '../services/bookingFormat.js'
import { ManagementTable } from './ManagementUI.jsx'
import { useAdminList } from './useAdminManagement.js'

const labels = {
  confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled',
  pending: 'Pending', paid: 'Paid', unverified: 'Unverified',
}

export default function AdminReportsPage() {
  const list = useAdminList('/admin/reports')
  const { reload: reloadSession } = useOutletContext()
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const { search, setSearch, data } = list

  function filter(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const query = new URLSearchParams()
    for (const [name, value] of form) {
      if (value) query.set(name, value)
    }
    setError('')
    setNotice('')
    setSearch(query)
  }

  async function download() {
    setDownloading(true)
    setError('')
    setNotice('')
    try {
      const query = new URLSearchParams(search)
      query.delete('page')
      query.delete('per_page')
      const file = await apiDownload('/admin/reports/csv?' + query)
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = 'hotel-bookings.csv'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNotice('CSV export is ready.')
    } catch (downloadError) {
      if (downloadError.status === 401) reloadSession()
      setError(downloadError.message)
    } finally {
      setDownloading(false)
    }
  }

  return <div className="admin-dashboard management-page admin-report-page">
    <form className="card admin-dashboard-panel management-filters" onSubmit={filter} key={search.toString()}>
      <label>From date<input type="date" name="from" defaultValue={search.get('from') ?? ''} /></label>
      <label>To date<input type="date" name="to" defaultValue={search.get('to') ?? ''} /></label>
      <label>Booking status<select name="status" defaultValue={search.get('status') ?? ''}>
        <option value="">All</option>{['confirmed', 'completed', 'cancelled'].map((value) => <option key={value} value={value}>{labels[value]}</option>)}
      </select></label>
      <div className="management-actions"><Button type="submit">Apply filters</Button><Button variant="outline" to="/admin/reports">Reset</Button></div>
    </form>
    {data && <>
      <div className="management-actions report-actions">
        <Button onClick={download} disabled={downloading}>{downloading ? 'Preparing CSV…' : 'Export CSV'}</Button>
        <Button variant="outline" onClick={() => window.print()}>Print report</Button>
      </div>
      <section className="card admin-dashboard-panel">
        <h2>Bookings and revenue</h2>
        <dl className="management-details">
          <div><dt>Bookings</dt><dd>{data.summary.total_bookings}</dd></div>
          <div><dt>Confirmed</dt><dd>{data.summary.confirmed}</dd></div>
          <div><dt>Completed</dt><dd>{data.summary.completed}</dd></div>
          <div><dt>Cancelled</dt><dd>{data.summary.cancelled}</dd></div>
          <div><dt>Booked value</dt><dd>{bookingMoney(data.summary.booked_value)}</dd></div>
          <div><dt>Recorded payments</dt><dd>{bookingMoney(data.summary.recorded_payments)}</dd></div>
          <div><dt>Outstanding</dt><dd>{bookingMoney(data.summary.outstanding)}</dd></div>
          <div><dt>Completed stay value</dt><dd>{bookingMoney(data.summary.completed_value)}</dd></div>
        </dl>
        <p>Filters use the booking creation date. Revenue counts recorded cash and pay-at-hotel payments and excludes unverified online payments.</p>
      </section>
      <section className="card admin-dashboard-panel">
        <h2>Room occupancy</h2>
        <p>{bookingDate(data.occupancy.from)} – {bookingDate(data.occupancy.to)}</p>
        <dl className="management-details">
          <div><dt>Occupied room-nights</dt><dd>{data.occupancy.occupied_nights}</dd></div>
          <div><dt>Current inventory room-nights</dt><dd>{data.occupancy.room_nights}</dd></div>
          <div><dt>Occupancy</dt><dd>{data.occupancy.percent === null ? '—' : data.occupancy.percent + '%'}</dd></div>
        </dl>
        <p>Occupancy counts overlapping nights from confirmed and completed stays, divided by room-nights in the current inventory.</p>
      </section>
    </>}
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    <ManagementTable list={list} label="Booking report" empty="No bookings match these filters."
      columns={['Booking', 'Guest', 'Room', 'Stay', 'Status', 'Payment', 'Total']}>
      {(booking) => <tr key={booking.id}>
        <th scope="row"><Link className="management-link" to={'/admin/bookings/' + booking.id}>#{booking.id}</Link></th>
        <td>{booking.guest_name}</td><td>{booking.room_number}</td><td>{bookingDate(booking.check_in)} – {bookingDate(booking.check_out)}</td>
        <td><BookingBadge status={booking.booking_status} /></td><td><BookingBadge status={booking.payment_status} /></td><td>{bookingMoney(booking.total_price)}</td>
      </tr>}
    </ManagementTable>
  </div>
}
