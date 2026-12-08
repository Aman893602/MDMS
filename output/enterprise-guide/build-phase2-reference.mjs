import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

const root = process.cwd(), out = resolve('output/enterprise-guide');
const E = 'src/features/enterprise/', S = 'src/shared/', A = 'src/features/auth/';
const sections = [], manifest = {};
function section(title, path, entries) {
  const source = readFileSync(resolve(root, path), 'utf8');
  const lines = source.split(/\r?\n/);
  manifest[path] = { sha256: createHash('sha256').update(source).digest('hex'), lines: lines.length };
  const rows = entries.map(([needle, explanation, occurrence = 1]) => {
    const matches = lines.flatMap((line, index) => line.includes(needle) ? [index + 1] : []);
    if (!matches[occurrence - 1]) throw new Error(`Missing anchor: ${path}: ${needle}`);
    return [String(matches[occurrence - 1]), explanation];
  });
  sections.push({ title, path, rows });
}
section('1. Navigation: where one page changes to another', 'src/shared/layout/navigation.ts', [
  ['  Bell,', 'Icons come from the lucide-react imports at the top of this file.'],
  ['export const menus', 'Defines the sidebar menu for each role.'],
  ["{ path: 'dashboard'", 'Enterprise dashboard link and icon.'],
  ["{ path: 'zones'", 'Zone Management link and icon.'],
  ["{ path: 'meters'", 'Enterprise Meter Management link and icon.'],
  ["{ path: 'users'", 'User & Role Management link and icon.'],
  ["{ path: 'reports'", 'Reports & Analytics link and icon.'],
  ["{ path: 'alerts'", 'Enterprise Alerts link and icon.'],
  ["{ path: 'audit-logs'", 'Audit Logs link and icon.'],
  ["{ path: 'settings'", 'Enterprise Settings link and icon.'],
]);
section('2. URL-to-screen routing', 'src/app/routes.tsx', [
  ['function page(', 'Downloads a page only when needed; collects its component and optional data loader.'],
  ['const guardedLoader', 'Checks the saved session before requesting protected page data.'],
  ['if (!session?.id', 'Unauthenticated access redirects to login and remembers the requested URL.'],
  ["const requiredRole", 'Identifies the required role from the URL; the following check rejects the wrong role.'],
  ['return loader ? loader', 'Runs the page loader after the session/role checks.'],
  ["allowedRoles={['enterprise']}", 'Wraps enterprise pages in the frontend role guard.'],
  ["path: '/enterprise'", 'Parent enterprise route; the next line supplies the shared layout.'],
  ...['dashboard','zones','zones/:zoneId','meters','users','reports','alerts','audit-logs','settings'].map(p => [`path: '${p}'`, `Maps ${p} to the enterprise page imported immediately below it.`]),
  ["path: '/profile'", 'Shared Profile & Settings route, also used by the enterprise administrator.'],
]);
section('3. Shared sidebar, header and page area', S+'layout/AppLayout.tsx', [
  ['const role =', 'Chooses the workspace role supplied by the route.'],
  ['const { user, logout }', 'Reads the authenticated account and logout action from Context.'],
  ['const activeItem', 'Finds the current menu label for the breadcrumb.'],
  ['function handleLogout', 'Clears the session, closes mobile navigation and returns to login.'],
  ['SIGNED IN AS', 'Displays the role; replaces the old Phase 1 role-switch dropdown.'],
  ['{menus[role].map', 'Builds sidebar links from the menu definitions.'],
  ['to={`/${role}/${path}`}', 'Clicking this NavLink changes the URL to the selected role/page.'],
  ['<NotificationBell', 'Mounts the enterprise/end-user notification menu using the logged-in user ID.'],
  ['<Outlet', 'The currently selected child page appears here. Navigation keeps the surrounding layout.'],
]);
section('4. Data requests: JSON Server versus enterprise API', E+'services/enterpriseService.ts', [
  ['const enterpriseAPI', 'Creates the Axios client for port 4000 /api/enterprise, with an optional environment override.'],
  ['enterpriseAPI.interceptors.request', 'Adds the stored account ID as X-User-Id to enterprise requests. This is a demo identity check.'],
  ['async function enterpriseRead', 'Performs an enterprise GET request and returns the response body.'],
  ['export async function saveEnterprise', 'Sends POST when create=true; otherwise PATCH. Converts API failures to readable form errors.'],
  ['export const getAnalytics', 'Requests a period/date report calculated by the backend.'],
  ['async function read<T>', 'Uses the shared JSON Server client for ordinary collection reads; handles missing records.'],
  ['export const getZones', 'Loads zones with live counts from Express.'],
  ['export const getZone =', 'Selects one enriched zone by ID; missing zones produce a 404.'],
  ['export const getZonePage', 'Loads a filtered/sorted/paginated zone table from Express.'],
  ['export const getUserPage', 'Fetches one page from the users collection in JSON Server.'],
  ['export const getMeterPage', 'Fetches one page from meters.'],
  ['export const getAlertPage', 'Fetches one page from alerts.'],
  ['export const getAuditPage', 'Fetches one page from auditLogs.'],
  ['export const getZoneConsumption', 'Converts current-month analytics totals into the format used by the meter chart and map. The legacy averageMonthlyConsumption property now holds this month\'s total.'],
  ['export const getUserStatistics', 'Requests yearly statistics calculated from account dates/status history.'],
  ['export const getSettings', 'Reads the enterprise settings record ES-001.'],
  ['export async function getDashboard', 'Loads zones, meter count, open critical alerts and current-month consumption together.'],
  ['export function tableQuery', 'Converts URL search/page/sort to API parameters; uses eight rows per table page and allowed sort fields.'],
]);
section('5. Shared data client', 'src/services/http.ts', [
  ['const API =', 'Creates the shared Axios instance used by the project.'],
  ['baseURL:', 'Defaults to JSON Server at localhost:3000. The browser does not directly import db.json.'],
]);
section('6. Save, feedback and automatic refresh', E+'hooks/useSave.ts', [
  ['const lock', 'Prevents a second save while the first is still running.'],
  ['const [busy', 'Busy state disables forms/buttons.'],
  ['const [message', 'Stores a success or error message.'],
  ['const revalidator', 'Obtains React Router\'s loader-refresh function.'],
  ['async function run', 'Common wrapper around a form\'s save request.'],
  ['await work()', 'Waits for the actual backend save; validation alone is not treated as success.'],
  ['setMessage({ text: success', 'Shows success only after the save resolves.'],
  ['onSuccess?.()', 'Runs the page callback, normally closing the dialog.'],
  ['await revalidator.revalidate()', 'Reloads the page data so the table reflects the stored changes.'],
  ['window.dispatchEvent', 'Asks the notification menu to refresh after a mutation.'],
  ['} catch (error)', 'Keeps errors visible instead of showing a false success.'],
  ['} finally', 'Releases the save lock and enables the controls again.'],
]);
section('7. Zone Management: opening and saving the form', E+'pages/Zones.tsx', [
  ['export async function loader', 'Builds the name/status/sort/page query and loads the zone table.'],
  ['const { zones }', 'Reads the loader result used by the screen.'],
  ['const [formZone', 'null closes the form; new opens Add; a Zone object opens Edit.'],
  ['const [statusZone', 'Holds the zone whose activation/deactivation confirmation is open.'],
  ['const save =', 'Connects this screen to the shared save wrapper.'],
  ['const selected', 'Distinguishes editing an existing zone from creating a new one.'],
  ['function validate', 'Handles submission and prevents a normal browser form reload.'],
  ['const values = new FormData', 'Collects named form inputs.'],
  ['void save.run', 'Chooses POST /zones for Add or PATCH /zones/id for Edit; refreshes data and closes on success.'],
  ["setFormZone('new')", 'Add zone button clears previous feedback and opens the empty dialog.'],
  ['<TableFilters', 'Shows the search/status controls; submission changes URL parameters.'],
  ['<DataTable', 'Renders the returned page, total count, columns and pagination.'],
  ['to={`/enterprise/zones/${zone.id}`}', 'Zone-name link opens details for this zone ID.'],
  ['setFormZone(zone)', 'Edit action opens the form with that row\'s values.'],
  ['setStatusZone(zone)', 'Status action opens a separate confirmation dialog.'],
  ['title={selected ?', 'Chooses Add/Edit dialog title.'],
  ['disabled={save.busy}', 'Disables form fields while saving; the enclosing form displays API feedback.'],
  ['name="name"', 'Zone name: required with a minimum length and non-whitespace validation.'],
  ['{selected ? <p', 'Edit keeps the existing administrator; Add displays new administrator fields.'],
  ['name="adminName"', 'New administrator name input.'],
  ['name="adminEmail"', 'New administrator email input; uniqueness is checked by the backend.'],
  ['name="adminPhone"', 'New administrator phone input and browser format validation.'],
  ['name="latitude"', 'Latitude input; also limits values to -90 through 90.'],
  ['name="longitude"', 'Longitude input; limits values to -180 through 180.'],
  ['name="location"', 'Location input populated from the selected zone when editing.'],
  ['name="pincode"', 'Pincode input with six-digit Indian pincode validation below it.'],
  ['name="description"', 'Description input with required/minimum length checks.'],
  ["'Save zone'", 'Submit button changes to Saving while the request is pending.'],
  ['{statusZone &&', 'Only renders the status dialog when a row has been selected.'],
  ['This zone has ${statusZone.meterCount}', 'Explains total/affected meters and that reactivation does not automatically reactivate meters.'],
  ['saveEnterprise(`/zones/${statusZone.id}`', 'Confirm sends the new status; the backend performs meter changes and audit logging.'],
]);
section('8. Zone details: one zone only', E+'pages/ZoneDetails.tsx', [
  ['export async function loader', 'Reads the route zone ID and tab from the URL.'],
  ['const zone =', 'Fetches the selected zone and its live counts.'],
  ['zoneId: zone.id', 'Adds the zone constraint to table requests.'],
  ['const meters =', 'Loads meters only when the meters tab is selected.'],
  ['const users =', 'Loads users only when the users tab is selected.'],
  ['<PageHeader', 'Displays zone name, location, administrator and status.'],
  ['<StatCard label="Total meters"', 'Displays total meters; the next two lines show active meters and customers.'],
  ['<nav className="mdms-tabs"', 'Tab links change the URL and trigger the loader again.'],
  ['<TableFilters', 'Search input changes meaning according to the selected tab.'],
  ['<DataTable', 'Meters table.', 1], ['<DataTable', 'Users table.', 2],
]);
section('9. Meter Management screen', E+'pages/Meters.tsx', [
  ['export async function loader', 'Loads one filtered meter page, zone choices and current-month consumption.'],
  ['const [dialog', 'Tracks selected meter and view/edit/status mode.'],
  ['<TableFilters', 'Owner search, zone filter and status filter.'],
  ['<MeterTable', 'Reuses the shared table and enables the enterprise zone column.'],
  ['onView=', 'View action selects the meter for its detail dialog.'],
  ['onEdit=', 'Edit action opens MeterDialog in edit mode.'],
  ['onToggleStatus=', 'Status action opens its confirmation mode.'],
  ['<ZoneChart', 'Displays current-month zone consumption beneath the table.'],
  ['{dialog &&', 'Mounts the dialog; successful save closes it and sets the page success message.'],
]);
section('10. Meter dialog: actual edits and status changes', E+'components/MeterDialog.tsx', [
  ['const save =', 'Uses the same save/error/refresh behavior as Zones.'],
  ['function validate', 'Collects form values and PATCHes the selected meter.'],
  ["{mode === 'view'", 'Read-only facts: owner, zone, address, installation date, tariff and reading.'],
  ["{mode === 'edit'", 'Shows the editable installation-details form.'],
  ['name="meterNumber"', 'Meter number input; backend checks uniqueness.'],
  ['name="address"', 'Installation-address input.'],
  ['name="tariffCategory"', 'Tariff-category selection.'],
  ['name="installedDate"', 'Installation date input; backend rejects invalid/future dates.'],
  ['The meter remains assigned', 'Explains that owner and zone assignments are preserved.'],
  ["{mode === 'status'", 'Shows the intended Active/Inactive change.'],
  ['saveEnterprise(`/meters/${meter.id}`, { status:', 'Confirmation sends status to the backend and refreshes on success.'],
  ['<Feedback', 'Displays API validation or saving errors within the dialog.'],
]);
section('11. User & Role Management', E+'pages/Users.tsx', [
  ['export async function loader', 'Loads the requested Admins/Consumers page, zones and calculated yearly statistics.'],
  ["query['role:in']", 'Restricts the table to administrator roles or Customer according to the tab.'],
  ['const [editUser', 'Selected account for Edit.'], ['const [statusUser', 'Selected account for status confirmation.'],
  ['const [year', 'Selected chart year.'], ['const snapshot', 'Finds the backend result for that year.'],
  ['const chart =', 'Converts active/inactive counts into the two pie-chart slices.'],
  ['<nav className="mdms-tabs"', 'Admins and Consumers tabs; customer creation is not offered here.'],
  ['<TableFilters', 'Name, zone and status filters.'], ['<DataTable', 'User rows, roles, zone names, status and actions.'],
  ['aria-label="User statistics year"', 'Year dropdown changes the selected calculated result.'],
  ['<PieChart', 'Recharts donut displays the two status counts.'],
  ['{editUser &&', 'Opens the selected account\'s edit dialog.'],
  ['Object.fromEntries(new FormData', 'Collects name/email/phone, PATCHes the account, then closes and refreshes.'],
  ['{statusUser &&', 'Status confirmation warns that deactivated accounts cannot log in.'],
  ['saveEnterprise(`/users/${statusUser.id}`', 'Saves activation/deactivation; backend records dates/history and an audit entry.'],
  ['{selected &&', 'View action displays account details without editing.'],
]);
section('12. Enterprise dashboard', E+'pages/Dashboard.tsx', [
  ['export const loader', 'Requests dashboard information before rendering.'],
  ['const { zones,', 'Reads zones, open critical alerts and current-month consumption.'],
  ['label="Active zones"', 'Card counts zones with Active status.'],
  ['label="Active meters"', 'Card sums live active-meter counts from the zones.'],
  ['label="Critical alerts"', 'Card uses the total matching open critical alerts, not only the visible recent rows.'],
  ['<ConsumptionPanel', 'Embeds the same reading-based chart used on Reports.'],
  ['criticalAlerts.data.map', 'Lists the recent critical-alert rows.'],
  ['<ZoneMap', 'Supplies API-derived zone coordinates/counts and monthly consumption to the map.'],
  ['{zones.map', 'Builds zone cards; each links to its zone details screen.'],
]);
section('13. Reports page', E+'pages/Reports.tsx', [
  ['<PageHeader', 'Report title and explanation.'],
  ['<ConsumptionPanel', 'All period controls, requests, chart and totals are delegated to the shared panel.'],
]);
section('14. Chart flow: period control to rendered bars', E+'components/ConsumptionPanel.tsx', [
  ['const [search,', 'Reads period/date from the URL, so refresh keeps the selection.'],
  ['const period:', 'Validates the selected period; defaults to month.'],
  ['const date =', 'Uses the selected date or today.'],
  ['const [state,', 'Stores loading/error/report state.'],
  ['useEffect(()', 'Loads again when period, date or retry changes.'],
  ['const controller', 'Allows obsolete/unmounted requests to be cancelled.'],
  ['const report = await getAnalytics', 'Requests calculated totals from Express; stores the result only if not cancelled.'],
  ['function select(', 'Updates URL parameters when the user changes period/date.'],
  ['<label>Period', 'Day/Week/Month/Year selector.'],
  ['<label>Reference date', 'Date input selects the reference calendar date.'],
  ['{state.loading', 'Loading message.'], ['{state.error', 'Error message and Retry button.'],
  ['{!report.readingCount', 'Explicit empty-period explanation.'],
  ['<ResponsiveContainer', 'Makes the bar chart resize with its card; data comes from report.rows.'],
  ['report.totals.map((zone, i)', 'Creates one coloured series per zone.'],
  ['report.totals.map(zone', 'Lists exact per-zone totals in the table below the chart.'],
]);
section('15. Leaflet and OpenStreetMap zone map', E+'components/ZoneMap.tsx', [
  ["import L from 'leaflet'", 'Imports the installed map library; the next line imports its required CSS. No API key is used.'],
  ['function hasCoordinates', 'Accepts only finite latitude/longitude values within their valid ranges.'],
  ['const container =', 'References the HTML element where Leaflet creates the map.'],
  ['const map = L.map', 'Creates the map at the default centre; wheel zoom is disabled so dashboard scrolling stays natural.'],
  ['const tiles = L.tileLayer', 'Loads background map images from OpenStreetMap and retains visible copyright attribution.'],
  ["tiles.on('tileerror'", 'Shows an internet/retry message if tile images fail; markers remain usable.'],
  ['const pin =', 'Defines a red CSS marker without external icon images.'],
  ['for (const zone of zones.filter', 'Creates one keyboard-accessible marker per zone with valid coordinates.'],
  ['title.textContent', 'Inserts the zone name safely as text; the following lines add status, active users, monthly usage and critical alerts.'],
  ['marker.bindPopup', 'Attaches the click/keyboard popup; the next line also opens it on hover.'],
  ['map.fitBounds', 'Fits all valid markers into the map and caps the initial zoom for one zone.'],
  ['const observer =', 'Keeps the map sized correctly when its card changes size.'],
  ['observer.disconnect()', 'Cleans up the resize observer; the following lines remove tile listeners and the map on unmount.'],
  ['{tileError &&', 'Displays the error and Retry map button, which clears the error and rebuilds the map.'],
  ['{!zones.length', 'Explains an empty zone list; the next line reports missing or invalid coordinates.'],
]);
section('16. Enterprise alerts', E+'pages/Alerts.tsx', [
  ['export async function loader', 'Builds title, zone, severity, status, sort and pagination parameters.'],
  ['const [selected', 'Stores the alert selected for its details dialog.'],
  ['<TableFilters', 'Displays search and filter controls.'],
  ['<DataTable', 'Displays the server-returned alert page.'],
  ['<Modal title={selected.title}', 'Shows details of the selected alert. No automatic alert generation is implemented here.'],
]);
section('17. Audit Logs screen and export buttons', E+'pages/AuditLogs.tsx', [
  ['export async function loader', 'Uses auditQuery for the same filters used by exports.'],
  ['const [busy', 'Tracks export progress and disables export buttons.'],
  ['async function download', 'Calls the export helper and reports the exported count or error.'],
  ["onClick={() => void download('csv')}", 'CSV and PDF buttons select the output format.'],
  ['<TableFilters', 'Actor-name, result and UTC date-range controls.'],
  ['<DataTable', 'Shows timestamp, actor, action, resource and result.'],
]);
section('18. Export implementation', E+'services/auditExport.ts', [
  ['export function auditQuery', 'Builds actor/result/date filters and validated sort order.'],
  ['function csvCell', 'Escapes quoted text and protects against spreadsheet formula prefixes.'],
  ['export async function exportAudit', 'Starts an export from the current browser URL.'],
  ['do {', 'Fetches all matching API pages, not just the eight rows on screen.'],
  ['if (!logs.length)', 'Reports an empty export rather than downloading a misleading file.'],
  ["if (format === 'csv')", 'Builds a UTF-8 CSV with headings and escaped rows.'],
  ['URL.createObjectURL', 'Creates a downloadable browser Blob; subsequent lines click the download and release its URL.'],
  ['const [{ jsPDF }', 'Loads jsPDF and AutoTable only when a PDF is requested.'],
  ['autoTable(document', 'Writes matching audit records as a real PDF table.'],
  ['document.save', 'Downloads the generated PDF.'],
]);
section('19. Enterprise Settings', E+'pages/Settings.tsx', [
  ['export const loader', 'Loads the persisted ES-001 enterprise settings.'],
  ['function validate', 'Collects the form, converts checkbox presence to booleans and saves through Express.'],
  ['<form key=', 'Uses the latest saved settings as form defaults and disables fields while saving.'],
  ['name="dataRetentionMonths"', 'Retention value with minimum/maximum bounds.'],
  ['name="autoLogoutMinutes"', 'Stores timeout policy; automatic inactivity logout is not enabled.'],
  ['name="auditRetentionMonths"', 'Stores audit retention policy; does not delete records.'],
  ['name="timezone"', 'Saved timezone choice.'], ['name="language"', 'Saved language preference; does not translate the application.'],
  ['name="currency"', 'Saved currency preference.'],
  ['name="emailNotifications"', 'Enterprise default email-notification preference.'],
  ['name="smsNotifications"', 'Enterprise default SMS preference; no SMS provider is connected.'],
  ["'Save settings'", 'Submits the form and displays progress.'],
]);
section('20. Notification dropdown', S+'components/NotificationBell.tsx', [
  ['const refresh =', 'Fetches five latest notifications and a separate unread total, scoped to userId.'],
  ["window.addEventListener('focus'", 'Refreshes when the window is focused; the next listener handles saved-action notification updates.'],
  ['async function mark', 'Marks one notification read, or fetches all unread records belonging to this user and marks them read.'],
  ['<summary', 'Bell icon and real unread count.'],
  ['Mark all as read', 'Marks all unread notifications, including those outside the five recent rows.'],
  ['state.items.map', 'Renders recent titles/messages/timestamps and individual Mark as read controls.'],
]);
section('21. Personal notification preferences', S+'components/NotificationPreferencesForm.tsx', [
  ['getNotificationPreferences(userId)', 'Loads this account\'s saved preferences or unsaved defaults.'],
  ['async function submit', 'Prevents page reload and collects the two checkboxes.'],
  ['await updateNotificationPreferences', 'Persists the choices and displays success/error feedback.'],
  ['name="email"', 'Personal email checkbox.'], ['name="sms"', 'Personal SMS checkbox.'],
]);
section('22. Notification storage service', 'src/features/end-user/services/notificationService.ts', [
  ['export const markNotificationAsRead', 'PATCHes isRead=true and status=Read on the selected notification.'],
  ['export const markAllNotificationsAsRead', 'Updates only unread records from the supplied user-scoped list.'],
  ['export const getNotificationPreferences', 'GETs preferences by userId; missing records produce defaults without creating duplicates during loading.'],
  ['export const updateNotificationPreferences', 'Creates a preferences record on first save, or PATCHes the existing record using its returned ID.'],
]);
section('23. Shared frontend building blocks', S+'components/DataTable.tsx', [
  ['const [search', 'Reads current page and sort from URL parameters.'],
  ['function update', 'Changes sort/page in the URL; sorting returns to the first page.'],
  ['{columns.map', 'Builds headers and sortable-column buttons.'],
  ['{rows.map', 'Renders each row using column render functions.'],
  ['<footer', 'Shows total records and Previous/Next pagination controls.'],
]);
section('24. Shared filter submission', S+'components/TableFilters.tsx', [
  ['export default function', 'Shared search/filter wrapper: URL-backed GET submission allows the route loader to fetch matching rows.'],
]);
section('25. Dialog and save feedback', S+'components/Modal.tsx', [
  ['element?.showModal()', 'Opens a native modal dialog; cleanup closes it.'],
  ['onCancel=', 'Prevents the browser\'s automatic Escape close and asks the caller whether closing is allowed.'],
  ['onClick={(event)', 'Clicking the dialog backdrop invokes the caller\'s close handler.'],
]);
section('26. Feedback rendering', S+'components/Feedback.tsx', [
  ['return message ?', 'Displays success/error text with an accessible status/alert role and an optional Dismiss button.'],
]);
section('27. Login and requested-page return', A+'pages/AuthPages.tsx', [
  ['async function handleLogin', 'Reads credentials and sets submitting/error state.'],
  ['const authenticatedUser = await login', 'Calls Context login; account validation happens in authService.'],
  ['const from =', 'Recovers a page remembered by ProtectedRoute.'],
  ['const next =', 'Recovers a page remembered by the loader guard.'],
  ['const destination =', 'Returns to an allowed requested page or the account\'s dashboard.'],
  ['async function requestReset', 'Sends the forgot-password request to Express; only a successful response shows the sent state.'],
  ['async function handleReset', 'Validates reset fields and submits token/password to Express.'],
]);
section('28. Session storage and login checks', A+'context/AuthContext.tsx', [
  ['function getStoredUser', 'Restores the saved session when the app starts.'],
  ['const login =', 'Runs account authentication, saves mdms.session and updates React Context.'],
  ['const logout =', 'Removes stored session/role/zone information and clears Context.'],
]);
section('29. Account validation', A+'services/authService.ts', [
  ['export async function loginUser', 'Reads the user matching the email from JSON Server.'],
  ['if (!user)', 'Rejects an unknown email.'],
  ['user.status.toLowerCase()', 'Rejects a deactivated account.'],
  ['if (user.password !== password)', 'Compares the demo plaintext password; this is not production authentication.'],
  ["if (user.zoneId && user.role !== 'EnterpriseAdmin')", 'Also rejects login when the assigned zone is inactive.'],
]);
section('30. Profile and personal settings', S+'pages/ProfileSettings.tsx', [
  ['const { user }', 'Identifies the currently signed-in account.'],
  ['const result = await getProfile', 'Loads this account\'s editable profile.'],
  ['async function handleSubmit', 'Handles profile and password form submissions.'],
  ['await updateProfile', 'Saves validated name/phone values.'],
  ['await changePassword', 'Verifies and changes the current account\'s password.'],
  ['<NotificationPreferencesForm', 'Notifications tab renders the separate persistent preferences form.'],
]);
section('31. Enterprise profile requests', A+'services/profileService.ts', [
  ['export async function getProfile', 'Reads the user record from JSON Server.'],
  ['export async function updateProfile', 'Enterprise profile edits use saveEnterprise so the change receives an audit entry.'],
  ['export async function changePassword', 'Enterprise password changes go to /password on the enterprise API; other roles retain their existing service flow.'],
]);
section('32. Assigned-zone coordination', 'src/features/zone/ZoneAdminContext.tsx', [
  ['const zoneId =', 'Takes the zone ID from the signed-in zone account, not a freely editable demo selection.'],
  ['getZoneForAdmin(user.id, zoneId)', 'Requests the zone matching both the signed-in administrator and assigned zone ID.'],
  ['const stateMatchesSession', 'Prevents displaying zone data loaded for a previous session. Backend authorization is still needed for a production API.'],
]);
section('33. TypeScript data contracts', E+'types/enterprise.ts', [
  ['export interface PageResult', 'Describes paginated API results.'], ['export interface Zone {', 'Describes a zone, counts and optional coordinates.'],
  ['export interface User {', 'Describes account-table fields and role names.'], ['export interface Alert {', 'Describes alert rows.'],
  ['export interface AuditLog', 'Describes audit records used by the table/export.'], ['export type Period', 'Restricts chart periods to day/week/month/year.'],
  ['export interface ConsumptionReport', 'Describes computed report rows, totals, range and reading count.'], ['export interface EnterpriseSettings', 'Describes the saved policy/default fields.'],
]);
section('34. Backend handoff: where frontend saves go', 'server/routes/enterpriseRoutes.js', [
  ['router.use(async', 'Looks up the supplied actor ID and checks for an active enterprise role.'],
  ['function mutation', 'Serializes enterprise writes and attempts rollback when a related write/email fails.'],
  ["router.post('/zones'", 'Creates the zone, creates its administrator using returned IDs, logs both actions, creates a notification and sends credentials email.'],
  ["router.patch('/zones/:id'", 'Edits names/coordinates or status; zone deactivation also deactivates active meters.'],
  ["router.patch('/users/:id'", 'Validates edits/status, keeps related names current and records user audit/history entries.'],
  ["router.patch('/meters/:id'", 'Checks single-owner/same-zone relationships and saves meter edits/status.'],
  ["router.patch('/settings'", 'Validates and saves enterprise policies/defaults.'],
  ["router.patch('/password'", 'Checks the current password and logs a successful enterprise password change.'],
]);
section('35. Where chart numbers actually come from', 'server/services/enterpriseAnalytics.js', [
  ['export function periodRange', 'Determines the requested day, Monday-Sunday week, calendar month or year.'],
  ['export function aggregateReadings', 'Sums hourly units by meter\'s zone into 24/7/5/12 buckets. Uses units, not cumulative reading values.'],
  ['export function userStatistics', 'Uses creation/deactivation dates and status history to calculate counts at year-end or now.'],
]);
section('36. Styling added for Phase 2', S+'styles/workspace.css', [
  ['fieldset.mdms-form', 'Keeps disabled fieldsets visually consistent with the existing forms.'],
  ['.mdms-feedback {', 'Styles success/error feedback with the Dismiss control.'],
  ['.mdms-report-filters {', 'Lays out the chart period/date controls.'],
  ['.mdms-zone-map {', 'Sets the map display height and rounded edges.'],
  ['.mdms-notification-panel {', 'Positions and sizes the header dropdown; following rules style its messages.'],
]);

section('37. Compact enterprise layout only', E+'enterprise.css', [
  ['.mdms-content.mdms-role-enterprise {', 'Scopes compact spacing and base font size to the enterprise content area. Other roles do not match these selectors.'],
  ['.mdms-role-enterprise .mdms-page-header h1', 'Reduces enterprise page titles to 24 pixels.'],
  ['.mdms-role-enterprise .mdms-stat {', 'Reduces summary-card padding; the following rules size values and icons.'],
  ['.mdms-role-enterprise .mdms-card {', 'Reduces card padding; subsequent rules control section headings, charts and map height.'],
  ['.mdms-role-enterprise .mdms-table td', 'Uses compact readable table rows.'],
  ['.mdms-role-enterprise .mdms-dashboard-network {', 'Places the map and zone summary side by side on wide screens.'],
  ['@media (max-width: 600px)', 'Adapts small screens while retaining 44-pixel buttons and inputs for touch.'],
]);

const intro = [
  ['Purpose', 'Your enterprise module manages all zones, existing meters and accounts; shows consumption and alerts; records changes; and stores policies. Phase 2 changes the main enterprise forms from validation-only previews to persistent operations.'],
  ['How to use this guide', 'Open the exact relative path shown below a section title. In VS Code press Ctrl+G and enter the listed line. Each entry identifies the current physical starting line of an operation; its following lines complete that block. Closing braces/import boilerplate are grouped with their operation. Some current source lines contain multiple operations.'],
  ['Version', 'Verified against the integrated Enterprise Phase 2 files on 8 December 2026. Later edits can shift line numbers. Use the matching feature branch to follow these references.'],
  ['Read flow', 'Sidebar click -> route -> guarded loader (or chart effect) -> service -> API -> response -> React table/chart. The browser does not read the db.json file directly.'],
  ['Write flow', 'Form submission -> FormData -> useSave -> saveEnterprise -> Express validation -> JSON Server POST/PATCH -> db.json -> audit entry -> success feedback -> loader revalidation -> updated UI.'],
  ['Two APIs', 'Port 3000 is JSON Server: users, meters, alerts, auditLogs, settings, notifications and preferences. Port 4000 is Express: coordinated enterprise writes, live zone summaries, analytics, credential email and password reset.'],
  ['Zone creation example', 'Zones.tsx collects zone/admin details. saveEnterprise sends POST. Express uses IDs returned by JSON Server to link the zone and new admin, writes audit/notification records and emails credentials. On failure it attempts rollback; on success the frontend closes the dialog and reloads the table.'],
  ['Chart example', 'A changed period/date updates the URL. ConsumptionPanel requests analytics. Express filters hourlyReadings by date, links meterId to meters.zoneId and sums units. React receives ready-to-display buckets and exact totals.'],
  ['Tables', 'Search/filter/sort/page values stay in the URL. The API returns a page and total count. React renders that page; it does not load every enterprise table row just to filter it. Export intentionally fetches every matching page.'],
  ['Important boundaries', 'Leaflet/OpenStreetMap needs no API key; background tiles require internet access and retain visible attribution. SMTP tests captured email; actual Ethereal delivery needs a separate check. Saved settings do not implement automatic deletion, logout, translation or SMS delivery. JSON Server and X-User-Id remain demo security. Automatic auditing here covers enterprise API mutations; teammates must integrate their own user-write paths.'],
  ['What to say', 'My Phase 2 work connects the enterprise screens to persistent APIs. I added coordinated zone/admin creation, validated edits and status changes, automatic enterprise audit entries, exports, reading-based charts and notifications. Shared routing returns users to the correct page and limits the zone workspace to the assigned zone.'],
];
const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
let y = 20;
pdf.setFontSize(20); pdf.text('MDMS Enterprise Phase 2', 14, y); y += 9;
pdf.setFontSize(12); pdf.text('Flow and frontend line reference', 14, y); y += 9;
pdf.setFontSize(9); pdf.text('No source-code listings, screenshots or application-output snapshots.', 14, y); y += 6;
autoTable(pdf, { startY: y, head: [['Topic', 'Explanation']], body: intro, columnStyles: { 0: { cellWidth: 32 } }, styles: { fontSize: 9, cellPadding: 3, overflow: 'linebreak' }, headStyles: { fillColor: [8, 100, 95] }, margin: { top: 15, bottom: 17 } });
y = pdf.lastAutoTable.finalY + 10;
for (const s of sections) {
  if (y > 235) { pdf.addPage(); y = 18; }
  pdf.setFontSize(12); const heading = pdf.splitTextToSize(s.title, 182); pdf.text(heading, 14, y); y += heading.length * 5 + 2;
  pdf.setFontSize(8); const pathLines = pdf.splitTextToSize(s.path, 180); pdf.text(pathLines, 14, y); y += pathLines.length * 4 + 3;
  autoTable(pdf, { startY: y, head: [['Line', 'What this line / following block does']], body: s.rows, columnStyles: { 0: { cellWidth: 17 } }, styles: { fontSize: 9, cellPadding: 2.5, overflow: 'linebreak' }, headStyles: { fillColor: [8, 100, 95] }, margin: { top: 15, bottom: 17 }, rowPageBreak: 'avoid' });
  y = pdf.lastAutoTable.finalY + 10;
}
const count = pdf.getNumberOfPages();
for (let i = 1; i <= count; i++) { pdf.setPage(i); pdf.setFontSize(8); pdf.setTextColor(90); pdf.text(`Enterprise Phase 2 | Local source reference | ${i} / ${count}`, 14, 289); pdf.setTextColor(0); }
const base = 'MDMS-Enterprise-Phase-2-Line-Guide';
pdf.save(resolve(out, base+'.pdf'));
writeFileSync(resolve(out, base+'.txt'), 'MDMS ENTERPRISE PHASE 2 - FLOW AND LINE REFERENCE\n\n'+intro.map(([a,b])=>a+': '+b).join('\n\n')+'\n\n'+sections.map(s=>s.title+'\nFILE: '+s.path+'\n'+s.rows.map(([line,desc])=>'Line '+line+': '+desc).join('\n')).join('\n\n'));
writeFileSync(resolve(out, 'phase2-source-manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ pdf: base+'.pdf', pages: count, files: Object.keys(manifest).length, references: sections.reduce((n,s)=>n+s.rows.length,0) }));
