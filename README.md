# MDMS - Phase 1

A React + TypeScript meter management demo with end-user, zone-admin, and enterprise workspaces. JSON Server reads the mock database in `db.json`.

## Run locally

Install dependencies with `npm ci`. Open two terminals in this folder:

```sh
# Terminal 1: mock API on port 3000
npm run server
```

```sh
# Terminal 2: frontend (open the address printed by Vite)
npm run dev
```

Open `/login` and choose a demo role. The enterprise dashboard is at `/enterprise/dashboard`. The role selector in the sidebar lets you change workspaces without real authentication.

`npm run build` checks TypeScript and creates the production build. `npm run prepare:enterprise` regenerates the enterprise summaries and labels from the existing team fixtures. The prepared data is already in `db.json`; this command is needed only after changing the source fixture records.

## Member 3: Enterprise & Integration

| Page                   | Route                       | What to demonstrate                                                      |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------ |
| Dashboard              | `/enterprise/dashboard`     | Zone and meter totals, open critical alerts, average monthly consumption |
| Zone Management        | `/enterprise/zones`         | Search, sort, status filter, Add/Edit form validation                    |
| Zone details           | `/enterprise/zones/:zoneId` | Summary cards, meter and user tabs for one zone                          |
| Meter Management       | `/enterprise/meters`        | Zone/status filters, shared meter table, details and edit preview        |
| User & Role Management | `/enterprise/users`         | Admin/Consumer tabs, search, status chart with year selector             |
| Reports & Analytics    | `/enterprise/reports`       | Grouped bar chart and totals for 3, 6, or 12 months                      |
| Alerts                 | `/enterprise/alerts`        | Zone, severity and status filters                                        |
| Audit Logs             | `/enterprise/audit-logs`    | User-name, result and date filters                                       |
| Enterprise Settings    | `/enterprise/settings`      | Loaded defaults and form validation                                      |

The foundation also includes shared navigation, a responsive sidebar, a remembered light/dark theme, authentication form previews, shared profile/settings, lazy-loaded routes, 404/error screens, `/maintenance`, and `/access-denied`.

## Explain the code in four steps

1. **Database:** `db.json` stores users, zones, meters, alerts, logs, settings, and chart series. JSON Server exposes these as URLs, such as `/zones`.
2. **Services:** `src/features/enterprise/services/enterpriseService.ts` contains typed GET functions that use the team's single Axios instance in `src/services/http.ts`.
3. **Routes:** `src/app/routes.tsx` connects each URL to a page. A page's `loader` calls the services before displaying the page. React Router also handles loading and error screens.
4. **Pages:** Each file in `src/features/enterprise/pages` uses `useLoaderData` to read its loader result and renders shared cards, tables, forms, or Recharts charts.

Example: Opening Zone Management runs its loader, which calls `getZonePage`. Axios requests `/zones?_page=1&_per_page=8&_sort=name`. JSON Server returns the page and total count; `DataTable` displays them.

Filters are stored in the browser URL. Submitting filters, changing sort, or moving between pages updates that URL and reloads the table through JSON Server. Filtering and pagination happen on the server for the enterprise tables and shared zone meter table.

## Shared components

- `src/shared/layout/AppLayout.tsx`: one header/sidebar layout for all three roles.
- `src/shared/layout/navigation.ts`: role-specific menus and demo-user IDs.
- `src/shared/components/DataTable.tsx`: table rendering, sorting controls, and pagination.
- `src/shared/components/MeterTable.tsx`: the same meter table in zone and enterprise views; `showZone` adds the enterprise zone column.
- `StatCard`, `PageHeader`, `StatusBadge`, `TableFilters`, and `Modal`: reusable UI pieces.
- `src/shared/styles/workspace.css`: shared styling, responsive layout, and theme variables.

## Two-minute enterprise demo

1. Choose **Enterprise admin** on the login page. Explain that this role sees all zones.
2. Show the dashboard totals and consumption chart. Critical alerts count only open critical alerts; consumption is the average of the 12 stored monthly totals for each zone.
3. Open **Zone Management**, search a zone, and open its details. Switch between its meters and users.
4. Open **Meter Management**, choose a zone, apply filters, and move to the next page. Explain that the zone member uses this same table without the zone column.
5. Open **User & Role Management** and switch between Admins and Consumers. Change the year of the mock status snapshot.
6. Show the report period filter, alert filters, and audit-log date filter.
7. Open Settings, change a value, and validate it. Explain that Phase 1 validates forms but never saves changes.
8. Toggle the theme, refresh to show it is remembered, and use the role selector to demonstrate the integrated team project.

A short explanation: "My module gives the enterprise administrator a view across all zones. Each route loads data from JSON Server through a typed service function. Shared components display that data consistently. Filters and pagination go back to the server. This phase is read-only, so forms validate input without modifying the database."

## Phase 1 boundaries

There is no real login, role enforcement, email sending, payment processing, or data editing. Role switching and authentication screens are demo navigation. Validation messages state that nothing was saved. Settings are loaded from JSON Server; only the theme and demo-role preference are remembered locally.

`scripts/prepare-enterprise-data.mjs` enriches the existing fixtures with names/counts and enterprise chart summaries. Yearly user-status records are mock snapshots; the latest snapshot matches current user statuses. The earlier snapshot is demonstration data. Data summaries are generated at development time because this phase is read-only.

The existing end-user and zone modules were contributed by teammates. Some of their original pages still have lint warnings/errors and older client-side filtering; these remain follow-up team tasks. Enterprise pages and the shared zone meter table use server queries.

## Git workflow

Work on `feature/enterprise`, review `git diff`, commit the changes, and open a PR to `main`. A teammate should review the PR before merging. Do not commit `node_modules` or `dist`.


## Forgot Password & Reset Password Module

### Overview
Implemented a complete Forgot Password and Reset Password functionality for the MDMS application using **React, Node.js, Express.js, Nodemailer, and Ethereal Email**.

This module allows users to securely request a password reset through their registered email address and update their password using a time-limited reset link.

### Features

- **Forgot Password:** Users can request a password reset by entering their registered email address.
- **Email Integration:** Password reset emails are sent using Nodemailer with Ethereal SMTP for testing.
- **Secure Token Generation:** Generates a cryptographically secure random reset token using Node.js `crypto`.
- **Token Hashing:** Stores only the SHA-256 hash of the reset token in the database instead of storing the original token.
- **Token Expiration:** Reset links are valid for 30 minutes.
- **One-Time Usage:** Reset tokens can only be used once.
- **Password Validation:** Validates the new password on the backend before updating it.
- **Password Update:** Updates the user's password through the authentication API.
- **Generic Response:** Does not reveal whether an email address is registered in the system.

### Technology Stack

| Technology | Purpose |
|---|---|
| React + TypeScript | Frontend interface |
| Node.js | Backend runtime |
| Express.js | Authentication REST APIs |
| Nodemailer | Email sending |
| Ethereal Email | SMTP email testing |
| JSON Server | User and reset-token storage |
| Node.js Crypto | Secure token generation and SHA-256 hashing |
| dotenv | Environment variable management |

### Application Workflow

1. User navigates to the Forgot Password page.
2. User enters their registered email address.
3. React sends a POST request to the Express authentication server.
4. The backend verifies the email address against the users database.
5. A secure random reset token is generated.
6. The SHA-256 hash of the token, user ID, expiration time, and usage status are stored in JSON Server.
7. Nodemailer sends an email containing the password reset link.
8. User opens the reset link and enters a new password.
9. The backend hashes the received token and validates its existence, expiration, and usage status.
10. If valid, the user's password is updated and the reset token is marked as used.
11. User is redirected to the Login page.

### API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/forgot-password` | Generates a reset token and sends a password reset email |
| POST | `/api/auth/reset-password` | Validates the reset token and updates the password |
| GET | `/test-email` | Sends a test email to verify SMTP configuration |

### Backend Configuration

The authentication server uses environment variables stored in the root `.env` file.

```env
AUTH_PORT=4000

SMTP_HOST=smtp.ethereal.email
SMTP_PORT=587
SMTP_USER=your_ethereal_email
SMTP_PASS=your_ethereal_password
SMTP_FROM="MDMS Support <your_ethereal_email>"

FRONTEND_URL=http://localhost:5173
```

**Note:** Never commit the `.env` file or expose SMTP credentials in the frontend or public repository.

### Project Setup

Install the required backend dependencies:

```bash
npm install express nodemailer cors dotenv
```

Start the authentication server:

```bash
npm run auth-server
```

Start the JSON Server:

```bash
npm run server
```

Start the React development server:

```bash
npm run dev
```

### Testing Email Integration

To verify the email configuration, open:

```text
http://localhost:4000/test-email
```

Ethereal Email allows developers to inspect test emails without delivering them to real email inboxes.

### Security Considerations

- Reset tokens are generated using cryptographically secure random bytes.
- Only SHA-256 token hashes are stored in the database.
- Reset links expire after 30 minutes.
- Reset tokens cannot be reused after successful password reset.
- SMTP credentials are maintained in environment variables.
- The current training implementation stores passwords in the existing demo database format. Production deployment requires secure password hashing using bcrypt or Argon2, along with additional security controls.
