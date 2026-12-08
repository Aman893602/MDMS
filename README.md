# MDMS — Phase 2

React + TypeScript meter management with end-user, zone-admin and enterprise workspaces. JSON Server stores the assignment data in `db.json`; Express handles password-reset email and enterprise changes.

## Run locally

Use Node 24 for the included backend tests. Install dependencies with `npm ci`. If updating an existing checkout, stop the running servers and restart all three after pulling changes.

```sh
# Run once after installing/pulling; keep JSON Server stopped during seeding.
npm run prepare:phase2

# Terminal 1 — data API, port 3000
npm run server

# Terminal 2 — enterprise + password-reset API, port 4000
npm run auth-server

# Terminal 3 — frontend
npm run dev
```

Open the Vite address, normally `http://localhost:5173/`, and sign in with an active enterprise account from your local `db.json`. All enterprise pages are in the left sidebar. To demonstrate another role, log out and sign in with that role's account.

`npm run server` uses `scripts/start-database.mjs` to disable JSON Server's file watcher. The watcher can reload an older file during closely spaced API writes. API changes still save to `db.json`. Stop the database server before manually editing or seeding the file, then restart it. Do not run two database servers against the same file.

## Email and map configuration

Copy `.env.example` to `.env` only if you do not already have a configured `.env`. Keep this file local and never commit credentials. The SMTP transport uses STARTTLS, normally on port 587. Restart the auth server after changing SMTP settings. An Ethereal account captures test mail for preview; it does not deliver to a real recipient's inbox. The auth-server terminal prints the Ethereal preview URL after sending a message.

Creating a zone sends credentials for its new administrator. If email fails, the enterprise API rolls back the new records and reports the error. Password reset uses a 30-minute hashed token; the existing reset API rejects used and expired tokens.

The dashboard uses Leaflet 1.9.4 with OpenStreetMap tiles. No map API key or billing account is needed. Open Enterprise Dashboard and select or hover over a red zone marker to see its status, active users, current-month consumption and critical alerts. Coordinates come from Zone Management; missing or invalid coordinates are skipped with a notice. Internet access is needed for map tiles. If tiles fail, markers remain usable and Retry map reloads the map.

## Member 3: Enterprise & Integration

| Screen | Route | Implemented behavior |
| --- | --- | --- |
| Dashboard | `/enterprise/dashboard` | Live active-zone/meter counts, open critical alerts, reading-based chart, interactive Leaflet/OpenStreetMap zone map |
| Zone Management | `/enterprise/zones` | Search/filter/sort/pagination, create zone plus new administrator and email, edit, activate/deactivate |
| Zone details | `/enterprise/zones/:zoneId` | Live counts and API-filtered meter/user tabs for the selected zone |
| Meter Management | `/enterprise/meters` | Edit installation details and activate/deactivate; one existing customer and zone are preserved |
| User & Role Management | `/enterprise/users` | Admin/consumer tabs, edit accounts, activate/deactivate, yearly active/inactive counts |
| Reports & Analytics | `/enterprise/reports` | Day/week/month/year totals calculated from `hourlyReadings` |
| Alerts | `/enterprise/alerts` | API search, zone/severity/status filters, sorting and pagination |
| Audit Logs | `/enterprise/audit-logs` | Enterprise mutation records, actor/result/date filters, all matching entries exported to CSV or PDF |
| Enterprise Settings | `/enterprise/settings` | Persist policy values, localisation and notification defaults |
| Header and profile | `/profile` | Latest notifications, real unread count, mark one/all read, saved profile/password/preferences |

Enterprise forms validate input, disable their fields while saving, show success/error feedback and reload the current table after success. Customer creation stays in the zone member's module; there is no enterprise Add Customer button. The Phase 1 role switcher was removed. Protected URLs return to the requested page after login. The zone workspace uses the signed-in administrator's assigned zone rather than a demo zone selector.

## Explain the flow with the UI

1. **Navigation:** `src/shared/layout/navigation.ts` defines sidebar links and Lucide icons. `src/app/routes.tsx` maps URLs to pages and guards loaders before fetching protected data.
2. **Reading:** A table page's loader calls `src/features/enterprise/services/enterpriseService.ts`. Ordinary table reads go to JSON Server on port 3000. Enriched zone counts and analytics go through Express on port 4000. URL parameters carry search, filters, sort and page number.
3. **Saving:** A form collects values with `FormData` and calls `saveEnterprise`. `useSave` controls busy/error/success state and asks React Router to revalidate the page after success.
4. **Validation and storage:** `server/routes/enterpriseRoutes.js` validates the active enterprise actor, email uniqueness, required fields and ownership. It sends POST/PATCH requests to JSON Server, which persists them in `db.json`.
5. **Related records:** Zone creation first uses the ID returned by JSON Server, then creates an administrator assigned to that zone, and links the returned administrator ID back to the zone. It records audit entries, creates a notification and sends credentials email.
6. **Audit trail:** Successful enterprise zone, meter, user, settings and enterprise profile/password changes append entries to `auditLogs`. Failed multi-record operations attempt compensating rollback; this is a demo substitute for database transactions.
7. **Charts:** `server/services/enterpriseAnalytics.js` contains pure calculations. It sums each hourly record's `units`, associates its meter with a zone, and groups by hour/day/week/month. It does not use the old enterprise chart snapshots or cumulative meter readings.

Example: **Zones → Actions → Edit → Save zone** calls `saveEnterprise('/zones/<id>', values)`. Express validates the fields, patches the zone and related display names, and adds an audit entry. The form closes and React Router fetches the updated table. Refreshing the browser keeps the change because JSON Server saved it to disk.

## Rules used in this implementation

- Deactivating a zone deactivates its active meters. The confirmation includes total and affected active-meter counts. Reactivating the zone leaves those meters inactive until explicitly reactivated. Accounts assigned to an inactive zone cannot log in.
- A meter's customer and zone assignments stay fixed in enterprise edit forms. The API checks that all owner ID fields agree and that the owner belongs to the meter's zone. Activating a meter requires an active owner and zone.
- User email addresses are unique, ignoring case. Enterprise administrators cannot deactivate their own account. Status changes retain creation/deactivation dates and a history for yearly statistics.
- Day has 24 hourly buckets; week is Monday–Sunday; month has groups 1–7, 8–14, 15–21, 22–28 and 29–31; year has 12 months. No recorded reading means zero in that bucket, not proof of zero real-world usage.
- The user chart counts accounts existing at the selected year-end, or today for the current year. Status history preserves an earlier year's result after a later reactivation.
- Audit exports include every matching row across pages, using the same filters/sort as the table. Date filters use UTC day boundaries. CSV supports Unicode and neutralises spreadsheet formula prefixes. The PDF uses built-in fonts; use CSV for names requiring non-Latin font support.
- Enterprise policy values are saved configuration. Automatic retention deletion, inactivity logout, translations, SMS delivery and automatic alert generation are not enabled by these fields.

## Seed data

`scripts/prepare-phase2-data.mjs` adds missing coordinates, user creation/deactivation dates, account status history, one enterprise notification per enterprise administrator and three calendar months of hourly sample data for one existing meter per zone. It preserves existing passwords, readings, coordinates and records, and can be rerun without duplicates. Additional runs on later dates add missing sample hours. These readings and legacy account dates are synthetic demonstration fixtures.

The old `prepare:enterprise` command remains for Phase 1 fixtures; enterprise charts no longer read its snapshot collections. Prefer `prepare:phase2` for this phase.

## Verification and remaining boundaries

```sh
npm run lint
npm run build
npm run test:server
```

The backend tests use isolated HTTP databases and captured email. They cover reset token expiry/reuse, enterprise permissions, account creation, duplicate emails, failed-email rollback, failed-audit rollback, status changes, ownership, settings, password verification, period boundaries, aggregation and idempotent seeding. Browser checks additionally cover real JSON Server persistence, protected login, forms, notifications, charts and CSV/PDF downloads using a database copy.

The public OpenStreetMap tile service requires visible attribution and normal browser caching; it has no availability guarantee. For a larger deployment choose a suitable tile provider. See the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and [Leaflet documentation](https://leafletjs.com/reference-1.9.4.html).

Captured-email tests do not prove delivery through your actual Ethereal account: separately create a disposable zone/admin and inspect its captured credentials, and complete a password-reset round trip for a disposable account.

This remains an assignment demo. Login compares plaintext fixture passwords and stores a session in localStorage. The enterprise API verifies the active role using the supplied `X-User-Id`, which is not a signed session, and JSON Server remains directly accessible. A production version needs backend login, hashed passwords, signed sessions, authorization on every data endpoint, database transactions and atomic reset-token consumption. Automatic auditing here covers enterprise API mutations; teammate user-creation/edit paths must also record account dates/status history and audit events when integrating their Phase 2 work.

## Suggested presentation demo

1. Sign in as enterprise and show active counts, critical alerts and the four chart periods. Scroll to Zone map, zoom in, and click a red marker to explain its live zone summary.
2. Create a test zone and administrator; show the captured Ethereal email when SMTP is configured.
3. Edit the zone, refresh to prove persistence, and explain the deactivation confirmation.
4. Edit an existing meter and user; deactivate/reactivate the user.
5. Filter the audit log and export CSV/PDF to show the recorded actions.
6. Change an enterprise setting and a personal notification preference, refresh, and show both remain saved.

## Git workflow

Review `git diff`, commit on your enterprise feature branch and open a PR for teammate review. Keep `.env`, `node_modules`, `dist` and local test database copies out of the PR. These changes do not automatically commit, push or merge anything.
