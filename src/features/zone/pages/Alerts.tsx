import { useEffect, useMemo, useState } from "react";
import { getAlertsByZone } from "../services/alertService";
import type { Alert } from "../types/alert";
import { useZoneAdmin } from "../ZoneAdminContext";

function Alerts() {
  const { zoneId } = useZoneAdmin();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [severity, setSeverity] = useState("All");
  const [status, setStatus] = useState("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    getAlertsByZone(zoneId).then(({ data }) => setAlerts(data)).catch(() => setError("Could not load zone alerts. Check that JSON Server is running.")).finally(() => setLoading(false));
  }, [zoneId]);

  const filtered = useMemo(() => alerts.filter((alert) => (severity === "All" || alert.severity === severity) && (status === "All" || alert.status === status) && [alert.title, alert.id, alert.meterId, alert.message].some((value) => value.toLowerCase().includes(search.toLowerCase()))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [alerts, search, severity, status]);
  const openCount = alerts.filter((alert) => alert.status === "Open").length;
  const criticalCount = alerts.filter((alert) => alert.severity === "Critical" && alert.status === "Open").length;

  return <div className="zone-page">
    <div className="page-heading-row"><div><span className="eyebrow">ZONE MONITORING</span><h1>Alerts</h1><p>Review meter events and keep on top of issues across the zone.</p></div><div className="alert-heading-count"><span className="alert-count-icon">♧</span><div><strong>{openCount} open</strong><small>{criticalCount} critical</small></div></div></div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {loading ? <div className="loading-card">Loading alerts…</div> : <section className="panel data-panel">
      <div className="table-toolbar alert-toolbar"><label className="search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search alerts or meter IDs…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label className="select-field"><span className="sr-only">Filter by severity</span><select value={severity} onChange={(event) => setSeverity(event.target.value)}><option>All</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></label><label className="select-field"><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option>All</option><option>Open</option><option>Resolved</option></select></label><span className="table-result-count">{filtered.length} alerts</span></div>
      <div className="table-scroll"><table className="data-table alerts-table"><thead><tr><th>Alert</th><th>Meter</th><th>Severity</th><th>Status</th><th>Received</th></tr></thead><tbody>{filtered.length ? filtered.map((alert) => <tr key={alert.id}>
        <td><div className="alert-title-cell"><span className={`alert-indicator ${alert.severity.toLowerCase()}`} /><div className="primary-cell">{alert.title}<small>{alert.message}</small></div></div></td><td><span className="mono-label">{alert.meterId}</span></td><td><span className={`severity-badge ${alert.severity.toLowerCase()}`}>{alert.severity}</span></td><td><span className={`status-badge ${alert.status.toLowerCase()}`}><i />{alert.status}</span></td><td>{new Date(alert.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
      </tr>) : <tr><td colSpan={5}><div className="table-empty"><span>♧</span><strong>No alerts match these filters</strong><small>Try changing your search or filters.</small></div></td></tr>}</tbody></table></div>
      <div className="table-pagination"><span>Showing {filtered.length} of {alerts.length} alerts</span></div>
    </section>}
    <p className="phase-note">Alert records are read-only in Phase 1. Status updates will be available in a later phase.</p>
  </div>;
}

export default Alerts;
