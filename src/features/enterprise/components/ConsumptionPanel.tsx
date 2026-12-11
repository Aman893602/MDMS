import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getAnalytics } from '../services/enterpriseService';
import type { ConsumptionReport, Period } from '../types/enterprise';
const colors = ['#119c89', '#4679c5', '#8c74bf', '#d99b43'];

export default function ConsumptionPanel() {
  const { today, formatDate, formatNumber } = useFormatting();
  const [search, setSearch] = useSearchParams();
  const requestedPeriod = search.get('period');
  const period: Period = ['day', 'week', 'month', 'year'].includes(requestedPeriod || '') ? requestedPeriod as Period : 'month';
  const date = search.get('date') || today;
  const [state, setState] = useState<{ report?: ConsumptionReport; error?: string; loading: boolean }>({ loading: true });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load(background = false) {
      if (!background) setState({ loading: true });
      try { const report = await getAnalytics(period, date, controller.signal); if (!controller.signal.aborted) setState({ report, loading: false }); }
      catch { if (!controller.signal.aborted) setState({ error: 'Could not load consumption. Check the date and that both servers are running.', loading: false }); }
    }
    void load();
    const refresh = () => void load(true);
    window.addEventListener('mdms:live-data', refresh);
    return () => { controller.abort(); window.removeEventListener('mdms:live-data', refresh); };
  }, [period, date, retry]);
  function select(key: string, value: string) { const params = new URLSearchParams(search); params.set(key, value); setSearch(params); }
  const report = state.report;
  return <section className="mdms-card" aria-busy={state.loading}>
    <div className="mdms-card-heading"><h2>Consumption across zones</h2><p>Calculated from recorded hourly units (kWh). Missing readings contribute zero.</p></div>
    <div className="mdms-report-filters">
      <label>Period<select aria-label="Consumption period" value={period} onChange={e => select('period', e.target.value)}>
        <option value="day">Day — 24 hours</option><option value="week">Week — 7 days</option><option value="month">Month — 5 weeks</option><option value="year">Year — 12 months</option>
      </select></label>
      <label>Reference date<input aria-label="Consumption date" type="date" value={date} onChange={e => { if (e.target.value) select('date', e.target.value); }} /></label>
    </div>
    {state.loading && <p role="status">Loading readings...</p>}
    {state.error && <p role="alert">{state.error} <button className="mdms-button" onClick={() => setRetry(n => n + 1)}>Retry</button></p>}
    {report && <>
      <p className="mdms-note">{formatDate(report.from)} to {formatDate(report.to)} · {formatNumber(report.readingCount)} readings. Weeks in a month group days 1–7, 8–14, 15–21, 22–28 and 29–31.</p>
      {!report.readingCount && <p className="mdms-empty">No readings were recorded in this period.</p>}
      <div className="mdms-chart" role="img" aria-label="Zone consumption chart; totals appear in the table below.">
        <ResponsiveContainer width="100%" height="100%"><BarChart data={report.rows}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis /><Tooltip /><Legend />
          {report.totals.map((zone, i) => <Bar key={zone.id} dataKey={zone.id} name={zone.name} fill={colors[i % colors.length]} />)}
        </BarChart></ResponsiveContainer>
      </div>
      <div className="mdms-table-scroll"><table className="mdms-table"><thead><tr><th>Zone</th><th>Period consumption</th></tr></thead><tbody>
        {report.totals.map(zone => <tr key={zone.id}><td>{zone.name}</td><td>{formatNumber(zone.units)} kWh</td></tr>)}
      </tbody></table></div>
    </>}
  </section>;
}
