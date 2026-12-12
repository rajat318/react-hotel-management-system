import { Link } from 'react-router'

const currentYear = new Date().getFullYear()

export default function Footer({ year = currentYear }) {
  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <section>
          <h2>Grand Azure Hotel</h2>
          <p>Experience luxury and comfort in the heart of the city. Your perfect stay awaits.</p>
        </section>

        <section>
          <h2>Quick Links</h2>
          <ul>
            <li><Link to="/">Home</Link></li>
            <li><Link to="/rooms">Rooms</Link></li>
            <li><Link to="/facilities">Facilities</Link></li>
            <li><Link to="/about">About &amp; Contact</Link></li>
          </ul>
        </section>

        <section>
          <h2>Contact</h2>
          <address>
            <span>123 MG Road, Kolkata</span>
            <a href="tel:+919876543210">+91-9876543210</a>
            <a href="mailto:info@grandazure.com">info@grandazure.com</a>
          </address>
        </section>

        <section>
          <h2>Hours</h2>
          <p>Check-in: 2:00 PM<br />Check-out: 12:00 PM<br />Reception: 24/7</p>
        </section>
      </div>

      <div className="footer-bottom">
        <p>&copy; {year} Grand Azure Hotel. All rights reserved.</p>
      </div>
    </footer>
  )
}
