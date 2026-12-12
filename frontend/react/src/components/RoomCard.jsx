import { useState } from 'react'
import Button from './Button.jsx'

function roomImageUrl(image) {
  if (!image) return ''
  if (/^(https?:)?\/\//i.test(image) || image.startsWith('/')) return image
  return `/react-hotel-management-system/frontend/uploads/rooms/${encodeURIComponent(image)}`
}

function getAmenities(amenities) {
  if (Array.isArray(amenities)) return amenities.filter(Boolean)
  if (typeof amenities === 'string') return amenities.split(',').map((item) => item.trim()).filter(Boolean)
  return []
}

function RoomImage({ src, alt }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <div className="room-card-placeholder" aria-hidden="true">GA</div>
  return <img className="room-card-image" src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}

function limitDescription(description, limit) {
  if (!description || !limit || description.length <= limit) return description
  const shortened = description.slice(0, limit)
  const lastSpace = shortened.lastIndexOf(' ')
  return `${shortened.slice(0, lastSpace > 0 ? lastSpace : limit).trimEnd()}...`
}

export default function RoomCard({
  room,
  descriptionLimit,
  showType = true,
  showRoomNumber = true,
  detailsLabel = 'View Details',
}) {
  if (!room) {
    return (
      <article className="room-card room-card-empty" aria-label="Room card waiting for room data">
        <div className="room-card-placeholder" aria-hidden="true">GA</div>
        <div className="room-card-body">
          <span className="type">Room details</span>
          <h3>Room information will appear here</h3>
          <p className="room-card-empty-copy">This card is ready to display room data from the hotel API.</p>
        </div>
      </article>
    )
  }

  const imageUrl = roomImageUrl(room.image)
  const amenities = getAmenities(room.amenities)
  const roomName = room.type_name || room.name || 'Room'
  const roomNumber = room.room_number ? `Room ${room.room_number}` : roomName
  const description = limitDescription(room.description, descriptionLimit)
  const detailsPath = room.href || (room.id ? `/rooms/${room.id}` : '/rooms')

  return (
    <article className="room-card">
      <RoomImage src={imageUrl} alt={`${roomName}${room.room_number ? `, room ${room.room_number}` : ''}`} />

      <div className="room-card-body">
        {showType && <span className="type">{roomName}</span>}
        {showRoomNumber && room.room_number && <h3>{roomNumber}</h3>}
        {description && <p className="room-card-description">{description}</p>}
        {amenities.length > 0 && (
          <ul className="amenities" aria-label="Room amenities">
            {amenities.map((amenity) => <li className="amenity-tag" key={amenity}>{amenity}</li>)}
          </ul>
        )}
        {room.price_per_night != null && (
          <p className="price">
            &#8377;{Number(room.price_per_night).toLocaleString('en-IN')}
            <span> / night</span>
          </p>
        )}
      </div>

      <div className="room-card-footer">
        {room.capacity != null && <span className="room-capacity">Up to {room.capacity} guests</span>}
        <Button to={detailsPath} size="sm">{detailsLabel}</Button>
      </div>
    </article>
  )
}
