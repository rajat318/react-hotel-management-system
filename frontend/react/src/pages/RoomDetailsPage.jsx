import { roomImageUrl } from '../services/roomImage.js'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import useApiResource from '../hooks/useApiResource.js'
import { useSession } from '../context/useSession.js'

function dateToday() {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0
  const start = new Date(`${checkIn}T00:00:00`)
  const end = new Date(`${checkOut}T00:00:00`)
  return Math.round((end - start) / 86400000)
}

function RoomPhoto({ image, name }) {
  const [failed, setFailed] = useState(false)
  const src = roomImageUrl(image)
  return src && !failed
    ? <img className="room-detail-image" src={src} alt={name} onError={() => setFailed(true)} />
    : <div className="room-detail-placeholder" role="img" aria-label={`${name} image unavailable`}>Grand Azure</div>
}

export default function RoomDetailsPage() {
  const { roomId } = useParams()
  const navigate = useNavigate()
  const [query] = useSearchParams()
  const { session } = useSession()
  const resource = useApiResource(`/rooms/${encodeURIComponent(roomId)}`)
  const room = resource.data?.room
  const [checkIn, setCheckIn] = useState(query.get('check_in') || '')
  const [checkOut, setCheckOut] = useState(query.get('check_out') || '')
  const [guests, setGuests] = useState(query.get('guests') || '1')
  const requestedGuests = Number(guests)
  const selectedGuests = Number.isInteger(requestedGuests) && requestedGuests >= 1 && requestedGuests <= Number(room?.capacity)
    ? requestedGuests
    : 1
  const nights = nightsBetween(checkIn, checkOut)
  const authenticated = session.authenticated && session.role === 'user'
  const canCheck = authenticated && room?.status === 'available' && nights > 0
  const dates = new URLSearchParams({ check_in: checkIn, check_out: checkOut, guests: selectedGuests })
  const availability = useApiResource(canCheck ? '/rooms/' + room.id + '/availability?' + dates : null)
  const blocked = canCheck && !availability.data?.available
  const nightlyPrice = Number(room?.price_per_night || 0)
  const average = resource.data?.averageRating
  const reviews = resource.data?.reviews ?? []

  if (resource.loading) return <section className="section resource-state"><Loading label="Loading room details" /></section>
  if (resource.error) {
    const missing = resource.error.status === 404
    return <section className="section"><div className={`alert ${missing ? 'alert-warning' : 'alert-danger'} room-detail-state`} role={missing ? 'status' : 'alert'}><h1>{missing ? 'Room not found' : 'Room details unavailable'}</h1><p>{missing ? 'This room could not be found.' : 'We could not load this room. Please try again.'}</p>{!missing && <Button variant="outline" onClick={resource.reload}>Try Again</Button>}<Button to="/rooms" variant="dark">Back to rooms</Button></div></section>
  }

  const amenities = typeof room.amenities === 'string' ? room.amenities.split(',').map((item) => item.trim()).filter(Boolean) : []
  const bookingState = { from: '/rooms/' + room.id + (query.size ? '?' + query.toString() : '') }
  const roomName = `Room ${room.room_number} - ${room.type_name}`

  return (
    <>
      <header className="page-header">
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">›</span><Link to="/rooms">Rooms</Link><span aria-hidden="true">›</span><span>Room {room.room_number}</span></nav>
        <h1>{roomName}</h1>
        <p>{resource.data.totalReviews > 0 ? <>Rating {Number(average).toFixed(1)} ({resource.data.totalReviews} reviews)</> : 'No reviews yet'}</p>
      </header>

      <section className="section room-detail-layout">
        <div className="room-detail-main">
          <RoomPhoto image={room.image} name={roomName} />
          <article className="card room-info-card">
            <h2>About this Room</h2>
            <p className="room-full-description">{room.description || 'Room details are not available.'}</p>
            <h3>Amenities</h3>
            {amenities.length ? <ul className="room-detail-amenities">{amenities.map((amenity) => <li key={amenity}>✓ {amenity}</li>)}</ul> : <p className="room-muted">No amenities listed.</p>}
            <div className="room-fact-grid"><div><span>Room Number</span><strong>{room.room_number}</strong></div><div><span>Capacity</span><strong>Up to {room.capacity} guests</strong></div></div>
          </article>

          <article className="card room-reviews-card">
            <h2>Guest Reviews</h2>
            <p className="room-review-note">Customers can submit a review from My Account after their checkout date for this room.</p>
            {reviews.length === 0 ? <p className="room-muted">No reviews yet.</p> : reviews.map((review) => (
              <div className="room-review" key={review.id}>
                <div className="room-review-heading"><strong>{review.user_name}</strong><span className="room-review-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(Number(review.rating))}{'☆'.repeat(5 - Number(review.rating))}</span></div>
                <p>{review.comment}</p><small>{new Date(`${review.created_at.replace(' ', 'T')}`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</small>
              </div>
            ))}
          </article>
        </div>

        <aside className="room-booking-sidebar">
          <div className="card room-booking-card">
            <p className="room-nightly-price"><strong>₹{nightlyPrice.toLocaleString('en-IN')}</strong><span> / night</span></p>
            {room.status !== 'available' ? (
              <p role="status">This room is currently unavailable.</p>
            ) : authenticated ? (
              <form onSubmit={(event) => {
                event.preventDefault()
                if (blocked) return
                if (nights <= 0) {
                  event.currentTarget.elements.check_out.setCustomValidity('Check-out must be after check-in.')
                  event.currentTarget.reportValidity()
                  event.currentTarget.elements.check_out.setCustomValidity('')
                  return
                }
                const selection = new URLSearchParams(new FormData(event.currentTarget))
                navigate('/checkout?' + selection.toString())
              }}>
                <input type="hidden" name="room_id" value={room.id} />
                <div className="form-group"><label htmlFor="detail-check-in">Check-in Date</label><input id="detail-check-in" type="date" name="check_in" min={dateToday()} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required /></div>
                <div className="form-group"><label htmlFor="detail-check-out">Check-out Date</label><input id="detail-check-out" type="date" name="check_out" min={checkIn || dateToday()} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required /></div>
                <div className="form-group"><label htmlFor="detail-guests">Guests</label><select id="detail-guests" name="guests" value={selectedGuests} onChange={(event) => setGuests(event.target.value)}>{Array.from({ length: Number(room.capacity) }, (_, index) => index + 1).map((number) => <option key={number} value={number}>{number} Guest{number > 1 ? 's' : ''}</option>)}</select></div>
                <div className="room-price-preview" aria-live="polite"><div><span>Price/night</span><span>₹{nightlyPrice.toLocaleString('en-IN')}</span></div>{nights > 0 ? <><div className="room-price-line"><span>₹{nightlyPrice.toLocaleString('en-IN')} × {nights} night{nights > 1 ? 's' : ''}</span><span>₹{(nightlyPrice * nights).toLocaleString('en-IN')}</span></div><div className="room-total-line"><strong>Total</strong><strong>₹{(nightlyPrice * nights).toLocaleString('en-IN')}</strong></div></> : <div className="room-price-line"><strong>Select valid dates to see total</strong></div>}</div>
                {blocked && !availability.loading && (
                  <div className="alert alert-warning" role="alert">
                    <p>{availability.error?.message || availability.data?.unavailable_message || 'This room is currently unavailable.'}</p>
                    <Button variant="outline" onClick={availability.reload}>Recheck availability</Button>
                  </div>
                )}
                <Button type="submit" disabled={blocked} className="room-booking-submit">{availability.loading ? 'Checking availability...' : 'Proceed to Checkout'}</Button>
              </form>
            ) : (
              <div className="room-login-prompt"><p>Please login to book this room</p><Button to="/login" state={bookingState} className="room-booking-submit">Login to Book</Button><p className="room-register-prompt">Don't have an account? <Link to="/register" state={bookingState}>Register</Link></p></div>
            )}
          </div>
        </aside>
      </section>
    </>
  )
}
