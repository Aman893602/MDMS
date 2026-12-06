import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import type { Consumption } from "../types/meter";
import type { ZoneChartPoint } from "../utils/aggregation";

interface ZoneConsumptionChartProps { data: Array<Consumption | ZoneChartPoint> }

function ZoneConsumptionChart({ data }: ZoneConsumptionChartProps) {
  return (
    <div className="zone-consumption-chart">
      {data.length === 0 ? <div className="chart-empty">No consumption readings are available for this period.</div> :
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="#edf0f5" vertical={false} />
            <XAxis dataKey="date" tickFormatter={(value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : value} tickLine={false} axisLine={false} tick={{ fill: "#8992a5", fontSize: 12 }} minTickGap={24} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: "#8992a5", fontSize: 12 }} tickFormatter={(value: number) => `${value}`} />
            <Tooltip labelFormatter={(value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long" }) : String(value)} formatter={(value) => [`${value} kWh`, "Usage"]} contentStyle={{ borderRadius: 12, border: "1px solid #e9edf4", boxShadow: "0 8px 24px #27344c12" }} />
            <Line type="monotone" dataKey="units" stroke="#20a846" strokeWidth={3} dot={false} activeDot={{ r: 5, fill: "#20a846", stroke: "#fff", strokeWidth: 3 }} />
          </LineChart>
        </ResponsiveContainer>}
    </div>
  );
}

export default ZoneConsumptionChart;
