# React Hotel Management System

This independent XAMPP project uses React and Vite, a PHP JSON API, MySQL, and Brevo. It is intended to live at C:/xampp/htdocs/react-hotel-management-system.

## Development setup

1. Enable PHP mysqli and cURL and Apache mod_rewrite. Allow .htaccess overrides for the project directory (the rewrite rules require FileInfo and Options, and the access rules require AuthConfig).
2. Run composer install from the project root using an installed Composer. Copy .env.example to a local .env and configure it only for this workspace. Leave Brevo values blank until a development sender is ready.
3. After database approval, create an empty react_hotel_management_dev schema with a database administrator and import backend/database/database.sql into it. Create a separate react_hotel_app account restricted to SELECT, INSERT, UPDATE, and DELETE on react_hotel_management_dev.*. Use a unique password and grant no privileges on the original hotel_db. The application refuses any other schema name or application username and requires a password. It never creates or migrates tables at request time. The seeds contain catalog and settings fixtures only. Provision an admin in the isolated database with a unique PHP password_hash value after approval.
4. In frontend/react, run npm ci and npm run build. Open http://localhost/react-hotel-management-system/. The root forwards to the React build. For hot reload run npm run dev in frontend/react, with Apache also running. Vite proxies the project URL prefix to Apache so PHP endpoints, legacy pages, uploads, and the scoped session work on the same browser origin. Build once before exercising PHP pages because their navigation returns to the built React app.
5. Use http://localhost/react-hotel-management-system/frontend/admin/login.php for the transitional admin panel. Keep this XAMPP copy local. The database and Brevo credentials belong in .env only or in the server environment.

## Transitional PHP UI

- frontend/user/pages/account.php, checkout.php, and invoice.php retain profile, booking, reviews, checkout, and printable invoices. They still require frontend/user/includes and the customer stylesheet. React Room Details opens PHP checkout. React Account, Checkout, and Invoice routes are still placeholders. The legacy account can be opened directly at /react-hotel-management-system/frontend/user/pages/account.php after React sign-in.
- frontend/admin retains PHP login, logout, shared layout, dashboard, rooms, bookings, staff, users, reviews, settings, and reports. It still requires the admin stylesheet and shared upload directory. The JSX admin layout is a preview.
- Remove these PHP UI files and styles when their React routes and PHP API replacements are complete. PHP API, database access, and Brevo remain part of the target architecture.
- Checkout retains its legacy payment behavior. Card and UPI can be marked paid without a payment processor. Enable Brevo only for controlled development recipients.

The original Dockerfile targets a different document root and is omitted. XAMPP is the configured environment for this separation.