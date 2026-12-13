import { useParams } from 'react-router'
import BookingAccess from '../components/BookingAccess.jsx'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import useApiResource from '../hooks/useApiResource.js'
import { bookingDate, bookingMoney } from '../services/bookingFormat.js'

const statusLabels = { confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', pending: 'Pending', paid: 'Paid', unverified: 'Unverified' }
const methods = { pay_at_hotel: 'Pay at the hotel', cash: 'Cash', card: 'Card', upi: 'UPI' }

function Invoice({ bookingId }) {
  const { data: invoice, loading, error, reload } = useApiResource('/bookings/' + encodeURIComponent(bookingId) + '/invoice')
  if (loading) return <section className="section"><Loading label="Loading your invoice" /></section>
  if (error) {
    return <section className="section booking-state"><h1>Invoice unavailable</h1><p role="alert">{error.message}</p>
      <div className="booking-actions"><Button to="/rooms">Browse rooms</Button>{error.status >= 500 && <Button variant="outline" onClick={reload}>Try again</Button>}</div>
    </section>
  }

  return <BookingInvoice invoice={invoice} backTo="/my-bookings" backLabel="Back to My Bookings" />
}

export function BookingInvoice({ invoice, backTo, backLabel }) {
  const { guest, hotel, room } = invoice
  const price = (amount) => bookingMoney(amount, invoice.currency)
  return (
    <section className="section booking-invoice">
      <header className="booking-invoice-heading">
        <div><p>Reservation #{invoice.id}</p><h1>{invoice.booking_status === 'confirmed' ? 'Booking confirmed' : 'Booking invoice'}</h1></div>
        <div className="booking-actions"><Button onClick={() => window.print()}>Print or save as PDF</Button><Button to={backTo} variant="outline">{backLabel}</Button></div>
      </header>
      <article className="card booking-panel">
        <div className="booking-invoice-heading">
          <div><h2>{hotel.name}</h2>{hotel.address && <p>{hotel.address}</p>}{hotel.email && <p>{hotel.email}</p>}{hotel.phone && <p>{hotel.phone}</p>}</div>
          <div><h2>{invoice.invoice_number}</h2><p>Issued {bookingDate(invoice.created_at.slice(0, 10))}</p></div>
        </div>
        {invoice.legacy_details && <p className="booking-note">This booking predates invoice snapshots. The recorded total is preserved. Other details reflect the current records.</p>}
        <div className="booking-invoice-grid">
          <section><h3>Guest</h3><p>{guest.name}</p><p>{guest.email}</p>{guest.phone && <p>{guest.phone}</p>}{guest.address && <p>{guest.address}</p>}</section>
          <section><h3>Accommodation</h3><p>Room {room.number}{room.type && ' · ' + room.type}</p><p>{invoice.guests} {invoice.guests === 1 ? 'guest' : 'guests'}</p>
            <p>Check-in {bookingDate(invoice.check_in)}</p><p>Check-out {bookingDate(invoice.check_out)}</p></section>
        </div>
        <dl className="booking-list">
          <div><dt>Booking status</dt><dd>{statusLabels[invoice.booking_status]}</dd></div>
          <div><dt>Payment method</dt><dd>{methods[invoice.payment_method] ?? 'Unspecified'}</dd></div>
          <div><dt>Payment status</dt><dd>{statusLabels[invoice.payment_status]}</dd></div>
          {invoice.nightly_rate && <div><dt>{invoice.nights} {invoice.nights === 1 ? 'night' : 'nights'} × {price(invoice.nightly_rate)}</dt><dd>{price(invoice.total)}</dd></div>}
          <div className="booking-total"><dt>Booking total</dt><dd>{price(invoice.total)}</dd></div>
        </dl>
        {invoice.special_requests && <section className="booking-requests"><h3>Special requests</h3><p>{invoice.special_requests}</p></section>}
      </article>
    </section>
  )
}

export default function InvoicePage() {
  const { bookingId } = useParams()
  return <BookingAccess>{() => <Invoice bookingId={bookingId} />}</BookingAccess>
}
