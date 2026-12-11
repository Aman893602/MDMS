import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
export default function ZoneChart({
  data,
  title,
  subtitle,
}: {
  data: { name: string; units: number }[];
  title: string;
  subtitle: string;
}) {
  const { formatNumber } = useFormatting();
  return (
    <section className="mdms-card">
      <div className="mdms-card-heading">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <div
        className="mdms-chart"
        role="img"
        aria-label={`${title}. ${data
          .map((item) => `${item.name}: ${formatNumber(item.units)} kWh`)
          .join('. ')}`}
      >
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 8, right: 12, top: 20, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--mdms-line)" />
              <XAxis
                dataKey="name"
                tick={{ fill: 'var(--mdms-muted)', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                interval={0}
              />
              <YAxis
                tick={{ fill: 'var(--mdms-muted)', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: 'var(--mdms-panel)',
                  color: 'var(--mdms-text)',
                  borderColor: 'var(--mdms-line)',
                  borderRadius: 8,
                }}
                formatter={(value) => [
                  `${formatNumber(Number(value))} kWh`,
                  'Consumption',
                ]}
              />
              <Bar dataKey="units" fill="#119c89" radius={[6, 6, 0, 0]} maxBarSize={72} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="mdms-empty">No consumption data available.</p>
        )}
      </div>
    </section>
  );
}
