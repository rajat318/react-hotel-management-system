import { useState } from 'react'

function facilityImageUrl(image) {
  if (!image) return ''
  if (/^(https?:)?\/\//i.test(image) || image.startsWith('/')) return image
  return `/react-hotel-management-system/frontend/uploads/facilities/${encodeURIComponent(image)}`
}

function FacilityImage({ src, alt }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <div className="facility-media facility-media-empty" aria-hidden="true" />
  return (
    <div className="facility-media">
      <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
    </div>
  )
}

export default function FacilityCard({ facility }) {
  if (!facility) {
    return (
      <article className="facility-card facility-card-empty" aria-label="Facility card waiting for facility data">
        <div className="facility-media facility-media-empty" aria-hidden="true" />
        <div className="facility-content">
          <h2>Facility details will appear here</h2>
          <p>This card is ready to display facility data from the hotel API.</p>
        </div>
      </article>
    )
  }

  const imageUrl = facilityImageUrl(facility.image)

  return (
    <article className="facility-card">
      <FacilityImage src={imageUrl} alt={facility.name || 'Hotel facility'} />
      <div className="facility-content">
        <h2>{facility.name || 'Facility'}</h2>
        {facility.description && <p>{facility.description}</p>}
      </div>
    </article>
  )
}
