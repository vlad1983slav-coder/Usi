import { Lightbulb } from "lucide-react";
import type { Widget } from "../types";

/**
 * Индикатор (светодиод). Загорается, когда по последней телеметрии для его пина
 * значение не пустое и не "0" / "false".
 */
interface WidgetIndicatorProps {
  widget: Widget;
  latestValue: string | null;
}

export function WidgetIndicator({ widget, latestValue }: WidgetIndicatorProps) {
  const pin = widget.config.pin ?? "V3";
  const color = widget.config.color ?? "#22c55e";
  const raw = (latestValue ?? "").toString().toLowerCase();
  const on = raw !== "" && raw !== "0" && raw !== "false" && raw !== "off";

  return (
    <div className="p-4 h-full w-full flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-white/50 text-center">
      <Lightbulb className={`w-12 h-12 ${on ? "text-yellow-400 animate-pulse" : "text-gray-400"}`} />
      <div
        className="w-10 h-10 rounded-full shadow-inner"
        style={{
          backgroundColor: on ? color : "#cbd5e1",
          boxShadow: on ? `0 0 16px ${color}` : "none",
        }}
      />
      <span className="text-xs font-medium">{widget.config.label ?? "Индикатор"}</span>
      <span className="text-[10px] uppercase tracking-wider text-gray-500">{pin}</span>
      <span className={`text-xs font-bold ${on ? "text-green-600" : "text-gray-400"}`}>
        {on ? "ВКЛ" : "ВЫКЛ"}
      </span>
    </div>
  );
}
