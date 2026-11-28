
import { useEffect, useMemo, useState } from "react";
import { getUserAlerts } from "../services/alertService";
import type { Alert } from "../types/alerts";
import "./Alerts.css";

const USER_ID = "C001";

type StatusFilter = "All" | "Open" | "Resolved";
type SeverityFilter = "All" | "Critical" | "High" | "Medium" | "Low";

const formatDate = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const Alerts = () => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [severityFilter, setSeverityFilter] =
    useState<SeverityFilter>("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getUserAlerts(USER_ID);
        setAlerts(data);
      } catch (err) {
        console.error("Failed to fetch alerts:", err);
        setError("Unable to load alerts. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchAlerts();
  }, []);

  const summary = useMemo(
    () => ({
      total: alerts.length,
      open: alerts.filter((alert) => alert.status === "Open").length,
      resolved: alerts.filter((alert) => alert.status === "Resolved").length,
      critical: alerts.filter((alert) => alert.severity === "Critical").length,
    }),
    [alerts]
  );

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      const matchesStatus =
        statusFilter === "All" || alert.status === statusFilter;

      const matchesSeverity =
        severityFilter === "All" || alert.severity === severityFilter;

      return matchesStatus && matchesSeverity;
    });
  }, [alerts, statusFilter, severityFilter]);

  if (loading) {
    return <div className="alerts-message">Loading alerts...</div>;
  }

  if (error) {
    return <div className="alerts-message alerts-error">{error}</div>;
  }

  return (
    <div className="alerts-page">
      <div className="alerts-header">
        <div>
          <h1>Alerts & Notifications</h1>
          <p>Monitor important events related to your electricity meter.</p>
        </div>
        <span className="alerts-readonly-label">Read only</span>
      </div>

      {/* Summary cards */}
      <div className="alerts-summary-grid">
        <div className="alerts-summary-card">
          <div className="alerts-summary-icon total-icon">🔔</div>
          <div>
            <p>Total Alerts</p>
            <h2>{summary.total}</h2>
          </div>
        </div>

        <div className="alerts-summary-card">
          <div className="alerts-summary-icon open-icon">⏳</div>
          <div>
            <p>Open Alerts</p>
            <h2>{summary.open}</h2>
          </div>
        </div>

        <div className="alerts-summary-card">
          <div className="alerts-summary-icon resolved-icon">✓</div>
          <div>
            <p>Resolved Alerts</p>
            <h2>{summary.resolved}</h2>
          </div>
        </div>

        <div className="alerts-summary-card">
          <div className="alerts-summary-icon critical-icon">!</div>
          <div>
            <p>Critical Alerts</p>
            <h2>{summary.critical}</h2>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="alerts-filter-card">
        <div>
          <h3>All Alerts</h3>
          <p>Review events detected by your meter monitoring system.</p>
        </div>

        <div className="alerts-filters">
          <label>
            Status
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as StatusFilter)
              }
            >
              <option value="All">All Statuses</option>
              <option value="Open">Open</option>
              <option value="Resolved">Resolved</option>
            </select>
          </label>

          <label>
            Severity
            <select
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as SeverityFilter)
              }
            >
              <option value="All">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("All");
              setSeverityFilter("All");
            }}
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Alert list */}
      <div className="alerts-list">
        {filteredAlerts.length > 0 ? (
          filteredAlerts.map((alert) => (
            <article className="alert-card" key={alert.id}>
              <div
                className={`alert-severity-indicator ${alert.severity.toLowerCase()}`}
              />

              <div className="alert-card-content">
                <div className="alert-card-top">
                  <div className="alert-title-group">
                    <h3>{alert.title}</h3>
                    <span
                      className={`alert-severity-badge ${alert.severity.toLowerCase()}`}
                    >
                      {alert.severity}
                    </span>
                    <span
                      className={`alert-status-badge ${alert.status.toLowerCase()}`}
                    >
                      {alert.status}
                    </span>
                  </div>

                  <span className="alert-date">
                    {formatDate(alert.createdAt)}
                  </span>
                </div>

                <p className="alert-message">{alert.message}</p>

                <div className="alert-details">
                  <span>Meter: <strong>{alert.meterId}</strong></span>
                  <span>Source: <strong>{alert.source}</strong></span>
                  <span>Alert ID: <strong>{alert.id}</strong></span>
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="alerts-empty">
            <div className="alerts-empty-icon">🔔</div>
            <h3>No alerts found</h3>
            <p>
              No alerts match the selected filters. Try changing or clearing
              your filters.
            </p>
          </div>
        )}
      </div>

      <div className="alerts-results-count">
        Showing {filteredAlerts.length} of {alerts.length} alerts
      </div>
    </div>
  );
};

export default Alerts;
