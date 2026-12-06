import { useEffect, useMemo, useState } from "react";
import { getMetersByZone } from "../services/meterService";
import { getZoneConsumption } from "../services/reportService";
import ZoneConsumptionChart from "../components/ZoneConsumptionChart";
import type { Consumption, Meter, MeterReading } from "../types/meter";
import { useZoneAdmin } from "../useZoneAdmin";
import { downloadCsv } from "../utils/csv";

const today = new Date().toISOString().slice(0, 10);
const monthAgo = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

function Reports() {
  const { zoneId } = useZoneAdmin();
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [meters, setMeters] = useState<Meter[]>([]);
  const [startDate, setStartDate] = useState(monthAgo);
  const [endDate, setEndDate] = useState(today);
  const [meterId, setMeterId] = useState("All");
  const [loadedZoneId, setLoadedZoneId] = useState("");
  const loading = loadedZoneId !== zoneId;
  const [error, setError] = useState("");
  const [generated, setGenerated] = useState(false);

  useEffect(() => {
    Promise.all([getZoneConsumption(zoneId), getMetersByZone(zoneId)])
      .then(([readingResult, meterResult]) => { setReadings(readingResult.data); setMeters(meterResult.data); setError(""); setLoadedZoneId(zoneId); })
      .catch(() => { setError("Could not load report data. Start JSON Server with npm run server."); setLoadedZoneId(zoneId); });
  }, [zoneId]);

  const filteredReadings = useMemo(() => readings.filter((reading) => reading.date >= startDate && reading.date <= endDate && (meterId === "All" || reading.meterId === meterId)), [readings, startDate, endDate, meterId]);
  const reportData: Consumption[] = useMemo(() => {
    const byDay = new Map<string, number>();
    filteredReadings.forEach((reading) => byDay.set(reading.date, (byDay.get(reading.date) ?? 0) + reading.unitsConsumed));
    return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, units]) => ({ id: date, date, units: Number(units.toFixed(1)) }));
  }, [filteredReadings]);
  const total = filteredReadings.reduce((sum, item) => sum + item.unitsConsumed, 0);
  const average = reportData.length ? total / reportData.length : 0;
  const coveredMeters = new Set(filteredReadings.map((item) => item.meterId)).size;
  const dailyCount = (date: string) => filteredReadings.filter((reading) => reading.date === date).length;

  function generateReport() {
    setGenerated(true);
    window.setTimeout(() => document.getElementById("report-summary")?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }

  function exportCsv() {
    downloadCsv(`zone-${zoneId}-report-${startDate}-to-${endDate}.csv`,
      ["Date", "Meters reporting", "Total consumption (kWh)", "Daily average (kWh)"],
      reportData.map((day) => {
        const count = dailyCount(day.date);
        return [day.date, count, day.units.toFixed(1), count ? (day.units / count).toFixed(1) : "0.0"];
      }));
  }

  return <div className="zone-page">
    <div className="page-heading-row"><div><span className="eyebrow">INSIGHTS & PERFORMANCE</span><h1>Reports & analytics</h1><p>Understand energy trends and compare usage across your zone.</p></div><button className="button-primary" onClick={generateReport}>Generate report</button></div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <section className="panel report-filters"><div className="filter-intro"><span className="filter-icon">⌕</span><div><strong>Report filters</strong><small>Choose a period and device to explore.</small></div></div><label>Date from<input type="date" value={startDate} max={endDate} onChange={(event) => { setStartDate(event.target.value); setGenerated(false); }} /></label><label>Date to<input type="date" value={endDate} min={startDate} max={today} onChange={(event) => { setEndDate(event.target.value); setGenerated(false); }} /></label><label>Meter<select value={meterId} onChange={(event) => { setMeterId(event.target.value); setGenerated(false); }}><option value="All">All meters</option>{meters.map((meter) => <option key={meter.id} value={meter.id}>{meter.id} · {meter.meterNumber}</option>)}</select></label></section>
    {loading ? <div className="loading-card">Loading report data…</div> : <>
      <section className="report-kpis" id="report-summary"><article className="report-kpi"><span>Total consumption</span><strong>{total.toLocaleString("en-IN", { maximumFractionDigits: 1 })}<small> kWh</small></strong><small>For the selected period</small></article><article className="report-kpi"><span>Daily average</span><strong>{average.toFixed(1)}<small> kWh</small></strong><small>Across {reportData.length} days with readings</small></article><article className="report-kpi"><span>Meters reporting</span><strong>{coveredMeters}<small> / {meterId === "All" ? meters.length : 1}</small></strong><small>Devices included in this report</small></article></section>
      <section className="panel chart-panel"><div className="panel-heading"><div><span className="eyebrow">USAGE TREND</span><h2>Consumption over time</h2><p>{new Date(`${startDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – {new Date(`${endDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {meterId === "All" ? "All zone meters" : meterId}</p></div></div><ZoneConsumptionChart data={reportData} /></section>
      <section className="panel data-panel"><div className="panel-heading table-title"><div><span className="eyebrow">DAILY BREAKDOWN</span><h2>Summary table</h2></div><div className="report-export-actions"><button className="button-secondary small-button" onClick={exportCsv}>Export CSV</button><button className="button-secondary small-button" onClick={() => window.print()}>Print / Save PDF</button></div></div><div className="table-scroll"><table className="data-table"><thead><tr><th>Date</th><th>Meter count</th><th>Total consumption</th><th>Daily average</th></tr></thead><tbody>{reportData.length ? reportData.map((day) => { const count = dailyCount(day.date); return <tr key={day.date}><td>{new Date(`${day.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</td><td>{count}</td><td><strong className="reading-value">{day.units.toFixed(1)} <small>kWh</small></strong></td><td>{count ? (day.units / count).toFixed(1) : "0.0"} kWh</td></tr>; }) : <tr><td colSpan={4}><div className="table-empty"><strong>No readings in this date range</strong><small>Adjust your dates or meter filter.</small></div></td></tr>}</tbody></table></div></section>
      {generated && <div className="notice notice-success" role="status">Report generated from {filteredReadings.length} readings. Print or save it as PDF from your browser.</div>}
    </>}
  </div>;
}

export default Reports;
