import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { getAlertPageByZone, getOpenAlertsByZone, type AlertPage } from "../services/alertService";
import type { Alert } from "../types/alert";
import { useZoneAdmin } from "../useZoneAdmin";
import { useAuth } from "../../auth/context/AuthContext";
import { acknowledgeZoneAlert, resolveZoneAlert } from "../services/alertService";

function Alerts() {
  const { zoneId } = useZoneAdmin();
  const { user } = useAuth();
  const [busyAlertId, setBusyAlertId] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const requestKey = `${zoneId}:${queryKey}`;
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const searchValue = searchParams.get("search") ?? "";
  const status = searchParams.get("status") ?? "";
  const severity = searchParams.get("severity") ?? "";
  const sort = searchParams.get("sort") ?? "-createdAt";
  const [result, setResult] = useState<AlertPage>({ data: [], items: 0, pages: 1 });
  const [openCount, setOpenCount] = useState(0);
  const [criticalCount, setCriticalCount] = useState(0);
  const [loadedQueryKey, setLoadedQueryKey] = useState<string | null>(null);
  const loading = loadedQueryKey !== requestKey;
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      getAlertPageByZone(zoneId, { page, perPage: 10, search: searchValue, status, severity, sort }),
      getOpenAlertsByZone(zoneId),
    ]).then(([pageResponse, openResponse]) => {
      setResult(pageResponse.data);
      setOpenCount(openResponse.data.length);
      setCriticalCount(openResponse.data.filter((alert) => alert.severity === "Critical").length);
      setError("");
      setLoadedQueryKey(requestKey);
    }).catch(() => {
      setError("Could not load zone alerts. Check that JSON Server is running.");
      setLoadedQueryKey(requestKey);
    });
  }, [zoneId, queryKey, requestKey, page, searchValue, status, severity, sort]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const searchInput = String(form.get("search") ?? "").trim();
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) next.set("search", searchInput.trim()); else next.delete("search");
    next.delete("page");
    setSearchParams(next);
  }

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value); else next.delete(key);
    next.delete("page");
    setSearchParams(next);
  }

  function sortByCreated() {
    const next = new URLSearchParams(searchParams);
    next.set("sort", sort === "-createdAt" ? "createdAt" : "-createdAt");
    next.delete("page");
    setSearchParams(next);
  }

  async function refreshAlerts() {
    const [pageResponse, openResponse] = await Promise.all([
      getAlertPageByZone(zoneId, { page, perPage: 10, search: searchValue, status, severity, sort }),
      getOpenAlertsByZone(zoneId),
    ]);
    setResult(pageResponse.data);
    setOpenCount(openResponse.data.length);
    setCriticalCount(openResponse.data.filter((alert) => alert.severity === "Critical").length);
  }

  async function acknowledge(alert: Alert) {
    if (!user) return;
    const notes = window.prompt(`Add acknowledgement notes for ${alert.meterId}:`) ?? "";
    setBusyAlertId(alert.id);
    try {
      await acknowledgeZoneAlert(zoneId, alert.id, user.id, user.name, notes.trim());
      await refreshAlerts();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not acknowledge this alert.");
    } finally {
      setBusyAlertId("");
    }
  }

  async function resolve(alert: Alert) {
    if (!user) return;
    const notes = window.prompt(`Resolution notes for ${alert.meterId}:`);
    if (notes === null) return;
    setBusyAlertId(alert.id);
    try {
      await resolveZoneAlert(zoneId, alert.id, user.id, user.name, notes);
      await refreshAlerts();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not resolve this alert.");
    } finally {
      setBusyAlertId("");
    }
  }

  return <div className="zone-page">
    <div className="page-heading-row"><div><span className="eyebrow">ZONE MONITORING</span><h1>Alerts</h1><p>Review meter events and keep on top of issues across the zone.</p></div><div className="alert-heading-count"><span className="alert-count-icon">♧</span><div><strong>{openCount} open</strong><small>{criticalCount} critical</small></div></div></div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {loading ? <div className="loading-card">Loading alerts…</div> : <section className="panel data-panel">
      <form className="table-toolbar alert-toolbar" onSubmit={applySearch}>
        <label className="search-field"><span aria-hidden="true">⌕</span><input key={queryKey} type="search" name="search" placeholder="Search alerts or meter IDs…" defaultValue={searchValue} /></label>
        <label className="select-field"><span className="sr-only">Filter by severity</span><select value={severity} onChange={(event) => updateFilter("severity", event.target.value)}><option value="">All severities</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></label>
        <label className="select-field"><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => updateFilter("status", event.target.value)}><option value="">All statuses</option><option>Open</option><option>Acknowledged</option><option>Resolved</option></select></label>
        <button className="button-secondary small-button" type="submit">Search</button><span className="table-result-count">{result.items} alerts</span>
      </form>
      <div className="table-scroll"><table className="data-table alerts-table"><thead><tr><th>Alert</th><th>Meter</th><th>Severity</th><th>Status</th><th><button className="table-sort-button" onClick={sortByCreated}>Received {sort === "-createdAt" ? "↓" : "↑"}</button></th><th>Actions</th></tr></thead><tbody>{result.data.length ? result.data.map((alert: Alert) => <tr key={alert.id}>
        <td><div className="alert-title-cell"><span className={`alert-indicator ${alert.severity.toLowerCase()}`} /><div className="primary-cell">{alert.title}<small>{alert.message}</small></div></div></td><td><span className="mono-label">{alert.meterId}</span></td><td><span className={`severity-badge ${alert.severity.toLowerCase()}`}>{alert.severity}</span></td><td><span className={`status-badge ${alert.status.toLowerCase()}`}><i />{alert.status}</span></td><td>{new Date(alert.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td>{alert.status === "Resolved" ? <span className="primary-cell"><small>{alert.resolutionNotes}</small></span> : <div className="alert-action-buttons">{alert.status === "Open" && <button className="button-secondary small-button" disabled={busyAlertId === alert.id} onClick={() => void acknowledge(alert)}>Acknowledge</button>}<button className="button-primary small-button" disabled={busyAlertId === alert.id} onClick={() => void resolve(alert)}>Resolve</button></div>}</td>
      </tr>) : <tr><td colSpan={6}><div className="table-empty"><span>♧</span><strong>No alerts match these filters</strong><small>Try changing your search or filters.</small></div></td></tr>}</tbody></table></div>
      <div className="table-pagination"><span>{result.items === 0 ? 0 : (page - 1) * 10 + 1}–{Math.min(page * 10, result.items)} of {result.items} alerts</span><div><button disabled={page <= 1} onClick={() => { const next = new URLSearchParams(searchParams); next.set("page", String(page - 1)); setSearchParams(next); }}>Previous</button><span className="page-indicator">Page {page} of {Math.max(1, result.pages)}</span><button disabled={page >= result.pages} onClick={() => { const next = new URLSearchParams(searchParams); next.set("page", String(page + 1)); setSearchParams(next); }}>Next</button></div></div>
    </section>}
  </div>;
}

export default Alerts;
