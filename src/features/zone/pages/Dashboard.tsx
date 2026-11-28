import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMetersByZone } from "../services/meterService";
import { getOpenAlertsByZone } from "../services/alertService";
import { getZoneConsumption } from "../services/reportService";
import ZoneStatCard from "../components/ZoneStatCard";
import ZoneConsumptionChart from "../components/ZoneConsumptionChart";
import type { Meter, MeterReading } from "../types/meter";
import type { Alert } from "../types/alert";
import { useZoneAdmin } from "../ZoneAdminContext";

function Dashboard() {
  const navigate = useNavigate();
  const { zoneId, zoneName } = useZoneAdmin();
  const [meters, setMeters] = useState<Meter[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [range, setRange] = useState<"Week" | "Month">("Week");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      getMetersByZone(zoneId),
      getOpenAlertsByZone(zoneId),
      getZoneConsumption(zoneId),
    ])
      .then(([meterResult, alertResult, readingResult]) => {
        setMeters(meterResult.data);
        setAlerts(alertResult.data);
        setReadings(readingResult.data);
      })
      .catch(() => setError("Could not load zone data. Start JSON Server with npm run server."))
      .finally(() => setLoading(false));
  }, [zoneId]);

  const activeMeters = meters.filter((meter) => meter.status === "Active").length;
  const averageUsage = readings.length
    ? readings.reduce((sum, item) => sum + item.unitsConsumed, 0) / readings.length
    : 0;
  const chartData = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - (range === "Week" ? 7 : 30));
    const grouped = new Map<string, number>();
    readings.forEach((reading) => {
      if (new Date(`${reading.date}T00:00:00`) >= cutoff) {
        grouped.set(reading.date, (grouped.get(reading.date) ?? 0) + reading.unitsConsumed);
      }
    });
    return [...grouped.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, units]) => ({ id: date, date, units: Number(units.toFixed(1)) }));
  }, [readings, range]);

  return (
    <div className="zone-page">
      <section className="welcome-panel">
        <div>
          <span className="eyebrow">ZONE OVERVIEW · {zoneName.toUpperCase()}</span>
          <h1>Good morning, Admin <span aria-hidden="true">✦</span></h1>
          <p>Here’s what’s happening across your zone today.</p>
        </div>
        <div className="welcome-date"><span className="welcome-date-icon">◷</span><div><strong>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</strong><small>Live zone overview</small></div></div>
      </section>

      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {loading ? <div className="loading-card">Loading your zone overview…</div> : <>
        <section className="zone-stats-grid" aria-label="Zone statistics">
          <ZoneStatCard title="Active meters" value={activeMeters.toLocaleString()} subtitle={`of ${meters.length} meters in your zone`} icon="◉" tone="blue" />
          <ZoneStatCard title="Average usage" value={`${averageUsage.toFixed(1)} kWh`} subtitle="Average per meter reading" icon="↗" tone="violet" />
          <ZoneStatCard title="Pending alerts" value={alerts.length} subtitle="Open alerts need attention" icon="♧" tone="orange" />
        </section>

        <section className="panel chart-panel">
          <div className="panel-heading chart-heading">
            <div><span className="eyebrow">ENERGY PERFORMANCE</span><h2>Zone consumption</h2><p>Daily usage across all meters in your zone</p></div>
            <div className="segmented-control" aria-label="Chart period">
              {(["Week", "Month"] as const).map((item) => <button key={item} type="button" className={range === item ? "selected" : ""} onClick={() => setRange(item)}>{item}</button>)}
            </div>
          </div>
          <ZoneConsumptionChart data={chartData} />
        </section>

        <section className="quick-actions" aria-label="Quick actions">
          <button className="quick-action primary-action" onClick={() => navigate("/zone/meters", { state: { openAdd: true } })}><span>＋</span><div><strong>Add a meter</strong><small>Register a device in your zone</small></div><b>→</b></button>
          <button className="quick-action" onClick={() => navigate("/zone/reports")}><span className="action-icon violet-icon">▤</span><div><strong>Generate a report</strong><small>Explore usage trends and totals</small></div><b>→</b></button>
        </section>
      </>}
    </div>
  );
}

export default Dashboard;
