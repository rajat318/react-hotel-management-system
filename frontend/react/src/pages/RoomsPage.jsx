import { Link, useSearchParams } from 'react-router'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import RoomCard from '../components/RoomCard.jsx'
import useApiResource from '../hooks/useApiResource.js'

function today() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export default function RoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.toString()
  const resource = useApiResource(`/rooms${query ? `?${query}` : ''}`)
  const rooms = resource.data?.rooms ?? []
  const roomTypes = resource.data?.roomTypes ?? []
  function submitFilters(event) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const checkIn = String(formData.get('check_in') || '')
    const checkOut = String(formData.get('check_out') || '')
    if ((checkIn && !checkOut) || (!checkIn && checkOut)) {
      form.elements.check_in.required = true
      form.elements.check_out.required = true
      form.reportValidity()
      form.elements.check_in.required = false
      form.elements.check_out.required = false
      return
    }
    if (checkIn && checkOut <= checkIn) {
      form.elements.check_out.setCustomValidity('Check-out must be after check-in.')
      form.reportValidity()
      form.elements.check_out.setCustomValidity('')
      return
    }
    const params = new URLSearchParams()
    for (const [key, value] of formData.entries()) if (String(value)) params.set(key, String(value))
    if (params.toString() === query) resource.reload()
    else setSearchParams(params)
  }

  function resetFilters() {
    setSearchParams({})
  }

  return (
    <>
      <header className="page-header">
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">›</span><span>Rooms</span></nav>
        <h1>Our Rooms &amp; Suites</h1>
        <p>Find your perfect room from our collection</p>
      </header>
      <section className="section rooms-listing">
        <form className="room-filter-form" key={query} onSubmit={submitFilters}>
          <div className="form-group"><label htmlFor="rooms-check-in">Check-in</label><input id="rooms-check-in" type="date" name="check_in" min={today()} defaultValue={searchParams.get('check_in') || ''} /></div>
          <div className="form-group"><label htmlFor="rooms-check-out">Check-out</label><input id="rooms-check-out" type="date" name="check_out" min={today()} defaultValue={searchParams.get('check_out') || ''} /></div>
          <div className="form-group"><label htmlFor="rooms-type">Room Type</label><select id="rooms-type" name="type" defaultValue={searchParams.get('type') || ''}><option value="">All Types</option>{roomTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></div>
          <div className="form-group"><label htmlFor="rooms-price">Max Price/Night (₹)</label><input id="rooms-price" type="number" name="max_price" min="0" step="1" placeholder="Any price" defaultValue={searchParams.get('max_price') || ''} /></div>
          <div className="form-group"><label htmlFor="rooms-guests">Guests</label><select id="rooms-guests" name="guests" defaultValue={searchParams.get('guests') || ''}><option value="">Any</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4+</option></select></div>
          <div className="room-filter-actions"><Button type="submit">⌕ Search</Button><Button type="button" variant="outline" onClick={resetFilters}>Reset</Button></div>
        </form>

        {resource.loading ? <div className="resource-state"><Loading label="Loading available rooms" /></div> : resource.error ? (
          <div className="alert alert-danger resource-state" role="alert"><p>Rooms could not be loaded. Please try again.</p><Button variant="outline" onClick={resource.reload}>Try Again</Button></div>
        ) : (
          <>
            <p className="room-result-count">Found <strong>{resource.data?.total ?? rooms.length}</strong> rooms available{searchParams.get('check_in') && searchParams.get('check_out') && <> from <strong>{searchParams.get('check_in')}</strong> to <strong>{searchParams.get('check_out')}</strong></>}</p>
            {rooms.length === 0 ? <div className="alert alert-warning room-empty-state"><p>☹ No rooms found for your criteria.</p><Button variant="outline" onClick={resetFilters}>Clear filters</Button></div> : <div className="grid-3">{rooms.map((room) => <RoomCard key={room.id} room={{ ...room, href: `/rooms/${room.id}${query ? `?${query}` : ''}` }} detailsLabel="Book Now" />)}</div>}
          </>
        )}
      </section>
    </>
  )
}
