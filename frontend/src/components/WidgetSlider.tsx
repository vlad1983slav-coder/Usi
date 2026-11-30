import React from "react";
import { SlidersHorizontal } from "lucide-react";
import type { Widget } from "../types";

/**
 * Слайдер — отправляет число (0..255) на виртуальный пин при каждом изменении.
 */
interface WidgetSliderProps {
  widget: Widget;
  online: boolean;
  onCommand: (pin: string, value: number) => void;
}

export function WidgetSlider({ widget, online, onCommand }: WidgetSliderProps) {
  const pin = widget.config.pin ?? "V2";
  const min = widget.config.min ?? 0;
  const max = widget.config.max ?? 255;
  const [value, setValue] = React.useState(min);

  const handleChange = (next: number) => {
    setValue(next);
    if (online) onCommand(pin, next);
  };

  return (
    <div className="p-3 h-full w-full bg-blue-50 rounded-xl border border-blue-100 flex flex-col items-center gap-3 text-center">
      <SlidersHorizontal className="w-8 h-8 text-blue-600" />
      <div className="w-full">
        <div className="flex justify-between text-xs text-blue-700 mb-1">
          <span>{widget.config.label ?? "Слайдер"}</span>
          <span>{pin}</span>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={widget.config.step ?? 1}
          value={value}
          onChange={(e) => handleChange(Number(e.target.value))}
          className="w-full accent-blue-600 h-2 bg-blue-200 rounded-lg cursor-pointer disabled:opacity-50"
          disabled={!online}
        />
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-blue-900 bg-blue-100 px-2 py-0.5 rounded">{value}</span>
          {!online && <span className="text-[10px] text-red-600">оффлайн</span>}
        </div>
      </div>
    </div>
  );
}
