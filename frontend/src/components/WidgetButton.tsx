import React, { useCallback } from "react";
import { Power, Wifi } from "lucide-react";
import type { Widget } from "../types";

/**
 * Кнопка —瞬間ное включение/выключение пина.
 * При нажатии отправляет 1, при отпускании — 0 на топик device/<token>/command
 * через бэкенд (POST /api/devices/{id}/command -> MQTT).
 */
interface WidgetButtonProps {
  widget: Widget;
  online: boolean;
  onCommand: (pin: string, value: number) => void;
}

export function WidgetButton({ widget, online, onCommand }: WidgetButtonProps) {
  const pin = widget.config.pin ?? "V1";
  const [pressed, setPressed] = React.useState(false);

  const handlePress = useCallback(
    (value: number) => {
      setPressed(value === 1);
      if (online) onCommand(pin, value);
    },
    [pin, online, onCommand]
  );

  return (
    <div className="flex flex-col items-center justify-center gap-2 p-3 h-full w-full bg-gradient-to-b from-indigo-500 via-indigo-600 to-indigo-700 text-white rounded-xl shadow-lg text-center border-4 border-transparent">
      <Power className={`w-10 h-10 ${pressed ? "text-yellow-300 animate-pulse" : "text-indigo-200"}`} />
      <span className="text-sm font-semibold">{widget.config.label ?? "Кнопка"}</span>
      <span className="text-xs uppercase tracking-wider opacity-70">{pin}</span>
      {!online && (
        <span className="text-[10px] bg-red-900/50 text-red-200 px-1.5 rounded">оффлайн</span>
      )}
      {/* Визуальная обратная связь при нажатии */}
      {pressed && <Wifi className="w-5 h-5 text-yellow-300 animate-pulse absolute top-1 right-1" />}
      <button
        onPointerDown={() => handlePress(1)}
        onPointerUp={() => handlePress(0)}
        onPointerLeave={() => handlePress(0)}
        onClick={() => {
          // Fallback для устройств без pointer-событий: короткий импульс 1 -> 0
          handlePress(1);
          setTimeout(() => handlePress(0), 150);
        }}
        className="mt-3 w-full py-2 rounded-lg bg-white/20 hover:bg-white/30 disabled:opacity-50 transition"
        disabled={!online}
      >
        {pressed ? "Нажато" : "Нажми"}
      </button>
    </div>
  );
}
