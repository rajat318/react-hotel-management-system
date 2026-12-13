import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { roomImageUrl } from '../services/roomImage.js'
import BookingAccess from '../components/BookingAccess.jsx'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import useApiResource from '../hooks/useApiResource.js'
import { apiRequest, getCsrfToken } from '../services/api.js'
import { bookingDate, bookingMoney } from '../services/bookingFormat.js'

const stayGroups = [
  { value: 'upcoming', label: 'Upcoming & in progress' },
  { value: 'completed', label: 'Completed stays' },
  { value: 'cancelled', label: 'Cancelled stays' },
]

const statusLabels = {
  confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled',
  pending: 'Pending', paid: 'Paid', unverified: 'Unverified', approved: 'Approved', rejected: 'Rejected',
}

async function accountChange(path, options) {
  try {
    return (await apiRequest(path, options)).data
  } catch (error) {
    if (error.code !== 'CSRF_INVALID') throw error
    await getCsrfToken({ refresh: true })
    return (await apiRequest(path, options)).data
  }
}

function ProfileForm({ profile, onSave }) {
  const [fields, setFields] = useState({ name: profile.name, phone: profile.phone ?? '', address: profile.address ?? '' })
  const [message, setMessage] = useState(null)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)

  function change(event) {
    const { name, value } = event.target
    setFields((current) => ({ ...current, [name]: value }))
    setMessage(null)
  }

  async function save(event) {
    event.preventDefault()
    if (pending.current) return
    const values = Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, value.trim()]))
    if (!values.name || /\p{Cc}/u.test(values.name)) {
      setMessage({ error: true, text: 'Enter a name between 1 and 100 characters.' })
      return
    }
    if (values.phone && (!/^\+?[0-9(). -]+$/.test(values.phone) || !/^\d{7,15}$/.test(values.phone.replace(/\D/g, '')))) {
      setMessage({ error: true, text: 'Enter a valid phone number or leave it blank.' })
      return
    }

    pending.current = true
    setSaving(true)
    setMessage(null)
    try {
      const updated = await accountChange('/account/profile', { method: 'PATCH', body: values })
      setFields({ name: updated.name, phone: updated.phone, address: updated.address })
      onSave(updated)
      setMessage({ error: false, text: 'Profile saved.' })
    } catch (error) {
      setMessage({ error: true, text: error.message })
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <form className="card booking-panel booking-form account-profile" onSubmit={save} aria-labelledby="profile-title">
      <h2 id="profile-title">My profile</h2>
      <div className="account-email"><strong>Email address</strong><p>{profile.email}</p></div>
      <fieldset disabled={saving}>
        <div className="booking-fields">
          <label>Full name<input name="name" autoComplete="name" value={fields.name} onChange={change} required maxLength={100} /></label>
          <label>Phone <small>(optional)</small><input name="phone" type="tel" autoComplete="tel" value={fields.phone} onChange={change} maxLength={20} /></label>
          <label className="booking-wide">Address <small>(optional)</small><textarea name="address" autoComplete="street-address" value={fields.address} onChange={change} maxLength={500} rows={2} /></label>
        </div>
      </fieldset>
      {message && <p className={'alert ' + (message.error ? 'alert-danger' : 'alert-success')} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      <div className="booking-actions"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button></div>
    </form>
  )
}

function BookingActionDialog({ action, booking, onClose, onComplete }) {
  const dialogRef = useRef(null)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const cancelling = action === 'cancel'

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    const form = new FormData(event.currentTarget)
    const comment = cancelling ? '' : String(form.get('comment')).trim()
    if (!cancelling && !comment) {
      setError('Write a review before submitting.')
      return
    }
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      const body = cancelling ? {} : { rating: Number(form.get('rating')), comment }
      const path = '/bookings/' + booking.id + (cancelling ? '/cancel' : '/reviews')
      const updated = await accountChange(path, { method: 'POST', body })
      onComplete(updated, cancelling ? 'Booking cancelled.' : 'Review submitted for approval.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialogRef} className="account-dialog" aria-labelledby="booking-dialog-title" onCancel={(event) => {
      event.preventDefault()
      if (!busy) onClose()
    }}>
      <form className="booking-form" onSubmit={submit}>
        <h2 id="booking-dialog-title">{cancelling ? 'Cancel booking #' + booking.id + '?' : 'Review booking #' + booking.id}</h2>
        <p>Room {booking.room.number} · {bookingDate(booking.check_in)} to {bookingDate(booking.check_out)}</p>
        {cancelling ? <p>Cancelling will release the room for these dates.</p> : (
          <fieldset disabled={busy}>
            <div className="account-review-fields">
              <label>Rating<select name="rating" required defaultValue="">
                <option value="" disabled>Select a rating</option>
                {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}
              </select></label>
              <label>Review<textarea name="comment" required maxLength={1000} rows={4} /></label>
            </div>
          </fieldset>
        )}
        {error && <p className="alert alert-danger" role="alert">{error}</p>}
        <div className="booking-actions">
          <Button variant="outline" onClick={onClose} disabled={busy} autoFocus>{cancelling ? 'Keep booking' : 'Close'}</Button>
          <Button type="submit" variant={cancelling ? 'danger' : 'gold'} disabled={busy}>
            {busy ? 'Submitting…' : cancelling ? 'Confirm cancellation' : 'Submit review'}
          </Button>
        </div>
      </form>
    </dialog>
  )
}

function BookingCard({ booking, onAction }) {
  return (
    <li className="card booking-panel account-booking">
      {booking.room_image && <img className="booking-room-image" loading="lazy" src={roomImageUrl(booking.room_image)} alt={'Room ' + booking.room.number} />}
      <div className="account-booking-head">
        <div><p>Booking #{booking.id}</p><h3>Room {booking.room.number}{booking.room.type && ' · ' + booking.room.type}</h3></div>
        <strong className={'account-status account-status-' + booking.booking_status}>{statusLabels[booking.booking_status]}</strong>
      </div>
      <dl className="account-booking-details">
        <div><dt>Check-in</dt><dd>{bookingDate(booking.check_in)}</dd></div>
        <div><dt>Check-out</dt><dd>{bookingDate(booking.check_out)}</dd></div>
        <div><dt>Guests</dt><dd>{booking.guests}</dd></div>
        <div><dt>Total</dt><dd>{bookingMoney(booking.total, booking.currency)}</dd></div>
        <div><dt>Payment</dt><dd>{statusLabels[booking.payment_status]}</dd></div>
        {booking.review_status && <div><dt>Review</dt><dd>{booking.review_status === 'pending' ? 'Awaiting approval' : statusLabels[booking.review_status]}</dd></div>}
      </dl>
      <div className="booking-actions">
        <Button variant="outline" size="sm" to={'/invoice/' + booking.id}>View details &amp; invoice</Button>
        {booking.can_cancel && <Button variant="outline" size="sm" onClick={() => onAction('cancel', booking)}>Cancel booking</Button>}
        {booking.can_review && <Button size="sm" onClick={() => onAction('review', booking)}>Write a review</Button>}
      </div>
    </li>
  )
}

function AccountDashboard({ initialData, bookingsOnly, bookedId }) {
  const [profile, setProfile] = useState(initialData.profile)
  const [bookings, setBookings] = useState(initialData.bookings)
  const [group, setGroup] = useState('all')
  const [status, setStatus] = useState('all')
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(() =>
    bookingsOnly && bookings.some((item) => item.id === bookedId && item.booking_status === 'confirmed')
      ? `Booking #${bookedId} confirmed. Pay at the hotel.`
      : '')
  const visibleBookings = bookings.filter((booking) => (group === 'all' || booking.stay_group === group)
    && (status === 'all' || booking.booking_status === status))

  function openDialog(action, booking) {
    setNotice('')
    setDialog({ action, booking })
  }

  function updateBooking(updated, message) {
    setBookings((items) => items.map((item) => item.id === updated.id ? { ...item, ...updated } : item))
    setDialog(null)
    setNotice(message)
  }

  return (
    <>
      <header className="page-header"><h1>{bookingsOnly ? 'My Bookings' : 'My Account'}</h1><p>Welcome, {profile.name}</p></header>
      <div className="section account-dashboard">
        {!bookingsOnly && <div className="account-overview">
          <ProfileForm profile={profile} onSave={setProfile} />
          <section className="card booking-panel account-summary" aria-labelledby="stay-summary-title">
            <h2 id="stay-summary-title">Stay summary</h2>
            <dl className="booking-list">
              {stayGroups.map(({ value, label }) => <div key={value}><dt>{label}</dt><dd>{bookings.filter((booking) => booking.stay_group === value).length}</dd></div>)}
            </dl>
          </section>
        </div>}
        <section className="account-history" aria-labelledby="booking-history-title">
          <h2 id="booking-history-title">{bookingsOnly ? 'Booking history' : 'My bookings'}</h2>
          <div className="account-filters">
            <label>Stay<select value={group} onChange={(event) => setGroup(event.target.value)}>
              <option value="all">All stays</option>
              {stayGroups.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Booking status<select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {['confirmed', 'completed', 'cancelled'].map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}
            </select></label>
          </div>
          {notice && <p className="alert alert-success" role="status">{notice}</p>}
          {!bookings.length ? (
            <div className="card booking-panel"><p>You have no bookings yet.</p><div className="booking-actions"><Button to="/rooms">Browse rooms</Button></div></div>
          ) : visibleBookings.length ? (
            <ul className="account-booking-list">{visibleBookings.map((booking) => <BookingCard key={booking.id} booking={booking} onAction={openDialog} />)}</ul>
          ) : (
            <div className="card booking-panel"><p>No bookings match these filters.</p><div className="booking-actions"><Button variant="outline" onClick={() => { setStatus('all'); setGroup('all') }}>Clear filters</Button></div></div>
          )}
        </section>
      </div>
      {dialog && <BookingActionDialog {...dialog} onClose={() => setDialog(null)} onComplete={updateBooking} />}
    </>
  )
}

function AccountResource({ bookingsOnly }) {
  const { data, loading, error, reload } = useApiResource('/account')
  const location = useLocation()
  if (loading) return <section className="section"><Loading label="Loading your account" /></section>
  if (error) {
    return <section className="section booking-state">
      <h1>{bookingsOnly ? 'My Bookings' : 'My Account'}</h1><p role="alert">{error.message}</p>
      <div className="booking-actions">{error.status === 401
        ? <Button to="/login" state={{ from: location.pathname }}>Sign in</Button>
        : <Button onClick={reload}>Try again</Button>}</div>
    </section>
  }
  return <AccountDashboard initialData={data} bookingsOnly={bookingsOnly} bookedId={location.state?.bookedId} />
}

export default function MyAccountPage({ bookingsOnly = false }) {
  const locationKey = useLocation().pathname
  return <BookingAccess>{(user) => <AccountResource key={user.id + locationKey} bookingsOnly={bookingsOnly} />}</BookingAccess>
}
