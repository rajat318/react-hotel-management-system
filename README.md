# Grand Azure · Hotel Management System

Grand Azure combines a React booking site and staff dashboard with an Express API and MySQL. This branch runs on Node.js. The PHP and InfinityFree instructions below cover the legacy deployment.

## Run the Node.js version

Use Node.js 22.18 or newer within the 22.x series. From the repository root, run these PowerShell commands on a fresh checkout.

```powershell
npm ci
npm --prefix frontend/react ci
Copy-Item .env.node.example .env.node
node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

1. Set `JWT_SECRET` in `.env.node` to the generated value. Set the database connection fields for a new, empty database. Keep credentials out of Git.
2. Select that database in your MySQL client and import [aiven.sql](backend/database/aiven.sql) once. This initializes the schema and sample catalog. Existing PHP accounts and reservations require a separate data transfer.
3. Run `npm run dev` and open the Vite URL. To serve the compiled site through Express, run `npm run build` followed by `npm start`. Check `http://localhost:3000/health` with the default port.
4. To create an administrator, temporarily set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your shell and run `npm run admin`. Use at least 15 characters and at most 72 bytes. Clear those variables afterward.

### Verify changes

Run `npm run lint` and `npm run build`. For integration tests, create `.env.node.test` from the example with `NODE_ENV=test`, `DB_HOST=127.0.0.1`, `DB_SSL=false` and credentials for an isolated local server. The test account needs permission to create and drop temporary databases. The suite generates its own database name and JWT secret. Run `npm test` or `npm run test:browser` to include Chrome at 390 and 1440 pixels.

### Render and Aiven

Import the schema into a fresh Aiven MySQL database. Use [render.yaml](render.yaml) from the `node-mysql-migration` branch as the Render Blueprint. Supply the database host, port, name, user, password and full PEM CA certificate in `DB_SSL_CA`. Literal `\n` separators are accepted. Production requires TLS and HTTPS. Render generates the JWT secret. Automatic deploys are disabled.

After deploying, verify `/health`, then check guest and administrator login. Email delivery, password recovery and online payments are disabled in this version.

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![PHP](https://img.shields.io/badge/PHP-777BB4?style=flat-square&logo=php&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=flat-square&logo=mysql&logoColor=white)
![Brevo](https://img.shields.io/badge/Brevo-0B7A53?style=flat-square)
![REST API](https://img.shields.io/badge/REST%20API-334155?style=flat-square)

**Verified in a private local demo.** Online deployment and live Brevo delivery are pending.

[Features](#features) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Local setup](#local-setup) · [Security and verification](#security-and-verification)

## Overview

This project connects the guest reservation journey with the work hotel staff do after a booking. Guests can find an available room, book a stay, and retrieve an invoice. Staff can manage room inventory, reservations, and day-to-day operations through a separate admin interface. Both React interfaces replaced PHP-rendered pages while retaining the PHP backend and relational database.

## Features

### Guest experience

- Browse rooms and facilities, check availability by date and guest count, and complete a pay-at-hotel checkout.
- Create an account, recover a password, and manage profile details and booking history.
- Cancel eligible reservations and submit reviews for completed stays.
- View an account-protected invoice with historical booking details, then print it or save it as a PDF through the browser.

### Admin dashboard

- View booking activity, room inventory, and recorded revenue.
- Manage room types, availability, validated room images, and reservation status transitions.
- Manage customer account access, staff records, and payroll history.
- Moderate reviews before they appear publicly, export filtered booking reports as CSV, and manage hotel settings and maintenance mode.

## Screenshots

Captured from the running application in XAMPP with synthetic demo data. Desktop views are 1440 × 900 and mobile views are 390 × 844.

### Customer Interface

| Homepage | Room listing |
| :---: | :---: |
| ![Homepage](docs/screenshots/customer/homepage.webp) | ![Room listing](docs/screenshots/customer/rooms.webp) |
| **Room details** | **Booking checkout** |
| ![Room details](docs/screenshots/customer/room-details.webp) | ![Booking checkout](docs/screenshots/customer/checkout.webp) |
| **Customer login** | **Registration** |
| ![Customer login](docs/screenshots/customer/login.webp) | ![Registration](docs/screenshots/customer/registration.webp) |
| **My Account** | **Booking invoice** |
| ![My Account](docs/screenshots/customer/my-account.webp) | ![Booking invoice](docs/screenshots/customer/invoice.webp) |

### Admin Dashboard

| Admin login | Dashboard overview |
| :---: | :---: |
| ![Admin login](docs/screenshots/admin/login.webp) | ![Dashboard overview](docs/screenshots/admin/dashboard.webp) |
| **Room management** | **Booking management** |
| ![Room management](docs/screenshots/admin/rooms.webp) | ![Booking management](docs/screenshots/admin/bookings.webp) |
| **Customer management** | **Staff management** |
| ![Customer management](docs/screenshots/admin/customers.webp) | ![Staff management](docs/screenshots/admin/staff.webp) |
| **Review moderation** | **Reports and analytics** |
| ![Review moderation](docs/screenshots/admin/reviews.webp) | ![Reports and analytics](docs/screenshots/admin/reports.webp) |
| **Hotel settings** |  |
| ![Hotel settings](docs/screenshots/admin/settings.webp) |  |

### Mobile Responsive Preview

| Homepage | Room listing | My Account |
| :---: | :---: | :---: |
| ![Homepage on mobile](docs/screenshots/customer/mobile-homepage.webp) | ![Room listing on mobile](docs/screenshots/customer/mobile-rooms.webp) | ![My Account on mobile](docs/screenshots/customer/mobile-my-account.webp) |

<details>
<summary>Earlier checkout and full-length mobile invoice captures</summary>

| Desktop checkout | Mobile invoice |
| :---: | :---: |
| <img src="docs/screenshots/checkout-desktop.png" alt="Desktop checkout with guest details, stay dates, and the pay-at-hotel total" width="650"> | <img src="docs/screenshots/invoice-mobile.png" alt="Mobile booking confirmation and invoice with itemized charges and print controls" width="230"> |

</details>

## Architecture

```mermaid
flowchart LR
    Guest["Guest browser"] --> Apache["Apache<br/>HTTPS and route rewrites"]
    Admin["Admin browser"] --> Apache
    Apache --> React["React + Vite<br/>customer and admin routes"]
    Apache --> PHP["PHP REST API<br/>sessions, CSRF, and authorization"]
    PHP --> DB[("MySQL / MariaDB<br/>reservations and hotel records")]
    PHP --> Media["Persistent room-image storage"]
    PHP --> Brevo["Brevo REST API<br/>booking and recovery email"]
```

Apache serves React routes and static assets and routes same-origin API requests to PHP. PHP authorizes customer invoices and admin CSV exports. It serves uploaded room images through a media endpoint and calls Brevo over HTTPS. The booking is committed before confirmation email is attempted.

### Project structure

```text
.
├── .env.example                  # Server-side environment template
├── .htaccess                     # React routing and direct-access rules
├── composer.json                 # PHP dependencies
├── api/v1/                       # PHP entry point and API rewrites
├── backend/
│   ├── api/v1/                   # Customer and admin API handlers
│   ├── config/                   # Environment and session configuration
│   ├── database/
│   │   ├── database.sql          # Current schema and catalog fixtures
│   │   └── migrations/           # Incremental upgrades for older databases
│   └── services/                 # Booking locks, rate limits, images, and mail
├── frontend/
│   ├── react/
│   │   ├── src/
│   │   │   ├── admin/            # Admin interface
│   │   │   ├── pages/            # Customer screens
│   │   │   ├── components/       # Shared UI
│   │   │   ├── context/          # React session state
│   │   │   ├── routes/           # Route protection
│   │   │   └── services/         # API clients
│   │   └── vite.config.js
│   └── uploads/                  # Existing facility and room images
└── docs/screenshots/             # Local application captures
```

New room images are written to the runtime directory `backend/storage/rooms/`. Give PHP write access and preserve this directory across releases.

## Local setup

Use XAMPP or equivalent with Apache, PHP 8.3+, and MySQL or MariaDB. Enable Apache `mod_rewrite` and allow `FileInfo`, `Options`, and `AuthConfig` overrides. Enable PHP sessions, `mysqli` with `mysqlnd`, `mbstring`, `fileinfo`, and `curl`. Install Composer and use Node.js 22.13+ on the Node 22 line or a newer supported LTS release.

### 1. Install dependencies and copy the environment template

From PowerShell on Windows, with access to the repository:

```powershell
Set-Location C:/xampp/htdocs
git clone https://github.com/rajat318/react-hotel-management-system.git
Set-Location react-hotel-management-system
composer install
Copy-Item .env.example .env
```

### 2. Set up the isolated database

1. In phpMyAdmin or the MySQL CLI, create an empty `react_hotel_management_dev` schema with `utf8mb4`. Import [the fresh schema](backend/database/database.sql) as a database administrator. It includes catalog fixtures and the changes from migrations `001`–`003`.
2. Create a dedicated `react_hotel_app` database user with a unique password. Grant it only `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on that schema, then enter the connection settings in `.env`. The application enforces the schema and username and refuses `hotel_db`.
3. For an existing isolated schema, back it up and apply only the missing [migrations](backend/database/migrations) in order using an administrator or migration account.
4. To use the admin panel, provision a local user with `role = 'admin'` and `status = 'active'`. Store a hash from PHP `password_hash()` using a unique password.

### 3. Build and open the app

```powershell
Set-Location frontend/react
npm ci
npm run build
```

With Apache and the database running, open the [customer site](http://localhost/react-hotel-management-system/) or [admin sign-in](http://localhost/react-hotel-management-system/admin/login). Use the same project path when opening direct URLs. For hot reload, run `npm run dev` in `frontend/react` and use the URL Vite prints. Vite proxies API and existing upload requests to local Apache.

### Environment variables

Copy [.env.example](.env.example). Keep the real `.env` out of Git and out of frontend build variables.

| Variable | Purpose |
| --- | --- |
| `APP_ENV` | Use `local` for loopback development and `production` on hosted environments. |
| `DB_HOST`, `DB_PORT` | Database host and port. The template uses `127.0.0.1` and `3306`. |
| `DB_NAME`, `DB_USER` | Use `react_hotel_management_dev` and `react_hotel_app`. |
| `DB_PASS` | Set a unique database password locally. |
| `PASSWORD_RESET_PAGE_URL` | Absolute URL ending in `/react-hotel-management-system/reset-password`. Use HTTPS on hosted environments. |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` | Server-side Brevo credentials and authenticated sender. Leave blank for local tests. |

## Security and verification

- **Sessions and authorization.** Separate admin and customer sessions, role and ownership checks, CSRF validation on write requests, session rotation, and HTTPS enforcement for production API requests.
- **Account recovery.** Rate-limited requests with generic responses, hashed single-use reset tokens with a 30-minute expiry, and invalidation of older customer sessions after a password change.
- **Booking concurrency.** Booking creation and inventory-sensitive status transitions check availability under a database transaction and room lock. An idempotency key prevents duplicate reservations when checkout is retried. Invoice snapshots preserve booking-time guest and price details.
- **Data handling.** Prepared SQL statements, validated room image types and sizes, protected configuration paths, and revenue reports that exclude unverified online payment flags.

The local readiness audit passed React lint, the production build, and syntax checks for 19 PHP files. It also verified fresh schema setup and migration replay, customer checkout and invoice access, conflicting and duplicate reservations, admin permissions and maintenance access, CSV exports, and both email flows with mocked delivery.

```powershell
# From the repository root
git ls-files '*.php' | ForEach-Object {
    php -l $_
    if ($LASTEXITCODE -ne 0) { throw "PHP lint failed: $_" }
}

Set-Location frontend/react
npm run lint
npm run build
```

## Hosting checklist

1. Use patched Apache, a supported PHP branch, and a maintained MySQL or MariaDB release. Serve React and PHP from the same HTTPS origin under `/react-hotel-management-system/`. Redirect browser HTTP navigation at the edge and reject plaintext API requests. Behind a TLS proxy, configure trusted server metadata so PHP sees HTTPS.
2. Use a fresh database on a separate host or instance with the required schema and restricted user. Import only the source schema and catalog fixtures, provision a unique admin, and keep local customer and QA records out of the hosted environment.
3. Install Composer dependencies with `composer install --no-dev --optimize-autoloader` and deploy the Vite build. Set `APP_ENV=production`, the database connection, and the canonical HTTPS reset URL. Set `display_errors`, `display_startup_errors`, and `expose_php` off. Enable `log_errors` and `zend.exception_ignore_args`, keep logs and sessions private, and give PHP write access to the persistent room-image directory.
4. Back up the database and uploaded images together, verify restoration, and keep the previous release for rollback. Repeat route refresh, permission, booking, invoice, upload, and maintenance checks on private staging.
5. Before enabling Brevo, authenticate the sender domain, configure a staging key, disable recovery tracking and stored previews, and get approval to send a password reset and booking confirmation to a controlled test mailbox. [Brevo tracking settings](https://help.brevo.com/hc/en-us/articles/37113920427922-About-email-tracking-pixels-and-the-CNIL-recommendation-in-Brevo) · [Preview retention](https://help.brevo.com/hc/en-us/articles/4415743225746-Configure-a-custom-retention-period-for-your-transactional-logs-and-email-previews)

## Known limitations and next steps

- Online deployment and live Brevo delivery remain pending. The next milestone is a private HTTPS staging verification.
- Checkout supports pay-at-hotel reservations. Online payment processing and refunds are outside the current scope.
- Facilities are read-only, and the About form provides local feedback without sending a message.
- Occupancy uses current inventory because historical maintenance data is unavailable. Report date filters use booking creation dates.

## Developer

**Rajat Banerjee** · [GitHub](https://github.com/rajat318) · [LinkedIn](https://www.linkedin.com/in/rajatbanerjee1224/)
