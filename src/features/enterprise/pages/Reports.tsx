import { useState } from 'react';
import { useLoaderData, type LoaderFunctionArgs } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getZoneConsumption } from '../services/enterpriseService';
import PageHeader from '../../../shared/components/PageHeader';

export const loader = ({ request }: LoaderFunctionArgs) => getZoneConsumption(request.signal);
const colors = ['#119c89', '#4679c5', '#8c74bf', '#d99b43'];

export default function Reports() {
  const zones = useLoaderData<typeof loader>();
  const [period, setPeriod] = useState('3');
  const labels = (zones[0]?.monthly ?? []).slice(-Number(period)).map((month) => month.label);
  const chart = labels.map((label) => {
    const row: Record<string, string | number> = { name: label };
    for (const zone of zones)
      row[zone.id] = zone.monthly.find((month) => month.label === label)?.units ?? 0;
    return row;
  });
  return (
    <div className="mdms-page">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Compare energy consumption across zones over the selected period."
      />
      <label className="mdms-inline-filter">
        Reporting period
        <select value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="3">Latest 3 months</option>
          <option value="6">Latest 6 months</option>
          <option value="12">Latest 12 months</option>
        </select>
      </label>
      <section className="mdms-card">
        <div className="mdms-card-heading">
          <h2>Zone consumption comparison</h2>
          <p>
            {labels[0]} – {labels.at(-1)} · kWh
          </p>
        </div>
        <div
          className="mdms-chart"
          role="img"
          aria-label="Grouped bar chart of zone consumption. Exact totals are listed below."
        >
          {chart.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ left: 10, right: 10, top: 15, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--mdms-line)" />
                <XAxis
                  dataKey="name"
                  tickFormatter={(label: string) => label.slice(0, 3)}
                  tick={{ fill: 'var(--mdms-muted)', fontSize: 12 }}
                />
                <YAxis tick={{ fill: 'var(--mdms-muted)', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--mdms-panel)',
                    color: 'var(--mdms-text)',
                    borderColor: 'var(--mdms-line)',
                  }}
                />
                <Legend />
                {zones.map((zone, index) => (
                  <Bar
                    key={zone.id}
                    dataKey={zone.id}
                    name={zone.name}
                    fill={colors[index % colors.length]}
                    radius={[3, 3, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="mdms-empty">No chart data available.</p>
          )}
        </div>
      </section>
      <section className="mdms-card">
        <div className="mdms-card-heading">
          <h2>Period summary</h2>
          <p>Total and average monthly consumption for the selected period</p>
        </div>
        <div className="mdms-table-scroll">
          <table className="mdms-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Total consumption</th>
                <th>Monthly average</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((zone) => {
                const total = zone.monthly
                  .slice(-Number(period))
                  .reduce((sum, month) => sum + month.units, 0);
                return (
                  <tr key={zone.id}>
                    <td>{zone.name}</td>
                    <td>{total.toLocaleString('en-IN', { maximumFractionDigits: 1 })} kWh</td>
                    <td>
                      {(total / Math.max(1, labels.length)).toLocaleString('en-IN', {
                        maximumFractionDigits: 1,
                      })}{' '}
                      kWh
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
