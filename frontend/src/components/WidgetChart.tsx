import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Activity } from "lucide-react";
import type { Widget } from "../types";

/**
 * График — отображает историю значений телеметрии для виджта.
 * Данные передаются пропом data (массив { timestamp, value }).
 */
interface WidgetChartProps {
  widget: Widget;
  data: { timestamp: string; value: number }[];
}

export function WidgetChart({ widget, data }: WidgetChartProps) {
  const color = widget.config.color ?? "#3b82f6";
  const label = widget.config.label ?? "График";

  const chartData = data
    .slice()
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((d, i) => ({ name: d.timestamp.slice(11, 16), value: d.value, index: i }));

  return (
    <div className="p-3 h-full w-full bg-green-50 rounded-xl border border-green-100 flex flex-col">
      <div className="flex justify-between items-start mb-2">
        <div>
          <Activity className="w-5 h-5 text-green-600 mr-1.5" />
          <span className="text-sm font-semibold">{label}</span>
        </div>
        <span className="text-[10px] uppercase tracking-wider text-green-700">
          {widget.config.pin ?? "V?"}
        </span>
      </div>
      <div className="flex-1 min-h-[140px] w-full">
        {chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-green-400 text-xs">
            Нет данных
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" height={30} tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} width={40} />
              <Tooltip contentStyle={{ backgroundColor: "#ffffff", border: "1px solid #ccc" }} />
              <Line
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: color }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
