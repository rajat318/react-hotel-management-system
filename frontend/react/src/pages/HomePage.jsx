import { useNavigate } from 'react-router'
import Button from '../components/Button.jsx'
import FacilityCard from '../components/FacilityCard.jsx'
import Loading from '../components/Loading.jsx'
import RoomCard from '../components/RoomCard.jsx'
import useApiResource from '../hooks/useApiResource.js'
import { usePublicSettings } from '../context/usePublicSettings.js'

function localDate(offsetDays = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const localOffset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - localOffset).toISOString().slice(0, 10)
}

export default function HomePage() {
  const navigate = useNavigate()
  const roomsResource = useApiResource('/rooms?featured=1')
  const facilitiesResource = useApiResource('/facilities?limit=8')
  const { error: settingsError } = usePublicSettings()
  const rooms = roomsResource.data?.rooms ?? []
  const roomTypes = roomsResource.data?.roomTypes ?? []
  const facilities = facilitiesResource.data?.facilities ?? []

  function handleSearch(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    if (formData.get('check_out') <= formData.get('check_in')) {
      const end = event.currentTarget.elements.check_out
      end.setCustomValidity('Check-out must be after check-in.')
      end.reportValidity()
      end.setCustomValidity('')
      return
    }
    const params = new URLSearchParams()
    for (const [key, value] of formData.entries()) {
      if (String(value).trim() !== '') params.set(key, String(value))
    }
    navigate(`/rooms?${params.toString()}`)
  }

  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <div className="hero-tag">Luxury 5-Star Experience</div>
          <h1>Welcome to <span>Grand Azure</span><br />Hotel &amp; Resort</h1>
          <p>Discover unmatched luxury, world-class amenities, and unforgettable experiences in the heart of Kolkata.</p>

          <form className="search-box" onSubmit={handleSearch}>
            <div className="form-group">
              <label htmlFor="home-check-in">Check-in Date</label>
              <input id="home-check-in" type="date" name="check_in" min={localDate()} required />
            </div>
            <div className="form-group">
              <label htmlFor="home-check-out">Check-out Date</label>
              <input id="home-check-out" type="date" name="check_out" min={localDate(1)} required />
            </div>
            <div className="form-group">
              <label htmlFor="home-room-type">Room Type</label>
              <select id="home-room-type" name="type" defaultValue="">
                <option value="">All Types</option>
                {roomTypes.map((type) => (
                  <option key={type.id} value={type.id}>{type.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="home-guests">Guests</label>
              <select id="home-guests" name="guests" defaultValue="1">
                <option value="1">1 Guest</option>
                <option value="2">2 Guests</option>
                <option value="3">3 Guests</option>
                <option value="4">4+ Guests</option>
              </select>
            </div>
            <Button type="submit">Search Rooms</Button>
          </form>
        </div>
      </section>

      {settingsError && (
        <div className="public-data-notice alert alert-warning" role="status">
          Hotel settings could not be loaded. The room and facility information below may still be available.
        </div>
      )}

      <section className="stats-bar" aria-label="Hotel highlights">
        <div className="stats-grid-home">
          <div><h3>50+</h3><p>Luxury Rooms</p></div>
          <div><h3>10K+</h3><p>Happy Guests</p></div>
          <div><h3>15+</h3><p>Years of Excellence</p></div>
          <div><h3>4.9&#9733;</h3><p>Guest Rating</p></div>
        </div>
      </section>

      <section className="section">
        <header className="section-header">
          <span className="tag">Our Rooms</span>
          <h2>Featured Accommodations</h2>
          <p>Choose from our curated selection of luxurious rooms and suites</p>
        </header>

        {roomsResource.loading ? (
          <div className="resource-state"><Loading label="Loading featured rooms" /></div>
        ) : roomsResource.error ? (
          <div className="alert alert-danger resource-state" role="alert">
            <p>Featured rooms could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={roomsResource.reload}>Try Again</Button>
          </div>
        ) : rooms.length === 0 ? (
          <div className="alert alert-warning resource-state" role="status">
            No featured rooms are available right now.
            <Button to="/rooms" variant="outline" size="sm">View All Rooms</Button>
          </div>
        ) : (
          <div className="grid-3">
            {rooms.map((room) => (
              <RoomCard
                key={room.id}
                room={room}
                descriptionLimit={70}
                showType={false}
                showRoomNumber={false}
              />
            ))}
          </div>
        )}

        <div className="section-action">
          <Button to="/rooms" variant="dark">View All Rooms <span aria-hidden="true">→</span></Button>
        </div>
      </section>

      <section className="section section-alt">
        <header className="section-header">
          <span className="tag">Amenities</span>
          <h2>World-Class Facilities</h2>
          <p>Everything you need for a perfect stay</p>
        </header>

        {facilitiesResource.loading ? (
          <div className="resource-state"><Loading label="Loading facilities" /></div>
        ) : facilitiesResource.error ? (
          <div className="alert alert-danger resource-state" role="alert">
            <p>Hotel facilities could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={facilitiesResource.reload}>Try Again</Button>
          </div>
        ) : facilities.length === 0 ? (
          <div className="alert alert-warning resource-state" role="status">
            Facility information is not available right now.
          </div>
        ) : (
          <div className="grid-4">
            {facilities.map((facility) => <FacilityCard key={facility.id} facility={facility} />)}
          </div>
        )}
      </section>
    </>
  )
}
