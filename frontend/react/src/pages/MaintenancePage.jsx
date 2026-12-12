import { usePublicSettings } from '../context/usePublicSettings.js'
import Loading from '../components/Loading.jsx'

const fallbackHotel = {
  name: 'Grand Azure Hotel',
  email: 'info@grandazure.com',
  phone: '+91-9876543210',
  address: '123 MG Road, Kolkata, WB 700001',
}

export default function MaintenancePage() {
  const { settings, loading, error } = usePublicSettings()
  const hotel = {
    name: settings?.hotel?.name || fallbackHotel.name,
    email: settings?.hotel?.email || fallbackHotel.email,
    phone: settings?.hotel?.phone || fallbackHotel.phone,
    address: settings?.hotel?.address || fallbackHotel.address,
  }

  return (
    <main className="maintenance-page">
      <div className="maintenance-content">
        <div className="maintenance-icon" aria-hidden="true">GA</div>
        <h1>We&apos;ll Be Back Soon</h1>
        <p className="maintenance-copy">{hotel.name}&apos;s website is currently undergoing scheduled maintenance. We&apos;re working hard to bring you an even better experience.</p>

        <div className="maintenance-dots" aria-hidden="true"><span /><span /><span /></div>

        <section className="maintenance-contact">
          <h2>Need Assistance?</h2>
          {loading ? (
            <Loading label="Loading contact details" />
          ) : (
            <p>
              <a href={`tel:${hotel.phone.replace(/[^+\d]/g, '')}`}>{hotel.phone}</a><br />
              <a href={`mailto:${hotel.email}`}>{hotel.email}</a><br />
              {hotel.address}
            </p>
          )}
          {error && <p className="maintenance-data-error" role="status">Showing the published contact details.</p>}
        </section>

        <p className="maintenance-admin-link">Are you an admin? <a href="/react-hotel-management-system/frontend/admin/login.php">Login here</a></p>
      </div>
    </main>
  )
}
