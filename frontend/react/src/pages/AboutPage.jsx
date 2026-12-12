import { Link } from 'react-router'
import Button from '../components/Button.jsx'
import { usePublicSettings } from '../context/usePublicSettings.js'

const fallbackHotel = {
  name: 'Grand Azure Hotel',
  email: 'info@grandazure.com',
  phone: '+91-9876543210',
  address: '123 MG Road, Kolkata, WB 700001',
}

const hotelStats = [
  ['50+', 'Luxury Rooms'],
  ['15+', 'Years Experience'],
  ['10K+', 'Happy Guests'],
  ['4.9★', 'Average Rating'],
]

export default function AboutPage() {
  const { settings, error: settingsError } = usePublicSettings()
  const hotel = {
    name: settings?.hotel?.name || fallbackHotel.name,
    email: settings?.hotel?.email || fallbackHotel.email,
    phone: settings?.hotel?.phone || fallbackHotel.phone,
    address: settings?.hotel?.address || fallbackHotel.address,
  }

  function handleContactSubmit(event) {
    event.preventDefault()
    window.alert('Thank you for reaching out. This form does not send messages yet.')
  }

  return (
    <>
      <header className="page-header">
        <div className="breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">›</span><span>About</span></div>
        <h1>About &amp; Contact</h1>
        <p>Learn about us and get in touch</p>
      </header>

      <section className="section">
        <div className="about-grid">
          <div>
            <h2>About Grand Azure Hotel</h2>
            <p className="about-copy">Founded in 2009, Grand Azure Hotel has been Kolkata&apos;s premier destination for luxury hospitality. Situated in the heart of the city, our hotel offers an unparalleled blend of modern amenities and timeless elegance.</p>
            <p className="about-copy about-copy-last">With 50+ meticulously designed rooms, world-class dining, and a dedicated team of hospitality professionals, we ensure every guest enjoys a memorable stay.</p>

            <div className="about-stat-grid">
              {hotelStats.map(([value, label]) => (
                <div className="about-stat" key={label}>
                  <div>{value}</div>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>

          <section className="card about-contact-card">
            <h2>Contact Us</h2>
            {settingsError && (
              <div className="alert alert-warning" role="status">
                Current contact settings could not be loaded. Showing the published contact details.
              </div>
            )}
            <div className="contact-details">
              <div className="contact-detail"><span aria-hidden="true">⌖</span><div><small>Address</small><p>{hotel.address}</p></div></div>
              <div className="contact-detail"><span aria-hidden="true">☎</span><div><small>Phone</small><p><a href={`tel:${hotel.phone.replace(/[^+\d]/g, '')}`}>{hotel.phone}</a></p></div></div>
              <div className="contact-detail"><span aria-hidden="true">✉</span><div><small>Email</small><p><a href={`mailto:${hotel.email}`}>{hotel.email}</a></p></div></div>
              <div className="contact-detail"><span aria-hidden="true">◷</span><div><small>Reception</small><p>24/7 — Always available</p></div></div>
            </div>

            <form className="contact-form" onSubmit={handleContactSubmit}>
              <div className="form-group">
                <label htmlFor="contact-name">Your Name</label>
                <input id="contact-name" type="text" name="name" placeholder="John Doe" required />
              </div>
              <div className="form-group">
                <label htmlFor="contact-email">Email</label>
                <input id="contact-email" type="email" name="email" placeholder="you@example.com" required />
              </div>
              <div className="form-group">
                <label htmlFor="contact-message">Message</label>
                <textarea id="contact-message" name="message" rows="4" placeholder="How can we help you?" />
              </div>
              <Button type="submit" className="contact-submit">Send Message</Button>
            </form>
          </section>
        </div>
      </section>
    </>
  )
}
