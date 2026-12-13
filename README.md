# Grand Azure ? Hotel Management System

Guests can book rooms, manage stays and print invoices. Staff use a separate dashboard to manage reservations, inventory and payroll.

## Architecture

React 19 and Vite power both interfaces. Node.js 22 runs Express 5, which serves the compiled frontend and the REST API under `/api/v1`. During development, Vite proxies API and upload requests to Express.

The API uses MySQL for reservations, account data and uploaded room images. Render runs the web service and connects to Aiven MySQL over TLS. The [Render Blueprint](render.yaml) targets `main`.

The previous PHP implementation is preserved on [legacy-php-backup](https://github.com/rajat318/react-hotel-management-system/tree/legacy-php-backup).

## Local setup

Use Node.js 22.18 or newer within the 22.x series. From the repository root, run these PowerShell commands on a fresh checkout.

```powershell
npm ci
npm --prefix frontend/react ci
Copy-Item .env.node.example .env.node
node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

1. Set `JWT_SECRET` in `.env.node` to the generated value. Set the database connection fields for a new, empty database. Keep credentials out of Git.
2. Select that database in your MySQL client and import [aiven.sql](backend/database/aiven.sql) once. This initializes the schema and sample catalog. Existing accounts and reservations require a separate data transfer.
3. Run `npm run dev` and open the Vite URL. To serve the compiled site through Express, run `npm run build` followed by `npm start`. Check `http://localhost:3000/health` with the default port.
4. Run `npm run admin` in an interactive terminal to create the administrator for `rajatbanerjee1224@gmail.com`. Enter and confirm the hidden password (minimum 6 characters, maximum 72 bytes). Existing accounts are never overwritten. Public registration creates customers only. Both roles sign in at `/login`.

### Verify changes

Run `npm run lint` and `npm run build`. For integration tests, create `.env.node.test` from the example with `NODE_ENV=test`, `DB_HOST=127.0.0.1`, `DB_SSL=false` and credentials for an isolated local server. The test account needs permission to create and drop temporary databases. The suite generates its own database name and JWT secret. Run `npm test` or `npm run test:browser` to include Chrome at 390 and 1440 pixels.

### Render and Aiven

Import the schema into a fresh Aiven MySQL database. Use [render.yaml](render.yaml) from the `main` branch as the Render Blueprint. Supply the database host, port, name, user, password and full PEM CA certificate in `DB_SSL_CA`. Literal `\n` separators are accepted. Production requires TLS and HTTPS. The Blueprint generates the JWT secret. Automatic deploys are disabled.

For Aiven, run `npm run admin -- --cloud` in an interactive Render shell with the service environment. To use a local terminal without storing the database password, set `DB_HOST`, `DB_PORT`, and `DB_USER` for the Aiven service and run `node backend/admin.js --aiven`. This targets `defaultdb` over verified TLS. It prompts for the database password, CA file path (unless `DB_SSL_CA` is set), and a new administrator password with confirmation. An existing account stops creation.

Only for the Grand Azure production database, append `--verify-live` to the `--aiven` command to sign in once at `https://grandazure.onrender.com` with the newly created account. This optional test needs Chrome and the development dependencies. A failed live check leaves the created account intact.

After deploying, verify `/health`, then check guest and administrator login. Email delivery, password recovery and online payments are disabled in this version.

### Render commands

Use the repository root as the service directory and `/health` as the health check.

| Step | Command |
| --- | --- |
| Build | `npm ci --omit=dev && npm --prefix frontend/react ci --include=dev && npm run build` |
| Start | `npm start` |

## Features

### Guest experience

- Browse rooms and facilities, check availability by date and guest count, and complete a pay-at-hotel checkout.
- Create an account, and manage profile details and booking history.
- Cancel eligible reservations and submit reviews for completed stays.
- View an account-protected invoice with historical booking details, then print it or save it as a PDF through the browser.

### Admin dashboard

- View booking activity, room inventory, and recorded revenue.
- Manage room types, availability, validated room images, and reservation status transitions.
- Manage customer account access, staff records, and payroll history.
- Moderate reviews before they appear publicly, export filtered booking reports as CSV, and manage hotel settings and maintenance mode.

## Screenshots

These screenshots show the React interface with synthetic demo data. Desktop views are 1440 × 900 and mobile views are 390 × 844.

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

## Developer

**Rajat Banerjee** · [GitHub](https://github.com/rajat318) · [LinkedIn](https://www.linkedin.com/in/rajatbanerjee1224/)
