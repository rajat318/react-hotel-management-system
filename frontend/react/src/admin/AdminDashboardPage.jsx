import { useEffect } from 'react'
import { useOutletContext } from 'react-router'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import useApiResource from '../hooks/useApiResource.js'
import { bookingDate, bookingMoney } from '../services/bookingFormat.js'

const metrics = [
  ['total_rooms', 'Total rooms'],
  ['total_bookings', 'Total bookings'],
  ['active_customers', 'Active customers'],
  ['pending_bookings', 'Pending bookings', 'Awaiting payment'],
]

const statusLabels = {
  confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled',
  pending: 'Pending', paid: 'Paid', unverified: 'Unverified',
}

export default function AdminDashboardPage() {
  const { reload: reloadSession } = useOutletContext()
  const { data, loading, error, reload } = useApiResource('/admin/dashboard')
  const sessionExpired = error?.status === 401
  useEffect(() => {
    if (sessionExpired) reloadSession()
  }, [sessionExpired, reloadSession])

  if (loading || sessionExpired) return <Loading label="Loading dashboard" />
  if (error) {
    return <section className="card admin-dashboard-panel">
      <h2>Dashboard unavailable</h2><p role="alert">{error.message}</p>
      <Button variant="outline" onClick={reload}>Try again</Button>
    </section>
  }

  const { summary, recent_bookings: bookings } = data
  const money = (value) => bookingMoney(value, summary.currency)
  return (
    <div className="admin-dashboard">
      <dl className="admin-dashboard-metrics" aria-label="Hotel totals">
        {metrics.map(([key, label, detail]) => <div className="card admin-dashboard-panel" key={key}>
          <dt>{label}</dt><dd>{summary[key].toLocaleString('en-IN')}</dd>
          {detail && <dd className="admin-dashboard-detail">{detail}</dd>}
        </div>)}
      </dl>

      <section className="card admin-dashboard-panel" aria-labelledby="admin-revenue">
        <h2 id="admin-revenue">Revenue summary</h2>
        <dl className="admin-revenue-totals">
          <div><dt>Recorded payments</dt><dd>{money(summary.collected)}</dd></div>
          <div><dt>Outstanding on bookings</dt><dd>{money(summary.outstanding)}</dd></div>
        </dl>
        <p>Recorded payments include paid cash and pay-at-hotel bookings. Unverified online payments are excluded.</p>
      </section>

      <section className="card admin-dashboard-panel" aria-labelledby="admin-recent">
        <h2 id="admin-recent">Recent bookings</h2>
        {!bookings.length ? <p>No bookings yet.</p> : (
          <div className="admin-table-scroll" role="region" aria-labelledby="admin-recent" tabIndex={0}>
            <table>
              <thead><tr>
                <th scope="col">Booking</th><th scope="col">Guest</th><th scope="col">Room</th>
                <th scope="col">Stay</th><th scope="col">Booking status</th><th scope="col">Payment</th><th scope="col">Total</th>
              </tr></thead>
              <tbody>{bookings.map((booking) => <tr key={booking.id}>
                <th scope="row">#{booking.id}</th><td>{booking.guest_name}</td><td>{booking.room_number}</td>
                <td>{bookingDate(booking.check_in)} – {bookingDate(booking.check_out)}</td>
                <td>{statusLabels[booking.booking_status] ?? 'Unknown'}</td>
                <td>{statusLabels[booking.payment_status] ?? 'Unknown'}</td>
                <td>{money(booking.total_price)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
