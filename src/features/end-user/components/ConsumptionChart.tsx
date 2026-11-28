
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import type { DailyData } from "../types/consumption";

interface ConsumptionChartProps {
  data: DailyData[];
}

function ConsumptionChart({ data }: ConsumptionChartProps) {
  return (
    <div className="consumption-chart">
      <h3>Daily Electricity Usage</h3>

      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#444" />

          <XAxis
            dataKey="date"
            stroke="#9ca3af"
          />

          <YAxis
            stroke="#9ca3af"
            label={{
              value: "Units (kWh)",
              angle: -90,
              position: "insideLeft",
              fill: "#9ca3af",
            }}
          />

          <Tooltip cursor={{ fill: "transparent" }} />

          <Bar
            dataKey="units"
            fill="#8b5cf6"
            name="Consumption"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default ConsumptionChart;
