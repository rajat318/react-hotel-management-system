# React Hotel Management System

React and Vite serve the customer and admin interfaces. PHP provides JSON APIs, session and CSRF enforcement, protected CSV exports, and read-only room image delivery. MySQL or MariaDB stores application records, and Brevo handles transactional email.

## Local XAMPP setup

1. Place the project at C:/xampp/htdocs/react-hotel-management-system. Enable Apache mod_rewrite and allow FileInfo, Options and AuthConfig overrides for this directory. Enable the PHP mysqli, mbstring, fileinfo and cURL extensions.
2. Run composer install from the project root. Copy .env.example to .env and configure the isolated database connection. Keep .env local. Leave Brevo credentials blank for development tests.
3. For a fresh local installation, create the react_hotel_management_dev schema as a database administrator and import backend/database/database.sql. Give a dedicated react_hotel_app account only SELECT, INSERT, UPDATE and DELETE on that schema. The application refuses the original hotel_db schema and does not create or migrate tables at runtime. For an existing installation, apply only the missing 001, 002 and 003 migrations from backend/database/migrations in order. Phase 9 adds no database migration. Provision an active admin with a unique PHP password_hash value in the isolated database.
4. From frontend/react run npm ci and npm run build. Open http://localhost/react-hotel-management-system/ for the customer app or http://localhost/react-hotel-management-system/admin/login for the admin sign-in. Browser refresh and direct links use the same project base. Use the trailing slash for the root URL if your local Apache Alias requires it.
5. For hot reload, run npm run dev from frontend/react with Apache running, then open the URL printed by Vite. Vite proxies the project's API and static uploads to Apache. The build and dev server use the same PHP and MySQL backend.

## Project layout

| Path | Purpose |
|---|---|
| frontend/react | JSX customer and admin routes, Vite source, responsive styles, and assets |
| api/v1 | PHP API entry point and routing |
| backend/api/v1, backend/config, backend/services | API handlers, database configuration, sessions, booking logic, media handling, and Brevo |
| backend/database | Fresh schema, catalog fixtures, and incremental migrations |
| frontend/uploads | Existing facility and room images |
| backend/storage/rooms | Local storage for new room images. Grant PHP write access here |

Apache maps React routes to the built index, keeps API and media paths separate, and denies direct access to backend and configuration files. Earlier React links under frontend/react/dist redirect to their canonical routes, including previously issued reset links. Retired PHP UI URLs return 404.

## Application behavior

- The customer flow supports room search, pay-at-hotel booking, checkout, owned invoices, profile updates, cancellation, and post-stay reviews. Bookings use transactions and room locks, and invoices retain their stored price and guest details. Paid online checkout is outside the current scope.
- Admin uses its own session cookie and CSRF token. Rooms, Bookings, Customers, Staff, Reviews, Reports, and Settings are available from the React sidebar. Room changes respect existing reservations. Disabling customer or staff records preserves history. Rejecting a review removes it from public results while preserving moderation history.
- Reports include recorded cash or pay-at-hotel payments and exclude unverified online payment flags. Date filters use booking creation dates. Occupancy counts reserved room-nights against current room inventory because the project has no historical maintenance ledger.
- Maintenance mode hides the customer frontend while admin sign-in and admin management remain accessible. Facilities are read-only. The About contact form displays feedback locally and has no message delivery API.

## Email configuration and verification

Set PASSWORD_RESET_PAGE_URL to the absolute canonical reset route, for example http://127.0.0.1/react-hotel-management-system/reset-password. Use HTTPS outside loopback. Reset tokens are single use, expire after 30 minutes, and reach React through a URL fragment that the app removes from the address bar. A successful reset invalidates the customer's older sessions.

Before enabling real email, configure the Brevo sender and credentials in .env. Enable per-contact tracking consent and disable stored previews for the recovery sender. [Brevo tracking settings](https://help.brevo.com/hc/en-us/articles/37113920427922-About-email-tracking-pixels-and-the-CNIL-recommendation-in-Brevo) · [Preview retention](https://help.brevo.com/hc/en-us/articles/4415743225746-Configure-a-custom-retention-period-for-your-transactional-logs-and-email-previews)

Live Brevo delivery remains unverified. Local password recovery tests use a mocked sender and disposable records in the isolated database. Run npm run lint and npm run build from frontend/react, and php -l against the application PHP files.

## Production host checklist

1. Provision a supported and fully patched Apache 2.4 release, PHP 8.3 or newer with mysqli, mbstring, fileinfo and cURL, and a maintained MySQL or MariaDB server. Use Node.js and Composer on the build host. Serve React and the API from the same HTTPS origin under /react-hotel-management-system/.
2. Create an empty react_hotel_management_dev schema on a separate production database server and import backend/database/database.sql. Grant the dedicated react_hotel_app user SELECT, INSERT, UPDATE and DELETE on that schema. Provision a unique active admin credential. Keep developer records and credentials out of the production installation. Apply subsequent migrations with a separate migration account.
3. Set APP_ENV=production, a private DB connection, and the absolute HTTPS PASSWORD_RESET_PAGE_URL. Point Apache at the release with the same rewrite overrides as local setup. Configure the entire site to use HTTPS. Redirect browser HTTP navigation at Apache and reject plaintext API traffic at the edge. With TLS termination upstream, arrange for trusted server configuration to set PHP's HTTPS flag after validating the upstream connection. The API ignores client-supplied forwarded scheme headers.
4. In production PHP configuration turn off display_errors, display_startup_errors and expose_php, turn on log_errors and zend.exception_ignore_args, and keep logs and session storage outside web access. Restrict writes to the room upload directory, private session storage and any required runtime directories. Back up the database and uploads and test restoration.
5. Run composer install --no-dev --optimize-autoloader, then npm ci and npm run build from frontend/react. Verify route refresh, protected file responses, secure cookies, maintenance-mode admin access, a booking and invoice, and recovery with mocked delivery in a staging environment.
6. Before enabling live mail, verify the Brevo sender domain, use environment-managed credentials and get approval for controlled delivery to a designated test mailbox. The About form does not send messages. Publish a working contact channel before public launch if visitors need one.
