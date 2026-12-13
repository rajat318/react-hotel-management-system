import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import BookingAccess from '../components/BookingAccess.jsx'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import useApiResource from '../hooks/useApiResource.js'
import { apiRequest, getCsrfToken } from '../services/api.js'
import { roomImageUrl } from '../services/roomImage.js'
import { bookingDate, bookingMoney } from '../services/bookingFormat.js'

function Checkout({ selection, customerId }) {
  const navigate = useNavigate()
  const storageKey = 'checkout:' + customerId + ':' + selection.toString()
  const [savedKey, setSavedKey] = useState(() => sessionStorage.getItem(storageKey))
  const requestKey = useRef(savedKey)
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const needsRefresh = ['PRICE_CHANGED', 'ROOM_UNAVAILABLE', 'REQUEST_KEY_REUSED'].includes(failure?.code)
  const query = new URLSearchParams(selection)
  if (savedKey) query.set('request_key', savedKey)
  const roomId = selection.get('room_id')
  const editPath = '/rooms/' + roomId + '?' + selection.toString()
  const quoteResource = useApiResource('/rooms/' + roomId + '/availability?' + query.toString())
  const quote = quoteResource.data
  const recoveredBookingId = quote?.booking_id

  useEffect(() => {
    if (recoveredBookingId) sessionStorage.removeItem(storageKey)
  }, [recoveredBookingId, storageKey])

  async function confirm(event) {
    event.preventDefault()
    if (submitting.current || !quote.available || needsRefresh) return
    submitting.current = true
    setBusy(true)
    setFailure(null)
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const key = requestKey.current ?? crypto.randomUUID()
      requestKey.current = key
      sessionStorage.setItem(storageKey, key)
      const response = await apiRequest('/bookings', {
        method: 'POST',
        body: {
          ...fields,
          room_id: quote.room.id,
          check_in: quote.stay.check_in,
          check_out: quote.stay.check_out,
          guests: quote.stay.guests,
          nightly_rate: quote.nightly_rate,
          payment_method: 'pay_at_hotel',
          request_key: key,
        },
      })
      sessionStorage.removeItem(storageKey)
      navigate('/my-bookings', { replace: true, state: { bookedId: response.data.id } })
    } catch (error) {
      if (error.code === 'CSRF_INVALID') {
        try {
          await getCsrfToken({ refresh: true })
          setFailure({ message: 'Your session token was refreshed. Please submit again.' })
        } catch (tokenError) {
          setFailure(tokenError)
        }
      } else {
        setFailure(error)
      }
      submitting.current = false
      setBusy(false)
    }
  }

  function recheck() {
    setFailure(null)
    setSavedKey(requestKey.current)
    quoteResource.reload()
  }

  if (quoteResource.loading) return <section className="section"><Loading label="Checking room availability" /></section>
  if (quoteResource.error) {
    return <section className="section booking-state"><h1>Checkout</h1><p role="alert">{quoteResource.error.message}</p>
      <div className="booking-actions"><Button to={editPath}>Edit stay</Button><Button variant="outline" onClick={recheck}>Try again</Button></div>
    </section>
  }
  if (recoveredBookingId) return <Navigate to="/my-bookings" state={{ bookedId: recoveredBookingId }} replace />

  const { guest, room, stay } = quote
  return (
    <>
      <header className="page-header">
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/rooms">Rooms</Link><span aria-hidden="true">›</span><Link to={editPath}>Room {room.number}</Link></nav>
        <h1>Checkout</h1>
        <p>Review your stay and confirm your reservation.</p>
      </header>
      <section className="section booking-layout">
        <aside className="card booking-panel booking-summary" aria-labelledby="stay-summary">
          <h2 id="stay-summary">Your stay</h2>
          {quote.room_image && <img className="booking-room-image" src={roomImageUrl(quote.room_image)} alt={'Room ' + room.number} />}
          <p className="booking-room">Room {room.number} · {room.type}</p>
          <dl className="booking-list">
            <div><dt>Check-in</dt><dd>{bookingDate(stay.check_in)}</dd></div>
            <div><dt>Check-out</dt><dd>{bookingDate(stay.check_out)}</dd></div>
            <div><dt>Guests</dt><dd>{stay.guests}</dd></div>
            <div><dt>Nightly rate</dt><dd>{bookingMoney(quote.nightly_rate)}</dd></div>
            <div><dt>Nights</dt><dd>{stay.nights}</dd></div>
            <div className="booking-total"><dt>Total due at hotel</dt><dd>{bookingMoney(quote.total)}</dd></div>
          </dl>
          <Button to={editPath} variant="outline" size="sm">Edit stay</Button>
        </aside>
        <form className="card booking-panel booking-form" onSubmit={confirm}>
          <h2>Guest details</h2>
          {!quote.available && <p className="alert alert-warning" role="alert">{quote.unavailable_message || 'This room is currently unavailable.'}</p>}
          {failure && <p className="alert alert-danger" role="alert">{failure.message}</p>}
          <fieldset disabled={busy || !quote.available}>
            <div className="booking-fields">
              <label>Full name<input name="name" autoComplete="name" defaultValue={guest.name} maxLength={100} required /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" defaultValue={guest.email} maxLength={150} required /></label>
              <label>Phone <small>(optional)</small><input name="phone" type="tel" autoComplete="tel" defaultValue={guest.phone ?? ''} maxLength={20} /></label>
              <label>Billing address <small>(optional)</small><input name="address" autoComplete="street-address" defaultValue={guest.address ?? ''} maxLength={500} /></label>
              <label className="booking-wide">Special requests <small>(optional)</small><textarea name="special_requests" maxLength={1000} rows={3} /></label>
            </div>
          </fieldset>
          <div className="booking-payment"><h3>Pay at the hotel</h3><p>No payment is collected at checkout.</p></div>
          <div className="booking-actions">
            <Button type="submit" disabled={busy || !quote.available || needsRefresh}>{busy ? 'Confirming…' : 'Confirm booking'}</Button>
            {(failure || !quote.available) && <Button variant="outline" onClick={recheck}>Recheck availability</Button>}
          </div>
        </form>
      </section>
    </>
  )
}

export default function CheckoutPage() {
  const [query] = useSearchParams()
  const selection = new URLSearchParams()
  for (const field of ['room_id', 'check_in', 'check_out', 'guests']) {
    const value = query.get(field)
    if (value) selection.set(field, value)
  }
  if (selection.size !== 4 || !/^[1-9][0-9]*$/.test(selection.get('room_id'))) {
    return <section className="section booking-state"><h1>Checkout</h1><p>Select a room, dates and guest count to continue.</p><Button to="/rooms">Browse rooms</Button></section>
  }
  return <BookingAccess>{(user) => <Checkout key={user.id + ':' + selection} selection={selection} customerId={user.id} />}</BookingAccess>
}
