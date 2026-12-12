# React Hotel Management System

This independent XAMPP project uses React and Vite, a PHP JSON API, MySQL, and Brevo. It is intended to live at C:/xampp/htdocs/react-hotel-management-system.

## Development setup

1. Enable PHP mysqli and cURL and Apache mod_rewrite. Allow .htaccess overrides for the project directory (the rewrite rules require FileInfo and Options, and the access rules require AuthConfig).
2. Run composer install from the project root using an installed Composer. Copy .env.example to a local .env and configure it only for this workspace. Leave Brevo values blank until a development sender is ready.
3. After database approval, create an empty react_hotel_management_dev schema with a database administrator and import backend/database/database.sql into it. Create a separate react_hotel_app account restricted to SELECT, INSERT, UPDATE, and DELETE on react_hotel_management_dev.*. Use a unique password and grant no privileges on the original hotel_db. The application refuses any other schema name or application username and requires a password. It never creates or migrates tables at request time. The seeds contain catalog and settings fixtures only. Provision an admin in the isolated database with a unique PHP password_hash value after approval.
4. In frontend/react, run npm ci and npm run build. Open http://localhost/react-hotel-management-system/. The root forwards to the React build. For hot reload run npm run dev in frontend/react, with Apache also running. Vite proxies the project URL prefix to Apache so PHP endpoints, legacy pages, uploads, and the scoped session work on the same browser origin. Build once before exercising PHP pages because their navigation returns to the built React app.
5. Use http://localhost/react-hotel-management-system/frontend/react/dist/admin/login for the React admin panel. Keep this XAMPP copy local. The database and Brevo credentials belong in .env only or in the server environment.

## Booking, checkout, and invoice

For an existing isolated database created before Phase 4, run backend/database/migrations/001_booking_checkout.sql once as the database administrator. Fresh installs already get the columns and indexes from database.sql. Keep the application account limited to its existing SELECT, INSERT, UPDATE, and DELETE grants.

- GET /api/v1/rooms/{id}/availability checks a signed-in customer's dates and guest count and returns the nightly rate, total and checkout defaults.
- POST /api/v1/bookings uses the existing CSRF token, checks the quoted price against the locked room, and confirms a pay-at-hotel booking. Replaying the same customer request key and payload returns the existing booking. Overlapping confirmed or completed stays are unavailable.
- GET /api/v1/bookings/{id} and GET /api/v1/bookings/{id}/invoice return confirmation and invoice data only for the booking owner. New bookings preserve guest, room, rate, and hotel details as of confirmation. The recorded total is preserved on older bookings, where missing invoice details come from current records.
- The checkout collects no online payment. Brevo confirmation is attempted after the database commit. An unavailable email service leaves the booking confirmed. Keep both Brevo settings blank for local verification.

## Customer account

For an existing isolated database created before Phase 5, apply backend/database/migrations/002_unique_booking_reviews.sql once as the database administrator after Phase 4. If it reports duplicate reviews for a booking, review and resolve those records before retrying. Fresh installs get the constraint from database.sql.

- GET /api/v1/account returns the signed-in customer's profile and booking history. The dashboard offers both stay-group and booking-status filters.
- PATCH /api/v1/account/profile accepts name, phone, and address. Authentication determines which profile to update.
- POST /api/v1/bookings/{id}/cancel cancels an owned, confirmed booking before the check-in date. Cancellation leaves its recorded payment status intact.
- POST /api/v1/bookings/{id}/reviews accepts one rating and comment for an owned stay after checkout. New reviews remain pending until approved through the existing PHP admin workflow.
- All account writes use the existing PHP session and CSRF token. Check-in and checkout eligibility use the hotel's Asia/Kolkata date.

## Customer password recovery

For an existing isolated database, apply backend/database/migrations/003_password_recovery.sql once as the database administrator after Phase 5. Fresh installs get the schema from database.sql. This adds a customer session version, one hashed reset token per customer, and time-limited abuse counters.

- POST /api/v1/auth/forgot-password always returns the same accepted response for valid email addresses, including when a request is throttled. Limits are 15 requests per network address per 15 minutes and three links per eligible customer per 30 minutes.
- POST /api/v1/auth/reset-password validates a 30-minute, single-use link and changes the password and customer session version atomically. Customer sessions for that account must sign in again. Unrelated sessions remain active. Reset attempts are limited to 20 per network address per 15 minutes.
- Set PASSWORD_RESET_PAGE_URL to the trusted absolute React reset page. Use HTTPS outside loopback. The email carries the token in a URL fragment, and React removes it from the address bar. Reopen the original email if the page is reloaded before submitting. The app uses the network address supplied by the server. Behind a proxy, configure trusted proxy handling at the web server rather than accepting arbitrary forwarded headers.
- Before enabling real reset emails, configure the Brevo sender and credentials in .env. Enable per-contact tracking consent so reset messages can opt out of tracking, and configure the recovery sender to never store email previews. See [Brevo tracking settings](https://help.brevo.com/hc/en-us/articles/37113920427922-About-email-tracking-pixels-and-the-CNIL-recommendation-in-Brevo) and [email preview retention](https://help.brevo.com/hc/en-us/articles/4415743225746-Configure-a-custom-retention-period-for-your-transactional-logs-and-email-previews). Keep Brevo values blank for automated tests and use synthetic fixtures whose token hashes exist only in the isolated database.

## React admin

React admin sign-in and the dashboard use a separate PHP session cookie and CSRF token. Provision an active admin in the isolated database with a unique password hash. Customer accounts cannot use the admin endpoints. Admin sessions expire after 30 minutes of inactivity or eight hours total, and the server checks role and account status on every protected request.

Pending bookings are confirmed or completed bookings awaiting payment. Recorded revenue uses paid cash and pay-at-hotel records. Legacy card and UPI flags are displayed as unverified because the project does not have a verified payment ledger.

## Admin core management

Rooms, Bookings, and Customers are available from the React admin sidebar. The write APIs use the admin session and CSRF token. Room images accept JPEG, PNG, and WebP up to 2 MB and 4096 pixels per side. They are stored under backend/storage/rooms and served through a read-only image endpoint. Give PHP write access to that local directory.

Upcoming or in-progress stays prevent incompatible room changes. Rooms with booking or review history cannot be deleted. Admins can cancel confirmed bookings before check-in, complete eligible stays after checkout, and restore cancelled reservations only when the room is available, has sufficient capacity, and has no overlap. Booking and payment history is preserved. Customers can be disabled and re-enabled without deleting their records.

## Admin operations

The React admin also manages staff and salary history, review approval and rejection, date-filtered reports and CSV exports, and hotel contact and maintenance settings. Deactivating staff preserves salary history. Pending salary records can be corrected or recorded as paid. Recorded payments are immutable, and the app does not transfer payroll funds. Review moderation preserves records and only approved reviews appear publicly.

Booking and revenue filters use booking creation dates because booking payments have no separate transaction timestamps. Reports use the same recorded cash and pay-at-hotel rules as the dashboard and exclude unverified online payments. Occupancy measures reserved nights for confirmed and completed stays against current room inventory. It counts overlapping legacy records once per room per night and does not estimate historical maintenance closures. With no dates selected, occupancy uses the last 30 days.

Maintenance mode hides the React customer site while admin sign-in and admin APIs remain available. Settings expose only the supported public hotel fields and maintenance flag. The legacy admin had no facilities editor, and facilities remain read-only in this phase.

## Transitional PHP UI

- The old frontend/user/pages/account.php, checkout.php, and invoice.php URLs redirect to React. Customer profile, cancellation, review, and booking writes go through the PHP JSON API.
- Legacy PHP frontend files remain in the project. Admin login, dashboard, and management entry URLs redirect to their React counterparts, and React uses the protected JSON APIs for writes.


The original Dockerfile targets a different document root and is omitted. XAMPP is the configured environment for this separation.
