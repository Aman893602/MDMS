import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getMeterById, getMeterReadings } from "../services/meterService";
import { getUserById } from "../services/userService";
import type { Meter, MeterReading } from "../types/meter";
import type { User } from "../types/user";
import { useZoneAdmin } from "../useZoneAdmin";

function MeterDetails() {
  const { meterId = "" } = useParams();
  const { zoneId } = useZoneAdmin();
  const navigate = useNavigate();
  const [meter, setMeter] = useState<Meter | null>(null);
  const [owner, setOwner] = useState<User | null>(null);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [loading, setLoading] = useState(Boolean(meterId));
  const [error, setError] = useState(meterId ? "" : "Meter ID is missing.");

  useEffect(() => {
    if (!meterId) return;
    Promise.all([getMeterById(meterId), getMeterReadings(meterId)])
      .then(async ([meterResult, readingsResult]) => {
        if (meterResult.data.zoneId !== zoneId) throw new Error("This meter belongs to a different zone.");
        setMeter(meterResult.data);
        const customerResult = await getUserById(meterResult.data.customerId).catch(() => null);
        setOwner(customerResult?.data ?? null);
        setReadings([...readingsResult.data].sort((a, b) => a.date.localeCompare(b.date)));
      })
      .catch(() => setError("Unable to load this meter. It may not exist in the selected zone."))
      .finally(() => setLoading(false));
  }, [meterId, zoneId]);

  const chartData = useMemo(() => readings.slice(-14).map((item) => ({ ...item, label: new Date(`${item.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) })), [readings]);

  if (!meterId) return <div className="notice notice-error" role="alert">Meter ID is missing.<button className="text-button" onClick={() => navigate("/zone/meters")}>Back to meters</button></div>;
  if (loading) return <div className="loading-card">Loading meter details…</div>;
  if (error) return <div className="notice notice-error" role="alert">{error}<button className="text-button" onClick={() => navigate("/zone/meters")}>Back to meters</button></div>;
  if (!meter) return <div className="loading-card">Meter not found.</div>;

  return <div className="zone-page">
    <button className="back-link" onClick={() => navigate("/zone/meters")}>← <span>All meters</span></button>
    <div className="page-heading-row detail-heading"><div><span className="eyebrow">METER PROFILE · {meter.zoneId.toUpperCase()}</span><h1>{meter.id}</h1><p>{meter.meterNumber} <span>·</span> {owner?.name ?? meter.customerId}</p></div><span className={`status-badge large ${meter.status.toLowerCase()}`}><i />{meter.status}</span></div>
    <section className="detail-facts panel">
      <div className="detail-fact"><span>OWNER</span><strong>{owner?.name ?? meter.customerId}</strong><small>{meter.customerId}</small></div>
      <div className="detail-fact"><span>INSTALLATION ADDRESS</span><strong>{meter.address || owner?.address || "Address not available"}</strong></div>
      <div className="detail-fact"><span>INSTALLED</span><strong>{new Date(`${meter.installedDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</strong></div>
      <div className="detail-fact"><span>TARIFF CATEGORY</span><strong>{meter.tariffCategory}</strong></div>
      <div className="detail-fact"><span>LAST READING</span><strong>{meter.lastReading.toLocaleString("en-IN")} <small>kWh</small></strong></div>
    </section>
    <section className="panel chart-panel detail-chart-panel"><div className="panel-heading"><div><span className="eyebrow">METER PERFORMANCE</span><h2>Recent usage</h2><p>Daily consumption · last {Math.min(readings.length, 14)} readings</p></div></div>
      {chartData.length ? <ResponsiveContainer width="100%" height={250}><LineChart data={chartData} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}><CartesianGrid stroke="#edf0f5" vertical={false} /><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#8992a5", fontSize: 12 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#8992a5", fontSize: 12 }} /><Tooltip formatter={(value) => [`${value} kWh`, "Usage"]} /><Line type="monotone" dataKey="unitsConsumed" stroke="#20a846" strokeWidth={3} dot={false} activeDot={{ r: 5, fill: "#20a846", stroke: "#fff", strokeWidth: 3 }} /></LineChart></ResponsiveContainer> : <div className="chart-empty">No meter readings available.</div>}
    </section>
    <section className="panel data-panel"><div className="panel-heading table-title"><div><span className="eyebrow">READING HISTORY</span><h2>Recent readings</h2></div><span className="subtle-count">{readings.length} readings</span></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Date</th><th>Meter reading</th><th>Consumption</th></tr></thead><tbody>{[...readings].reverse().slice(0, 12).map((reading) => <tr key={reading.id}><td>{new Date(`${reading.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td><td>{reading.reading.toLocaleString("en-IN")} kWh</td><td><strong className="reading-value">{reading.unitsConsumed.toFixed(1)} <small>kWh</small></strong></td></tr>)}</tbody></table></div>
    </section>
  </div>;
}

export default MeterDetails;
