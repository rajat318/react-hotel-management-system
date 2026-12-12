# React Hotel Management System

This independent XAMPP project uses React and Vite, a PHP JSON API, MySQL, and Brevo. It is intended to live at C:/xampp/htdocs/react-hotel-management-system.

## Development setup

1. Enable PHP mysqli and cURL and Apache mod_rewrite. Allow .htaccess overrides for the project directory (the rewrite rules require FileInfo and Options, and the access rules require AuthConfig).
2. Run composer install from the project root using an installed Composer. Copy .env.example to a local .env and configure it only for this workspace. Leave Brevo values blank until a development sender is ready.
3. After database approval, create an empty react_hotel_management_dev schema with a database administrator and import backend/database/database.sql into it. Create a separate react_hotel_app account restricted to SELECT, INSERT, UPDATE, and DELETE on react_hotel_management_dev.*. Use a unique password and grant no privileges on the original hotel_db. The application refuses any other schema name or application username and requires a password. It never creates or migrates tables at request time. The seeds contain catalog and settings fixtures only. Provision an admin in the isolated database with a unique PHP password_hash value after approval.
4. In frontend/react, run npm ci and npm run build. Open http://localhost/react-hotel-management-system/. The root forwards to the React build. For hot reload run npm run dev in frontend/react, with Apache also running. Vite proxies the project URL prefix to Apache so PHP endpoints, legacy pages, uploads, and the scoped session work on the same browser origin. Build once before exercising PHP pages because their navigation returns to the built React app.
5. Use http://localhost/react-hotel-management-system/frontend/admin/login.php for the transitional admin panel. Keep this XAMPP copy local. The database and Brevo credentials belong in .env only or in the server environment.

## Booking, checkout, and invoice

For an existing isolated database created before Phase 4, run backend/database/migrations/001_booking_checkout.sql once as the database administrator. Fresh installs already get the columns and indexes from database.sql. Keep the application account limited to its existing SELECT, INSERT, UPDATE, and DELETE grants.

- GET /api/v1/rooms/{id}/availability checks a signed-in customer's dates and guest count and returns the nightly rate, total and checkout defaults.
- POST /api/v1/bookings uses the existing CSRF token, checks the quoted price against the locked room, and confirms a pay-at-hotel booking. Replaying the same customer request key and payload returns the existing booking. Overlapping confirmed or completed stays are unavailable.
- GET /api/v1/bookings/{id} and GET /api/v1/bookings/{id}/invoice return confirmation and invoice data only for the booking owner. New bookings preserve guest, room, rate, and hotel details as of confirmation. The recorded total is preserved on older bookings, where missing invoice details come from current records.
- The checkout collects no online payment. Brevo confirmation is attempted after the database commit. An unavailable email service leaves the booking confirmed. Keep both Brevo settings blank for local verification.

## Transitional PHP UI

- frontend/user/pages/account.php retains profile, booking history, cancellation, and review submission. It requires frontend/user/includes and the customer stylesheet. React Account still has a placeholder. The legacy account can be opened directly at /react-hotel-management-system/frontend/user/pages/account.php after React sign-in.
- frontend/user/pages/checkout.php and invoice.php are redirects for old links. Booking writes go through the React checkout and PHP JSON API.
- frontend/admin retains PHP login, logout, shared layout, dashboard, rooms, bookings, staff, users, reviews, settings, and reports. It requires the admin stylesheet and shared upload directory. The JSX admin layout is a preview. The existing PHP status action uses the same room lock as checkout so restoring a cancelled booking cannot create an overlap.


The original Dockerfile targets a different document root and is omitted. XAMPP is the configured environment for this separation.
