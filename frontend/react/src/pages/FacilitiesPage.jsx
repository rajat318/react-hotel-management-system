import { Link } from 'react-router'
import Button from '../components/Button.jsx'
import FacilityCard from '../components/FacilityCard.jsx'
import Loading from '../components/Loading.jsx'
import useApiResource from '../hooks/useApiResource.js'

export default function FacilitiesPage() {
  const facilitiesResource = useApiResource('/facilities')
  const facilities = facilitiesResource.data?.facilities ?? []

  return (
    <>
      <header className="page-header">
        <div className="breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">›</span><span>Facilities</span></div>
        <h1>Hotel Facilities</h1>
        <p>Everything for a perfect stay</p>
      </header>

      <section className="section">
        {facilitiesResource.loading ? (
          <div className="resource-state"><Loading label="Loading hotel facilities" /></div>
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
